import { Prisma, type GroupKind } from '@/generated/prisma/client'
import { TEAMS } from '@/lib/kinds'
import { teamName } from '@/lib/teams'
import { HOLDS, isOpenRole } from './groups'
import { isCode } from './manage'
import { APPLICANT } from './memberships'
import { noteRole } from './messages'
import { listReviewerEmails, type Person } from './people'
import { prisma } from './prisma'
import { namesFor } from './profiles'
import { canManage, inHub, MANAGED, managedBy, vetted, visibleTo } from './rules'

// What a team's members do with its roles (rule 73; since 2026-12-14; the vault's item "let team
// members claim or apply for open roles on the hub"): they claim an open one or apply for it, as
// whoever manages the team set it, withdraw that application, and give back a role they hold; and
// the applications, which whoever manages the team reads and decides. What a role is, and who
// holds it, its team's Manage changes (data/manage.ts); its page is data/teams.ts (`getRole`).

/** A role of a team the person is a member of, whose page they read (rule 53). */
const ofOwnTeam = (person: Person, roleId: string) =>
  ({
    id: roleId,
    group: {
      kind: { in: [...TEAMS] },
      memberships: { some: { userId: person.id, status: 'member' } },
      AND: [visibleTo(person)],
    },
  }) satisfies Prisma.RoleWhereInput

/** Null where the role, or a membership, has gone in the meantime (P2003). */
const goneToNull = (error: unknown): null => {
  if (isCode(error, 'P2003')) return null
  throw error
}

/** The team a role is of, as its page's address names it. */
type RoleTeam = { slug: string }

/**
 * Rule 73: a member of a team claims an open role of it, one that is not by application, or any
 * where they manage the team: they hold it, beside whoever holds it already, and an application of
 * theirs for it is done with. The hub's line in the team's channel says so (`noteRole`). Returns
 * the team; null, changing nothing, for anybody else, for a role that is theirs already, and for
 * one that is not open, or no longer.
 */
export async function claimRole(person: Person, roleId: string): Promise<RoleTeam | null> {
  if (!inHub(person)) return null
  const claimed = await prisma
    .$transaction(async (tx) => {
      // One claim of a role at a time: two at once of a role for one person give it one.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`role holders ${roleId}`}))`
      const role = await tx.role.findFirst({
        where: { ...ofOwnTeam(person, roleId), holders: { none: { userId: person.id } } },
        select: {
          name: true,
          groupId: true,
          several: true,
          byApplication: true,
          holders: { where: HOLDS, select: { userId: true } },
          group: { select: { ...MANAGED, slug: true } },
        },
      })
      if (!role || !isOpenRole(role)) return null
      if (role.byApplication && !canManage(person, role.group)) return null
      const own = { roleId, userId: person.id }
      await tx.roleHolder.create({ data: { ...own, groupId: role.groupId } })
      await tx.roleApplication.deleteMany({ where: own })
      return role
    })
    .catch(goneToNull)
  if (!claimed) return null
  await noteRole(person, claimed.groupId, 'role_claimed', claimed.name)
  return { slug: claimed.group.slug }
}

/**
 * Rule 73: whoever holds a role gives it back: it is open, where nobody else holds it, for the
 * team's members to take. The hub's line in the team's channel says so (`noteRole`). Returns the
 * team; null, changing nothing, for anybody who does not hold it.
 */
export async function giveRoleBack(person: Person, roleId: string): Promise<RoleTeam | null> {
  if (!inHub(person)) return null
  const role = await prisma.role.findFirst({
    where: ofOwnTeam(person, roleId),
    select: { name: true, groupId: true, group: { select: { slug: true } } },
  })
  if (!role) return null
  const { count } = await prisma.roleHolder.deleteMany({ where: { roleId, userId: person.id } })
  if (count === 0) return null
  await noteRole(person, role.groupId, 'role_given_back', role.name)
  return role.group
}

/** An application for a role that came in, as the email to whoever reviews it needs it. */
export type RoleApplied = {
  role: string
  group: { kind: GroupKind; name: string; slug: string }
  /** The team's lead; without one whom a human let in, whoever reviews for the core team (rule 29). */
  reviewers: string[]
}

/**
 * Rule 73: a member of a team applies for an open role of it that is by application, with a text
 * or an empty one: it waits for whoever manages the team. Null, changing nothing, for anybody else (whoever manages
 * the team claims it), for a role that is theirs or that they wait for, for one that members
 * claim, and for one that is not open.
 */
