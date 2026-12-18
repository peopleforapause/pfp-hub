import type { Ending, MembershipStatus, Prisma } from '@/generated/prisma/client'
import { dayOfDate, hubToday } from '@/lib/days'
import { carriesDiscord, PROJECTS, TEAMS } from '@/lib/kinds'
import { teamName } from '@/lib/teams'
import { nameTooLong } from '@/lib/text'
import { CARRIES } from './discord'
import {
  countWaiting,
  shownTask,
  taskOrder,
  taskPeopleOrder,
  taskState,
  taskStepOrder,
} from './groups'
import { eventOf, nextEvent, nextEventOf, shownEvents, type GroupEvent } from './events'
import { PHOTO, photoPathOf } from './page-photos'
import { COPIED, copyOf, createAtFreeAddress, isCode, PLACE, type GroupPlace } from './manage'
import { noteDone, noteTask } from './messages'
import type { Person } from './people'
import { prisma } from './prisma'
import { byName, namesFor } from './profiles'
import {
  canManage,
  FOR_EVERYONE,
  IN_HUB,
  inHub,
  isAdmin,
  MANAGED,
  managedBy,
  statusIn,
  visibleTo,
  writesTo,
} from './rules'

// Projects (the project ",create hub v2", Spec 12 and 14; P 14 to 16; rules 29 to 38 of
// data/rules.ts): what the tab Projects lists, a project's page with its tasks and its events,
// creating one, asking to list it, ending it, its tasks for one or several people, and the
// ticks of every task's steps. Joining, applying and leaving are data/memberships.ts, a
// member's done mark on a task for everyone data/progress.ts, what Manage changes
// data/manage.ts, and a group's events data/events.ts.

const ONLY_PROJECTS = { kind: { in: [...PROJECTS] } } satisfies Prisma.GroupWhereInput

// Rule 30: what a card says of a project, to anyone who may see it.
const cardFields = {
  // Its kind, and who manages it (rule 29).
  ...MANAGED,
  id: true,
  name: true,
  slug: true,
  /** Its first paragraph is the line on its card. */
  description: true,
  commitment: true,
  byApplication: true,
  enrolls: true,
  listed: true,
  recommended: true,
  ended: true,
  hidden: true,
} satisfies Prisma.GroupSelect

// Rule 2: the person's own part in a project: their membership, their tasks that are not
// done, their progress on its tasks for everyone; and whether it waits to be listed (rule 34).
const ownPart = (person: Person) =>
  ({
    memberships: { where: { userId: person.id }, select: { status: true } },
    requests: { where: { kind: 'listing', status: 'pending' }, select: { id: true } },
  }) satisfies Prisma.GroupSelect

/** A task of the person's that is not done: one they have, of one or several people. */
const ownOpen = (person: Person) =>
  ({ people: { some: { userId: person.id } }, done: false }) satisfies Prisma.TaskWhereInput

const ownProgress = (person: Person) =>
  ({ where: { userId: person.id }, select: { doneAt: true } }) satisfies Prisma.Task$progressArgs

/** The team a project is of, as its card and page name it: a sub-team with its parent (rule 76). */
type Team = { name: string; slug: string; kind: (typeof TEAMS)[number] }

export type ProjectCard = Omit<
  Prisma.GroupGetPayload<{ select: typeof cardFields }>,
  'leadId' | 'creatorId' | 'followsId' | 'team' | 'managers'
> & {
  team: Team | null
  /** The person's own status in it: a member (of a project nobody joins, whom it enrolls), or waiting. */
  membership: Extract<MembershipStatus, 'member' | 'pending'> | null
  /** Its creator has asked to list it for everyone, and the request waits (rule 34). */
  listing: boolean
  /** The day of its next event, today's or ahead (rule 71); null for none. */
  nextEvent: string | null
  /**
   * The first of the person's own tasks in it that is not done (`ProjectTask['toDo']`): of one
   * or several people one they have, or, of a member, a task for everyone they have not done.
   */
  task: string | null
  /** One of the person's own: they are in it, wait on it, created or lead it, or have a task in it. */
  mine: boolean
  /** The applications that wait; null unless the person manages it. */
  waiting: number | null
}

/**
 * What the pages of the tab Projects list (P 14; rule 30), each by name unless said otherwise:
 * `yours`, the person's own that have not ended, Get started first; `yoursPast`, their own that have ended; `recommended`, the recommended
 * ones they are not in, in their order; `national`, every project listed for everyone that has
 * not ended, the recommended first; `past`, for admins alone (null for anybody else), what has
 * ended of the listed ones and their own. A team's project is in none of the lists but the
 * person's own, and a template in none.
 */
export type ProjectLists = Record<
  'yours' | 'yoursPast' | 'recommended' | 'national',
  ProjectCard[]
> & {
  past: ProjectCard[] | null
}

export async function listProjects(person: Person): Promise<ProjectLists> {
  if (!inHub(person)) return { yours: [], yoursPast: [], recommended: [], national: [], past: null }
  const own: Prisma.GroupWhereInput[] = [
    { memberships: { some: { userId: person.id, status: { in: ['pending', 'member'] } } } },
    { creatorId: person.id },
    { leadId: person.id },
    { tasks: { some: ownOpen(person) } },
    FOR_EVERYONE,
  ]
  const cards = await cardsOf(person, { OR: [{ listed: true }, ...own] })
  const first = (card: ProjectCard) => (card.enrolls === 'everyone' ? 0 : 1)
  const place = (card: ProjectCard) => card.recommended ?? Infinity
  const listed = cards.filter((card) => card.listed && card.enrolls === null)
  return {
    yours: cards.filter((card) => card.mine && !card.ended).sort((a, b) => first(a) - first(b)),
    yoursPast: cards.filter((card) => card.mine && card.ended),
    recommended: listed
      .filter((card) => card.recommended !== null && !card.ended && !card.mine)
      .sort((a, b) => place(a) - place(b)),
    national: listed.filter((card) => !card.ended).sort((a, b) => place(a) - place(b)),
    past: isAdmin(person) ? cards.filter((card) => card.ended) : null,
  }
}

