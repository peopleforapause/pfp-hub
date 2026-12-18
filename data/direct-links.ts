import { randomBytes } from 'node:crypto'
import type { GroupKind, Prisma } from '@/generated/prisma/client'
import { dayOfDate, hubToday } from '@/lib/days'
import { isProject, PROJECTS, TEAMS } from '@/lib/kinds'
import { teamName } from '@/lib/teams'
import { TEAM_NAMED } from './groups'
import { enterHub, turnedAway } from './hub'
import type { Person } from './people'
import { prisma } from './prisma'
import { IN_HUB, isAdmin, joinableBy, SHOWN } from './rules'

// Direct links (the project ",create hub v2", Spec 8; rules 25 and 49): a link that lets
// into the hub whom a human has vetted already, the attendees of an event, say. An admin makes
// one, with the page it leads on to and its last day, sees who came in through it, gives it
// another last day until it ends it, and ends it. Whoever opens it signed in gets in with one click; whoever is not asks for a sign-in
// link that carries its invitation (data/sign-in-links.ts), so that only a proven address gets
// in. An account may carry a link's invitation, set by hand (`invitationOf`): every sign-in
// link mailed to it then carries the invitation too (lib/sign-in.ts). Whoever an admin rejected or took out of the hub in the last 30 days it turns away, by
// either way (`turnedAway` in data/hub.ts): they get the application, as without a link. A
// link that leads to a project also makes whoever is in the hub a member of it (`enroll`,
// rule 49); a team is joined on its page as by anyone.

/**
 * How long a direct link lets people in unless the admin who makes it gives another last day:
 * a week (Spec 8). One address serves many people, also whoever it was forwarded to.
 */
export const LINK_DAYS = 7

/** Where a direct link leads on to once somebody is in: a project's or a team's page, or none. */
export type LinkPlace = { kind: GroupKind; slug: string } | null

const place = { kind: true, slug: true } satisfies Prisma.GroupSelect

/** The links that let people in: not ended, and their last day, a day of the hub's, not passed. */
const open = (today = hubToday()) =>
  ({ endedAt: null, lastDay: { gte: new Date(today) } }) satisfies Prisma.DirectLinkWhereInput

/**
 * For the link's page, before sign-in: the link with this secret, if it lets people in; null
 * for one that has ended and for one that never was, alike. It names nothing of the hub: the
 * page it leads to shows only to whoever is in.
 */
export async function findOpenLink(token: string): Promise<{ id: string } | null> {
  return prisma.directLink.findFirst({ where: { token, ...open() }, select: { id: true } })
}

/**
 * Rule 25: the direct link whose invitation this account carries (`users.invitation_id`, set by
 * hand), where it would let them in now: they have only signed up, the link lets people in, and
 * it does not turn them away. Null for anybody else: whoever is in the hub, has applied or was
 * turned away, and every account once the link has ended, gets what anybody gets.
 */
export function invitationOf(userId: string): Promise<{ id: string; token: string } | null> {
  return prisma.directLink.findFirst({
    where: {
      ...open(),
      invited: { some: { id: userId, standing: 'signed_up', NOT: turnedAway() } },
    },
    select: { id: true, token: true },
  })
}

/**
 * What a link may lead on to (rule 25): a page that whoever came in through it opens, a team
 * or a project that takes people. No template, nothing hidden, no project that has ended, and
 * no project nobody joins: the newcomer would meet a page they may not open, or
 * nothing to do there.
 */
const LINK_PAGE = {
  ...SHOWN,
  OR: [
    { kind: { in: [...TEAMS] } },
    { kind: { in: [...PROJECTS] }, template: false, ended: null, enrolls: null },
  ],
} satisfies Prisma.GroupWhereInput

