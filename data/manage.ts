import { Prisma, type GroupKind } from '@/generated/prisma/client'
import { dateOfDay, dayOfDate, hubToday } from '@/lib/days'
import { hasLead, isProject, isTeam, PROJECTS, TEAMS } from '@/lib/kinds'
import { localGroupName, teamName } from '@/lib/teams'
import {
  holdersOf,
  isSlug,
  OF_MEMBERS,
  projectSettingsOf,
  slugOf,
  type Added,
  type GroupContent,
  type NewSettings,
  type RoleContent,
  type Settings,
  type TaskContent,
} from '@/lib/manage'
import { nameTooLong } from '@/lib/text'
import { HOLDS, moved, roleOrder, taskOrder, taskPeopleOrder, taskStepOrder } from './groups'
import { admit, decide, type Decision } from './memberships'
import { noteDone, noteTask } from './messages'
import { newPhotoId, PHOTO, photoPathOf, takesPhoto } from './page-photos'
import { eventOf, shownEvents, type GroupEvent } from './events'
import type { Person } from './people'
import { prisma } from './prisma'
import { namesFor } from './profiles'
import {
  canManage,
  editedBy,
  IN_HUB,
  inHub,
  isAdmin,
  MANAGED,
  managedBy,
  OWN_CONTENT,
  visibleTo,
} from './rules'

// What Manage reads and writes (the project ",create hub v2", Spec 14.1): rule 10 for whoever
// manages a group (its content), 45 and 46 for a project's tasks and their reports, 53 for a
// team's roles, 63 for how a project is joined, and rules 11, 47 and 48 for
// admins alone (its lead and address, hiding it, taking it out; listing a project, its place
// among the recommended, Template; making a community a local group). Each write carries its
// rule in its own statement, so that it changes nothing for anybody else; the caller has
// checked the values (lib/manage.ts). And what a new group starts with: its address
// (`createAtFreeAddress`), and of a local community its projects (rule 67).

/** The database, or a transaction on it. */
type Db = Prisma.TransactionClient

/** Where a group's pages are (`groupPath`): a template's below /templates/ (since 2026-11-28). */
export type GroupPlace = { kind: GroupKind; slug: string; template: boolean }
export const PLACE = { kind: true, slug: true, template: true } satisfies Prisma.GroupSelect

const managedFields = {
  ...PLACE,
  ...MANAGED,
  id: true,
  name: true,
  description: true,
  expectations: true,
  questions: true,
  instructions: true,
  resources: true,
  commitment: true,
  place: true,
  zip: true,
  byApplication: true,
  enrolls: true,
  listed: true,
  recommended: true,
  templateLine: true,
  teamId: true,
  // Who manages it (`MANAGED`), of a sub-team's project its parent's lead too (rule 76); and
  // the team "Share with" shows of a team's project, with the team it is part of, where it is a
  // sub-team, which its family is (`FamilyTeam`).
  team: {
    select: {
      id: true,
      leadId: true,
      name: true,
      slug: true,
      kind: true,
      parentId: true,
      parent: { select: { leadId: true, name: true } },
      _count: { select: { subTeams: true } },
    },
  },
  // Of a sub-team, who manages it too (`MANAGED`), and its name, which its emails add (rule 76).
  parent: { select: { leadId: true, name: true } },
  // Whether it waits to be listed (rule 34): "Share with" shows it, and "Joining" how its
  // creator asked that it be joined.
  requests: {
    where: { kind: 'listing', status: 'pending' },
    select: { id: true, byApplication: true },
  },
  ended: true,
  hidden: true,
  leadId: true,
  // A starter project moves to no other team (rule 76).
  starter: true,
  photo: PHOTO,
  // Rule 67: the template it follows, how many projects follow it, and of a template which new
  // local teams get a project of it.
  follows: { select: { ...PLACE, name: true } },
  forNewCircles: true,
  forNewGroups: true,
  _count: { select: { followers: true } },
  tasks: {
    orderBy: taskOrder,
    select: {
      id: true,
      title: true,
      body: true,
      everyone: true,
      done: true,
      result: true,
      several: true,
      people: { orderBy: taskPeopleOrder, select: { user: { select: { id: true, name: true } } } },
      due: true,
      steps: { orderBy: taskStepOrder, select: { title: true } },
    },
  },
  roles: {
    orderBy: roleOrder,
    select: {
      id: true,
      name: true,
      description: true,
      several: true,
      byApplication: true,
      holders: { where: HOLDS, select: { userId: true } },
    },
  },
} satisfies Prisma.GroupSelect

type ManagedRow = Prisma.GroupGetPayload<{ select: typeof managedFields }>
type ManagedTask = ManagedRow['tasks'][number]
type ManagedRole = ManagedRow['roles'][number]

export type ManagedGroup = Omit<
  ManagedRow,
  'tasks' | 'roles' | 'managers' | 'requests' | 'photo' | '_count'
> & {
  /** Of a template, how many projects follow it (rule 67), which change as it changes. */
  followers: number
  /**
   * Whether the person manages it (rules 10, 29 and 39); false for a local community's member,
   * who edits its description and resources alone (`editsAsMember`).
   */
  manages: boolean
  /** Its creator's request to list it for everyone waits (rule 34). */
  listing: boolean
  /** Of a request that waits, that it be joined by application once listed (rule 63). */
  listingByApplication: boolean
  /**
   * Each with its due date as a day (lib/days.ts), its steps as its form has them, one to a
   * line, its people in the order they got it, by name (rule 6), also who has left the project
   * since and keeps a task they did (rule 38).
   */
  tasks: (Omit<ManagedTask, 'due' | 'steps' | 'people'> & {
    due: string | null
    /** Whether that is the hub's day (lib/format.ts, `dueLabel`: "Due today"). */
    dueToday: boolean
    steps: string
    people: { id: string; name: string }[]
  })[]
  /**
   * Its events that pages show, as they list them, where they are added (rule 71: of a project
   * that runs and is no template, and of a team); null for anything else.
   */
  events: GroupEvent[] | null
  /**
   * A team's roles, by name, each with who holds it, as its form has them (`holdersOf`); none
   * for a local community's member, who does not manage it (rule 53).
   */
  roles: (Omit<ManagedRole, 'holders'> & { holders: string[] })[]
  /**
   * What goes with it if an admin removes it (rule 11), for the line beside Remove; null for
   * everybody else, and for a project nobody joins, which stays.
   */
  removal: Removal | null
  /**
   * Who has a part in it, which keeps a project from being made a template (rule 47; since
   * 2026-11-29), for the line in Admin that says so; null for everybody but an admin.
   */
  inIt: InIt | null
  /**
   * Of a team's project that may move (rule 76), for whoever manages it: the teams of its team's
   * family it may be in, its own among them, the parent first, as "Share with" lists them; null
   * where there is no other (a team without sub-teams), and for anything else.
   */
  family: FamilyTeam[] | null
  /** Whether its page has a photo, which its Manage uploads (rule 74): not the vacancy's. */
  takesPhoto: boolean
  /** The address of the photo across the head of its page (rule 74); null for none. */
  photo: string | null
}