/**
 * Rule 30: a team's projects as the team's page lists them (P 19): all of them that the
 * person may see, also those they have no part in, by name, those that have ended last. None
 * for a team that is hidden from them.
 */
export async function listTeamProjects(person: Person, teamSlug: string): Promise<ProjectCard[]> {
  if (!inHub(person)) return []
  const cards = await cardsOf(person, { team: { slug: teamSlug, AND: [visibleTo(person)] } })
  const place = (card: ProjectCard) => (card.ended ? 1 : 0)
  return cards.sort((a, b) => place(a) - place(b))
}

/**
 * The projects that pass `where`, of those the person may see, by name, as cards. Never a
 * template, which stands in no list (rule 30): Resources has the templates.
 */
async function cardsOf(person: Person, where: Prisma.GroupWhereInput): Promise<ProjectCard[]> {
  const today = hubToday()
  const rows = await prisma.group.findMany({
    where: { ...ONLY_PROJECTS, template: false, AND: [visibleTo(person), where] },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: {
      ...cardFields,
      ...ownPart(person),
      team: {
        select: {
          name: true,
          slug: true,
          kind: true,
          leadId: true,
          // Its name, which the card adds, and who manages the project too (rule 76).
          parent: { select: { name: true, leadId: true } },
        },
      },
      tasks: {
        where: { OR: [{ everyone: true }, ownOpen(person)] },
        orderBy: taskOrder,
        select: { id: true, title: true, ...taskState, progress: ownProgress(person) },
      },
      events: nextEvent(today),
    },
  })
  const waiting = await countWaiting(
    rows.filter((row) => canManage(person, row)).map(({ id }) => id),
  )
  return rows.map((row): ProjectCard => {
    const { memberships, requests, tasks, events, leadId, creatorId, team, ...rest } = row
    const { managers: _managers, followsId: _follows, ...card } = rest
    const status = statusIn(row, memberships)
    const membership = status === 'rejected' ? null : status
    const own = tasks.filter((task) => !task.everyone)
    // Of a task for everyone, a member's own that they have not done; of any other, the
    // person's own that is not done, which is all the query read of them.
    const toDo = tasks
      .map(shownTask)
      .find((task) => (task.everyone ? membership === 'member' && !task.done : true))
    const leads = leadId === person.id || creatorId === person.id
    return {
      ...card,
      team: team && { name: teamName(team), slug: team.slug, kind: team.kind as Team['kind'] },
      membership,
      listing: requests.length > 0,
      nextEvent: nextEventOf(events),
      task: toDo?.title ?? null,
      mine: membership !== null || leads || own.length > 0,
      waiting: canManage(person, row) ? (waiting.get(row.id) ?? 0) : null,
    }
  })
}

// Rule 31: a project's page, to whoever opens it, with the person's own part in it and in
// its team, and its events of the hub's `today` (rule 71).
const pageFields = (person: Person, today: string) =>
  ({
    ...cardFields,
    ...ownPart(person),
    teamId: true,
    template: true,
    // Rule 67: of a template, which new local teams get a project of it, and how many follow it.
    forNewCircles: true,
    forNewGroups: true,
    _count: { select: { followers: true } },
    expectations: true,
    /** What its apply page asks (lib/applications.ts). */
    questions: true,
    resources: true,
    instructions: true,
    discordChannelId: true,
    discordRoleId: true,
    photo: PHOTO,
    creator: { select: { id: true, name: true } },
    lead: { select: { id: true, name: true } },
    team: {
      select: {
        name: true,
        slug: true,
        kind: true,
        leadId: true,
        // Its name, which the page adds, and who manages the project too (rule 76).
        parent: { select: { name: true, leadId: true } },
        discordChannelId: true,
        ...CARRIES,
        memberships: { where: { userId: person.id, status: 'member' }, select: { id: true } },
      },
    },
    tasks: {
      orderBy: taskOrder,
      select: {
        id: true,
        title: true,
        body: true,
        result: true,
        due: true,
        steps: {
          orderBy: taskStepOrder,
          select: {
            id: true,
            title: true,
            done: true,
            // The person's own tick, of a step of a task for everyone (rule 8).
            ticks: { where: { userId: person.id }, select: { userId: true } },
          },
        },
        several: true,
        people: {
          orderBy: taskPeopleOrder,
          select: { user: { select: { id: true, name: true } } },
        },
        ...taskState,
        progress: ownProgress(person),
      },
    },
    events: shownEvents(today),
  }) satisfies Prisma.GroupSelect

type PageRow = Prisma.GroupGetPayload<{ select: ReturnType<typeof pageFields> }>

/**
 * A project's task as its pages show it (Spec 14.1; P 15.2): for one person, several, or, since
 * 2026-12-10, for everyone (`everyone`; the vault's item "consider revamping projects so it's
 * not project level quest vs collab but task level"), in the one format of a task since round 2
 * there (Spec 7): a task for everyone is nobody's (`people`, `several`, `result` count for
 * nothing of it), and its done mark and its steps' ticks are the person's own.
 */
