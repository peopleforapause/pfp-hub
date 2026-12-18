import { Prisma, type GroupKind } from '@/generated/prisma/client'
import { isProject, isTeam, PROJECTS } from '@/lib/kinds'
import { START_A_GROUP_SLUG } from '@/lib/links'
import { teamName } from '@/lib/teams'
import { personMiles, placeOf, pointOfZip } from '@/lib/zip'
import { TEAM_NAMED } from './groups'
import { noteLeft } from './messages'
import { listReviewerEmails, type Person } from './people'
import { prisma } from './prisma'
import { byName, namesFor } from './profiles'
import {
  canManage,
  IN_HUB,
  inHub,
  isAdmin,
  joinableBy,
  LEAVABLE,
  MANAGED,
  managedBy,
  seesMemberContent,
  shares,
  SHOWN,
  vetted,
  visibleTo,
} from './rules'

// Where a membership begins and ends (for the Discord roles: README, Discord): it begins in
// `decide` (Accept), in `joinOpen` (Join, of what anybody joins), in `admitAdmin` (an admin's
// Join of what others apply to), in `addMember` ("Add a member" in the Manage of a team, an
// admin's, or of a project, whoever manages it: rule 51), in `enterByLink` of data/direct-links.ts (a direct link to a
// project: rule 49) and, for a lead, in `addGroup`, `setLead` and
// `makeLocalGroup` of data/manage.ts (a community's lead, made in Manage or accepted with its
// application: data/requests.ts), in `createSubTeam` of data/teams.ts (its creator's, and with it
// the parent's, which may carry a Discord role, of an admin who was not in it: rule 76) and in
// `moveProject` of data/manage.ts (of the project's members in a sub-team, who are in its parent
// already: a sub-team carries no Discord role); it ends in `undoDecision` (Undo of an acceptance: rejecting someone accepted
// is Undo, then Reject), in `removeMember` (Remove, beside a member in Manage), in `leave`
// (Leave, at the foot of the group's page), and with the group in `removeGroup`; that of a
// project that is made a template no more (since 2026-11-29: `updateSettings` of
// data/manage.ts makes no template of a project that somebody is in, rule 47, where that
// morning it ended every membership). Wherever a team's begins, the database begins its member's
// in the team's projects that follow a template (the trigger `team_followers`; rule 67), and
// `ending` ends those with it. After each the actions bring the person's Discord roles up
// to date (lib/discord.ts). It also ends with the person (data/deletion.ts), whose Discord
// roles are taken away before. A project nobody joins has no
// memberships: whom it enrolls is in it (rule 7); an accepted vacancy makes nobody a member of
// anything and has no channel. With a membership end the person's open tasks, and with a
// team's the roles they hold in it or applied for (rules 53, 73) and what they are in of the team's projects (rule
// 38: `ending`). Whoever is accepted into
// a team from an application is a trial team member (rule 41: `trial`, set in `decide` alone);
// every other way in makes a team member.

/** The database, or a transaction on it. */
type Db = Prisma.TransactionClient

/** The group's lead and the person's own status in it: what rules 3 and 4 are decided on. */
async function standing(person: Person, groupId: string) {
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: {
      ...MANAGED,
      byApplication: true,
      enrolls: true,
      memberships: { where: { userId: person.id }, select: { status: true } },
    },
  })
  if (!group) return null
  const { memberships, ...joining } = group
  return { ...joining, membership: memberships[0]?.status ?? null }
}

/**
 * Rule 38: what ends with a person's membership of a group, for the transaction that ends
 * it: their place on each of their tasks there that is not done (rule 36), a project's manager
 * is one no more (rule 29; a membership that is deleted takes it with it, one that waits again
 * by this), and so are a team's roles theirs no more (rule 53: the role stays, open if nobody
 * else holds it), nor do they wait for one (73), and with a team's membership go their memberships and applications in the
 * team's projects, which only its members are in (32), with their places on tasks there, and
 * those of its sub-teams, each with all that ends with it (76), but `keep`'s, an application to
 * one of them that waits again (`undoDecision`). Returns the groups below it whose member they
 * were: the team's projects, its sub-teams and theirs.
 */
