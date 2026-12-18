import type { GroupKind, MembershipStatus, Prisma } from '@/generated/prisma/client'
import type { Person } from './people'
import { prisma } from './prisma'
import { canManage, MANAGED, seesMemberContent, statusIn, visibleTo } from './rules'

/**
 * A team's name where it stands on its own (rule 76; `teamName` of lib/teams.ts): a sub-team's
 * with its parent's.
 */
export const TEAM_NAMED = {
  name: true,
  parent: { select: { name: true } },
} satisfies Prisma.GroupSelect

// Rule 1: what anyone signed in may read of a group.
const publicFields = {
  id: true,
  kind: true,
  name: true,
  slug: true,
  description: true,
  expectations: true,
  /** What its apply page asks (lib/applications.ts). */
  questions: true,
  commitment: true,
  place: true,
  zip: true,
  /** How one gets in (lib/kinds.ts): by application or with one click, or nobody joins it. */
  byApplication: true,
  enrolls: true,
  /** A project: among the national projects; its team's; how it ended, if it has. */
  listed: true,
  teamId: true,
  ended: true,
  /** Only those who manage a hidden group see it at all (rule 14). */
  hidden: true,
  /** By id: its own page names them, as its reader reads them (rule 6). */
  lead: { select: { id: true } },
} satisfies Prisma.GroupSelect

// Rule 3: what a group keeps for its members.
const memberFields = {
  instructions: true,
  resources: true,
  discordChannelId: true,
} satisfies Prisma.GroupSelect

const sizeAndOwnStatus = (person: Person) =>
  ({
    _count: { select: { memberships: { where: { status: 'member' } } } },
    memberships: { where: { userId: person.id }, select: { status: true } },
  }) satisfies Prisma.GroupSelect

export type GroupSummary = Prisma.GroupGetPayload<{ select: typeof publicFields }> & {
  memberCount: number
  /** The person's own status in it. */
  membership: MembershipStatus | null
}

/** A project's tasks in the order of its page; a task's number is its place in it, from 1. */
export const taskOrder = [
  { position: 'asc' },
  { id: 'asc' },
] satisfies Prisma.TaskOrderByWithRelationInput[]

/** A task's steps in the order of its page. */
export const taskStepOrder = [
  { position: 'asc' },
  { id: 'asc' },
] satisfies Prisma.TaskStepOrderByWithRelationInput[]

/** A task's people in the order they got it (rule 36), wherever they are listed. */
export const taskPeopleOrder = [
  { createdAt: 'asc' },
  { userId: 'asc' },
] satisfies Prisma.TaskPersonOrderByWithRelationInput[]

/** A team's roles by name, wherever they are listed (rule 53): nothing reorders them. */
export const roleOrder = [
  { name: 'asc' },
  { id: 'asc' },
] satisfies Prisma.RoleOrderByWithRelationInput[]

/**
 * Rule 53: who holds a role is a member of its team. `ending` (data/memberships.ts) takes a
 * role from whoever is one no more, and a read asks it all the same, as `MANAGED` does of a
 * project's managers.
 */
export const HOLDS = { membership: { status: 'member' } } satisfies Prisma.RoleHolderWhereInput

/** Rule 53: a role is open while nobody holds it, and one open to more people all the same. */
export const isOpenRole = (role: { several: boolean; holders: unknown[] }) =>
  role.several || role.holders.length === 0

/**
 * The places of a list of ids, in order, once `id` has moved `by` places up (below 0) or down,
 * as far as the list goes; null where that leaves it where it is, or it is not in the list.
 * They come sorted by id, so that two who move items of one list at the same moment, writing
 * them in this order, wait for each other instead of blocking each other for good.
 */
export function moved(
  ids: string[],
  id: string,
  by: number,
): { id: string; position: number }[] | null {
  const from = ids.indexOf(id)
  const to = Math.min(Math.max(from + by, 0), ids.length - 1)
  if (from < 0 || !Number.isSafeInteger(by) || to === from) return null
  const order = ids.filter((one) => one !== id)
  order.splice(to, 0, id)
  return order
    .map((one, index) => ({ id: one, position: index + 1 }))
    .sort((a, b) => a.id.localeCompare(b.id))
}