export type ProjectTask = {
  id: string
  title: string
  /** The how-to, on the task's own page. */
  body: string
  /** Everyone does it: nobody claims it, and each member marks it done for themselves (rule 8). */
  everyone: boolean
  /**
   * Of a task for everyone, whether the person has done it (rule 8); of any other, whether it
   * is done, for all its people.
   */
  done: boolean
  /**
   * Where its result is, as whoever marked it done wrote it (markdown; empty: nothing
   * written). Null of a task for everyone, and for whoever is no member of the project and does
   * not manage it (rule 31).
   */
  result: string | null
  /** The day it is due (lib/days.ts), which whoever manages the project sets; null: none. */
  due: string | null
  /** Whether that is the hub's day (lib/format.ts, `dueLabel`: "Due today"). */
  dueToday: boolean
  /**
   * Its steps, short lines to tick, in their order (the vault's project ",get protest project
   * template live on the hub", Spec 17): whoever has it ticks them, and whoever manages the
   * project (`tickTaskStep`); of a task for everyone each member their own, and `done` is the
   * person's own tick.
   */
  steps: { id: string; title: string; done: boolean }[]
  /**
   * Whose it is: its people, in the order they got it (rule 36), `you` the person's own place;
   * none: it is unclaimed, or for everyone.
   */
  people: { id: string; name: string; you: boolean }[]
  /** Several people can claim it (rule 36), as whoever manages the project ticked it. */
  several: boolean
  /** The person is one of its people. */
  mine: boolean
  /**
   * The person may claim it (rule 36): they are a member of the project, which runs and is no
   * template, and it is not done, not theirs, and has nobody yet, or several people can claim it.
   */
  claims: boolean
  /**
   * It is the person's to do, in a project that runs and is no template: of a task for
   * everyone, a member's who has not done it; of any other, theirs while it is not done. Its
   * line stands out in the list, and the next one is offered once one is done.
   */
  toDo: boolean
}

/** How a member manages a project, as its members say it (`ProjectPage['members']`). */
export type Manages = 'lead' | 'manager' | null

/** Where those who manage a project stand among its members: its lead, then its managers. */
const MANAGES_FIRST = { lead: 0, manager: 1, none: 2 } as const

export type ProjectPage = ProjectCard &
  Pick<PageRow, 'expectations' | 'questions' | 'resources' | 'creator' | 'lead'> & {
    tasks: ProjectTask[]
    /**
     * Its events whose day has not passed, the nearest first, then those without a day (rule
     * 71); none of a template, which keeps none, nor of a project that has ended.
     */
    events: GroupEvent[]
    /**
     * Its members who are in the hub, by name (rule 31); null for a project nobody joins, which
     * has no members, and for a template, which nobody is in (rule 30). `messaging`:
     * "Message" stands beside them (rule 62). `manages`: they manage it (rule 29), as the lead
     * an admin named for it (`lead`) or else as its creator, its team's lead or a manager
     * (`manager`); an admin, who manages every project, only as one of those. Those who manage
     * it come first, its lead before them (since 2026-12-04).
     */
    members: { id: string; name: string; messaging: boolean; manages: Manages }[] | null
    /**
     * Null unless the person is a member or manages it (rule 31), and of a template, which
     * keeps nothing for members (since 2026-11-29).
     */
    instructions: string | null
    /**
     * The Discord channel its members have: its own where it is listed for everyone, its
     * team's where it is a team's, of what carries one (Spec 17: what has its Discord role from
     * before; lib/kinds.ts, `carriesDiscord`). Null where it has none, and for whoever is no
     * member of it, or of its team.
     */
    discord: { name: string; channelId: string | null } | null
    canManage: boolean
    /** Whether the person adds its events (rule 71): they manage it, and it runs and is no template. */
    addsEvents: boolean
    /**
     * How the person gets in, where they are not in and it takes people: with one click
     * (`join`), by application (`apply`), through its team first (`team`: rule 32), or as an
     * admin at once where others apply (`admin`: rule 17). Null otherwise.
     */
    way: 'join' | 'apply' | 'team' | 'admin' | null
    /** Whether Leave is theirs (rule 21): `lead` for its lead, who hands it over first. */
    leave: 'member' | 'lead' | null
    /** Its creator gives its address to whoever may see it: unlisted, and no team's (rule 30). */
    invites: boolean
    /** The person may end it (rule 35). */
    canEnd: boolean
    /**
     * It is a template, which nobody is in (rule 30): its page has "Use this template" (the
     * vault's project ",get protest project template live on the hub", Spec 14.5).
     */
    template: boolean
    /** It follows a template (rule 67), whose tasks nobody changes here. */
    follows: boolean
    /** Of a template, for whoever manages it: what new local teams get of it (rule 67). */
    starter: Starter | null
    /** The address of the photo across the head of its page (rule 74); null for none. */
    photo: string | null
  }

/**
 * Rules 30 and 31: one project's page, for whoever may open it: all of it, and of what is its
 * members' what the person is one for. Null for anything else.
 */
export async function getProject(person: Person, slug: string): Promise<ProjectPage | null> {
  if (!inHub(person)) return null
  const today = hubToday()
  const row = await prisma.group.findFirst({
    where: { slug, ...ONLY_PROJECTS, AND: [visibleTo(person)] },
    select: pageFields(person, today),
  })
  return row ? pageOf(person, row, today) : null
}