export async function ending(
  tx: Prisma.TransactionClient,
  userId: string,
  groupId: string,
  keep?: string,
): Promise<string[]> {
  const subTeams = await tx.membership.findMany({
    where: { userId, group: { parentId: groupId }, ...(keep && { groupId: { not: keep } }) },
    select: { groupId: true, status: true },
  })
  const left: string[] = []
  for (const subTeam of subTeams) {
    if (subTeam.status === 'member') left.push(subTeam.groupId)
    left.push(...(await ending(tx, userId, subTeam.groupId)))
    await tx.membership.deleteMany({ where: { userId, groupId: subTeam.groupId } })
  }
  const projects = await tx.membership.findMany({
    where: { userId, status: 'member', group: { teamId: groupId } },
    select: { groupId: true },
  })
  const here = { OR: [{ id: groupId }, { teamId: groupId }] } satisfies Prisma.GroupWhereInput
  await Promise.all([
    tx.taskPerson.deleteMany({ where: { userId, task: { done: false, group: here } } }),
    tx.manager.deleteMany({ where: { userId, groupId } }),
    tx.roleHolder.deleteMany({ where: { userId, groupId } }),
    tx.roleApplication.deleteMany({ where: { userId, groupId } }),
    tx.membership.deleteMany({ where: { userId, group: { teamId: groupId } } }),
  ])
  return [...left, ...projects.map((project) => project.groupId)]
}

/**
 * What somebody answered on an apply page, under the question as it stood then (Spec 14): the
 * group's questions may change, and what was asked stays with what was answered.
 */
export type Answer = { question: string; answer: string }

// What `application_answers` holds, as answers: anything else in it counts for nothing.
function answersOf(stored: unknown): Answer[] {
  const all = Array.isArray(stored) ? (stored as Partial<Answer | null>[]) : []
  return all.filter(
    (one): one is Answer => typeof one?.question === 'string' && typeof one.answer === 'string',
  )
}

/** Rule 2: what the person is in or has applied to, newest first. */
export async function listOwnMemberships(person: Person) {
  if (!inHub(person)) return []
  return prisma.membership.findMany({
    where: { userId: person.id },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      status: true,
      applicationText: true,
      applicationAnswers: true,
      createdAt: true,
      decidedAt: true,
      group: { select: { id: true, kind: true, name: true, slug: true } },
    },
  })
}

/**
 * Rule 3: who is a member of a group, by name; null unless the person is one or manages it.
 * A project anybody joins, which everyone joins alone, and a vacancy, whose accepted
 * applicants are no members, show theirs to those who manage them only. A project nobody joins
 * has no list (rule 7).
 */
export async function listMembers(person: Person, groupId: string) {
  const group = await standing(person, groupId)
  if (!group || group.enrolls !== null) return null
  if (!seesMemberContent(person, group, group.membership)) return null
  if (!shares(group) && !canManage(person, group)) return null
  const [members, named, subTeams] = await Promise.all([
    prisma.membership.findMany({
      where: { groupId, status: 'member' },
      select: {
        trial: true,
        manager: { select: { userId: true } },
        user: { select: { id: true, name: true } },
      },
    }),
    namesFor(person),
    prisma.group.findMany({ where: { parentId: groupId }, select: { leadId: true } }),
  ])
  const subLeads = new Set(subTeams.map(({ leadId }) => leadId))
  return members
    .map(({ trial, manager, user }) => ({
      id: user.id,
      name: named(user),
      /** A team's trial team member (rule 41). */
      trial,
      /** A project's manager (rule 29). */
      manager: manager !== null,
      /** Leads one of the team's sub-teams: not removed while they do (rules 19, 76). */
      leadsSubTeam: subLeads.has(user.id),
    }))
    .sort(byName)
}

/**
 * Rule 44: whoever manages a team makes a trial team member a team member. False, changing
 * nothing, for anybody else and for whoever is no trial team member of it.
 */
export async function makeTeamMember(
  person: Person,
  groupId: string,
  userId: string,
): Promise<boolean> {
  const { count } = await prisma.membership.updateMany({
    where: { userId, groupId, status: 'member', trial: true, group: managedBy(person) },
    data: { trial: false },
  })
  return count > 0
}

/**
 * Rule 51: what people are added to: a team (a local group, a local circle, a national team)
 * or a project (since 2026-12-04) that is not hidden, nor a hidden team's project, and takes
 * people: not a project nobody joins (`LEAVABLE`), a template or a project that has ended.
 */
const ADDS_TO = {
  ...LEAVABLE,
  ...SHOWN,
  template: false,
  ended: null,
} satisfies Prisma.GroupWhereInput