// Rule 2: whether the person has marked a task for everyone done.
export const ownProgress = (person: Person) =>
  ({ where: { userId: person.id }, select: { doneAt: true } }) satisfies Prisma.Task$progressArgs

/**
 * A task as the pages show it, whether it is done: of a task for everyone, for the person, who
 * has marked it (rule 8); of any other, for all its people (rule 36). Since 2026-12-10 (the
 * vault's item "consider revamping projects so it's not project level quest vs collab but task
 * level", Spec 7) every task has the one format; of a task for everyone, `done` is its own.
 */
export function shownTask<Row extends { everyone: boolean; done: boolean; progress: unknown[] }>({
  progress,
  ...task
}: Row): Omit<Row, 'progress'> {
  return { ...task, done: task.everyone ? progress.length > 0 : task.done }
}

/** What `shownTask` asks of a task, besides the person's own progress. */
export const taskState = { everyone: true, done: true } satisfies Prisma.TaskSelect

export type GroupPage = GroupSummary & {
  canManage: boolean
  /** Rule 17: an admin who is no member of what is joined by application joins it at once. */
  canJoin: boolean
  /** The applications that wait (Spec 18); null unless the person manages the group. */
  waiting: number | null
  /** Null unless the person is a member or manages the group; a vacancy keeps nothing for them. */
  memberContent: Prisma.GroupGetPayload<{ select: typeof memberFields }> | null
}

/** Rules 4 and 73: how many applications wait in each of these groups, for a team's roles among them. */
export async function countWaiting(groupIds: string[]): Promise<Map<string, number>> {
  if (groupIds.length === 0) return new Map()
  const here = { groupId: { in: groupIds } }
  const counts = await Promise.all([
    prisma.membership.groupBy({
      by: ['groupId'],
      where: { ...here, status: 'pending' },
      _count: true,
    }),
    prisma.roleApplication.groupBy({ by: ['groupId'], where: here, _count: true }),
  ])
  const waiting = new Map<string, number>()
  for (const { groupId, _count } of counts.flat()) {
    waiting.set(groupId, (waiting.get(groupId) ?? 0) + _count)
  }
  return waiting
}

/** Every group the person may see, or those of one kind, by name: the public content. */
export async function listGroups(person: Person, kind?: GroupKind): Promise<GroupSummary[]> {
  const groups = await prisma.group.findMany({
    where: { kind, ...visibleTo(person) },
    orderBy: { name: 'asc' },
    select: {
      ...publicFields,
      ...sizeAndOwnStatus(person),
    },
  })
  return groups.map(({ _count, memberships, ...group }) => ({
    ...group,
    memberCount: _count.memberships,
    membership: statusIn(group, memberships),
  }))
}

/**
 * One group, of any kind: the public content, and for members what the group keeps for them.
 * What an apply form is read against (app/projects/actions.ts), and the page of the one
 * vacancy that has one (app/teams/lead). A project's page is `getProject` (data/projects.ts),
 * a team's `getTeam` (data/teams.ts).
 */
export async function getGroup(person: Person, slug: string): Promise<GroupPage | null> {
  const group = await prisma.group.findFirst({
    where: { slug, ...visibleTo(person) },
    select: {
      ...publicFields,
      ...memberFields,
      ...sizeAndOwnStatus(person),
      ...MANAGED,
    },
  })
  if (!group) return null
  const { instructions, resources, discordChannelId, _count, memberships, ...rest } = group
  const { leadId, creatorId, followsId, team, parent, managers, ...page } = rest
  const managed = { kind: page.kind, leadId, creatorId, followsId, team, parent, managers }
  const membership = statusIn(page, memberships)
  const manages = canManage(person, managed)
  return {
    ...page,
    memberCount: _count.memberships,
    membership,
    canManage: manages,
    canJoin:
      person.isAdmin && page.byApplication && page.kind !== 'vacancy' && membership !== 'member',
    waiting: manages ? ((await countWaiting([page.id])).get(page.id) ?? 0) : null,
    memberContent:
      page.kind !== 'vacancy' && seesMemberContent(person, managed, membership)
        ? { instructions, resources, discordChannelId }
        : null,
  }
}
