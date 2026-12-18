import type { GroupKind, Prisma } from '@/generated/prisma/client'
import { dateOfDay, dayOfDate, hubToday } from '@/lib/days'
import { PROJECTS, TEAMS } from '@/lib/kinds'
import { teamName } from '@/lib/teams'
import type { EventContent } from '@/lib/manage'
import type { Person } from './people'
import { prisma } from './prisma'
import { editedBy, IN_HUB, inHub, SHOWN } from './rules'

// The events of a project or a team (since 2026-12-10, the vault's item "consider revamping
// projects so it's not project level quest vs collab but task level", Spec 10; rule 71 of
// data/rules.ts), in place of a task for everyone that was an event: what its page lists and
// its card's next event (data/projects.ts, data/teams.ts read them with these), and what
// Manage adds, changes and removes of them. Since 2026-12-11 (Simon's ask; rule 72) whom a new
// one is emailed to, and each one's own setting of such emails.

/** An event as a page and Manage show it: its day as a day (lib/days.ts). */
export type GroupEvent = {
  id: string
  title: string
  day: string | null
  time: string
  /** Where it is, one line (since 2026-12-12); empty: not said. */
  location: string
  link: string | null
}

/** What a page reads of an event. */
const EVENT = {
  id: true,
  title: true,
  day: true,
  time: true,
  location: true,
  link: true,
} satisfies Prisma.EventSelect

/**
 * Rule 71: the events a page lists, of the hub's `today`: those whose day is today or ahead,
 * the nearest first, then those without a day, the oldest first. One whose day has passed
 * shows nowhere, and stays stored.
 */
export const shownEvents = (today = hubToday()) =>
  ({
    where: { OR: [{ day: null }, { day: { gte: dateOfDay(today)! } }] },
    orderBy: [{ day: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }, { id: 'asc' }],
    select: EVENT,
  }) satisfies Prisma.Group$eventsArgs

/** Rule 71: of a card, the day of its group's next event, today's or ahead (`nextEventOf`). */
export const nextEvent = (today = hubToday()) =>
  ({
    where: { day: { gte: dateOfDay(today)! } },
    orderBy: { day: 'asc' },
    take: 1,
    select: { day: true },
  }) satisfies Prisma.Group$eventsArgs

/** An event's row as a page shows it. */
export const eventOf = <Row extends { day: Date | null }>({ day, ...event }: Row) => ({
  ...event,
  day: dayOfDate(day),
})

/** The day of the next event, of what `nextEvent` read; null for none. */
export const nextEventOf = (events: { day: Date | null }[]): string | null =>
  dayOfDate(events[0]?.day ?? null)

/**
 * Rule 71: a group whose events the person changes: a project or a team whose texts they edit
 * (rules 10 and 39: whoever manages it, a local circle's members), but a template, whose copies
 * get no event, and a project that has ended.
 */
const eventsEditedBy = (person: Person) =>
  ({
    kind: { in: [...PROJECTS, ...TEAMS] },
    template: false,
    ended: null,
    AND: [editedBy(person)],
  }) satisfies Prisma.GroupWhereInput

/** Where a group's events stand: its page and its Manage, by its kind and address. */
export type EventPlace = { kind: GroupKind; slug: string }

const PLACE = { kind: true, slug: true } satisfies Prisma.GroupSelect

/**
 * Rule 71: adds an event to a group whose events the person changes, and says which (`added`,
 * whose email rule 72 sends). The same title on the same day as one added there within the last
 * minute is the same Save sent twice, and adds nothing (`added` null). Null, changing nothing,
 * for anybody else.
 */
export async function addEvent(
  person: Person,
  groupId: string,
  event: EventContent,
): Promise<(EventPlace & { added: string | null }) | null> {
  if (!inHub(person)) return null
  const group = await prisma.group.findFirst({
    where: { id: groupId, ...eventsEditedBy(person) },
    select: {
      ...PLACE,
      events: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
    },
  })
  if (!group) return null
  const last = group.events.at(0)
  const again =
    last?.title === event.title &&
    dayOfDate(last.day) === event.day &&
    last.createdAt.getTime() > Date.now() - 60_000
  const added = again
    ? null
    : await prisma.event.create({
        data: { groupId, ...event, day: dateOfDay(event.day) },
        select: { id: true },
      })
  return { kind: group.kind, slug: group.slug, added: added?.id ?? null }
}