/**
 * Rule 51: what the person adds people to, of what `ADDS_TO` holds: an admin, all of it;
 * whoever else manages a project (rule 29), that project (since 2026-12-04; before, admins
 * alone), never a team.
 */
function addingBy(person: Person): Prisma.GroupWhereInput {
  if (isAdmin(person)) return ADDS_TO
  return { AND: [ADDS_TO, managedBy(person), { kind: { in: [...PROJECTS] } }] }
}

/**
 * Rule 51: whom one adds to it: whoever is in the hub and is neither in it nor its lead,
 * and of a team's project (`teamId`) only a member of its team, as nobody else joins one (32).
 */
const addableTo = (groupId: string, teamId: string | null) =>
  ({
    ...IN_HUB,
    AND: [
      { memberships: { none: { groupId, status: 'member' } } },
      ...(teamId
        ? [{ memberships: { some: { groupId: teamId, status: 'member' as const } } }]
        : []),
    ],
    ledGroups: { none: { id: groupId } },
  }) satisfies Prisma.UserWhereInput

/**
 * Rule 51: whether the person adds people to the group (`addingBy`): "Add a member" below its
 * members in Manage, and its page.
 */
export async function addsTo(person: Person, groupId: string): Promise<boolean> {
  if (!inHub(person)) return false
  return (await prisma.group.count({ where: { AND: [{ id: groupId }, addingBy(person)] } })) > 0
}

/** How many people "Add a member" shows for a name: the first by name. */
const ADDABLE_MAX = 20

/**
 * Rule 51: whom the person may add to a team or a project (`addingBy`), of those whose name,
 * as the person reads it (rule 6: `namesFor`), holds `name`, capitals aside: by that name, at
 * most `ADDABLE_MAX`, each with where they live as the person may see it: an admin the town
 * (`place`), whoever else the miles from them, as on a profile (`miles`; since 2026-12-04, when
 * whoever manages a project came to add to it). Null for anything the person adds nobody to.
 */
export async function listAddable(person: Person, groupId: string, name: string) {
  if (!inHub(person)) return null
  const group = await prisma.group.findFirst({
    where: { AND: [{ id: groupId }, addingBy(person)] },
    select: { teamId: true },
  })
  if (!group) return null
  const [names, people] = await Promise.all([
    namesFor(person),
    prisma.user.findMany({
      where: addableTo(groupId, group.teamId),
      select: { id: true, name: true, zip: true, state: true },
    }),
  ])
  const sought = name.toLowerCase()
  const from = person.zip ? pointOfZip(person.zip) : null
  return people
    .map((one) => ({
      id: one.id,
      name: names(one),
      place: isAdmin(person) ? placeOf(one) : null,
      miles: isAdmin(person) ? null : personMiles(from, one.zip),
    }))
    .filter((one) => one.name.toLowerCase().includes(sought))
    .sort(byName)
    .slice(0, ADDABLE_MAX)
}

/**
 * Rule 51: how many people whoever is not an admin adds in 24 hours, as many as DMs they may
 * begin (messaging's limits, M 14: `LIMITS.dmsPerDay`; Simon, 2026-12-04, once whoever manages
 * a project came to add people to it, each of whom is emailed). Admins add without a limit.
 */
export const ADDS_PER_DAY = 50

/**
 * Rule 51: how many people the person let into a team or a project in the last 24 hours, as
 * their memberships say (`decidedById`): those they added and those whose application they
 * accepted, each of whom was emailed; not themselves.
 */
async function letInToday(db: Db, person: Person): Promise<number> {
  return db.membership.count({
    where: {
      decidedById: person.id,
      status: 'member',
      userId: { not: person.id },
      decidedAt: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    },
  })
}

/**
 * Whom somebody added to a team or a project, with the name the email to them greets them by,
 * and what they added them to, as that email names it (lib/hub.ts).
 */
export type Adding = {
  email: string
  name: string
  group: { kind: GroupKind; name: string; slug: string }
}

/**
 * Rule 51: the person adds someone who is in the hub to a team or a project (`addingBy`): a
 * member at once, of a team a team member, as a lead who is named is (rule 41), also where
 * others apply, where an application of theirs, waiting or rejected, is settled as accepted by
 * the person (`admit`). Their Discord role begins (the caller's `syncRolesLogged`), and they
 * are emailed (since 2026-11-29: the caller's `tellOfAdding`). Returns what the email needs;
 * `day`, changing nothing, where the person is no admin and let in `ADDS_PER_DAY` people in
 * the last 24 hours; null, changing nothing, for whoever is outside the hub, in it already or
 * its lead, or outside the team of a team's project (rule 32), and for anything the person
 * adds nobody to.
 */