async function pageOf(person: Person, row: PageRow, today: string): Promise<ProjectPage> {
  const { memberships, requests, tasks, events, team, managers, ...rest } = row
  const { leadId, creatorId, teamId: _teamId, template, instructions, followsId, ...more } = rest
  const { forNewCircles, forNewGroups, _count, ...page } = more
  // Rule 29: who manages it, besides admins, as its members say it, of a sub-team's also its
  // parent's lead (76); of one that follows a template, nobody (rule 67).
  const heads = [creatorId, team?.leadId, team?.parent?.leadId]
  const managing = new Set(followsId ? [] : [...heads, ...managers.map(({ userId }) => userId)])
  const managesOf = (id: string): Manages =>
    id === leadId ? 'lead' : managing.has(id) ? 'manager' : null
  const { discordChannelId: _channel, discordRoleId: _role, photo, ...shownPage } = page
  // Nobody joins a template, nor applies to it: it expects and asks nothing (since 2026-11-29),
  // and what it has of both stays stored, for when it is no template again.
  const { expectations, questions } = template ? { expectations: '', questions: '' } : shownPage
  // Nobody is in a template (rule 30): a project that somebody is in is made none (rule 47;
  // since 2026-11-29; that morning making one ended its memberships, and before, whoever was in
  // it, its creator among them, kept a membership without part in it), and its page is read,
  // not joined.
  const status = template ? null : statusIn(row, memberships)
  const membership = status === 'rejected' ? null : status
  const isMember = membership === 'member'
  const manages = canManage(person, row)
  const runs = !row.ended && !template
  const isMine = (task: { everyone: boolean; people: { user: { id: string } }[] }) =>
    !template && !task.everyone && task.people.some(({ user }) => user.id === person.id)
  const own = tasks.filter((task) => isMine(task) && !task.done)
  const taskOf = (one: (typeof tasks)[number]): ProjectTask => {
    const { people, several, result, due, steps, ...task } = shownTask(one)
    const mine = isMine(one)
    return {
      ...task,
      people: task.everyone
        ? []
        : people.map(({ user }) => ({
            id: user.id,
            name: named(user),
            you: user.id === person.id,
          })),
      several: !task.everyone && several,
      result: !task.everyone && (isMember || manages) ? result : null,
      due: dayOfDate(due),
      dueToday: dayOfDate(due) === today,
      steps: steps.map(({ ticks, ...step }) => ({
        ...step,
        done: task.everyone ? ticks.length > 0 : step.done,
      })),
      mine,
      claims:
        isMember &&
        runs &&
        !task.everyone &&
        !task.done &&
        !mine &&
        (several || people.length === 0),
      toDo: runs && !task.done && (task.everyone ? isMember : mine),
    }
  }
  const joined = row.enrolls === null && isMember
  const inTeam = team !== null && team.memberships.length > 0
  const takes = row.enrolls === null && !row.ended && !template && !isMember
  const stands = !row.listed && team === null && row.enrolls === null && !template && !row.ended
  // Its members who are in the hub (since 2026-12-10; before, a collab's, also those outside
  // the hub, and a quest's who were in it for whoever had messaging: M 2.3, 34).
  const lists = !template && row.enrolls === null
  const named = await namesFor(person)
  const members = lists
    ? await prisma.membership.findMany({
        where: { groupId: row.id, status: 'member', user: IN_HUB },
        select: {
          user: { select: { id: true, name: true, standing: true, isAdmin: true, email: true } },
        },
      })
    : null
  let way: ProjectPage['way'] = null
  if (takes && person.isAdmin && row.byApplication) way = 'admin'
  else if (takes && membership === null && !row.hidden) {
    if (team && !inTeam) way = 'team'
    else if (!row.byApplication) way = 'join'
    else if (leadId !== person.id) way = 'apply'
  }
  const { creator, lead } = shownPage
  return {
    ...shownPage,
    creator: creator && { id: creator.id, name: named(creator) },
    lead: lead && { id: lead.id, name: named(lead) },
    expectations,
    questions,
    team: team && { name: teamName(team), slug: team.slug, kind: team.kind as Team['kind'] },
    membership,
    listing: requests.length > 0,
    nextEvent: runs ? dayOfDate(events.find(({ day }) => day !== null)?.day ?? null) : null,
    events: runs ? events.map(eventOf) : [],
    tasks: tasks.map(taskOf),
    task: own[0]?.title ?? null,
    mine: membership !== null || leadId === person.id || creatorId === person.id || own.length > 0,
    waiting: manages ? ((await countWaiting([row.id])).get(row.id) ?? 0) : null,
    members:
      members &&
      members
        .map(({ user }) => ({
          id: user.id,
          name: named(user),
          messaging: writesTo(person, user),
          manages: managesOf(user.id),
        }))
        .sort(
          (a, b) =>
            MANAGES_FIRST[a.manages ?? 'none'] - MANAGES_FIRST[b.manages ?? 'none'] || byName(a, b),
        ),
    instructions: !template && (isMember || manages) ? instructions : null,
    discord: !joined
      ? null
      : carriesDiscord(row)
        ? { name: row.name, channelId: row.discordChannelId }
        : team && inTeam && carriesDiscord(team)
          ? { name: team.name, channelId: team.discordChannelId }
          : null,
    canManage: manages,
    addsEvents: manages && runs,
    way,
    leave: !joined ? null : leadId === person.id ? 'lead' : 'member',
    invites: stands && creatorId === person.id,
    canEnd: manages && row.enrolls === null && !template && !row.ended,
    template,
    follows: followsId !== null,
    starter:
      template && manages
        ? starterOf({ forNewCircles, forNewGroups, followers: _count.followers })
        : null,
    photo: photoPathOf(photo),
  }
}

export type Template = {
  slug: string
  name: string
  kind: (typeof PROJECTS)[number]
  /** It is one: its pages are below /templates/ (`groupPath`). */
  template: true
  description: string
  resources: string
  /** What it brings along: the titles of its tasks. */
  tasks: string[]
  /** The line on what it is a template for, which a copy does not get. */
  templateLine: string
  /** Hidden (rule 14: itself, or its team): it shows to whoever manages it alone. */
  hidden: boolean
  /** The person manages it (rule 29): Manage beside its card. */
  manages: boolean
}

/**
 * Rules 14 and 30: the templates that show to the person, by name, a hidden one to whoever
 * manages it: what Resources lists, as cards, and what "Create from template" offers, with
 * what it copies of each and the line on what it is a template for (Spec 14.4; the vault's
 * project ",get protest project template live on the hub", Spec 14 to 14.8).
 */