/**
 * Who has a part in a group (rule 47; since 2026-11-29): its members, the applications that
 * wait, and its tasks that somebody has, open or done. A project with any is made no template.
 */
export type InIt = { members: number; applications: number; tasks: number }

const hasPeople = ({ members, applications, tasks }: InIt) => members + applications + tasks > 0

/**
 * What goes with a group that is removed (`removeGroup`), counted: its members, the
 * applications that wait, a project's tasks, a team's roles (rule 53); and a team's projects and
 * sub-teams by name (rule 76), with its sub-teams' projects, ended and hidden ones too, which go
 * with all of theirs.
 */
export type Removal = {
  members: number
  applications: number
  tasks: number
  roles: number
  projects: string[]
  subTeams: string[]
}

/**
 * Rules 10 and 39: a group as whoever manages it edits it, by its id or its address:
 * everything its pages show, and its tasks in order; or a local community as one of its
 * members edits it, its description and resources (`manages` false), without its ZIP code,
 * which is where its creator lives (Spec 14.8). Null for everybody else.
 */
export async function getManaged(
  person: Person,
  where: { id: string } | { slug: string },
): Promise<ManagedGroup | null> {
  const today = hubToday()
  const group = await prisma.group.findFirst({
    where: { ...where, ...editedBy(person) },
    select: { ...managedFields, events: shownEvents(today) },
  })
  if (!group) return null
  const { tasks, roles, events, managers: _managers, requests, photo, _count, ...managed } = group
  const manages = canManage(person, group)
  // Rule 71: a project's that runs and is no template, a team's.
  const hasEvents =
    (isProject(managed.kind) && !managed.ended && !managed.template) || isTeam(managed.kind)
  const inIt = isAdmin(person) ? await inGroup(managed.id) : null
  const named = await namesFor(person)
  return {
    ...managed,
    manages,
    followers: _count.followers,
    listing: requests.length > 0,
    listingByApplication: requests[0]?.byApplication ?? false,
    zip: manages ? managed.zip : null,
    tasks: tasks.map(({ people, ...task }) => ({
      ...task,
      due: dayOfDate(task.due),
      dueToday: dayOfDate(task.due) === today,
      steps: task.steps.map(({ title }) => title).join('\n'),
      people: people.map(({ user }) => ({ id: user.id, name: named(user) })),
    })),
    events: hasEvents ? events.map(eventOf) : null,
    roles: manages
      ? roles.map(({ holders, ...role }) => ({
          ...role,
          holders: holdersOf(holders.map(({ userId }) => userId)),
        }))
      : [],
    removal:
      inIt && managed.enrolls === null
        ? await removalOf(managed.id, inIt, tasks.length, roles.length)
        : null,
    inIt,
    family: manages ? await familyOf(person, managed) : null,
    // Of a project that follows a template, the template's (rule 67).
    takesPhoto: takesPhoto(managed.kind) && managed.followsId === null,
    photo: photoPathOf(photo),
  }
}

/** A team of a family (rule 76): a national team or a local group, or one of its sub-teams. */
export type FamilyTeam = { slug: string; name: string }

/**
 * What of a project keeps it where it is (rule 76): a starter project, a template or one that
 * follows a template, and a project nobody joins; as `moveProject`'s statement asks it, and as
 * `familyOf` reads it of a row.
 */
const MOVABLE = { template: false, starter: false, followsId: null, enrolls: null } as const

const movable = (row: { kind: GroupKind } & { [Key in keyof typeof MOVABLE]: unknown }) =>
  isProject(row.kind) &&
  (Object.keys(MOVABLE) as (keyof typeof MOVABLE)[]).every((key) => row[key] === MOVABLE[key])

/** The teams of a team's family (rule 76): the parent, by its id, and its sub-teams. */
const familyOfRoot = (rootId: string) =>
  ({ OR: [{ id: rootId }, { parentId: rootId }] }) satisfies Prisma.GroupWhereInput

/**
 * Rule 76: the teams that a project of a team's family may be in, which the person may see,
 * the parent first (`ManagedGroup.family`); null where it may be in no other.
 */
async function familyOf(
  person: Person,
  project: Pick<ManagedRow, 'kind' | 'template' | 'starter' | 'followsId' | 'enrolls' | 'team'>,
): Promise<FamilyTeam[] | null> {
  const { team } = project
  if (!movable(project) || !team || (team.parentId === null && team._count.subTeams === 0)) {
    return null
  }
  const teams = await prisma.group.findMany({
    where: { ...familyOfRoot(team.parentId ?? team.id), AND: [visibleTo(person)] },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: { slug: true, name: true, parent: { select: { name: true } } },
  })
  if (teams.length < 2) return null
  // The parent first, then its sub-teams by name, each with the parent's name (`teamName`).
  const ordered = [...teams.filter((one) => !one.parent), ...teams.filter((one) => one.parent)]
  return ordered.map((one) => ({ slug: one.slug, name: teamName(one) }))
}

/**
 * Rule 76: whoever manages a project of a team's family moves it to another team of that family
 * that they may see ("Share with" in its Manage): not a starter project, a template or one that
 * follows a template. Its members who are not in that team join it with that, as one click lets
 * a member of the parent in (32): each of them is in the parent already; whatever else of
 * somebody outside that team stands in it (an application from before rule 32) goes. Nobody is
 * emailed, and its tasks, events, channel and managers stay as they were. True; false, changing
 * nothing, for anybody else and for anything else.
 */