export async function addMember(
  person: Person,
  groupId: string,
  userId: string,
): Promise<Adding | 'day' | null> {
  if (!inHub(person)) return null
  const group = await prisma.group.findFirst({
    where: { AND: [{ id: groupId }, addingBy(person)] },
    select: {
      kind: true,
      name: true,
      slug: true,
      teamId: true,
      parent: { select: { name: true } },
    },
  })
  if (!group) return null
  const added = await prisma.user.findFirst({
    where: { id: userId, ...addableTo(groupId, group.teamId) },
    select: { email: true, name: true },
  })
  if (!added) return null
  const admitted = await prisma.$transaction(async (tx) => {
    // One person's adds one after the other, so that a script's, sent at once, count too.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`adds ${person.id}`}))`
    if (!isAdmin(person) && (await letInToday(tx, person)) >= ADDS_PER_DAY) return false
    for (const statement of admit(userId, groupId, person.id, tx)) await statement
    return true
  })
  if (!admitted) return 'day'
  const { kind, slug } = group
  return { email: added.email, name: added.name, group: { kind, slug, name: teamName(group) } }
}

/**
 * Rule 29: whoever manages a project makes a member of it one of its managers (`manager`
 * true), who then manages it as its creator does, or takes that back (false), from anybody,
 * themselves too (the vault's project ",get protest project template live on the hub", Spec
 * 20). False, changing nothing, for anybody else, for whoever is no member of it or manages it
 * already, for a team, for a template, which nobody is in (rule 30), and for a project that
 * follows one (rule 67). Whoever was made one is then emailed (the caller's `tellOfPart`).
 */
export async function setManager(
  person: Person,
  groupId: string,
  userId: string,
  manager: boolean,
): Promise<boolean> {
  if (!inHub(person)) return false
  const project = { kind: { in: [...PROJECTS] }, AND: [managedBy(person)] }
  if (!manager) {
    const { count } = await prisma.manager.deleteMany({
      where: { userId, groupId, group: project },
    })
    return count > 0
  }
  const member = await prisma.membership.count({
    // Nor of a project that follows a template, which admins alone manage (rules 29, 67).
    where: {
      userId,
      groupId,
      status: 'member',
      group: { ...project, template: false, followsId: null },
    },
  })
  if (member === 0) return false
  try {
    const { count } = await prisma.manager.createMany({
      data: [{ userId, groupId }],
      skipDuplicates: true,
    })
    return count > 0
  } catch (error) {
    // P2003: the membership has ended in the meantime.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      return false
    }
    throw error
  }
}

/** Rule 4: what whoever reviews an application reads of the applicant. */
export const APPLICANT = {
  id: true,
  name: true,
  zip: true,
  state: true,
  hours: true,
  about: true,
  whyAiRisk: true,
  wantedWork: true,
} satisfies Prisma.UserSelect

/**
 * Rule 4: every membership of a group, oldest first: pending applications, members, the
 * rejected, each with what a lead reviews (Spec 17, 18). Null unless the person manages it.
 */
export async function listApplications(person: Person, groupId: string) {
  const group = await standing(person, groupId)
  if (!group || !canManage(person, group)) return null
  const [applications, named] = await Promise.all([
    prisma.membership.findMany({
      where: { groupId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        status: true,
        applicationText: true,
        applicationAnswers: true,
        createdAt: true,
        decidedAt: true,
        decidedBy: { select: { id: true, name: true } },
        user: { select: APPLICANT },
      },
    }),
    namesFor(person),
  ])
  return applications.map(({ applicationAnswers, decidedBy, user, ...application }) => ({
    ...application,
    decidedBy: decidedBy && { id: decidedBy.id, name: named(decidedBy) },
    user: { ...user, name: named(user) },
    answers: answersOf(applicationAnswers),
  }))
}

/**
 * Rules 5 and 73: every application that waits, in the whole hub, oldest first, each with the
 * group whose Manage decides it, and one for a team's role with the role's name (`role`): the
 * admins' one list of them (Spec 18). Null for anybody else.
 */