/** The email of a new event (rule 72): the event, its group, and to whom. */
export type EventEmails = {
  event: GroupEvent
  group: EventPlace & { name: string }
  to: { id: string; email: string }[]
}

/**
 * Rule 72: whom an event that the person has just added is emailed to: whoever else is a member
 * of its group and in the hub, but those who turned such emails off (`eventEmails`), with the
 * event and its group. Save asks it right after `addEvent` added one, never for an event that
 * was changed, and sends after its response. Null for anybody who does not change the group's
 * events (71), and for an event of a group that does not show (14), whose members see nothing
 * of it. Get started's members have no membership (7): it is emailed to nobody.
 */
export async function newEventEmails(person: Person, eventId: string): Promise<EventEmails | null> {
  if (!inHub(person)) return null
  const found = await prisma.event.findFirst({
    where: { id: eventId, group: { ...eventsEditedBy(person), ...SHOWN } },
    select: {
      ...EVENT,
      group: { select: { ...PLACE, id: true, name: true, parent: { select: { name: true } } } },
    },
  })
  if (!found) return null
  const { group, ...event } = found
  const to = await prisma.user.findMany({
    where: {
      ...IN_HUB,
      id: { not: person.id },
      eventEmails: true,
      memberships: { some: { groupId: group.id, status: 'member' } },
    },
    select: { id: true, email: true },
    orderBy: { id: 'asc' },
  })
  return {
    event: eventOf(event),
    // A sub-team's with its parent's (rule 76).
    group: { kind: group.kind, slug: group.slug, name: teamName(group) },
    to,
  }
}

/**
 * Rule 72: whether the person is emailed when an event is added to a team or a project they are
 * in, for the page that such an email's link opens; null for whoever is not in the hub.
 */
export function eventEmailsOf(person: Person): boolean | null {
  return inHub(person) ? person.eventEmails : null
}

/**
 * Rule 72: the same for the person's own profile, "Email me about": null too for whoever is a
 * member of no team and no project that shows and takes events, whom no such email reaches.
 */
export async function ownEventEmails(person: Person): Promise<boolean | null> {
  if (!inHub(person)) return null
  const group = await prisma.membership.findFirst({
    where: {
      userId: person.id,
      status: 'member',
      group: { kind: { in: [...PROJECTS, ...TEAMS] }, template: false, ended: null, ...SHOWN },
    },
    select: { id: true },
  })
  return group ? person.eventEmails : null
}

/**
 * Rule 72: sets whether the person is emailed when an event is added to a team or a project they
 * are in, as their profile, the page that such an email's link opens, and its one click, do for
 * them. False, changing nothing, for whoever is not in the hub.
 */
export async function setEventEmails(person: Person, on: boolean): Promise<boolean> {
  if (!inHub(person)) return false
  await prisma.user.update({ where: { id: person.id }, data: { eventEmails: on } })
  return true
}

/** Rule 71: changes an event of a group whose events the person changes; null otherwise. */
export async function updateEvent(
  person: Person,
  eventId: string,
  event: Partial<EventContent>,
): Promise<EventPlace | null> {
  if (!inHub(person)) return null
  const where = { id: eventId, group: eventsEditedBy(person) } satisfies Prisma.EventWhereInput
  const found = await prisma.event.findFirst({ where, select: { group: { select: PLACE } } })
  if (!found) return null
  const { count } = await prisma.event.updateMany({ where, data: rowOf(event) })
  return count > 0 ? found.group : null
}

/** Rule 71: removes an event of a group whose events the person changes; null otherwise. */
export async function removeEvent(person: Person, eventId: string): Promise<EventPlace | null> {
  if (!inHub(person)) return null
  const where = { id: eventId, group: eventsEditedBy(person) } satisfies Prisma.EventWhereInput
  const found = await prisma.event.findFirst({ where, select: { group: { select: PLACE } } })
  if (!found) return null
  const { count } = await prisma.event.deleteMany({ where })
  return count > 0 ? found.group : null
}

/** An event's columns, of the fields that changed: its day as its column takes it. */
function rowOf({ day, ...event }: Partial<EventContent>) {
  return { ...event, ...(day !== undefined && { day: dateOfDay(day) }) }
}