/**
 * Rule 49: makes a person a member of the project a direct link leads to, at once, also where
 * others apply: an application of theirs that waits is settled with that, and stands as
 * accepted by the admin who made the link (`deciderId`). Of a team's project only whoever is in
 * its team (rule 32). Whoever is a member stays as they were, and so does an application that
 * was rejected: a link undoes nobody's no. For the transaction that has found the link open,
 * the person in the hub, and the project one a link may lead to (`LINK_PAGE`).
 */
async function enroll(
  tx: Prisma.TransactionClient,
  userId: string,
  project: { id: string; byApplication: boolean },
  deciderId: string | null,
): Promise<void> {
  const takes = await tx.group.count({
    where: { id: project.id, AND: [joinableBy({ id: userId })] },
  })
  if (takes === 0) return
  // Where others apply, it is an acceptance, which its Manage shows as one; elsewhere a Join.
  const member = {
    status: 'member',
    ...(project.byApplication && { decidedAt: new Date(), decidedById: deciderId }),
  } as const
  await tx.membership.updateMany({
    where: { userId, groupId: project.id, status: 'pending' },
    data: member,
  })
  // ON CONFLICT DO NOTHING: a member stays as they were, a rejected application rejected.
  await tx.membership.createMany({
    data: [{ userId, groupId: project.id, ...member }],
    skipDuplicates: true,
  })
}

/**
 * Lets a person in through the link `which`, if it lets people in: a trial member from now,
 * who came in through it, unless they are in the hub already or it turns them away (rule
 * 25), who stay as they were. Whoever is in the hub then, it makes a member of the project it
 * leads to (rule 49). Returns where the link leads on, for whoever is in the hub then: whom it
 * turned away it tells no page of the hub (rule 22), and enrolls nowhere. Where it leads is
 * its page as it stands now: none (Projects) for one that a link may lead to no more
 * (`LINK_PAGE`: hidden, made a template or ended since), where it enrolls nobody either. Null,
 * changing nothing, for a link that has ended or never was.
 */
function enterBy(
  userId: string,
  which: Prisma.DirectLinkWhereInput,
): Promise<{ to: LinkPlace } | null> {
  return prisma.$transaction(async (tx) => {
    const link = await tx.directLink.findFirst({
      where: { ...which, ...open() },
      select: { id: true, groupId: true, createdById: true },
    })
    if (!link) return null
    const outside = ['signed_up', 'invited', 'applied'] as const
    const entered = await enterHub(tx, userId, [...outside], link.id)
    const inside = entered || (await tx.user.count({ where: { id: userId, ...IN_HUB } })) > 0
    if (!inside || !link.groupId) return { to: null }
    const page = await tx.group.findFirst({
      where: { id: link.groupId, ...LINK_PAGE },
      select: { id: true, byApplication: true, ...place },
    })
    if (!page) return { to: null }
    if (isProject(page.kind)) await enroll(tx, userId, page, link.createdById)
    return { to: { kind: page.kind, slug: page.slug } }
  })
}

/**
 * Rules 25 and 49: whoever opens a direct link signed in gets in with one click, "Join the
 * volunteer hub", and into the project it leads to. Whoever is in the hub already is a member
 * of that project by opening it, and is told where the link leads; whom it turns away is told
 * nothing. With a membership begin the person's Discord roles (the caller's `syncRolesLogged`).
 */
export function enterByLink(person: Person, token: string): Promise<{ to: LinkPlace } | null> {
  return enterBy(person.id, { token })
}

/**
 * Rules 25 and 49: the same for whoever has just signed in with a link that carries the
 * invitation (data/sign-in-links.ts, which has proven their address).
 */
export function enterByInvitation(
  userId: string,
  directLinkId: string,
): Promise<{ to: LinkPlace } | null> {
  return enterBy(userId, { id: directLinkId })
}

/**
 * Rule 25: whether a direct link turns this person away: an admin rejected them or took them
 * out of the hub in the last 30 days. Its page then sends them to the application, in place of
 * its button.
 */
export async function isTurnedAway(person: Person): Promise<boolean> {
  return (await prisma.user.count({ where: { id: person.id, ...turnedAway() } })) > 0
}