export async function listTemplates(person: Person): Promise<Template[]> {
  if (!inHub(person)) return []
  const templates = await prisma.group.findMany({
    where: { ...ONLY_PROJECTS, template: true, AND: [visibleTo(person)] },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: {
      ...MANAGED,
      slug: true,
      name: true,
      description: true,
      resources: true,
      templateLine: true,
      hidden: true,
      team: {
        select: { leadId: true, hidden: true, parent: { select: { leadId: true, hidden: true } } },
      },
      tasks: { orderBy: taskOrder, select: { title: true } },
    },
  })
  return templates.map((row) => ({
    slug: row.slug,
    name: row.name,
    kind: row.kind as Template['kind'],
    template: true,
    description: row.description,
    resources: row.resources,
    tasks: row.tasks.map(({ title }) => title),
    templateLine: row.templateLine,
    // Hidden with its team, and with the team that team is part of (rules 14, 76).
    hidden: row.hidden || row.team?.hidden === true || row.team?.parent?.hidden === true,
    manages: canManage(person, row),
  }))
}

/**
 * Rules 5 and 7: the projects nobody joins, for admins: Get started, which everyone in the hub
 * is in, and which "Advanced" leads to the Manage of. Null for anybody else.
 */
export async function listEnrolling(person: Person) {
  if (!isAdmin(person)) return null
  const projects = await prisma.group.findMany({
    where: { ...ONLY_PROJECTS, enrolls: { not: null } },
    orderBy: [{ enrolls: 'asc' }, { name: 'asc' }],
    select: { slug: true, name: true, enrolls: true },
  })
  return projects.flatMap(({ enrolls, ...project }) => (enrolls ? [{ ...project, enrolls }] : []))
}

/**
 * Rule 67: what new local teams get of a template, which the lines at the top of its page, its
 * Manage and its task form say (components/starter-lines.tsx); null where it is for none.
 */
export type Starter = { circles: boolean; groups: boolean; followers: number }

export function starterOf({
  forNewCircles: circles,
  forNewGroups: groups,
  followers,
}: {
  forNewCircles: boolean
  forNewGroups: boolean
  followers: number
}): Starter | null {
  return circles || groups || followers > 0 ? { circles, groups, followers } : null
}

/** Rule 67: a template that admins may pick for new local teams, as Advanced lists it. */
export type StarterTemplate = {
  slug: string
  name: string
  kind: (typeof PROJECTS)[number]
  /** Every local circle created from now on gets a project that follows it. */
  circles: boolean
  /** Every local group made from now on gets a project of its own made from it. */
  groups: boolean
}

/** Which new local teams a pick of Advanced is for, and the column that holds it (rule 67). */
export const STARTER_PICKS = { circles: 'forNewCircles', groups: 'forNewGroups' } as const

/** Rule 67: what admins pick for new local teams: any template, hidden or not. */
const STARTER_TEMPLATES = { ...ONLY_PROJECTS, template: true } satisfies Prisma.GroupWhereInput

/**
 * Rule 67: every template, hidden or not, by name, each with whether every new local circle
 * gets a project that follows it, and whether every new local group gets a project made from
 * it: what Advanced offers admins to pick. Null for anybody but an admin.
 */
export async function listStarterTemplates(person: Person): Promise<StarterTemplate[] | null> {
  if (!isAdmin(person)) return null
  const rows = await prisma.group.findMany({
    where: STARTER_TEMPLATES,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: { slug: true, name: true, kind: true, forNewCircles: true, forNewGroups: true },
  })
  return rows.map(({ kind, forNewCircles, forNewGroups, ...row }) => ({
    ...row,
    kind: kind as StarterTemplate['kind'],
    circles: forNewCircles,
    groups: forNewGroups,
  }))
}

/**
 * Rule 67: an admin picks, by address, the templates that every new local circle, or every new
 * local group (`which`), gets a project of (`true`) and those it gets none of any more
 * (`false`): those of Advanced's form that its user changed (lib/manage.ts, `changed`), so that
 * a form that stood open takes back nothing another admin picked since. False, changing
 * nothing, for anybody but an admin.
 */
export async function pickStarterTemplates(
  person: Person,
  which: keyof typeof STARTER_PICKS,
  picks: Partial<Record<string, boolean>>,
): Promise<boolean> {
  if (!isAdmin(person)) return false
  const column = STARTER_PICKS[which]
  const slugs = (picked: boolean) => Object.keys(picks).filter((slug) => picks[slug] === picked)
  await prisma.$transaction([
    prisma.group.updateMany({
      where: { ...STARTER_TEMPLATES, slug: { in: slugs(true) } },
      data: { [column]: true },
    }),
    prisma.group.updateMany({
      where: { slug: { in: slugs(false) } },
      data: { [column]: false },
    }),
  ])
  return true
}

export type NewProject = {
  name: string
  description: string
  /** Ask to list it for everyone (rule 34): not for a team's project. */
  list: boolean
  /**
   * Listed, it is joined by application, else with one click (rule 63; since 2026-12-10, the
   * vault's item "consider revamping projects so it's not project level quest vs collab but
   * task level", Spec 5): asked with the listing, and nothing without it.
   */
  byApplication: boolean
  /** The address of the template it is created from, of the team it is a project of. */
  template: string | null
  team: string | null
}

/** Rule 33: the teams the person creates a project of: those they are a member of and see. */
const ownTeams = (person: Person) =>
  ({
    kind: { in: [...TEAMS] },
    memberships: { some: { userId: person.id, status: 'member' } },
    AND: [visibleTo(person)],
  }) satisfies Prisma.GroupWhereInput

/**
 * Rule 33: the teams whose project the person may create, by name, a sub-team with its parent's
 * (rule 76): what "Create a project" offers beside a private project and one listed for everyone
 * (the vault's project ",get protest project template live on the hub", Spec 14.7).
 */