export async function moveProject(
  person: Person,
  projectId: string,
  teamSlug: string,
): Promise<boolean> {
  if (!inHub(person)) return false
  const mine = {
    id: projectId,
    kind: { in: [...PROJECTS] },
    ...MOVABLE,
    AND: [managedBy(person)],
  } satisfies Prisma.GroupWhereInput
  const project = await prisma.group.findFirst({
    where: mine,
    select: { team: { select: { id: true, parentId: true } } },
  })
  if (!project?.team) return false
  const from = project.team
  const to = await prisma.group.findFirst({
    where: {
      slug: teamSlug,
      id: { not: from.id },
      ...familyOfRoot(from.parentId ?? from.id),
      AND: [visibleTo(person)],
    },
    select: { id: true },
  })
  if (!to) return false
  return prisma.$transaction(async (tx) => {
    // Still in the team it was in, and still the person's to manage.
    const { count } = await tx.group.updateMany({
      where: { ...mine, teamId: from.id },
      data: { teamId: to.id },
    })
    if (count === 0) return false
    const outsideTeam = { memberships: { none: { groupId: to.id, status: 'member' } } } as const
    await tx.membership.deleteMany({
      where: { groupId: projectId, status: { not: 'member' }, user: outsideTeam },
    })
    const outside = await tx.membership.findMany({
      where: { groupId: projectId, status: 'member', user: outsideTeam },
      select: { userId: true },
    })
    // As `joinOpen` lets them in: what waited of theirs is settled with that.
    for (const { userId } of outside) {
      await tx.membership.upsert({
        where: { userId_groupId: { userId, groupId: to.id } },
        create: { userId, groupId: to.id, status: 'member' },
        update: { status: 'member' },
      })
    }
    return true
  })
}

// Rule 47: who has a part in a group (`InIt`).
async function inGroup(groupId: string): Promise<InIt> {
  const [memberships, tasks] = await Promise.all([
    prisma.membership.groupBy({
      by: ['status'],
      where: { groupId, status: { in: ['member', 'pending'] } },
      _count: true,
    }),
    prisma.task.count({ where: { groupId, people: { some: {} } } }),
  ])
  const counted = (status: string) => memberships.find((row) => row.status === status)?._count ?? 0
  return { members: counted('member'), applications: counted('pending'), tasks }
}

// Rule 11: what an admin's Remove takes with a group, as the database's cascades take it: its
// members and the applications that wait among it, those for a team's roles too.
async function removalOf(
  groupId: string,
  { members, applications }: InIt,
  tasks: number,
  roles: number,
): Promise<Removal> {
  const [projects, subTeams, forRoles] = await Promise.all([
    prisma.group.findMany({
      where: { OR: [{ teamId: groupId }, { team: { parentId: groupId } }] },
      orderBy: { name: 'asc' },
      select: { name: true },
    }),
    prisma.group.findMany({
      where: { parentId: groupId },
      orderBy: { name: 'asc' },
      select: { name: true },
    }),
    prisma.roleApplication.count({ where: { groupId } }),
  ])
  return {
    ...{ members, applications: applications + forRoles, tasks, roles },
    projects: projects.map(({ name }) => name),
    subTeams: subTeams.map(({ name }) => name),
  }
}

// A day of a form as its column takes it; undefined, a day that is not given, stays unwritten.
const dateOf = (day: string | null | undefined) => (day === undefined ? undefined : dateOfDay(day))

// A group's own content, by name, of the fields it is given: whatever else a caller has put
// beside them is not written.
function contentFields<Content extends Partial<GroupContent>>(content: Content) {
  const { name, commitment, place, zip } = content
  const { description, expectations, instructions, resources, questions } = content
  return {
    name,
    commitment,
    place,
    zip,
    description,
    expectations,
    instructions,
    resources,
    questions,
  }
}

/**
 * Rules 10 and 39: changes what a group's pages show, and of the group nothing else: not its
 * kind, its address or its lead. Only the fields it is given (lib/manage.ts, `changed`).
 * False, changing nothing, unless the person manages the group, or it is a local community
 * they are a member of and the fields are its description and resources alone; and for a name
 * longer than a name may be (`NAME_MAX` of lib/text.ts).
 */
export async function updateContent(
  person: Person,
  groupId: string,
  content: Partial<GroupContent>,
): Promise<boolean> {
  if (nameTooLong(content.name)) return false
  const data = contentFields(content)
  const ofMembers = Object.entries(data).every(
    ([field, value]) => value === undefined || (OF_MEMBERS as readonly string[]).includes(field),
  )
  // Given no field at all, Prisma writes nothing and counts nothing: the rule is asked alone.
  const isEmpty = Object.values(data).every((value) => value === undefined)
  const where = {
    id: groupId,
    // What follows a template has the template's texts, which change there alone (rule 67).
    ...(isEmpty ? {} : OWN_CONTENT),
    ...(ofMembers ? editedBy(person) : managedBy(person)),
  }
  const count = isEmpty
    ? await prisma.group.count({ where })
    : (await prisma.group.updateMany({ where, data })).count
  if (count > 0 && !isEmpty) await syncFollowers(groupId)
  return count > 0
}

/**
 * Rule 63: whoever manages a project that is listed for everyone changes how it is joined: by
 * application (true) or with one click (false). Not a team's project, nor one shared with only
 * the people its creator invites, which are joined with one click (`updateSettings` makes one
 * so as it unlists it), nor a template or a project that nobody joins, which are listed nowhere.
 * Joined with one click, it has nobody waiting: each application that waits is accepted by the
 * person, as by hand (13), oldest first. Returns those decisions, of which the caller tells
 * each applicant (`notifyApplicant`); null, changing nothing, for anybody else and for
 * anything else.
 */
export async function setJoining(
  person: Person,
  groupId: string,
  byApplication: boolean,
): Promise<Decision[] | null> {
  const where = {
    id: groupId,
    kind: { in: [...PROJECTS] },
    listed: true,
    teamId: null,
    template: false,
    enrolls: null,
    AND: [managedBy(person)],
  } satisfies Prisma.GroupWhereInput
  const { count } = await prisma.group.updateMany({ where, data: { byApplication } })
  if (count === 0) return null
  if (byApplication) return []
  // Only once nobody can apply any more: whoever applied in the meantime is among them.
  const waiting = await prisma.membership.findMany({
    where: { groupId, status: 'pending' },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  })
  const decisions: Decision[] = []
  for (const { id } of waiting) {
    const decision = await decide(person, id, 'member')
    if (decision) decisions.push(decision)
  }
  return decisions
}

/** A refusal of the database's, by Prisma's code: P2003 a key that has gone, P2025 a row. */
export const isCode = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code

// Rule 45: a project that runs and that the person manages, whose tasks are its own (not the
// template's it follows: rule 67), and a task of one.
const managedProject = (person: Person) =>
  ({
    kind: 'project',
    ended: null,
    ...OWN_CONTENT,
    AND: [managedBy(person)],
  }) satisfies Prisma.GroupWhereInput
const managedTask = (person: Person, taskId: string) =>
  ({ id: taskId, group: managedProject(person) }) satisfies Prisma.TaskWhereInput

