import type { GroupKind, Prisma } from '@/generated/prisma/client'
import { PROJECTS } from '@/lib/kinds'
import { localGroupName } from '@/lib/teams'
import { makeLocalGroup, startGroupProjects } from './manage'
import type { Person } from './people'
import { prisma } from './prisma'
import { IN_HUB, inHub, isAdmin } from './rules'

// What waits for the core team of a project or a team (the project ",create hub v2", Spec
// 14.3, 15, 19; rules 47 and 48 of data/rules.ts): a creator's request to list their project
// for everyone, and a local community's application to become a local group. Each is a row of
// `requests` (kinds `listing` and `local_group`), sent from the project's or the community's
// page (data/projects.ts, data/teams.ts) and decided here, by an admin, in the admins' one
// list. An application to the hub and a request to become a member are a person's own:
// data/hub.ts.

/** A project's or a team's requests. */
const OF_GROUPS = ['listing', 'local_group'] as const
type GroupRequestKind = (typeof OF_GROUPS)[number]

/** Rule 48: a community's lead as its request names them stands while they are in it, and in the hub. */
const stands = (leadId: string) =>
  ({
    some: { userId: leadId, status: 'member', user: IN_HUB },
  }) satisfies Prisma.MembershipListRelationFilter

/**
 * Rule 5: how many applications and requests wait in the whole hub, of every kind: the number
 * on the admins' "Applications". Null for anybody else.
 */
export async function countAllWaiting(person: Person): Promise<number | null> {
  if (!isAdmin(person)) return null
  const [applications, forRoles, requests] = await Promise.all([
    prisma.membership.count({ where: { status: 'pending' } }),
    prisma.roleApplication.count(),
    prisma.request.count({ where: { status: 'pending' } }),
  ])
  return applications + forRoles + requests
}

/**
 * Rules 47 and 48: the requests to list a project and to become a local group that wait, for
 * admins, oldest first, each with what it is about, who sent it, and for a community the lead
 * it names, what it has done, and whether that lead still stands (`leadStands`: in the
 * community and in the hub). What is decided leaves their list (Spec 19). Null for anybody
 * else.
 */
export async function listGroupRequests(person: Person) {
  if (!isAdmin(person)) return null
  const rows = await prisma.request.findMany({
    where: { kind: { in: [...OF_GROUPS] }, status: 'pending' },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      kind: true,
      text: true,
      createdAt: true,
      sender: { select: { id: true, name: true } },
      lead: {
        select: {
          id: true,
          name: true,
          standing: true,
          memberships: { where: { status: 'member' }, select: { groupId: true } },
        },
      },
      group: {
        select: {
          id: true,
          kind: true,
          name: true,
          slug: true,
          description: true,
          place: true,
          _count: { select: { memberships: { where: { status: 'member' } } } },
        },
      },
    },
  })
  // A group's request goes with the group: `group` is always there.
  return rows.flatMap(({ group, kind, lead, ...request }) => {
    if (!group) return []
    const { _count, ...rest } = group
    const inside = lead?.memberships.some(({ groupId }) => groupId === group.id) ?? false
    return [
      {
        ...request,
        kind: kind as GroupRequestKind,
        group: { ...rest, size: _count.memberships },
        lead: lead && { id: lead.id, name: lead.name },
        leadStands: lead !== null && inside && inHub(lead),
      },
    ]
  })
}

export type GroupDecision = {
  kind: GroupRequestKind
  status: 'accepted' | 'rejected'
  group: { id: string; kind: GroupKind; name: string; slug: string }
  /** Who sent it and hears what was decided; null if they are gone. */
  sender: { id: string; email: string } | null
  /** `local_group`, accepted: who leads it now, and hears of it too. */
  lead: { id: string; name: string; email: string } | null
}

/**
 * Rules 47 and 48: an admin accepts or declines a request that waits. A request to list a
 * project, accepted, lists it for everyone, joined by application or with one click as its
 * creator asked (rule 63; since 2026-12-10, before which a collab was joined by application and
 * a quest with one click), and the action then has the bot make its Discord role
 * and channel (Spec 17); a community's application, accepted, makes it a local group with the
 * lead it names (`makeLocalGroup`), who has to be in the community and in the hub still, and
 * then gets the projects of a new local group (`startGroupProjects`, rule 67).
 * Declined, nothing changes, and it may be sent again. Returns what its email needs; null,
 * changing nothing, for anybody else, for a request that waits no more, and for a community
 * whose lead does not stand.
 */
export async function decideGroupRequest(
  person: Person,
  requestId: string,
  status: 'accepted' | 'rejected',
): Promise<GroupDecision | null> {
  if (!isAdmin(person)) return null
  const decided = await prisma.$transaction(async (tx): Promise<GroupDecision | null> => {
    const waiting = {
      id: requestId,
      kind: { in: [...OF_GROUPS] },
      status: 'pending',
    } satisfies Prisma.RequestWhereInput
    const request = await tx.request.findFirst({
      where: waiting,
      select: {
        kind: true,
        groupId: true,
        leadId: true,
        byApplication: true,
        sender: { select: { id: true, email: true } },
        lead: { select: { id: true, name: true, email: true } },
        group: { select: { id: true, kind: true, name: true, slug: true } },
      },
    })
    if (!request?.group) return null
    const { group, leadId } = request
    const kind = request.kind as GroupRequestKind
    if (status === 'accepted' && kind === 'local_group') {
      const led = leadId
        ? await tx.group.count({
            where: { id: group.id, kind: 'local_community', memberships: stands(leadId) },
          })
        : 0
      if (led === 0) return null
    }
    // Only the row that still waits: of two who decide at once, the first one's stands.
    const { count } = await tx.request.updateMany({
      where: waiting,
      data: { status, decidedAt: new Date(), decidedById: person.id },
    })
    if (count === 0) return null
    if (status === 'accepted' && kind === 'listing') {
      // Listed, it is joined as its creator asked, until whoever manages it picks the other way
      // in its Manage (rule 63).
      await tx.group.updateMany({
        where: { id: group.id, kind: { in: [...PROJECTS] }, teamId: null, enrolls: null },
        data: { listed: true, byApplication: request.byApplication },
      })
    }
    if (status === 'accepted' && kind === 'local_group' && leadId) {
      for (const statement of makeLocalGroup(group, leadId, person.id, tx)) await statement
    }
    const made = status === 'accepted' && kind === 'local_group'
    return {
      kind,
      status,
      group: made ? { ...group, kind: 'local_group', name: localGroupName(group.name) } : group,
      sender: request.sender,
      lead: made ? request.lead : null,
    }
  })
  // Rule 67: the community that became a local group gets the group's own starter projects.
  if (decided?.kind === 'local_group' && decided.status === 'accepted') {
    await startGroupProjects(decided.group.id)
  }
  return decided
}