export async function listOwnTeams(person: Person): Promise<{ slug: string; name: string }[]> {
  if (!inHub(person)) return []
  const teams = await prisma.group.findMany({
    where: ownTeams(person),
    select: { slug: true, name: true, parent: { select: { name: true } } },
  })
  return teams
    .map((team) => ({ slug: team.slug, name: teamName(team) }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.slug.localeCompare(b.slug))
}

/**
 * Rule 33: the person creates a project, with what its form held (the caller has checked the
 * values: lib/projects.ts): they are its creator and a member, and it is unlisted, and so
 * joined with one click, as a team's project is (rule 63; since 2026-11-30). From a
 * template that shows to them it takes the time, the resources and the tasks, a task with its
 * steps, none ticked, and no due date (since 2026-11-28), and a copy of its page's photo (rule
 * 74; since 2026-12-14); as a team's project it is created by
 * a member of that team. With `list`, the request to list it waits (rule 34), with how it is
 * joined once listed (`byApplication`). It is never a template, from a template neither: admins alone make one (rule 47:
 * `createTemplate`, and Template in Manage). One of the same name by the same person within
 * the last minute is the same form sent twice: that one is returned. Null, creating nothing,
 * for whoever is not in the hub, for a name longer than a name may be (`NAME_MAX` of
 * lib/text.ts), for a template that is none or does not show to them, and for a team that is
 * not one of theirs (`listOwnTeams`).
 */
export async function createProject(
  person: Person,
  project: NewProject,
): Promise<(GroupPlace & { id: string }) | null> {
  if (!inHub(person) || nameTooLong(project.name)) return null
  const template = project.template
    ? await prisma.group.findFirst({
        where: {
          slug: project.template,
          ...ONLY_PROJECTS,
          template: true,
          AND: [visibleTo(person)],
        },
        select: COPIED,
      })
    : null
  const team = project.team
    ? await prisma.group.findFirst({
        where: { slug: project.team, ...ownTeams(person) },
        select: { id: true },
      })
    : null
  if ((project.template && !template) || (project.team && !team)) return null
  const { name } = project
  const twin = await twinOf(person, name, false)
  if (twin) return twin
  return createAtFreeAddress('project', name, (slug) =>
    prisma.group.create({
      data: {
        ...(template ? copyOf(template) : {}),
        kind: 'project',
        name,
        slug,
        description: project.description,
        creatorId: person.id,
        teamId: team?.id,
        memberships: { create: { userId: person.id, status: 'member' } },
        requests:
          project.list && !team
            ? {
                create: {
                  kind: 'listing',
                  senderId: person.id,
                  byApplication: project.byApplication,
                },
              }
            : undefined,
      },
      select: { ...PLACE, id: true },
    }),
  )
}

/**
 * One of the same name that the person created within the last minute, a project or a
 * template: the same form sent twice.
 */
function twinOf(person: Person, name: string, template: boolean) {
  return prisma.group.findFirst({
    where: {
      creatorId: person.id,
      name,
      template,
      createdAt: { gte: new Date(Date.now() - 60_000) },
    },
    select: { ...PLACE, id: true },
  })
}

/** The email of a team's new project (rule 65): of the project, its team's name, and to whom. */
export type TeamEmails = {
  project: GroupPlace & { id: string; name: string }
  team: string
  to: { id: string; email: string }[]
}

/**
 * Rule 65: claims, once ever, the email that a team has a new project, to whoever else is a
 * member of the team and in the hub, but those who turned it off (`projectEmails`). "Create
 * project" calls it right after `createProject`, as its creator, and sends them after its
 * response. Null, claiming nothing, for anybody but its creator, for a project that is no
 * team's or whose team is hidden (its members see nothing of it), that is hidden, a template or
 * ended, and for one that was claimed before: the same form sent twice, and every team's
 * project of before 2026-12-01, which the migration `team_project_emails` marked. A project of a
 * sub-team's family that moves to another team of it (rule 76, `moveProject`) is not new there:
 * once per project is once ever. A sub-team whose parent is hidden is hidden with it.
 */
export async function claimTeamEmails(
  person: Person,
  projectId: string,
): Promise<TeamEmails | null> {
  if (!inHub(person)) return null
  const { count } = await prisma.group.updateMany({
    where: {
      id: projectId,
      creatorId: person.id,
      team: { is: { hidden: false, NOT: { parent: { is: { hidden: true } } } } },
      hidden: false,
      template: false,
      ended: null,
      teamEmailed: false,
    },
    data: { teamEmailed: true },
  })
  if (count === 0) return null
  const { team, ...project } = await prisma.group.findUniqueOrThrow({
    where: { id: projectId },
    select: {
      id: true,
      name: true,
      ...PLACE,
      team: { select: { id: true, name: true, parent: { select: { name: true } } } },
    },
  })
  const to = await prisma.user.findMany({
    where: {
      ...IN_HUB,
      id: { not: person.id },
      projectEmails: true,
      memberships: { some: { groupId: team!.id, status: 'member' } },
    },
    select: { id: true, email: true },
    orderBy: { id: 'asc' },
  })
  return { project, team: teamName(team!), to }
}

/**
 * Rule 65: whether the person is emailed when a team they are in gets a new project, for the
 * page that such an email's link opens; null for whoever is not in the hub.
 */
export function projectEmailsOf(person: Person): boolean | null {
  return inHub(person) ? person.projectEmails : null
}

/**
 * Rule 65: the same for the person's own profile, "Email me about": null too for whoever is a
 * member of no team that is shown, whom no such email reaches.
 */
export async function ownProjectEmails(person: Person): Promise<boolean | null> {
  if (!inHub(person)) return null
  const team = await prisma.membership.findFirst({
    where: {
      userId: person.id,
      status: 'member',
      group: { kind: { in: [...TEAMS] }, hidden: false },
    },
    select: { id: true },
  })
  return team ? person.projectEmails : null
}

/**
 * Rule 65: sets whether the person is emailed when a team they are in gets a new project, as
 * their profile, the page that such an email's link opens, and its one click, do for them.
 * False, changing nothing, for whoever is not in the hub.
 */
export async function setProjectEmails(person: Person, on: boolean): Promise<boolean> {
  if (!inHub(person)) return false
  await prisma.user.update({ where: { id: person.id }, data: { projectEmails: on } })
  return true
}

/**
 * "Create a template", on Resources (since 2026-11-29): what its form holds of one; the rest
 * its Manage sets, where its steps or tasks are added (lib/projects.ts, `readTemplate`).
 */
export type NewTemplate = {
  name: string
  description: string
  /** The line on what it is a template for, on its card in Resources. */
  templateLine: string
  resources: string
}

/**
 * Rule 47: an admin creates a template, with what its form held (the caller has checked the
 * values: lib/projects.ts): hidden, so that it is filled in before anybody else sees it (14),
 * and nobody is in it (30): the admin is its creator, and no member. It is listed nowhere and
 * asks nothing of applicants, as every template. One of the same name by the same admin within
 * the last minute is the same form sent twice: that one is returned. Null, creating nothing,
 * for anybody but an admin, and for a name longer than a name may be (`NAME_MAX`).
 */
export async function createTemplate(
  person: Person,
  template: NewTemplate,
): Promise<(GroupPlace & { id: string }) | null> {
  if (!isAdmin(person) || nameTooLong(template.name)) return null
  const { name } = template
  const twin = await twinOf(person, name, true)
  if (twin) return twin
  return createAtFreeAddress('project', name, (slug) =>
    prisma.group.create({
      data: {
        kind: 'project',
        name,
        slug,
        description: template.description,
        templateLine: template.templateLine,
        resources: template.resources,
        template: true,
        hidden: true,
        creatorId: person.id,
      },
      select: { ...PLACE, id: true },
    }),
  )
}

// Rule 34: what can be listed: a project of no team that runs and stands in no list yet.
const LISTABLE = {
  ...ONLY_PROJECTS,
  listed: false,
  teamId: null,
  enrolls: null,
  template: false,
  ended: null,
} satisfies Prisma.GroupWhereInput

/**
 * Rule 34: the creator of a project outside a team asks to list it for everyone: the request
 * waits for the admins, in the row of an earlier one that was refused. False, changing
 * nothing, for anybody else, for a project that is listed, a team's or has ended, and for a
 * request that waits already.
 */
export async function requestListing(person: Person, slug: string): Promise<boolean> {
  if (!inHub(person)) return false
  const project = await prisma.group.findFirst({
    where: { slug, ...LISTABLE, creatorId: person.id },
    select: { id: true },
  })
  if (!project) return false
  const created = await prisma.request.createMany({
    data: [{ kind: 'listing', groupId: project.id, senderId: person.id }],
    skipDuplicates: true,
  })
  if (created.count > 0) return true
  const again = await prisma.request.updateMany({
    where: { kind: 'listing', groupId: project.id, status: 'rejected' },
    data: {
      status: 'pending',
      senderId: person.id,
      createdAt: new Date(),
      decidedAt: null,
      decidedById: null,
    },
  })
  return again.count > 0
}

/**
 * Rule 35: whoever manages a project ends it, as done or cancelled: it is a past project from
 * then on, takes nobody, and keeps all it has; a request to list it that waits goes. Returns
 * the project; null, changing nothing, for anybody else, for a project nobody joins, a template,
 * and one that has ended.
 */
export async function endProject(
  person: Person,
  slug: string,
  how: Ending,
): Promise<GroupPlace | null> {
  const running = {
    slug,
    ...ONLY_PROJECTS,
    enrolls: null,
    template: false,
    ended: null,
    AND: [managedBy(person)],
  } satisfies Prisma.GroupWhereInput
  const project = await prisma.group.findFirst({
    where: running,
    select: { id: true, ...PLACE },
  })
  if (!project) return null
  const [{ count }] = await prisma.$transaction([
    prisma.group.updateMany({ where: running, data: { ended: how } }),
    prisma.request.deleteMany({
      where: { kind: 'listing', groupId: project.id, status: 'pending' },
    }),
  ])
  const { id: _id, ...place } = project
  return count > 0 ? place : null
}

/**
 * Rule 35: whoever manages a project that has ended reopens it: it runs again, with all it
 * had. Returns the project; null, changing nothing, for anybody else and for one that runs.
 */
export async function reopenProject(person: Person, slug: string): Promise<GroupPlace | null> {
  const ended = {
    slug,
    ...ONLY_PROJECTS,
    ended: { not: null },
    AND: [managedBy(person)],
  } satisfies Prisma.GroupWhereInput
  const project = await prisma.group.findFirst({ where: ended, select: PLACE })
  if (!project) return null
  const { count } = await prisma.group.updateMany({ where: ended, data: { ended: null } })
  return count > 0 ? project : null
}

/** Where a task's page is: its project, and its number among the project's tasks, from 1. */
export type TaskPlace = GroupPlace & { number: number }

/** A task of a project that runs, with where its page is. */
async function placeOfTask(taskId: string): Promise<TaskPlace | null> {
  const task = await prisma.task.findFirst({
    where: { id: taskId, group: { ended: null } },
    select: {
      group: {
        select: { ...PLACE, tasks: { orderBy: taskOrder, select: { id: true } } },
      },
    },
  })
  if (!task) return null
  const { tasks, ...project } = task.group
  return { ...project, number: tasks.findIndex(({ id }) => id === taskId) + 1 }
}

/**
 * Rules 30 and 36: a project whose members change its tasks: one that runs, and no template,
 * which nobody is in.
 */
const TASKS_CHANGE = { ended: null, template: false } satisfies Prisma.GroupWhereInput

/**
 * Rule 36: a member of a project claims a task that has nobody yet, or any that several people
 * can claim: they are one of its people, after those who got it before them, which the hub's
 * line in its thread tells those (messaging's `noteTask`). Returns where the task is; null,
 * changing nothing, for whoever is no member, for a task that is theirs, that is somebody else's
 * alone, that is done or that is for everyone, which nobody claims (rule 8), and in a project
 * that has ended or is a template.
 */
export async function takeTask(person: Person, taskId: string): Promise<TaskPlace | null> {
  if (!inHub(person)) return null
  const taken = await prisma
    .$transaction(async (tx) => {
      // One claim of a task at a time: two at once of a task for one person give it one.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`task people ${taskId}`}))`
      const task = await tx.task.findFirst({
        where: {
          id: taskId,
          everyone: false,
          done: false,
          people: { none: { userId: person.id } },
          group: {
            ...TASKS_CHANGE,
            memberships: { some: { userId: person.id, status: 'member' } },
          },
        },
        select: { several: true, _count: { select: { people: true } } },
      })
      if (!task || (!task.several && task._count.people > 0)) return false
      await tx.taskPerson.create({ data: { taskId, userId: person.id } })
      return true
    })
    .catch((error: unknown) => {
      // P2003: the task has been removed in the meantime.
      if (isCode(error, 'P2003')) return false
      throw error
    })
  if (!taken) return null
  await noteTask(person, taskId, 'claimed')
  return placeOfTask(taskId)
}

/**
 * Rule 36: whoever has a task that is not done gives their place on it back, for the
 * project's members to claim (the vault's project ",get protest project template live on the
 * hub", Spec 11.1); its other people keep theirs, which the hub's line in its thread tells them
 * (messaging's `noteTask`). What they wrote of where its result is stays, as Undo keeps it.
 * Returns where the task is; null, changing nothing, for a task that is not the person's, one
 * that is done (whoever manages the project reopens it), and in a project that has ended or is
 * a template.
 */
export async function giveTaskBack(person: Person, taskId: string): Promise<TaskPlace | null> {
  if (!inHub(person)) return null
  const { count } = await prisma.taskPerson.deleteMany({
    where: { taskId, userId: person.id, task: { done: false, group: TASKS_CHANGE } },
  })
  if (count === 0) return null
  await noteTask(person, taskId, 'given_back')
  return placeOfTask(taskId)
}

/**
 * Rule 36: whoever has a task marks it done, for all its people, saying where its result is
 * (`result`, which is saved with the mark), or not done again, which keeps what they wrote,
 * for when they mark it done again; both while they are in its project: whoever left keeps
 * what they did (rule 38) and changes it no more, or a task that is not done again would be
 * somebody's outside the project. Returns where the task is; null, changing nothing, for a
 * task that is not the person's (a task for everyone is nobody's: data/progress.ts), for
 * whoever is no member of its project, in a project that has ended or is a template, and for
 * "done" without a result.
 */
export async function setTaskDone(
  person: Person,
  taskId: string,
  done: boolean,
  result: string | null = null,
): Promise<TaskPlace | null> {
  if (!inHub(person) || (done && !result)) return null
  const where = {
    id: taskId,
    everyone: false,
    people: { some: { userId: person.id } },
    group: {
      ...TASKS_CHANGE,
      memberships: { some: { userId: person.id, status: 'member' } },
    },
  } satisfies Prisma.TaskWhereInput
  const data = done ? { done, result: result ?? undefined } : { done }
  // Marked done from not done: the hub's line in its project's channel (messaging's M 11).
  const marked = done
    ? await prisma.task.updateMany({ where: { ...where, done: false }, data })
    : null
  if (marked?.count) await noteDone(person, taskId)
  const { count } = marked?.count ? marked : await prisma.task.updateMany({ where, data })
  return count > 0 ? placeOfTask(taskId) : null
}

/**
 * Rules 8, 36 and 45: a task's step ticked, or unticked again (`done`; the vault's project ",get
 * protest project template live on the hub", Spec 17). Of a task for people, by whoever has it
 * while they are a member of its project, and by whoever manages the project; of a task for
 * everyone, by each member of its project (everyone of Get started: rule 7) for themselves alone
 * (since 2026-12-10, the vault's item "consider revamping projects so it's not project level
 * quest vs collab but task level", Spec 9). Ticking marks nothing done. Returns where the task
 * is; null, changing nothing, for anybody else, and in a project that has ended or is a
 * template, whose steps nobody ticks (rule 30).
 */
export async function tickTaskStep(
  person: Person,
  stepId: string,
  done: boolean,
): Promise<TaskPlace | null> {
  if (!inHub(person)) return null
  const ownTick = await prisma.taskStep.findFirst({
    where: {
      id: stepId,
      task: {
        everyone: true,
        group: {
          ...TASKS_CHANGE,
          OR: [FOR_EVERYONE, { memberships: { some: { userId: person.id, status: 'member' } } }],
        },
      },
    },
    select: { taskId: true },
  })
  if (ownTick) {
    if (done) {
      // ON CONFLICT DO NOTHING: a second click finds it ticked already.
      await prisma.taskStepTick.createMany({
        data: [{ stepId, userId: person.id }],
        skipDuplicates: true,
      })
    } else {
      await prisma.taskStepTick.deleteMany({ where: { stepId, userId: person.id } })
    }
    return placeOfTask(ownTick.taskId)
  }
  // Each way in full: Prisma passes nothing for an empty filter among others, which an admin's
  // `managedBy` is.
  const where = {
    id: stepId,
    task: {
      everyone: false,
      OR: [
        {
          people: { some: { userId: person.id } },
          group: {
            ...TASKS_CHANGE,
            memberships: { some: { userId: person.id, status: 'member' } },
          },
        },
        { group: { ...TASKS_CHANGE, AND: [managedBy(person)] } },
      ],
    },
  } satisfies Prisma.TaskStepWhereInput
  const step = await prisma.taskStep.findFirst({ where, select: { taskId: true } })
  if (!step) return null
  const { count } = await prisma.taskStep.updateMany({ where, data: { done } })
  return count > 0 ? placeOfTask(step.taskId) : null
}