/** Whether each of these, no one twice, is a member of the group. */
async function areMembersOf(groupId: string, userIds: readonly string[]): Promise<boolean> {
  const count = await prisma.membership.count({
    where: { groupId, userId: { in: [...userIds] }, status: 'member' },
  })
  return count === userIds.length
}

// Whom a role or a task is given, as its row: a role's team is the membership's.
const holding = (userId: string) => ({ userId })

/** A task's steps, one to a line (`readTaskSteps` in lib/manage.ts), each with its place, from 1. */
const stepRows = (steps: string) =>
  (steps ? steps.split('\n') : []).map((title, index) => ({ title, position: index + 1 }))

/**
 * Rule 45: whoever manages a project that runs adds a task to it, as the last, with its how-to,
 * its steps, none ticked, and its due date: a task for everyone, or a task for people (rule 36),
 * unclaimed or given to members of it, any number, for several people where it is so or given
 * to more than one, which the hub's line tells them (messaging's `noteTask`). One that is the
 * last one over again, within a minute, is the same Save sent twice and adds nothing. False,
 * changing nothing, for anybody else, for a project that has ended, and for somebody who is no
 * member of it.
 */
export async function addTask(
  person: Person,
  groupId: string,
  task: Pick<TaskContent, 'title' | 'body'> & Partial<TaskContent>,
): Promise<boolean> {
  const { title, body, everyone = false, several = false, steps = '', due = null } = task
  const people = everyone ? [] : (task.people ?? [])
  const group = await prisma.group.findFirst({
    where: { id: groupId, ...managedProject(person) },
    select: { tasks: { orderBy: [{ position: 'desc' }, { id: 'desc' }], take: 1 } },
  })
  if (!group || !(await areMembersOf(groupId, people))) return false
  const last = group.tasks.at(0)
  const again = last?.title === title && last.createdAt.getTime() > Date.now() - 60_000
  if (again) return true
  const added = await prisma.task
    .create({
      data: {
        groupId,
        title,
        body,
        everyone,
        position: (last?.position ?? 0) + 1,
        people: { create: people.map(holding) },
        several: !everyone && (several || people.length > 1),
        due: dateOfDay(due),
        steps: { create: stepRows(steps) },
      },
      select: { id: true },
    })
    .catch((error: unknown) => {
      // P2003: the project, or the member, has been removed in the meantime.
      if (isCode(error, 'P2003')) return null
      throw error
    })
  if (!added) return false
  await noteTask(person, added.id, 'given', people)
  await syncFollowers(groupId)
  return true
}

/**
 * A task the person may change (rule 45), with its project, its tasks' ids in order, its number
 * there and its steps; null otherwise.
 */
async function managedTaskPlace(person: Person, taskId: string) {
  const task = await prisma.task.findFirst({
    where: managedTask(person, taskId),
    select: {
      everyone: true,
      done: true,
      several: true,
      due: true,
      people: { select: { userId: true } },
      steps: { orderBy: taskStepOrder, select: { id: true, title: true } },
      group: {
        select: { ...PLACE, id: true, tasks: { orderBy: taskOrder, select: { id: true } } },
      },
    },
  })
  if (!task) return null
  const { tasks, id, ...group } = task.group
  const ids = tasks.map((one) => one.id)
  const number = ids.indexOf(taskId) + 1
  const { steps, everyone, done, several } = task
  const people = task.people.map(({ userId }) => userId)
  const due = dayOfDate(task.due)
  return { group, groupId: id, ids, number, steps, everyone, done, several, people, due }
}

/**
 * What a task's steps become, as its form has them, one to a line: a step whose line stays
 * keeps its tick, and its id, so that a page that stood open still ticks it; a new line is a
 * step that is not ticked; a line that went takes its step with it.
 */
function stepsAfter(old: { id: string; title: string }[], steps: string) {
  const left = [...old]
  const rows = stepRows(steps).map((row) => {
    const at = left.findIndex(({ title }) => title === row.title)
    return { ...row, id: at < 0 ? null : left.splice(at, 1)[0].id }
  })
  return {
    deleteMany: { id: { in: left.map(({ id }) => id) } },
    updateMany: rows.flatMap(({ id, position }) =>
      id ? [{ where: { id }, data: { position } }] : [],
    ),
    create: rows.flatMap(({ id, title, position }) => (id ? [] : [{ title, position }])),
  } satisfies Prisma.TaskStepUpdateManyWithoutTaskNestedInput
}

/**
 * Rule 45: whoever manages a project that runs changes a task, of what it is given: its title,
 * its how-to, who does it, its steps (`stepsAfter`) and its due date; and of a task for people
 * whose it is (members of the project, any number, who keep the place they had, and who has it
 * already, a member or not, as a task they did stays theirs once they left: rule 38; none:
 * unclaimed), whether several people can claim it (more than one given makes it so), whether it
 * is done and where its result is (done needs none from them). A task made one for everyone is
 * nobody's and not done from then on (the vault's item "consider revamping projects so it's not
 * project level quest vs collab but task level", Spec 3); who has done it for themselves, and
 * their ticks of its steps, stay stored, unshown, while it is one for people, and come back
 * with it. The hub's lines tell whom it was given to or taken off, that it was done, and that
 * its due date changed (messaging's `noteTask`, `noteDone`), of a task for people; nothing else
 * that changed. Returns where the task is (its project, and its number among its tasks); null,
 * changing nothing, for anybody else, in a project that has ended, and for somebody it is given
 * to who is no member of it.
 */
export async function updateTask(
  person: Person,
  taskId: string,
  task: Partial<TaskContent>,
): Promise<(GroupPlace & { number: number }) | null> {
  const found = await managedTaskPlace(person, taskId)
  if (!found) return null
  const { title, body, several, done, result, steps, due } = task
  const everyone = task.everyone ?? found.everyone
  const becomes = everyone && !found.everyone
  const people = everyone ? (becomes ? [] : undefined) : task.people
  const added = people?.filter((id) => !found.people.includes(id)) ?? []
  if (!(await areMembersOf(found.groupId, added))) return null
  try {
    await prisma.task.update({
      where: managedTask(person, taskId),
      data: {
        title,
        body,
        everyone: task.everyone,
        people: people && {
          deleteMany: { userId: { notIn: people } },
          createMany: { data: people.map(holding), skipDuplicates: true },
        },
        due: dateOf(due),
        steps: steps === undefined ? undefined : stepsAfter(found.steps, steps),
        ...(!everyone && {
          several:
            people !== undefined || several !== undefined
              ? (several ?? found.several) || (people ?? found.people).length > 1
              : undefined,
          done,
          result,
        }),
        ...(becomes && { several: false, done: false }),
      },
    })
  } catch (error) {
    // P2025: the task, or the person's right to change it, has gone in the meantime; P2003:
    // somebody it was given to.
    if (isCode(error, 'P2025') || isCode(error, 'P2003')) return null
    throw error
  }
  // The hub's lines (messaging's M 11): whom it was given to or taken off; that its due date
  // changed, to whoever had it and still has it; that it went from not done to done.
  const dropped = people ? found.people.filter((id) => !people.includes(id)) : []
  if (added.length > 0) await noteTask(person, taskId, 'given', added)
  if (dropped.length > 0) await noteTask(person, taskId, 'taken_off', dropped)
  if (!everyone && due !== undefined && due !== found.due) {
    const kept = (people ?? found.people).filter((id) => found.people.includes(id))
    await noteTask(person, taskId, 'due_changed', kept)
  }
  if (!everyone && done === true && !found.done) await noteDone(person, taskId)
  await syncFollowers(found.groupId)
  return { ...found.group, number: found.number }
}

