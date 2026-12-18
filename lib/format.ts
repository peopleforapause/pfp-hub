// How the pages word names, times, distances and links.

import type { InIt, Removal } from '@/data/manage'
import type { RoleWay, TeamCard } from '@/data/teams'

// What may follow a name without being a word of it: "John Smith, Jr.", "John Smith III".
const SUFFIX = /^(?:jr|sr|ii|iii|iv|phd)\.?$/i

/**
 * A name's words in the order it is said: one typed last name first is read from its comma on,
 * "Doe, Jane" as "Jane Doe", and a suffix is none of them where it has others ("John Smith, Jr."
 * is "John Smith"). The name stays as it was typed: this is only how it is read.
 */
function wordsOf(name: string): string[] {
  const [last, ...given] = name.split(',')
  const words = [...given, last].join(' ').trim().split(/\s+/).filter(Boolean)
  const named = words.filter((word) => !SUFFIX.test(word))
  return named.length > 0 ? named : words
}

/** The first word of a name as it is said (`wordsOf`): how the hub greets. */
export function firstNameOf(name: string): string {
  return wordsOf(name)[0] ?? ''
}

/**
 * A name as whoever may not read it whole reads it (rule 6 of data/rules.ts): its first word and
 * the first letter of its last, "Jane D." ("Mary Ann van Dyke" is "Mary D.", "Doe, Jane" is
 * "Jane D."), both as it is said (`wordsOf`); a name of one word as it is. Its first name is the
 * name's (`firstNameOf`), and it is its own short name.
 */
export function shortNameOf(name: string): string {
  const words = wordsOf(name)
  if (words.length < 2) return words[0] ?? ''
  return `${words[0]} ${Array.from(words[words.length - 1])[0].toUpperCase()}.`
}

// Letters, with hyphens or apostrophes between them: "Mary-Jane", "O'Brien", "D’Angelo".
const NAME_WORD = /^\p{L}\p{M}*(?:[-'’]?\p{L}\p{M}*)*$/u

/**
 * The name an email may greet with (Spec 5): the first word of the name, if it looks like a
 * first name (only letters, hyphens and apostrophes, at most 20 characters), else null. The
 * name came from the public form (CLAUDE.md, rule 8), so nothing else of it goes into a mail.
 */
export function greetingNameOf(name: string): string | null {
  const first = firstNameOf(name)
  if (Array.from(first).length > 20 || !NAME_WORD.test(first)) return null
  return first.charAt(0).toUpperCase() + first.slice(1)
}

/**
 * The first `count` characters of a text (code points, as Postgres counts them: an emoji is one),
 * or the text itself where it has no more. It reads no further than it needs.
 */
export function firstOf(text: string, count: number): string {
  if (text.length <= count) return text
  let seen = 0
  let end = 0
  for (const char of text) {
    if (seen === count) return text.slice(0, end)
    seen += 1
    end += char.length
  }
  return text
}

/** A text to its first `count` characters (`firstOf`), and "…" where it says more. */
export function shortened(text: string, count: number): string {
  const first = firstOf(text, count)
  return first === text ? text : `${first.trimEnd()}…`
}

/**
 * A name as an email says it, of a person, a team, a project or a task: its first 100 characters,
 * and "…" where it has more (the vault's item "limit what one person writes in a day in messaging
 * in the hub"). A name has 100 at most since 2026-12-01 (`NAME_MAX` of lib/text.ts), but a task's
 * title has no limit, and an email's subject says it, where Resend may refuse a very long one, as
 * an email of messaging does once with each message it quotes.
 */
export function emailName(name: string): string {
  return shortened(name, 100)
}

/**
 * Up to two letters for a person's circle: of their first and last name as it is said
 * (`wordsOf`), else of their address.
 */
export function initialsOf(name: string, email = ''): string {
  const words = wordsOf(name)
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words
  const initials = letters.map((word) => Array.from(word)[0]).join('')
  return (initials || Array.from(email)[0] || '?').toUpperCase()
}

/** The day something happened, as the hub's reviewers read it: "Nov 11", in Eastern time. */
export function dayOf(date: Date): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'America/New_York',
  })
}

/**
 * The day of an event, with its weekday: "Thu, Dec 3". Given the hub's `today`, also its year
 * where that is another: "Thu, Dec 31, 2099".
 */
export function eventDayLabel(day: string, today?: string): string {
  return new Date(day).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(today && day.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }),
    timeZone: 'UTC',
  })
}

/**
 * When a project's or a team's event is (rule 71), as far as it says it: its day as
 * `eventDayLabel` says one, and the time it starts as its line says it: "Thu, Dec 17 · 8 pm ET".
 */
export function eventWhenLabel(event: { day: string | null; time: string }): string {
  return [event.day && eventDayLabel(event.day), event.time].filter(Boolean).join(' · ')
}