/** Rule 25: the pages a link may lead on to, by name, for the admins' form. Null for anybody else. */
export async function listLinkPages(person: Person) {
  if (!isAdmin(person)) return null
  const pages = await prisma.group.findMany({
    where: LINK_PAGE,
    orderBy: { name: 'asc' },
    select: { id: true, kind: true, slug: true, ...TEAM_NAMED },
  })
  // A sub-team's with its parent's (rule 76).
  return pages.map(({ parent, ...page }) => ({ ...page, name: teamName({ ...page, parent }) }))
}

export type NewLink = {
  label: string
  /** The address of the project or team whose page it leads on to; null: Projects. */
  slug: string | null
  /** Its last day, YYYY-MM-DD. */
  lastDay: string
}

/**
 * Rule 25: an admin makes a direct link, with a secret of its own. A page it may not lead to
 * (`LINK_PAGE`) counts as none. Null, making nothing, for anybody else.
 */
export async function createLink(
  person: Person,
  { label, slug, lastDay }: NewLink,
): Promise<{ id: string } | null> {
  if (!isAdmin(person)) return null
  const group = slug
    ? await prisma.group.findFirst({ where: { slug, ...LINK_PAGE }, select: { id: true } })
    : null
  return prisma.directLink.create({
    data: {
      token: randomBytes(18).toString('base64url'),
      label,
      groupId: group?.id ?? null,
      lastDay: new Date(lastDay),
      createdById: person.id,
    },
    select: { id: true },
  })
}

/**
 * Rule 25: every direct link, newest first, for admins: its secret (the admins copy the link
 * from here), the page it was made to lead to and whether it leads there still (`leads`: not
 * to one that was hidden, made a template or ended since, where `enterBy` leads to Projects
 * and enrolls nobody), whether it still lets people in, and who came in through it and is in
 * the hub. Null for anybody else.
 */
export async function listLinks(person: Person) {
  if (!isAdmin(person)) return null
  const today = hubToday()
  const links = await prisma.directLink.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      token: true,
      label: true,
      lastDay: true,
      endedAt: true,
      createdAt: true,
      group: { select: { id: true, ...place, name: true } },
      people: { orderBy: { acceptedAt: 'asc' }, select: { id: true, name: true } },
    },
  })
  const pages = await prisma.group.findMany({
    where: { id: { in: links.flatMap(({ group }) => (group ? [group.id] : [])) }, ...LINK_PAGE },
    select: { id: true },
  })
  const leading = new Set(pages.map(({ id }) => id))
  return links.map(({ lastDay, endedAt, group, ...link }) => {
    const day = dayOfDate(lastDay)!
    return {
      ...link,
      group: group && { ...group, leads: leading.has(group.id) },
      lastDay: day,
      state: endedAt ? 'ended' : day < today ? 'over' : 'open',
    } as const
  })
}

/**
 * Rule 25: an admin gives a direct link that has not been ended another last day, `lastDay`
 * (YYYY-MM-DD, today or later: the caller's to check), later or sooner, at the same address:
 * one whose last day has passed lets people in again. False, changing nothing, for anybody
 * else and for one that has ended, which stays so.
 */
export async function changeLastDay(
  person: Person,
  linkId: string,
  lastDay: string,
): Promise<boolean> {
  if (!isAdmin(person)) return false
  const { count } = await prisma.directLink.updateMany({
    where: { id: linkId, endedAt: null },
    data: { lastDay: new Date(lastDay) },
  })
  return count > 0
}

/**
 * Rule 25: an admin ends a direct link: it lets nobody in from now, and no sign-in link that
 * carries its invitation does. False, changing nothing, for anybody else and for one that has
 * ended.
 */
export async function endLink(person: Person, linkId: string): Promise<boolean> {
  if (!isAdmin(person)) return false
  const { count } = await prisma.directLink.updateMany({
    where: { id: linkId, endedAt: null },
    data: { endedAt: new Date() },
  })
  return count > 0
}