export async function listWaiting(person: Person) {
  if (!isAdmin(person)) return null
  const user = { select: { id: true, name: true, state: true } }
  const group = { select: { id: true, kind: true, slug: true, ...TEAM_NAMED } }
  const [toGroups, forRoles] = await Promise.all([
    prisma.membership.findMany({
      where: { status: 'pending' },
      select: { id: true, createdAt: true, user, group },
    }),
    prisma.roleApplication.findMany({
      select: {
        id: true,
        createdAt: true,
        membership: { select: { user, group } },
        role: { select: { name: true } },
      },
    }),
  ])
  // A sub-team's with its parent's (rule 76).
  const named = ({ parent, ...one }: (typeof toGroups)[number]['group']) => ({
    ...one,
    name: teamName({ name: one.name, parent }),
  })
  return [
    ...toGroups.map((application) => ({
      ...application,
      group: named(application.group),
      role: null,
    })),
    ...forRoles.map(({ id, createdAt, membership, role }) => ({
      ...{ id, createdAt, user: membership.user, group: named(membership.group) },
      role: role.name,
    })),
  ].sort((one, other) => Number(one.createdAt) - Number(other.createdAt))
}

/**
 * Rules 5 and 13: the applications to lead a local group that wait, oldest first, each with
 * what the applicant wrote and their address: the admins decide them in their one list (the
 * project ",create hub v2", Spec 15, 19). They are the applications to the vacancy at
 * `START_A_GROUP_SLUG`. Null for anybody else.
 */
export async function listLeadApplications(person: Person) {
  if (!isAdmin(person)) return null
  const applications = await prisma.membership.findMany({
    where: { status: 'pending', group: { kind: 'vacancy', slug: START_A_GROUP_SLUG } },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      applicationText: true,
      applicationAnswers: true,
      createdAt: true,
      user: { select: { id: true, name: true, email: true, state: true } },
    },
  })
  return applications.map(({ applicationAnswers, ...application }) => ({
    ...application,
    answers: answersOf(applicationAnswers),
  }))
}

/**
 * Rule 7: joins what anybody joins, at once: a project that is not joined by application,
 * until it has ended, and a local group or circle; a team's project only from
 * within the team (rule 32); a sub-team of a team the person is in, and of a local group whoever
 * joins it, who is in the group with that (rule 76). Returns the group. Anything else is joined
 * by an application that its lead accepts, or not at all (a project nobody joins, a template):
 * for anything else this returns null and changes nothing, as it does for a hidden one (rule 14).
 */
export async function joinOpen(
  person: Person,
  slug: string,
): Promise<{ kind: GroupKind; slug: string } | null> {
  const inParent = { memberships: { some: { userId: person.id, status: 'member' } } } as const
  return prisma.$transaction(async (tx) => {
    // Rule 76: the membership of the parent that lets them into a sub-team stays until this
    // one is written: whatever ends it waits, and then ends this one with it (`ending`).
    await tx.$queryRaw`SELECT 1 FROM memberships m JOIN groups g ON g.parent_id = m.group_id
      WHERE g.slug = ${slug} AND m.user_id = ${person.id} FOR SHARE OF m`
    const group = await tx.group.findFirst({
      where: {
        slug,
        ...LEAVABLE,
        OR: [{ byApplication: false }, { kind: 'sub_team', parent: inParent }],
        ended: null,
        hidden: false,
        AND: [visibleTo(person), joinableBy(person)],
      },
      select: { id: true, kind: true, slug: true },
    })
    if (!group) return null
    // A trial team member who is a member already stays one (rule 41).
    await tx.membership.upsert({
      where: { userId_groupId: { userId: person.id, groupId: group.id } },
      create: { userId: person.id, groupId: group.id, status: 'member' },
      update: { status: 'member' },
    })
    return { kind: group.kind, slug: group.slug }
  })
}

/**
 * A membership that begins without an application: a lead's when they are named, an admin's
 * who joins what others apply to, whoever an admin adds to a team. Whatever the person was in the group before, they are a
 * member now; one who is a member already stays as they were, but a team's trial team member
 * is a team member with that (rule 41). Whoever is outside the hub is invited with that (rule
 * 24). For a transaction of the caller's: its statements, to run in their order (`db`: the
 * transaction they are part of, where it is one that is written step by step).
 */
export function admit(userId: string, groupId: string, deciderId: string, db: Db = prisma) {
  const admitted = { status: 'member', decidedAt: new Date(), decidedById: deciderId } as const
  return [
    db.membership.updateMany({
      where: { userId, groupId, status: { not: 'member' } },
      data: admitted,
    }),
    db.membership.updateMany({
      where: { userId, groupId, trial: true },
      data: { trial: false },
    }),
    db.membership.createMany({
      data: [{ userId, groupId, ...admitted }],
      skipDuplicates: true,
    }),
    ...invite(userId, undefined, db),
  ]
}