/**
 * Rule 45: moves a task `by` places up (below 0: an arrow's -1) or down (an arrow's 1) among
 * its project's tasks, as far as the list goes, where a drag dropped it; at the end of the list
 * it stays. Its page's number is its new place; who has done it for themselves stays so: that
 * hangs on the task, not its place.
 * Returns its project; null, changing nothing, for anybody else and in a project that has ended.
 */
export async function moveTask(
  person: Person,
  taskId: string,
  by: number,
): Promise<GroupPlace | null> {
  const found = await managedTaskPlace(person, taskId)
  if (!found) return null
  // Every task gets its number, always in the same order of rows (`moved`).
  const places = moved(found.ids, taskId, by)
  if (places) {
    await prisma.$transaction(
      places.map(({ id, position }) =>
        prisma.task.updateMany({ where: managedTask(person, id), data: { position } }),
      ),
    )
    await syncFollowers(found.groupId)
  }
  return found.group
}

/**
 * Rule 45: and removes one, with who has done it for themselves, which the hub's line tells its
 * people, written before it goes (messaging's `noteTask`). Returns its project; null, changing
 * nothing, as above.
 */
export async function removeTask(person: Person, taskId: string): Promise<GroupPlace | null> {
  const found = await managedTaskPlace(person, taskId)
  if (!found) return null
  await noteTask(person, taskId, 'removed')
  const { count } = await prisma.task.deleteMany({ where: managedTask(person, taskId) })
  if (count === 0) return null
  await syncFollowers(found.groupId)
  return found.group
}

// Rule 53: a team that the person manages, and a role of one.
const managedTeam = (person: Person) =>
  ({ kind: { in: [...TEAMS] }, AND: [managedBy(person)] }) satisfies Prisma.GroupWhereInput
const managedRole = (person: Person, roleId: string) =>
  ({ id: roleId, group: managedTeam(person) }) satisfies Prisma.RoleWhereInput

/**
 * Rules 53 and 73: whoever manages a team adds a role to it: its name and its text, open or given to
 * members of the team, any number of them, whether it is open to more people while held, and how
 * the team's members get it. One of the same name added within the last minute
 * is the same Save sent twice and adds nothing. False, changing nothing, for anybody else (a
 * local community's member too), for a project, for a holder who is no member of the team, and
 * for a name longer than a name may be (`NAME_MAX`).
 */
export async function addRole(
  person: Person,
  groupId: string,
  { name, description, holders, several, byApplication }: RoleContent,
): Promise<boolean> {
  if (nameTooLong(name)) return false
  const group = await prisma.group.findFirst({
    where: { id: groupId, ...managedTeam(person) },
    select: {
      roles: {
        where: { name, createdAt: { gte: new Date(Date.now() - 60_000) } },
        select: { id: true },
        take: 1,
      },
    },
  })
  if (!group || !(await areMembersOf(groupId, holders))) return false
  if (group.roles.length > 0) return true
  try {
    await prisma.role.create({
      data: {
        ...{ groupId, name, description, several, byApplication },
        holders: { create: holders.map(holding) },
      },
    })
  } catch (error) {
    // P2003: the team, or a holder's membership, has gone in the meantime.
    if (isCode(error, 'P2003')) return false
    throw error
  }
  return true
}

/**
 * Rules 53 and 73: whoever manages a team changes a role of it: its name, its text, who holds it
 * (members of the team; none: it is open), whether it is open to more people while held, and how
 * the team's members get it, of them what it is given. An application for it of whoever holds it
 * now is done with; the others wait on, also where it can be claimed from now on. Returns its team; null,
 * changing nothing, for anybody else, for a holder who is no member of the team, and for a name
 * longer than a name may be (`NAME_MAX`).
 */
export async function updateRole(
  person: Person,
  roleId: string,
  { name, description, holders, several, byApplication }: Partial<RoleContent>,
): Promise<GroupPlace | null> {
  if (nameTooLong(name)) return null
  const role = await prisma.role.findFirst({
    where: managedRole(person, roleId),
    select: { groupId: true, group: { select: PLACE } },
  })
  if (!role || (holders && !(await areMembersOf(role.groupId, holders)))) return null
  try {
    await prisma.role.update({
      where: managedRole(person, roleId),
      data: {
        name,
        description,
        several,
        byApplication,
        holders: holders && {
          deleteMany: { userId: { notIn: holders } },
          createMany: { data: holders.map(holding), skipDuplicates: true },
        },
        applications: holders && { deleteMany: { userId: { in: holders } } },
      },
    })
  } catch (error) {
    // P2025: the role, or the person's right to change it, has gone in the meantime; P2003: a
    // holder's membership.
    if (isCode(error, 'P2025') || isCode(error, 'P2003')) return null
    throw error
  }
  return role.group
}

/** Rule 53: and removes one, with who held it. Returns its team; null, changing nothing. */
export async function removeRole(person: Person, roleId: string): Promise<GroupPlace | null> {
  const role = await prisma.role.findFirst({
    where: managedRole(person, roleId),
    select: { group: { select: PLACE } },
  })
  if (!role) return null
  const { count } = await prisma.role.deleteMany({ where: managedRole(person, roleId) })
  return count > 0 ? role.group : null
}

// What a page is called when its name holds no letter or digit to make an address of.
const UNNAMED: Record<GroupKind, string> = {
  project: 'project',
  local_community: 'local-community',
  local_group: 'local-group',
  national_team: 'national-team',
  vacancy: 'vacancy',
  sub_team: 'sub-team',
}