/**
 * When one of our events starts, by the clock where it is: its day as `eventDayLabel` says one,
 * "Sat, Dec 5", and its hour with the zone, "12:00 PM EST".
 */
export function eventStartLabels(
  start: Date,
  timeZone: string,
  today?: string,
): { day: string; time: string } {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone }).format(start)
  const time = start.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
    timeZoneName: 'short',
  })
  return { day: eventDayLabel(day, today), time }
}

/** The day of a moment by the clock of `timeZone`, YYYY-MM-DD. */
export function dayIn(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(at)
}

/** The hour of a moment by the clock of `timeZone`, as a message says when it was written: "4:30 PM". */
export function clockLabel(at: Date, timeZone: string): string {
  return at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone })
}

/**
 * The line above a day's messages, given the reader's `today`: "Today", "Yesterday", within a
 * week the weekday, "Friday", then the day, "Nov 12", with its year where that is another.
 */
export function dayLine(day: string, today: string): string {
  const days = Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  const date = new Date(day)
  if (days > 1 && days < 7) {
    return date.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
  }
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(day.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }),
    timeZone: 'UTC',
  })
}

/**
 * When a conversation's newest message was written, as Messages' list says it beside its name
 * (the vault's project ",create messaging prototype", Spec 9), by the reader's clock: the hour
 * today, "4:30 PM", then "Yesterday", within a week the weekday, "Thu", then the day, "Nov 12",
 * with its year where that is another.
 */
export function whenLabel(at: Date, now: Date, timeZone: string): string {
  const day = dayIn(at, timeZone)
  const today = dayIn(now, timeZone)
  const days = Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000)
  if (days <= 0) return clockLabel(at, timeZone)
  const line = dayLine(day, today)
  return days > 1 && days < 7 ? line.slice(0, 3) : line
}

/**
 * When a task is due (the vault's project ",get protest project template live on the hub",
 * Spec 18), as an event's day is said: "Due Thu, Dec 3"; on its day, the hub's, which the data
 * layer tells (`dueToday`), "Due today" (Simon, 2026-12-10, the vault's item "consider revamping
 * projects so it's not project level quest vs collab but task level").
 */
export function dueLabel(day: string, isToday = false): string {
  return isToday ? 'Due today' : `Due ${eventDayLabel(day)}`
}

/**
 * Who has a task, as its facts say it (rule 36): its people's names in the order they got it,
 * "You" for the reader (`you`); "Unclaimed" where it has nobody, as "Open" read like a call to
 * open it (the vault's item "let several people claim one hub task and replace Open with a
 * Claim button").
 */
export function whoHasLabel(people: { name: string; you?: boolean }[]): string {
  return people.map((one) => (one.you ? 'You' : one.name)).join(', ') || 'Unclaimed'
}