/**
 * Rule 24: whoever is accepted into a project or a team, or named its lead, while they are
 * outside the hub is invited: one click lets them in. An application of theirs to the hub,
 * waiting or rejected, is settled with that. Nothing changes for whoever is in the hub. For a
 * transaction of the caller's; `acceptedAs` names the application whose acceptance invites,
 * so that one decided otherwise at the same moment invites nobody.
 */
function invite(userId: string, acceptedAs?: string, db: Db = prisma) {
  const outside = {
    id: userId,
    standing: { in: ['signed_up', 'applied'] },
    ...(acceptedAs && { memberships: { some: { id: acceptedAs, status: 'member' } } }),
  } satisfies Prisma.UserWhereInput
  return [
    db.request.deleteMany({ where: { kind: 'hub', user: outside } }),
    db.user.updateMany({ where: outside, data: { standing: 'invited' } }),
  ]
}

/**
 * Rule 17: an admin joins what is joined by application (a project, a national team) at once,
 * without one, whatever they were in it before. Returns the group; null, changing nothing,
 * for anybody else and for anything else, a template among it, which nobody is in (rule 30).
 * Their Discord role begins (the caller's `syncRolesLogged`).
 */
export async function admitAdmin(
  person: Person,
  slug: string,
): Promise<{ kind: GroupKind; slug: string } | null> {
  if (!isAdmin(person)) return null
  const group = await prisma.group.findFirst({
    where: { slug, ...LEAVABLE, byApplication: true, template: false },
    select: { id: true, kind: true, slug: true },
  })
  if (!group) return null
  await prisma.$transaction(admit(person.id, group.id, person.id))
  return { kind: group.kind, slug: group.slug }
}

/** Who reviews applications to a group, and the group as its emails name it. */
const reviewer = { select: { email: true, standing: true } } as const
const reviewed = {
  id: true,
  kind: true,
  name: true,
  slug: true,
  lead: reviewer,
  creator: reviewer,
  team: { select: { lead: reviewer } },
  parent: { select: { name: true } },
} as const

/** Rule 29: one who reviews, if a human let them in: not a creator taken out of the hub since. */
const ifVetted = (one: { email: string; standing: Person['standing'] } | null | undefined) =>
  one && vetted(one) ? one : null

export type Application = {
  group: { id: string; kind: GroupKind; name: string; slug: string }
  /**
   * Whom to tell that it came in (rule 29): the group's lead; of a project without one its
   * creator, else its team's lead; where there is none of them whom a human let in, whoever
   * reviews for the core team (`listReviewerEmails`: the application to lead a local group).
   */
  reviewers: string[]
}

/**
 * Rule 12: the person applies to what is joined by application (a project, a national team, a
 * vacancy), with the one text or with their answers to its questions (the caller has read
 * them: lib/applications.ts). One who was rejected applies again, in the same row. Null,
 * changing nothing, for what anybody joins (a local group among it), a project nobody joins, a
 * group the person leads, is in or waits on, a hidden one, a template, a project that has
 * ended, a team's project for whoever is not in the team (rule 32), or one that does not exist.
 */
export async function applyTo(
  person: Person,
  groupId: string,
  text: string | null,
  answers: Answer[] = [],
): Promise<Application | null> {
  if (!inHub(person)) return null
  const group = await prisma.group.findFirst({
    where: {
      id: groupId,
      byApplication: true,
      enrolls: null,
      ended: null,
      // Not hidden, nor of a hidden team (rule 14), whoever the person is; and not their own group.
      ...SHOWN,
      OR: [{ leadId: null }, { leadId: { not: person.id } }],
      AND: [joinableBy(person)],
    },
    select: reviewed,
  })
  if (!group) return null
  const application = {
    status: 'pending',
    applicationText: text,
    applicationAnswers: answers,
  } as const
  // ON CONFLICT DO NOTHING: whoever has a row already applies again only if it was rejected.
  const { count } = await prisma.membership.createMany({
    data: [{ userId: person.id, groupId, ...application }],
    skipDuplicates: true,
  })
  if (count === 0) {
    const again = await prisma.membership.updateMany({
      where: { userId: person.id, groupId, status: 'rejected' },
      data: { ...application, decidedAt: null, decidedById: null, createdAt: new Date() },
    })
    if (again.count === 0) return null
  }
  const { lead, creator, team, parent: _parent, ...named } = group
  const manager =
    ifVetted(lead) ?? (isProject(group.kind) ? (ifVetted(creator) ?? ifVetted(team?.lead)) : null)
  const reviewers = manager ? [manager.email] : await listReviewerEmails()
  // A sub-team's with its parent's (rule 76).
  return { group: { ...named, name: teamName(group) }, reviewers }
}