export async function applyForRole(
  person: Person,
  roleId: string,
  text: string,
): Promise<RoleApplied | null> {
  if (!inHub(person)) return null
  const role = await prisma.role.findFirst({
    where: {
      ...ofOwnTeam(person, roleId),
      byApplication: true,
      holders: { none: { userId: person.id } },
    },
    select: {
      name: true,
      groupId: true,
      several: true,
      holders: { where: HOLDS, select: { userId: true } },
      group: {
        select: {
          ...MANAGED,
          name: true,
          slug: true,
          lead: { select: { email: true, standing: true } },
          parent: { select: { leadId: true, name: true } },
        },
      },
    },
  })
  if (!role || !isOpenRole(role) || canManage(person, role.group)) return null
  // ON CONFLICT DO NOTHING: the same form sent twice is one application.
  const sent = await prisma.roleApplication
    .createMany({
      data: [{ roleId, userId: person.id, groupId: role.groupId, text }],
      skipDuplicates: true,
    })
    .catch(goneToNull)
  if (!sent || sent.count === 0) return null
  const { kind, slug, lead } = role.group
  return {
    role: role.name,
    // A sub-team's with its parent's (rule 76).
    group: { kind, name: teamName(role.group), slug },
    reviewers: lead && vetted(lead) ? [lead.email] : await listReviewerEmails(),
  }
}

/**
 * Rule 73: the person withdraws their application for a role, with what they wrote. Returns the
 * role's team; null, changing nothing, where none of theirs waits: also for one decided in the
 * meantime.
 */
export async function withdrawFromRole(person: Person, roleId: string): Promise<RoleTeam | null> {
  if (!inHub(person)) return null
  const role = await prisma.role.findFirst({
    where: ofOwnTeam(person, roleId),
    select: { group: { select: { slug: true } } },
  })
  if (!role) return null
  const { count } = await prisma.roleApplication.deleteMany({
    where: { roleId, userId: person.id },
  })
  return count > 0 ? role.group : null
}

/**
 * Rules 4 and 73: the applications for a team's roles, which all wait, oldest first, each with
 * the role, what the applicant wrote and what whoever reviews an application reads of them. Null
 * unless the person manages the team.
 */
export async function listRoleApplications(person: Person, groupId: string) {
  const group = await prisma.group.findUnique({ where: { id: groupId }, select: MANAGED })
  if (!group || !canManage(person, group)) return null
  const [applications, named] = await Promise.all([
    prisma.roleApplication.findMany({
      where: { groupId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        text: true,
        createdAt: true,
        role: { select: { id: true, name: true } },
        membership: { select: { user: { select: APPLICANT } } },
      },
    }),
    namesFor(person),
  ])
  return applications.map(({ membership: { user }, ...application }) => ({
    ...application,
    user: { ...user, name: named(user) },
  }))
}

/** What was decided on an application for a role, as the email to whoever applied needs it. */
export type RoleDecision = {
  accepted: boolean
  role: { id: string; name: string }
  group: { kind: GroupKind; name: string; slug: string }
  applicant: { email: string; name: string }
}

/**
 * Rule 73: whoever manages a team accepts an application for a role of it, whose applicant then
 * holds it, beside whoever does already, or rejects it: either way it waits no more, and nothing
 * of it is kept. Returns what its email needs; null, changing nothing, for anybody else, and for one that
 * waits no more: of two who decide at once, the first one's stands.
 */
export async function decideOnRole(
  person: Person,
  applicationId: string,
  accept: boolean,
): Promise<RoleDecision | null> {
  const where = {
    id: applicationId,
    role: { group: managedBy(person) },
  } satisfies Prisma.RoleApplicationWhereInput
  const application = await prisma.roleApplication.findFirst({
    where,
    select: {
      roleId: true,
      userId: true,
      groupId: true,
      role: {
        select: {
          id: true,
          name: true,
          group: {
            select: { kind: true, name: true, slug: true, parent: { select: { name: true } } },
          },
        },
      },
      membership: { select: { user: { select: { email: true, name: true } } } },
    },
  })
  if (!application) return null
  const { role, membership, ...held } = application
  const decided = await prisma
    .$transaction(async (tx) => {
      const { count } = await tx.roleApplication.deleteMany({ where })
      if (count > 0 && accept) {
        await tx.roleHolder.createMany({ data: [held], skipDuplicates: true })
      }
      return count > 0
    })
    .catch(goneToNull)
  if (!decided) return null
  const { group, ...named } = role
  const { parent: _parent, ...place } = group
  return {
    accepted: accept,
    role: named,
    group: { ...place, name: teamName(group) },
    applicant: membership.user,
  }
}