/** Names as a sentence says them: "Jane D.", "Jane D. and Sam K.", "Jane D., Sam K. and Ana L.". */
export function namesLabel(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

/**
 * Who does a task for everyone, where a task for people names its people (the vault's item
 * "consider revamping projects so it's not project level quest vs collab but task level", Spec
 * 3), and its form's choice of who does it.
 */
export const EVERYONE = 'Everyone'

/** That the reader did a task for everyone, for themselves alone (Spec 3 there). */
export const DID_THIS = 'You did this'

/**
 * A task's facts below its title in a list (rule 31): who has it, whether several people can
 * claim it while it is not done, and "Done" or else the day it is due; of a task that is done
 * and nobody's, "Done" alone: "Jane D., You · Several people can claim it · Due Thu, Dec 3".
 * Whoever has such a task sees no Claim on it, so its facts say that it takes more people
 * (Matilda's feedback of 2026-12-07, the vault's item "keep the Claim button on hub tasks that
 * several people can claim"), in the words of its form's box. Of a task for everyone, the same
 * with "Everyone" for its people, and done as the reader did it: "Everyone · You did this",
 * "Everyone · Due Thu, Dec 3" (since 2026-12-10, the vault's item "consider revamping projects
 * so it's not project level quest vs collab but task level", Spec 7).
 */
export function taskFactsLabel(task: {
  everyone?: boolean
  people: { name: string; you?: boolean }[]
  several: boolean
  done: boolean
  due: string | null
  /** Whether it is due on the hub's day (`dueLabel`). */
  dueToday?: boolean
}): string {
  const { people, several, done, due, dueToday } = task
  if (task.everyone)
    return [EVERYONE, done ? DID_THIS : due && dueLabel(due, dueToday)].filter(Boolean).join(' · ')
  return [
    done && people.length === 0 ? null : whoHasLabel(people),
    several && !done && 'Several people can claim it',
    done && 'Done',
    !done && due && dueLabel(due, dueToday),
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * When someone was last in the hub, from the hub's day of their last visit (Spec 16): "Active
 * today", "Active yesterday", "Active 3 days ago", "Active 2 weeks ago", "Active 3 months ago".
 */
export function activeLabel(day: string, today: string): string {
  const days = Math.max(0, Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000))
  if (days < 2) return days < 1 ? 'Active today' : 'Active yesterday'
  if (days < 14) return `Active ${days} days ago`
  return days < 60
    ? `Active ${Math.round(days / 7)} weeks ago`
    : `Active ${Math.round(days / 30)} months ago`
}

/** A distance in whole miles, never under one: "34 mi from you". */
export function milesLabel(miles: number): string {
  return `${Math.max(1, Math.round(miles)).toLocaleString('en-US')} mi from you`
}

/** How many people a team has: "1 member", "4 members". */
export function membersLabel(count: number): string {
  return count === 1 ? '1 member' : `${count} members`
}

const AND = new Intl.ListFormat('en-US')

/** Names as a sentence lists them: "Social media", "Social media and Editorial", "A, B, and C". */
export function listOf(names: string[]): string {
  return AND.format(names)
}

/**
 * The line beside an admin's Remove in Manage (rule 11): the group's name, how many of each
 * thing that goes with it it has, a team's roles among them (rule 53), a team's projects and
 * sub-teams by name (rule 76), since they go too, and that it can't be undone: "Comms team, with
 * 5 members, 3 roles, 2 projects, and 1 sub-team: “Blog posts”, “Newsletter”, “Social media”.
 * It can’t be undone."
 */
export function removalLabel(name: string, removal: Removal): string {
  const { tasks, members, applications, roles, projects, subTeams } = removal
  const counts = counted([
    [tasks, 'task'],
    [members, 'member'],
    [applications, 'application'],
    [roles, 'role'],
    [projects.length, 'project'],
    [subTeams.length, 'sub-team'],
  ])
  const named = [...projects, ...subTeams].map((one) => `“${one}”`).join(', ')
  const lost = counts.length > 0 ? `, with ${AND.format(counts)}${named && `: ${named}`}` : ''
  return `${name}${lost}. It can’t be undone.`
}

/**
 * Why Admin's Template was not taken (rule 47; since 2026-11-29): who has a part in the
 * project, counted, and where a template is made instead: "Not made a template: it has 2
 * members and 1 application. For a new template, use “Create a template” on Resources." Null
 * where nobody has.
 */
export function notTemplateLabel({ members, applications, tasks }: InIt): string | null {
  const counts = counted([
    [members, 'member'],
    [applications, 'application'],
    [tasks, 'task', ' that somebody has'],
  ])
  if (counts.length === 0) return null
  return `Not made a template: it has ${AND.format(counts)}. For a new template, use “Create a template” on Resources.`
}

/**
 * "Anyone can join", of a project's "Joining" (rule 63): in its Manage, while it is joined by
 * application, with what picking it does to the applications that wait (since 2026-11-30):
 * "Anyone can join (accepts 2 waiting applications)".
 */
export function openLabel(waiting: number): string {
  const [accepts] = counted([[waiting, 'waiting application']])
  return accepts ? `Anyone can join (accepts ${accepts})` : 'Anyone can join'
}

/**
 * That a team's role is open (rule 53), as its page and Manage's list say it, and where the
 * team's members apply for it rather than claim it (rule 73), that: whoever manages the team
 * claims it either way, and reads there how it is set.
 */
export function openRoleLabel(role: { byApplication: boolean }): string {
  return role.byApplication ? 'Open, by application' : 'Open'
}

/**
 * What the button of an open role's card on its team's page says (rule 73): that it opens the
 * role, and what the person then does there (`way`): claims it, applies for it, or, outside the
 * team, gets into the team by its way in (`joining`). Null where there is nothing to press: they
 * hold it, or an application of theirs waits.
 */
export function roleCardLabel(way: RoleWay, joining: TeamCard['way']): string | null {
  const act = way === 'team' ? joining : way
  if (act === 'claim') return 'View & claim'
  if (act === 'apply') return 'View & apply'
  return act === 'join' || act === 'admin' ? 'View & join' : null
}

// Each count that is not 0, with its noun, made plural where it is more than one, and what
// follows the noun: "3 members", "1 task that somebody has".
function counted(counts: [number, string, string?][]): string[] {
  return counts
    .filter(([count]) => count > 0)
    .map(([count, noun, after = '']) => `${count} ${noun}${count === 1 ? '' : 's'}${after}`)
}

/**
 * A link somebody typed, if a page may link it: an http or https address. Everything else
 * (`javascript:`, a path, a typo) is null. `host` and `text` are how the pages name it:
 * "lu.ma" and "lu.ma/pfp-detroit".
 */
export function webLink(
  value: string | null | undefined,
): { href: string; host: string; text: string } | null {
  if (!value || !URL.canParse(value)) return null
  const url = new URL(value)
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const host = url.host.replace(/^www\./, '')
  return { href: url.href, host, text: host + url.pathname.replace(/\/$/, '') }
}