export type Decision = {
  status: 'member' | 'rejected'
  group: { kind: GroupKind; name: string; slug: string }
  applicant: { id: string; email: string }
  /** Who decided: a vacancy's reply goes out in their name. */
  decider: { email: string; name: string }
}

/**
 * Rule 13: the lead of the group or an admin accepts (`member`) or rejects an application that
 * waits. Returns what its email needs; null, changing nothing, for anybody else and for one
 * that waits no more. Whoever is accepted into a team is a trial team member (rule 41).
 * Whoever is accepted into a project or a team from outside the hub, with an application from
 * before the switch, is invited (rule 24).
 */
export async function decide(
  person: Person,
  membershipId: string,
  status: 'member' | 'rejected',
): Promise<Decision | null> {
  const where = { id: membershipId, status: 'pending', group: managedBy(person) } as const
  const application = await prisma.membership.findFirst({
    where,
    select: {
      group: { select: { kind: true, name: true, slug: true, parent: { select: { name: true } } } },
      user: { select: { id: true, email: true } },
    },
  })
  if (!application) return null
  // Only the row that still waits: of two who decide at once, the first one's stands.
  const invites = status === 'member' && application.group.kind !== 'vacancy'
  const trial = status === 'member' && isTeam(application.group.kind)
  const [{ count }] = await prisma.$transaction([
    prisma.membership.updateMany({
      where,
      data: { status, trial, decidedAt: new Date(), decidedById: person.id },
    }),
    ...(invites ? invite(application.user.id, membershipId) : []),
  ])
  if (count === 0) return null
  // Accepted into a project or a team, the person is a member from here on, and their
  // Discord role begins (the caller's `syncRolesLogged`).
  const { kind, slug } = application.group
  return {
    status,
    // A sub-team's with its parent's (rule 76).
    group: { kind, slug, name: teamName(application.group) },
    applicant: application.user,
    decider: { email: person.email, name: person.name },
  }
}

/**
 * Rule 13: undoes the decision on an application: it waits again, and an accepted person is
 * a member no more, and their Discord role ends (the caller's `syncRolesLogged`). Nothing is
 * emailed. Returns the group and whose application it is; null, changing nothing, for anybody but its lead and admins, for an application that
 * waits, for the lead's own membership and that of a lead of one of a team's sub-teams (rule
 * 76), and in what is joined with one click, where nothing waits (since 2026-11-30, when the
 * quests that took applications stopped: Manage shows what they had, without Undo). Of a
 * sub-team it undoes what the acceptance did in its parent too (`sub_team_parents`): a
 * membership it made goes, an application it settled waits again, and one the person had
 * before stays.
 */