/**
 * Rule 11: an admin adds a project, a team or a vacancy to the hub (`added` in lib/manage.ts
 * says how it is joined; a project nobody joins is never added; the forms beside the title of
 * Teams offer a national team, and a local circle or a local group: `KINDS`), with what its
 * form held: the content, and whether it is hidden. Its address comes from the name ("Town
 * halls" is town-halls; a second one town-halls-2). A project an admin adds is listed for
 * everyone, as every stream was. What has a lead (lib/kinds.ts, `hasLead`: a national team, a
 * local group, a project joined by application) has it from its first moment, the admin who
 * adds it, who is a member with that, until they make a member its lead (`setLead`). A local
 * circle (a local community) is added with nobody in it, and anyone joins it with one click;
 * it gets the projects that follow the templates admins picked for new ones, with nobody in
 * them until somebody joins it (`startCircleProjects`, rule 67); a local group gets a project
 * of each template picked for new groups, with its lead in it (`startGroupProjects`). One of the same kind and name added within the last minute
 * is the same form sent twice: that one is returned. Null, adding nothing, for anybody else,
 * and for a name longer than a name may be (`NAME_MAX`). Nothing of it goes on Discord
 * (lib/kinds.ts, `carriesDiscord`).
 */
export async function addGroup(
  person: Person,
  { kind, byApplication }: Added,
  content: GroupContent,
  { hidden }: NewSettings = { hidden: false },
): Promise<(GroupPlace & { id: string }) | null> {
  if (!isAdmin(person) || nameTooLong(content.name)) return null
  const leadId = hasLead({ kind, byApplication }) ? person.id : null
  const { name } = content
  const twin = await prisma.group.findFirst({
    where: { kind, name, createdAt: { gte: new Date(Date.now() - 60_000) } },
    select: { ...PLACE, id: true },
  })
  if (twin) return twin
  // A membership that begins without an application.
  const admitted = { status: 'member', decidedAt: new Date(), decidedById: person.id } as const
  const { id, slug } = await createAtFreeAddress(kind, name, (slug) =>
    prisma.group.create({
      data: {
        ...contentFields(content),
        name,
        kind,
        byApplication,
        listed: isProject(kind),
        slug,
        hidden,
        leadId,
        memberships: leadId ? { create: { userId: leadId, ...admitted } } : undefined,
      },
      select: { id: true, slug: true },
    }),
  )
  if (kind === 'local_community') await startCircleProjects(id)
  if (kind === 'local_group') await startGroupProjects(id)
  return { id, kind, slug, template: false }
}

/**
 * Creates a group at the first free address its name gives: "Town halls" is town-halls, a
 * second one town-halls-2; never an address the hub keeps for its own pages (`isSlug`).
 * `create` writes the group at the address it is given.
 */
export async function createAtFreeAddress<Created>(
  kind: GroupKind,
  name: string,
  create: (slug: string) => Promise<Created>,
): Promise<Created> {
  const base = slugOf(name) || UNNAMED[kind]
  for (let n = 1; n <= 100; n++) {
    const slug = n === 1 ? base : `${base.slice(0, 56).replace(/-+$/, '')}-${n}`
    if (!isSlug(slug)) continue
    try {
      return await create(slug)
    } catch (error) {
      // P2002: the address is another group's, and the next is tried.
      if (!isCode(error, 'P2002')) throw error
    }
  }
  throw new Error(`No free address for a group named ${base}`)
}

/**
 * Rule 33: what a project made from a template takes of it: its kind, time and resources, a
 * copy of its page's photo (rule 74; since 2026-12-14), and its tasks, with their how-tos and who does them, a task for people with its steps, none
 * ticked, and a task for everyone with its minutes, button, event and report's question;
 * nobody's, and no due date (since 2026-11-28), which a template's task has none of; who has
 * done one stays with the template's, which has none. Its name and description come from the
 * form, which the template fills in.
 */
export const COPIED = {
  kind: true,
  commitment: true,
  resources: true,
  photo: { select: { bytes: true, type: true } },
  tasks: {
    orderBy: taskOrder,
    select: {
      id: true,
      position: true,
      title: true,
      body: true,
      everyone: true,
      several: true,
      steps: { orderBy: taskStepOrder, select: { position: true, title: true } },
    },
  },
} satisfies Prisma.GroupSelect

/**
 * The part of a new project's row that it copies of its template (`COPIED`); with `follows`,
 * each task names the template's that it follows (rule 67).
 */
export function copyOf(
  template: Prisma.GroupGetPayload<{ select: typeof COPIED }>,
  follows = false,
) {
  const { kind, commitment, resources, photo, tasks } = template
  return {
    kind,
    commitment,
    resources,
    // A copy of its own, which goes when the project's is replaced, and the template's stays.
    photo: photo ? { create: { id: newPhotoId(), ...photo } } : undefined,
    tasks: {
      create: tasks.map(({ id, steps: own, ...task }) => ({
        ...task,
        followsId: follows ? id : undefined,
        steps: { create: own },
      })),
    },
  }
}

/**
 * Rule 67: a new local community's projects: one that follows each template that admins picked
 * on Advanced for new circles, hidden or not, by name (`copyInto`). Nobody is emailed of them
 * (rule 65 asks a creator, and they have none).
 */