export async function undoDecision(
  person: Person,
  membershipId: string,
): Promise<{ kind: GroupKind; slug: string; userId: string } | null> {
  const membership = await prisma.membership.findFirst({
    where: {
      id: membershipId,
      status: { in: ['member', 'rejected'] },
      group: { ...managedBy(person), byApplication: true },
    },
    select: {
      userId: true,
      groupId: true,
      memberSince: true,
      group: {
        select: {
          kind: true,
          slug: true,
          leadId: true,
          parentId: true,
          subTeams: { select: { leadId: true } },
        },
      },
    },
  })
  if (!membership) return null
  const { userId, groupId, memberSince, group } = membership
  if (userId === group.leadId || group.subTeams.some(({ leadId }) => leadId === userId)) return null
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.membership.updateMany({
      where: {
        id: membershipId,
        status: 'member',
        group: { AND: [managedBy(person), { subTeams: { none: { leadId: userId } } }] },
      },
      data: { status: 'pending', trial: false, decidedAt: null, decidedById: null },
    })
    // A member no more: what ends with a membership ends (rule 38).
    if (count > 0) await ending(tx, userId, groupId)
    // Rule 76: what the acceptance into a sub-team did in its parent, which the trigger wrote in
    // the same transaction, whose `now()` is its `member_since` as it is the acceptance's.
    const parent =
      count > 0 && group.parentId && memberSince
        ? await tx.membership.findFirst({
            where: { userId, groupId: group.parentId, status: 'member', memberSince },
            select: { id: true, groupId: true, createdAt: true },
          })
        : null
    if (parent) {
      await ending(tx, userId, parent.groupId, groupId)
      // Made then: it goes. An application settled then: it waits again.
      if (parent.createdAt.getTime() === memberSince?.getTime()) {
        await tx.membership.delete({ where: { id: parent.id } })
      } else {
        await tx.membership.update({
          where: { id: parent.id },
          data: { status: 'pending', trial: false, decidedAt: null, decidedById: null },
        })
      }
    }
    await tx.membership.updateMany({
      where: { id: membershipId, status: 'rejected', group: managedBy(person) },
      data: { status: 'pending', decidedAt: null, decidedById: null },
    })
    // Rule 24: an invitation that stood on this acceptance alone is taken back. Another
    // acceptance is a membership of what others apply to: not a local group's, which nobody
    // has applied to since 2026-11-28 (no invited person was in one on production then).
    await tx.user.updateMany({
      where: {
        id: membership.userId,
        standing: 'invited',
        ledGroups: { none: {} },
        memberships: {
          none: { status: 'member', group: { byApplication: true, kind: { not: 'vacancy' } } },
        },
      },
      data: { standing: 'signed_up' },
    })
  })
  const { kind, slug } = membership.group
  return { kind, slug, userId: membership.userId }
}

/**
 * Rule 19: the lead of a group and admins remove a member of a project or a team. The
 * membership is gone, as if there had been none: they
 * may apply (or join) again, and their Discord role ends (the caller's `syncRolesLogged`).
 * Nobody is emailed. Returns true; false, changing nothing, for anybody but its lead and
 * admins, for one who is no member, and for the lead's own membership.
 */
export async function removeMember(
  person: Person,
  groupId: string,
  userId: string,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.membership.deleteMany({
      where: {
        userId,
        groupId,
        status: 'member',
        group: { AND: [managedBy(person), leftBy(userId)] },
      },
    })
    if (count > 0) await ending(tx, userId, groupId)
    return count > 0
  })
}

/**
 * Rules 19, 21 and 76: the groups whose members leave, or are removed, but for their lead, and
 * for the lead of one of their sub-teams, which ends with it.
 */
function leftBy(userId: string): Prisma.GroupWhereInput {
  return {
    ...LEAVABLE,
    OR: [{ leadId: null }, { leadId: { not: userId } }],
    subTeams: { none: { leadId: userId } },
  }
}

/**
 * Rule 21: the person withdraws their application that waits (`pending`), to a project, a
 * team or a vacancy, or leaves a project or a team they are a member of (`member`), unless
 * they lead it. Their membership is gone, as if there had been none, with what they wrote:
 * they may apply, or join, again, a member's open tasks are open again (rule 38), and their
 * Discord role ends (the caller's `syncRolesLogged`). Nobody is emailed: that a member left is
 * a line in the group's channel, and in those of the team's projects they were in, for each
 * one's lead (messaging's `noteLeft`). Returns the group; null, changing nothing, for anything
 * else: also for an application decided in the meantime, and for a lead named in the meantime.
 */
export async function leave(
  person: Person,
  slug: string,
  status: 'pending' | 'member',
): Promise<{ kind: GroupKind; slug: string } | null> {
  if (!inHub(person)) return null
  const group = await prisma.group.findUnique({
    where: { slug },
    select: { id: true, kind: true, slug: true },
  })
  if (!group) return null
  // What a member left: the group, and of a team the projects of it they were in (rule 38).
  let gone: string[] = []
  const left = await prisma.$transaction(async (tx) => {
    const { count } = await tx.membership.deleteMany({
      where: {
        userId: person.id,
        groupId: group.id,
        status,
        ...(status === 'member' && { group: leftBy(person.id) }),
      },
    })
    if (count === 0) return null
    // A member's open tasks are open again (rule 38), and of a team they leave its projects,
    // its sub-teams and theirs (76).
    if (status === 'member') gone = [group.id, ...(await ending(tx, person.id, group.id))]
    return { kind: group.kind, slug: group.slug }
  })
  // The hub's line that they left, in each channel, for its lead (messaging's `noteLeft`).
  for (const groupId of gone) await noteLeft(person, groupId)
  return left
}