export async function startCircleProjects(communityId: string) {
  const templates = await prisma.group.findMany({
    where: { kind: { in: [...PROJECTS] }, template: true, forNewCircles: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: TEMPLATE_COPY,
  })
  for (const template of templates) await copyInto(template, communityId, true)
}

/**
 * Rule 67 (since 2026-12-15, Simon's ask): a new local group's projects, whether an admin added
 * it or a local community became it: one of its own made from each template that admins picked
 * on Advanced for new groups, hidden or not, by name (`copyInto`), which its lead changes as
 * any of its projects, with every member of the group in it. Nobody is emailed of them.
 */
export async function startGroupProjects(groupId: string) {
  const templates = await prisma.group.findMany({
    where: { kind: { in: [...PROJECTS] }, template: true, forNewGroups: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: TEMPLATE_COPY,
  })
  for (const template of templates) await copyInto(template, groupId, false)
}

/** What a team's project made from a template takes of it: its name and description, `COPIED`. */
const TEMPLATE_COPY = {
  id: true,
  name: true,
  description: true,
  ...COPIED,
} satisfies Prisma.GroupSelect

/**
 * Rule 67: the team's starter project made from this template, at a free address, as "Create
 * team project" makes one from it (rule 33), and unlisted: without a creator, and with every
 * member of the team in it, as whoever joins the team from then on is (the trigger
 * `team_followers`). With `follows`, a circle's, it follows the template, and admins alone
 * manage it (rule 29); without, a local group's, it is its own, which its lead manages.
 */
async function copyInto(
  template: Prisma.GroupGetPayload<{ select: typeof TEMPLATE_COPY }>,
  teamId: string,
  follows: boolean,
) {
  const members = await prisma.membership.findMany({
    where: { groupId: teamId, status: 'member' },
    select: { userId: true },
  })
  return createAtFreeAddress(template.kind, template.name, (slug) =>
    prisma.group.create({
      data: {
        ...copyOf(template, follows),
        name: template.name,
        slug,
        description: template.description,
        teamId,
        starter: true,
        followsId: follows ? template.id : undefined,
        memberships: { create: members.map(({ userId }) => ({ userId, status: 'member' })) },
      },
      select: { id: true },
    }),
  )
}

/** What a project that follows a template takes of it as it changes (rule 67). */
const FOLLOWED = {
  name: true,
  description: true,
  commitment: true,
  resources: true,
  tasks: {
    orderBy: taskOrder,
    select: {
      id: true,
      position: true,
      title: true,
      body: true,
      everyone: true,
      several: true,
      steps: { orderBy: taskStepOrder, select: { title: true } },
    },
  },
} satisfies Prisma.GroupSelect

/**
 * Rule 67: brings every project that follows this group, a template, in step with it, each in a
 * transaction of its own: its name, description, time and resources, and its tasks in the
 * template's order, each by the template's task that it follows. A task it lacks is added; one
 * whose template's task went goes, with who did it, and so does one that follows none. One that
 * stays keeps what its own people did of it: who has it, done or not and where its result is,
 * who has done it for themselves, and the ticks of the steps whose lines stayed (`stepsAfter`);
 * made one for everyone, it is nobody's and not done, as rule 45 says. The hub's lines of a
 * task given, taken off or removed are written of the template's alone, which nobody is in.
 * Called after whatever changes a group's texts or tasks (its photo: `setPagePhoto`): of a
 * group that nothing follows, it changes nothing.
 */
export async function syncFollowers(templateId: string): Promise<void> {
  const followers = await prisma.group.findMany({
    where: { followsId: templateId },
    select: {
      id: true,
      tasks: {
        select: {
          id: true,
          followsId: true,
          everyone: true,
          steps: { orderBy: taskStepOrder, select: { id: true, title: true } },
          _count: { select: { people: true } },
        },
      },
    },
  })
  if (followers.length === 0) return
  const template = await prisma.group.findUnique({ where: { id: templateId }, select: FOLLOWED })
  if (!template) return
  const { tasks, ...texts } = template
  const kept = tasks.map(({ id }) => id)
  for (const follower of followers) {
    const own = new Map(follower.tasks.map((task) => [task.followsId, task]))
    await prisma.$transaction([
      prisma.group.update({ where: { id: follower.id }, data: texts }),
      prisma.task.deleteMany({
        where: { groupId: follower.id, OR: [{ followsId: null }, { followsId: { notIn: kept } }] },
      }),
      ...tasks.map(({ id, steps, everyone, several, ...task }) => {
        const lines = steps.map(({ title }) => title).join('\n')
        const mine = own.get(id)
        if (!mine) {
          return prisma.task.create({
            data: {
              ...task,
              everyone,
              several,
              groupId: follower.id,
              followsId: id,
              steps: { create: stepRows(lines) },
            },
          })
        }
        const becomes = everyone && !mine.everyone
        return prisma.task.update({
          where: { id: mine.id },
          data: {
            ...task,
            everyone,
            several: !everyone && (several || mine._count.people > 1),
            steps: stepsAfter(mine.steps, lines),
            ...(becomes && { people: { deleteMany: {} }, done: false }),
          },
        })
      }),
    ])
  }
}

/** The local teams that `npm run copy-template` gives a template's project, in the hub's words. */
export const TEAMS_OF = { circles: 'local_community', groups: 'local_group' } as const

/**
 * Rule 67: the local teams that were there before a template was picked get a project of it by
 * hand alone (`npm run copy-template`). Of the template at this address, hidden or not, each
 * team of this kind that is not hidden and has no project of the template's kind and name yet,
 * ended or not, gets one as a new one of its kind does (`copyInto`): a circle's follows the
 * template, a group's is its own; with the team's members in it; nobody is emailed of it. The template's name and the teams that get one, by
 * name; with `write` false, nothing is made, and the teams are those that would get one. Null
 * where no template stands at that address.
 */
export async function copyTemplateToTeams(
  slug: string,
  kind: (typeof TEAMS_OF)[keyof typeof TEAMS_OF],
  write: boolean,
): Promise<{ template: string; teams: string[] } | null> {
  const template = await prisma.group.findFirst({
    where: { slug, template: true, kind: { in: [...PROJECTS] } },
    select: TEMPLATE_COPY,
  })
  if (!template) return null
  const teams = await prisma.group.findMany({
    where: {
      kind,
      hidden: false,
      projects: { none: { kind: template.kind, name: template.name } },
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: { id: true, name: true },
  })
  if (write) for (const team of teams) await copyInto(template, team.id, kind === 'local_community')
  return { template: template.name, teams: teams.map(({ name }) => name) }
}

/**
 * Rule 48: what makes a local community a local group, as the statements of a transaction: it
 * is one, joined with one click as before, named as a local group is where it kept its
 * circle's name (`localGroupName`: "Asheville circle" → "Asheville for a Pause"; since
 * 2026-12-01), with this lead, who is a member of it (whoever is
 * outside the hub is invited with that: rule 24). Its members stay team members, and edit
 * its texts no more: its lead manages it (rule 39). A request of the community's that waits is
 * settled. Its starter projects, which followed their templates, end as done and follow nothing
 * any more: past projects of the group, which keep all they had (rule 67; since 2026-12-15,
 * Simon's ask); once the transaction is done, the caller gives the group its own
 * (`startGroupProjects`).
 * Nothing changes for anything but a local community.
 */
export function makeLocalGroup(
  { id: groupId, name }: { id: string; name: string },
  leadId: string,
  deciderId: string,
  db: Db = prisma,
) {
  return [
    db.group.updateMany({
      where: { id: groupId, kind: 'local_community' },
      data: { kind: 'local_group', leadId, name: localGroupName(name) },
    }),
    db.task.updateMany({
      where: { group: { teamId: groupId, followsId: { not: null } } },
      data: { followsId: null },
    }),
    db.group.updateMany({
      where: { teamId: groupId, followsId: { not: null }, ended: null },
      data: { ended: 'done' },
    }),
    db.group.updateMany({
      where: { teamId: groupId, followsId: { not: null } },
      data: { followsId: null, starter: false },
    }),
    ...admit(leadId, groupId, deciderId, db),
    db.request.updateMany({
      where: { kind: 'local_group', groupId, status: 'pending' },
      data: { status: 'accepted', decidedAt: new Date(), decidedById: deciderId },
    }),
  ]
}

/**
 * Rules 11, 48: an admin makes a member of a group its lead, beside them in Manage ("Make
 * lead"; since 2026-11-29, in place of the lead's email in Admin): of what has a lead
 * (lib/kinds.ts, `hasLead`: a local group, a national team, a project joined by application;
 * and a project that kept its lead when it came to be joined with one click, those of
 * 2026-11-30), its lead from then on, the one before staying a member; of a local community,
 * which has none, its lead, which makes it a local group (`makeLocalGroup`). A trial team member is a team
 * member with that, and whoever is outside the hub is invited (`admit`; rules 24, 41). Not in a
 * template, which nobody is in (rule 30). Of a sub-team also whoever leads its parent (rule 76).
 * True; false, changing nothing, for anybody else, for whoever is no member of it or leads it
 * already, and for anything else. The action then brings their Discord roles up to date, which an
 * invitation may change.
 */
export async function setLead(person: Person, groupId: string, userId: string): Promise<boolean> {
  if (!inHub(person)) return false
  // Admins; of a sub-team also whoever leads its parent (rule 76).
  const names = isAdmin(person)
    ? {}
    : ({ kind: 'sub_team', parent: { leadId: person.id } } as const)
  const made = await prisma.$transaction(async (tx) => {
    const group = await tx.group.findFirst({
      where: {
        id: groupId,
        ...names,
        template: false,
        OR: [{ leadId: null }, { leadId: { not: userId } }],
        // Whom a parent's lead names is in the hub: admins alone invite (rule 24).
        memberships: {
          some: { userId, status: 'member', ...(!isAdmin(person) && { user: IN_HUB }) },
        },
      },
      select: { kind: true, byApplication: true, leadId: true, name: true },
    })
    if (!group) return false
    const circle = group.kind === 'local_community'
    if (!circle && !hasLead(group) && group.leadId === null) return false
    const statements = circle
      ? makeLocalGroup({ id: groupId, name: group.name }, userId, person.id, tx)
      : [
          tx.group.updateMany({ where: { id: groupId }, data: { leadId: userId } }),
          ...admit(userId, groupId, person.id, tx),
        ]
    for (const statement of statements) await statement
    return circle ? 'group' : true
  })
  // Rule 67: a local community that became a local group gets the group's own starter projects.
  if (made === 'group') await startGroupProjects(groupId)
  return made !== false
}

/**
 * Rules 11, 47: an admin sets, of these what it is given (lib/manage.ts, `changed`): a group's
 * address; whether it is hidden (rule 14); and of a project whether it is listed for everyone
 * (never a team's or a template), its place among the recommended ones (null: none), whether
 * it is a template, and the line on what it is a template for (rule 47; not of a project nobody
 * joins). A project nobody joins is never hidden (rule 11). Listing a project settles its request
 * to be listed, if one waits; unlisting it makes it one that is joined with one click (rule 63;
 * since 2026-11-30), where an application that waits still waits, for whoever manages it to
 * decide; making it a template takes that request away, as ending it does
 * (rule 35; since 2026-11-29), and leaves its listing and its place as they were, for when it
 * is no template again. Making a template none takes it out of what new local teams get (rule
 * 67). Nobody is in a template (rule 30): a project that somebody has a part
 * in (`InIt`) is made none, and nothing it was given is set (since 2026-11-29; before, from
 * that morning on, making one ended every membership of it, its creator's too, and its
 * applications, without a word). Of one that nobody is in, the applications it rejected go,
 * so that a template has no memberships. Returns where it now is. Its lead is `setLead`'s.
 * 'has-people' for a project that somebody has a part in, 'address-taken' if another group
 * has the address, null for anybody but an admin: each changes nothing.
 */
export async function updateSettings(
  person: Person,
  groupId: string,
  { slug, hidden, listed, recommended, template, templateLine }: Partial<Settings>,
): Promise<GroupPlace | 'has-people' | 'address-taken' | null> {
  if (!isAdmin(person)) return null
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: { ...PLACE, enrolls: true, teamId: true },
  })
  if (!group) return null
  const has = projectSettingsOf(group)
  const lists = has === 'all' ? listed : undefined
  const waiting = { kind: 'listing', groupId, status: 'pending' } as const
  const makes = has !== null && template === true && !group.template
  if (makes && hasPeople(await inGroup(groupId))) return 'has-people'
  try {
    await prisma.$transaction([
      prisma.group.update({
        where: { id: groupId },
        data: {
          slug,
          hidden: group.enrolls === null ? hidden : undefined,
          template: has ? template : undefined,
          templateLine: has ? templateLine : undefined,
          // Rule 67: no new local team gets a project of what is no template any more.
          forNewCircles: template === false ? false : undefined,
          forNewGroups: template === false ? false : undefined,
          listed: lists,
          // Shared with only the people its creator invites, it is joined with one click (63).
          byApplication: lists === false ? false : undefined,
          recommended: has === 'all' ? recommended : undefined,
        },
      }),
      ...(lists
        ? [
            prisma.request.updateMany({
              where: waiting,
              data: { status: 'accepted', decidedAt: new Date(), decidedById: person.id },
            }),
          ]
        : []),
      ...(makes
        ? [
            prisma.request.deleteMany({ where: waiting }),
            prisma.membership.deleteMany({ where: { groupId, status: 'rejected' } }),
          ]
        : []),
    ])
  } catch (error) {
    // P2002: the address is another group's. P2025: the group has just been removed.
    if (isCode(error, 'P2002')) return 'address-taken'
    if (isCode(error, 'P2025')) return null
    throw error
  }
  return {
    kind: group.kind,
    slug: slug ?? group.slug,
    template: (has ? template : undefined) ?? group.template,
  }
}

/**
 * Rule 11: an admin takes a group out of the hub, with all that hangs on it: its tasks, its
 * memberships and applications, its members' progress, and a team's projects.
 * Returns its kind; null, removing nothing, for anybody else and for a project nobody joins.
 * The action then has the bot delete its Discord role, where it has one from before.
 */
export async function removeGroup(person: Person, groupId: string): Promise<GroupKind | null> {
  if (!isAdmin(person)) return null
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: { kind: true, enrolls: true },
  })
  if (!group || group.enrolls !== null) return null
  await prisma.group.deleteMany({ where: { id: groupId } })
  return group.kind
}
