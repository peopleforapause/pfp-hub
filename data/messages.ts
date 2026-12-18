import { randomBytes } from 'node:crypto'
import { Prisma, type FeedbackKind, type GroupKind, type HubLine } from '@/generated/prisma/client'
import { dayAfter, dayOfDate, hubToday, lastMorning, MORNING, momentIn } from '@/lib/days'
import { EMOJI } from '@/lib/emoji'
import { env } from '@/lib/env'
import { filesLine } from '@/lib/files'
import { emailName, EVERYONE, firstNameOf, shortened } from '@/lib/format'
import { teamName } from '@/lib/teams'
import { isProject, isTeam, PROJECTS, TEAMS } from '@/lib/kinds'
import { channelPath, dmPath, threadPath } from '@/lib/links'
import { personTopic, signal } from '@/lib/live'
import { timeZoneOf } from '@/lib/map'
import {
  charactersOf,
  DELETED_ACCOUNT,
  EMAIL_DEFAULTS,
  mentionsIn,
  mentionText,
  saysChannel,
  SOON_A_DAY,
  tooLong,
  type EmailLine,
  type Frequency,
  type Mentionable,
} from '@/lib/messages'
import { placeOf } from '@/lib/zip'
import { TEAM_NAMED, taskOrder, taskPeopleOrder } from './groups'
import type { Person } from './people'
import { prisma } from './prisma'
import { byName, namesFor, type Names } from './profiles'
import {
  hasMessaging,
  inHub,
  isAdmin,
  managedBy,
  visibleTo,
  withMessaging,
  writesTo,
} from './rules'

// Messaging (the vault's project ",implement messaging in the hub", whose Spec is "M N" here;
// rules 55 to 62 of data/rules.ts): the channels of teams and projects, the direct messages
// (DMs) between two people, what is written in them, and how far each person has read each.
// Every function asks first whether the person has messaging (rule 55: in the hub, and its
// switch), a channel only by its group, as the person stands to it at that moment (rule 56),
// and a DM by its two people alone (rule 57): nothing is kept of who is in a channel, so that
// leaving, being removed, a hidden group and a project's end hold at the next read and the
// next write. A local circle's channel everyone in the hub reads; who is not in it only reads
// (`reads`, `opens`).
//
// A message of a channel may answer another, the first of its thread (`threadId`; a DM has
// none), and may then be sent to the channel too (`alsoInChannel`), where it stands as well; a
// thread's first message may begin a task's discussion (`taskId`, one per task: M 8). The hub
// writes lines of its own (`line`, M 11), which nobody wrote: that somebody joined, which the
// database writes itself (the trigger `joined` of the migration `threads_and_lines`), that a
// task was done (`noteDone`), what else was done to it, and that it is due or past its day
// (`noteTask`, `noteDueSoon`, `noteOverdue`). What stands in a channel are its threads' first messages, the
// replies also sent there, and the lines; a thread's pane is its first message and its replies.
//
// A channel is named by its group's id, which is its address too (lib/links.ts,
// `channelPath`): the address still opens after the group's own was changed (M 23). A DM is
// named by the other person's id (`dmPath`), and once they deleted their account by its own id.
// Either's row in `conversations` is made with its first message. Whatever is written says so
// to whoever has it on a page (lib/live.ts, `signal`; M 24): a channel by its group's id, a DM
// to each of its two people.
//
// What is unread (M 7, 12): of a conversation in the person's list, every message by somebody
// else written after the later of two moments: how far they have read it (`read_marks`, which
// their browser writes: `markRead`), and the moment from which it counts for them, the latest
// of when they became a member of its group (`memberships.member_since`), when they got into
// the hub (`users.accepted_at`), when the switch gave them messaging (`users.messaging_from`:
// `noteSwitch`) and, of a channel, when its group or its team was last shown again after it
// was hidden (`groups.shown_at`). The database notes the first and the last itself (the
// migration `dms_and_reads`). A channel that somebody only manages counts nothing for them
// (M 4.2), nor does one of a project that has ended (M 4.5). Of a channel, what stands in it
// counts; of a thread, its replies, from its own read mark on (`thread_reads`), where the
// thread counts for the reader: in a channel of their list, and in one they only manage where
// they wrote in it (M 4.2). The line that somebody joined or left counts for nobody (M 2.6), the
// lines of what is done to a task for whom they mention alone (`TOLD`), the other lines for
// everyone but whom they name, as a message does but for its author; and every line counts for
// the group's lead, but what they did themselves (`LEAD`).
//
// The threads somebody follows, which stand under Threads and in the tab's count (the
// prototype's Spec 9 and its Uncertain choices 2 and 34), are those they wrote in, its first
// message or a reply, or were mentioned in, or of a task they have, that have a reply, in a
// channel they open and that runs; `@channel` adds none.
//
// What is done to a message (rules 58 to 60): a message of a channel mentions some of the
// channel's people (M 9, `mentions`), and says `@channel` to all of them where whoever manages
// its group wrote it (M 4.3), both fixed when it is sent; people react to it with an emoji
// (`reactions`); its author edits it where they write, and deletes it where they read it, and
// nobody else does on a page (M 4.3, 4.5): whoever administers the hub takes one out with a
// command (`takeOutMessage`); a message that somebody answered in its thread leaves "Message
// deleted" in its place (M 2.5). A DM's message may carry a card, what
// the DM was begun from (M 10): a team or project the sender asks about, or the feedback an admin
// answers its writer about.
//
// Whoever deletes their account leaves what they wrote, in channels and in DMs, where it stands,
// without their name: under "Deleted account" (M 6; Simon, 2026-12-01). Such a message counts
// as read for everyone and is emailed to nobody; it is answered and reacted to as any other, and
// edited and deleted by nobody on a page. A DM of theirs stays for its other person, who reads
// it there and writes no more (rule 57); it goes once both of its people deleted their accounts
// (the migration `deleted_accounts_keep_messages`).

/** M 4: what has a channel: a team or a project that people are members of. */
const WITH_CHANNEL = {
  kind: { in: [...PROJECTS, ...TEAMS] },
  enrolls: null,
  template: false,
} satisfies Prisma.GroupWhereInput

/** M 4.1: being in a group's channel, as a filter on groups: its member, or its lead. */
const inIt = (person: Person) =>
  ({
    OR: [{ memberships: { some: { userId: person.id, status: 'member' } } }, { leadId: person.id }],
  }) satisfies Prisma.GroupWhereInput

/**
 * Rule 56: the groups whose channel the person opens as one of its people or whoever manages
 * it, and writes in, reacts in and follows threads in: of those they may see at all (14: a
 * hidden one only whoever manages it), the ones they are in or manage.
 */
function opens(person: Person): Prisma.GroupWhereInput {
  // Prisma passes nothing for an empty filter among others, and an admin's `managedBy` is one:
  // they open every channel (5).
  if (person.isAdmin) return WITH_CHANNEL
  return { AND: [WITH_CHANNEL, visibleTo(person), { OR: [inIt(person), managedBy(person)] }] }
}

/**
 * Rule 56: the groups whose channel everyone in the hub reads: a local circle's (since
 * 2026-12-06, Simon's ask in the vault's item "let everyone in the hub read local circles'
 * channels and say hello on joining one"), so that whoever looks at a circle sees what its
 * people talk about.
 */
const EVERYONE_READS = { kind: 'local_community' } satisfies Prisma.GroupWhereInput

/**
 * Rule 56: the groups whose channel the person reads: those they open (`opens`), and of those
 * they may see, every one that everyone reads (`EVERYONE_READS`). Who only reads a channel
 * writes nothing there, reacts to nothing, follows no thread and is mentioned nowhere: it stands
 * in no list of theirs, counts nothing for them and emails them nothing (M 4.1, 7, 16), as those
 * keep to `opens` and `listed`. A task's discussion is a project's, which only its people read.
 */
function reads(person: Person): Prisma.GroupWhereInput {
  if (person.isAdmin) return WITH_CHANNEL
  return {
    AND: [
      WITH_CHANNEL,
      visibleTo(person),
      { OR: [EVERYONE_READS, inIt(person), managedBy(person)] },
    ],
  }
}

/**
 * Rule 56: the groups whose channel stands in the person's list (M 4.1): the ones they are in,
 * not those they only manage (M 4.2), and no project that has ended (M 4.5).
 */
function listed(person: Person): Prisma.GroupWhereInput {
  return { AND: [WITH_CHANNEL, visibleTo(person), inIt(person), { ended: null }] }
}

/** Rule 57: a DM's two people as its row has them, the one whose id sorts first in `first`. */
function pairOf(one: string, other: string) {
  return one < other ? { firstId: one, secondId: other } : { firstId: other, secondId: one }
}

/** Rule 57: the DMs of the person, as a filter on conversations. */
const dmsOf = (person: Person) =>
  ({
    OR: [{ firstId: person.id }, { secondId: person.id }],
  }) satisfies Prisma.ConversationWhereInput

/**
 * Rules 56 and 57: the messages the person reads, as a filter on messages: of the channels they
 * read (`reads`) and of their DMs. What a file's address opens (rule 70; data/files.ts).
 */
export function messagesReadBy(person: Person): Prisma.MessageWhereInput {
  return { conversation: { OR: [{ group: reads(person) }, ...dmsOf(person).OR] } }
}

/**
 * Rule 57: the DMs of the person whose other person is still there, as a filter on
 * conversations: what is emailed of a DM is set while something more can come (M 6).
 */
const withOther = (person: Person) =>
  ({
    OR: [
      { firstId: person.id, secondId: { not: null } },
      { secondId: person.id, firstId: { not: null } },
    ],
  }) satisfies Prisma.ConversationWhereInput

/** The latest of some moments; none where none is given. */
function latest(...moments: (Date | null | undefined)[]): Date | null {
  const given = moments.filter((moment): moment is Date => moment instanceof Date)
  return given.length > 0 ? new Date(Math.max(...given.map((moment) => moment.getTime()))) : null
}

/** M 7: from when everything counts for the person, of whatever is theirs: the hub and the switch. */
const countsFrom = (person: Person) => latest(person.acceptedAt, person.messagingFrom)

/**
 * A message as a list shows it, in a row or on a thread's card: who wrote it, "You" for the
 * reader and else by first name, none of the hub's line, whose words are its text, and what it
 * says (the prototype's `preview`).
 */
export type Preview = { by: string | null; text: string; at: Date }

/** A conversation in the person's list, as the list shows it (the prototype's Spec 9). */
export type Row = {
  /**
   * What its address names (lib/links.ts): a channel's group, a DM's other person, or the DM
   * itself once they deleted their account (`deleted`).
   */
  id: string
  kind: 'team' | 'project' | 'dm'
  /** The group's name, or the other person's. */
  name: string
  /** Its newest message that stands in it. */
  last: Preview | null
  /** How many messages in it count as unread for the reader (M 7, 12). */
  unread: number
  /** Of a DM, its other person deleted their account: it is named `DELETED_ACCOUNT` (M 6). */
  deleted?: true
}

/**
 * A thread the person follows, as Threads shows it (the prototype's Spec 9 and its Uncertain
 * choice 26): its channel, what it is about (its task, or its first message), its newest reply,
 * and how many of its replies the reader has not read.
 */
export type ThreadCard = {
  /** Its first message's id, which its address names beside its channel's (lib/links.ts). */
  id: string
  /** Its channel's group. */
  groupId: string
  channel: string
  /** Its task's title, or its first message as a list shows it. */
  title: string
  last: Preview
  replies: number
  unread: number
}

/**
 * The person's list (M 4.1, 5; the prototype's Uncertain choice 10): the channels of their teams
 * and projects and their DMs that have a message, all in one (`rows`), by the time each shows,
 * the newest first, whatever is unread, and at its end the channels without a message, by name
 * (since 2026-12-14, before which teams, projects and DMs stood apart; the vault's item "sort the
 * hub's messages list by recency instead of by kind"); and the threads they follow, unread first,
 * then the newest (`threads`), which stand under Threads at the top.
 */
export type ConversationList = { rows: Row[]; threads: ThreadCard[] }

/** Who wrote a message, or whom the hub's line names. `inHub`: their profile opens (rule 6). */
type Who = { id: string; name: string; inHub: boolean }

/**
 * A reaction as a message shows it (the prototype's Spec 10): the emoji, how many put it there,
 * whether the reader did, and who, by name, in the order they reacted.
 */
export type ShownReaction = { emoji: string; count: number; mine: boolean; who: string[] }

/**
 * A DM's card (M 10; the prototype's Spec 14 and 18, its Uncertain choice 13): the team or
 * project its sender asks about, with its page's address where it opens for the reader (`opens`),
 * or the feedback an admin answers, with its kind, when it was sent and what it says, and whether
 * it opens on Feedback for the reader (`opens`: an admin, rule 18; the vault's item "let the
 * feedback card of a message open its feedback").
 */
export type Card =
  | {
      kind: 'group'
      group: { name: string; kind: GroupKind; slug: string; template: boolean }
      opens: boolean
    }
  | {
      kind: 'feedback'
      id: string
      feedback: FeedbackKind | null
      at: Date
      text: string
      opens: boolean
    }

/**
 * What a DM's box carries for its card (M 10), from its address: the id of a team or project
 * (`group`), or of a piece of feedback (`feedback`).
 */
export type About = { group?: string | null; feedback?: string | null }

/** A message as a page shows it. */
export type ShownMessage = {
  id: string
  /** What it says; nothing, of the hub's line and of a message deleted (M 2.5). */
  text: string
  at: Date
  /**
   * Who wrote it. None: the hub's line (`line`); a thread's first message that was deleted after
   * somebody answered it, which stands as "Message deleted" (M 2.5); or a message whose author
   * deleted their account since (`byDeletedAccount`).
   */
  author: Who | null
  /** Its author deleted their account since: it stands under `DELETED_ACCOUNT`, with its words (M 6). */
  byDeletedAccount: boolean
  /**
   * The hub's own line (M 11): that `about` joined, from their town while they are in the hub
   * (rule 6), or left, or claimed a role of the team or gave it back (`role`, its name as it was
   * then), or marked a task done (`task`), or did something else to it (`Did`; whom
   * they gave it to or took off it, `people`); or that the task's due day (`day`) passed while it
   * was not done, or comes the next day, and who had it then (`people`, by name, whom it
   * mentions; none: nobody). `forMe`: it counts for the reader as no message would, as it
   * mentions them, or as they lead the group (`LEAD`).
   */
  line:
    | { kind: 'joined' | 'left' | 'done'; about: Who & { town: string | null }; forMe: boolean }
    | { kind: RoleLine; about: Who & { town: string | null }; role: string; forMe: boolean }
    | { kind: Did; about: Who & { town: string | null }; people: string[]; forMe: boolean }
    | { kind: 'overdue' | 'due_soon'; people: string[]; day: string; forMe: boolean }
    | null
  /**
   * Of a thread's first message, the task whose discussion its thread is (M 8); of the line
   * that a task was done, that task, by its title as it was then. `number`: where its page is
   * among its project's (lib/links.ts, `taskPath`); none once it is removed.
   */
  task: { title: string; number: number | null } | null
  /**
   * In a channel, of a reply that was also sent there: the thread it answers, by its first
   * message's id, and its task's title or that message's text (the prototype's Uncertain
   * choice 29).
   */
  repliedTo: { id: string; title: string } | null
  /** In a thread's pane, of a reply: it was also sent to the channel. */
  alsoInChannel: boolean
  /** In a channel, of a thread's first message: its replies; none while it has none. */
  replies: Replies | null
  /** Its author changed its text since it was sent: "(edited)". */
  edited: boolean
  /** The names of whom it mentions (M 9), which its text shows as mentions (lib/messages.ts, `partsOf`). */
  mentions: string[]
  /** It says `@channel` to everyone in it, from whoever manages its group (M 4.3). */
  atChannel: boolean
  /** Its reactions, in the order they were first put there. */
  reactions: ShownReaction[]
  /** Of a DM's message, its card (M 10). */
  card: Card | null
  /** The files sent with it (rule 70), in the order they were picked. */
  files: ShownFile[]
}

/**
 * A file sent with a message (rule 70), as the message shows it: by its address
 * (lib/files.ts, `filePath`), its name and its size; of a picture also its size in pixels,
 * where the message shows it.
 */
export type ShownFile = {
  id: string
  name: string
  size: number
  image: { width: number; height: number } | null
}

/**
 * A thread's replies as its first message shows them in the channel (the prototype's Spec 7):
 * how many, the circles of up to three who answered, the latest first, who answered last, by
 * first name, and how many the reader has not read, of a thread they follow.
 */
export type Replies = { count: number; who: string[]; last: string; unread: number }

/** What a page shows of a conversation's messages (M 13). */
type Shown = {
  /** Its newest messages, or those from the one the address names (`from`), in the order written. */
  messages: ShownMessage[]
  /** The message from which "Show earlier messages" shows; none: there is nothing earlier. */
  earlier: string | null
  /**
   * Up to when it counts as read for the reader (M 7, 12), as the page is rendered: the New
   * line stands above the first message after it that somebody else wrote. None where nothing
   * in it counts for them (M 4.2, 4.5).
   */
  readUpTo: Date | null
}

/** A channel in a list, and on its page: its address, its group's name, a team's or a project's. */
export type Channel = { id: string; name: string; team: boolean }

export type ChannelPage = Channel &
  Shown & {
    /** For the way to its group's page (lib/links.ts, `groupPath`). */
    kind: GroupKind
    slug: string
    /** How many are in it (M 4.1): of its group's members and its lead, whoever has messaging. */
    people: number
    /**
     * Whom the reader may mention there (M 9): the channel's people (M 4.1) who have messaging,
     * but the reader, by name; what the box offers after an @, each with what it puts into the
     * text (`written`: their first name, or their full name where somebody else in the channel,
     * the reader too, has that first name).
     */
    mentionable: (Mentionable & { written: string })[]
    /** The reader manages its group (rules 29, 39): they write `@channel` (M 4.3). */
    manages: boolean
    /**
     * The reader writes there, reacts and edits (rule 56): one of its people or whoever manages
     * its group. Who only reads it, of a channel everyone reads, joins its group to write.
     */
    writes: boolean
    /** Everyone in the hub reads it: a local circle's (rule 56). */
    everyoneReads: boolean
    /** Its project has ended: nobody sends, edits or reacts (M 4.5). */
    ended: boolean
    /**
     * Of a project, its tasks, in their order, which its box links a message to (M 8; the
     * prototype's Uncertain choice 30): done ones too.
     */
    tasks: ChannelTask[]
    /** What the reader is emailed of it (M 16): where it stands in their list, and nowhere else. */
    email: EmailSetting | null
  }

/** A project's task, as the box's "Link to a task" lists it. */
export type ChannelTask = {
  id: string
  title: string
  /**
   * Who has it, its people by name in the order they got it, or "Everyone"; none: it is
   * unclaimed.
   */
  who: string | null
  done: boolean
  /** The day it is due (lib/days.ts), if any. */
  due: string | null
  /** Whether that is the hub's day (lib/format.ts, `dueLabel`: "Due today"). */
  dueToday: boolean
}

/**
 * A thread as its pane shows it (M 12, 13; the prototype's Spec 7): its first message, and its
 * replies in the order written, as a conversation's messages show (`NEWEST` of them, or from the
 * one "Show earlier replies" led to on: `shownFrom`), with how many it has, where "Show earlier
 * replies" would show from (none: nothing earlier), and up to when it counts as read for the
 * reader, as the New line's place; none where it counts nothing for them (M 4.2: of a channel
 * they only manage, in which they did not write in it; 4.5).
 */
export type ThreadPage = {
  first: ShownMessage
  replies: ShownMessage[]
  count: number
  earlier: string | null
  readUpTo: Date | null
}

export type DmPage = Shown & {
  /**
   * The other person: their town shows on a DM without a message, and their profile opens while
   * they are in the hub (rule 6). Once they deleted their account (`deleted`), the DM's own id,
   * which its address names, and `DELETED_ACCOUNT` (M 6).
   */
  other: { id: string; name: string; town: string | null; inHub: boolean; deleted: boolean }
  /** Whether the person may write here: the other has messaging (rule 57). */
  writes: boolean
  /**
   * The card that the reader's next message carries (M 10), from what the page's address names
   * (`About`), as `about` names it to the box: where it may carry it, and has not yet.
   */
  offered: { card: Card; about: About } | null
  /** What the reader is emailed of it (M 16): its one line; none once nothing more can come. */
  email: EmailSetting | null
}

/**
 * How many of a conversation's messages a page shows: its newest (M 13), among which its
 * first unread one, unless more came since; and how many more "Show earlier messages" shows. So
 * too of a thread's replies, with "Show earlier replies".
 */
export const NEWEST = 100
/**
 * What a page shows at most from a message on: of a long way back, the newest so many, and no
 * way further back. A page renders anew with every message that comes (M 24), and a message may
 * have 40,000 characters.
 */
export const FROM_AT_MOST = 1000

/** Who a message is by, or whom a line names, as it is read with. */
const WHO = {
  select: { id: true, name: true, standing: true, isAdmin: true, email: true },
} as const

/** A message's files in the order they were picked (rule 70): as they were uploaded. */
const FILE_ORDER = [
  { createdAt: 'asc' },
  { id: 'asc' },
] satisfies Prisma.MessageFileOrderByWithRelationInput[]

/** What a message is read with. */
const SHOWN = {
  id: true,
  text: true,
  createdAt: true,
  authorId: true,
  line: true,
  taskId: true,
  threadId: true,
  alsoInChannel: true,
  editedAt: true,
  atChannel: true,
  day: true,
  author: WHO,
  person: {
    select: {
      id: true,
      name: true,
      standing: true,
      isAdmin: true,
      email: true,
      zip: true,
      state: true,
    },
  },
  task: { select: { title: true } },
  thread: {
    select: {
      id: true,
      text: true,
      task: { select: { title: true } },
      files: { orderBy: FILE_ORDER, select: { name: true } },
    },
  },
  mentions: { select: { user: { select: { id: true, name: true } } } },
  reactions: {
    orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
    select: { emoji: true, userId: true, user: { select: { id: true, name: true } } },
  },
  aboutGroup: { select: { id: true, name: true, kind: true, slug: true, template: true } },
  aboutFeedback: { select: { id: true, kind: true, createdAt: true, text: true } },
  files: {
    orderBy: FILE_ORDER,
    select: { id: true, name: true, size: true, type: true, width: true, height: true },
  },
} satisfies Prisma.MessageSelect

type Selected = Prisma.MessageGetPayload<{ select: typeof SHOWN }>

/** What stands in a channel (M 11; the prototype's Spec 7): a thread's first message, a reply also sent there, a line. */
const IN_CHANNEL = {
  OR: [{ threadId: null }, { alsoInChannel: true }],
} satisfies Prisma.MessageWhereInput

/**
 * What may begin a thread (the prototype's Uncertain choice 29; M 11): a message, not the hub's
 * line, but the lines that a task's due day passed or comes the next day, which begin the task's
 * thread where it has none and take replies. With `threadId: null` it is a thread's first
 * message.
 */
const BEGINS = {
  OR: [{ line: null }, { line: { in: ['overdue', 'due_soon'] } }],
} satisfies Prisma.MessageWhereInput

/**
 * What somebody did to a task that the hub's line tells some of its people (`noteTask`): gave it
 * to them, took them off it, claimed it beside them, gave it back, changed its due date, removed
 * it.
 */
export type Did = 'given' | 'taken_off' | 'claimed' | 'given_back' | 'due_changed' | 'removed'

/**
 * The hub's lines of a task that count for whom they mention alone (the vault's item "map the
 * hub's triggers and notifications as a flowchart", Decided changes, 1): `Did`, and that it is
 * due the next day (`noteDueSoon`).
 */
const TOLD = [
  'given',
  'taken_off',
  'claimed',
  'given_back',
  'due_changed',
  'removed',
  'due_soon',
] as const satisfies readonly HubLine[]

const isTold = (line: string | null) => TOLD.some((kind) => kind === line)

/** The hub's lines that somebody claimed a role of the team, or gave one back (rule 73; `noteRole`). */
const OF_ROLES = ['role_claimed', 'role_given_back'] as const satisfies readonly HubLine[]
export type RoleLine = (typeof OF_ROLES)[number]
const isOfRole = (line: string | null): line is RoleLine => OF_ROLES.some((kind) => kind === line)

/** A line of the hub's that names no task: who joined or left, and what they did to a role. */
const isOfNoTask = (line: HubLine) => line === 'joined' || line === 'left' || isOfRole(line)

/**
 * Of a message `x`, whether it counts as unread for the person whose id `me` is (as `countsFor`
 * says, which this is in SQL), where it is unread: somebody else's, or a line of the hub's that
 * counts for them.
 */
const countsIn = (me: string | Prisma.Sql) => Prisma.sql`(x.author_id <> ${me}
  OR (x.author_id IS NULL AND (x.line = 'overdue'
    OR (x.line = 'done' AND x.person_id IS DISTINCT FROM ${me})
    OR (x.line IN (${Prisma.raw(TOLD.map((kind) => `'${kind}'`).join(', '))})
      AND EXISTS (SELECT FROM mentions n WHERE n.message_id = x.id AND n.user_id = ${me}))
    OR (x.line IS NOT NULL AND x.person_id IS DISTINCT FROM ${me} AND ${LEAD} = ${me}))))`

/**
 * Of a group `g` and its team `t`, in SQL: its lead as rule 29 tells them its applications: its
 * lead; of a project without one, its creator, else its team's lead, but of one that follows a
 * template, which has none, nobody (rule 67; since 2026-12-15) (but for whom no human let
 * in, of whom rule 29 asks too, who has no messaging: rule 55). Every line of the hub's in its
 * channel counts for them, on "Everything else" where it does not mention them, but what they
 * did themselves (the vault's item "map the hub's triggers and notifications as a flowchart",
 * Decided changes, 4: Simon, 2026-12-08).
 */
const LEAD = Prisma.sql`coalesce(g.lead_id, CASE WHEN g.kind IN (${Prisma.raw(
  PROJECTS.map((kind) => `'${kind}'`).join(', '),
)}) AND g.follows_id IS NULL THEN coalesce(g.creator_id, t.lead_id) END)`

/**
 * The lead (`LEAD`) of the group with this id, by id, where its channel is in their list
 * (`listed`: its lead, or a member); none else.
 */
async function leadOf(groupId: string): Promise<string | null> {
  const [row] = await prisma.$queryRaw<{ id: string }[]>`
    SELECT l.id FROM groups g LEFT JOIN groups t ON t.id = g.team_id
      CROSS JOIN LATERAL (SELECT ${LEAD} AS id) l
    WHERE g.id = ${groupId} AND (l.id = g.lead_id OR EXISTS (SELECT FROM memberships m
      WHERE m.group_id = g.id AND m.user_id = l.id AND m.status = 'member'))`
  return row?.id ?? null
}

/** Of these groups, those the person leads (`LEAD`), by id. */
async function ledOf(person: Person, groupIds: string[]): Promise<Set<string>> {
  if (groupIds.length === 0) return new Set()
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT g.id FROM groups g LEFT JOIN groups t ON t.id = g.team_id
    WHERE g.id = ANY(${groupIds}::text[]) AND ${LEAD} = ${person.id}`
  return new Set(rows.map(({ id }) => id))
}

/** The order of a conversation: the newest first, as its messages are read from the end. */
const NEWEST_FIRST = [
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.MessageOrderByWithRelationInput[]

/** Of a channel's project, where each task's page is: its number among them, by its id. */
type Numbers = Map<string, number>

/** Whom a message or a line names, as a page shows them, by the reader's `named` (rule 6). */
const whoOf = (
  one: Pick<Person, 'id' | 'name' | 'standing' | 'isAdmin' | 'email'>,
  named: Names,
): Who => ({
  id: one.id,
  name: named(one),
  inHub: inHub(one),
})

/** A message's reactions, one for each emoji, in the order it was first put there. */
function reactionsOf(reactions: Selected['reactions'], me: string, named: Names): ShownReaction[] {
  const shown = new Map<string, ShownReaction>()
  for (const { emoji, userId, user } of reactions) {
    const one = shown.get(emoji) ?? { emoji, count: 0, mine: false, who: [] }
    one.count += 1
    one.mine ||= userId === me
    one.who.push(named(user))
    shown.set(emoji, one)
  }
  return [...shown.values()]
}

/**
 * A message as the database has it, as a page shows it to the reader `me`, who reads names as
 * `named` (rule 6); `numbers`: of its project's tasks; `opens`: the ids of the groups whose page
 * opens for the reader, of what the cards of a DM ask about, and of the feedback they answer
 * where the reader reads Feedback.
 */
function shownMessage(
  message: Selected,
  me: string,
  named: Names,
  numbers: Numbers,
  opens: Set<string> = new Set(),
  leads = false,
): ShownMessage {
  const { author, person, task, thread, line, aboutGroup, aboutFeedback } = message
  const about = person && {
    ...whoOf(person, named),
    town: inHub(person) ? placeOf(person) : null,
  }
  const people = message.mentions
    .map(({ user }) => named(user))
    .sort((one, other) => one.localeCompare(other))
  // As `countsFor` has it: a line that mentions the reader, or of a group they lead (`LEAD`), but
  // what they did themselves.
  const forMe =
    message.mentions.some(({ user }) => user.id === me) || (leads && message.person?.id !== me)
  return {
    id: message.id,
    text: message.text,
    at: message.createdAt,
    author: author && whoOf(author, named),
    // A message of files alone has no text (rule 70): what it sent is its files.
    byDeletedAccount: !author && !line && (message.text !== '' || message.files.length > 0),
    line:
      line === 'overdue' || line === 'due_soon'
        ? { kind: line, people, day: dayOfDate(message.day) ?? '', forMe }
        : !line || !about
          ? null
          : line === 'joined' || line === 'left' || line === 'done'
            ? { kind: line, about, forMe }
            : isOfRole(line)
              ? { kind: line, about, role: message.text, forMe }
              : { kind: line, about, people, forMe },
    task:
      line && !isOfNoTask(line)
        ? { title: message.text, number: (message.taskId && numbers.get(message.taskId)) || null }
        : task && message.taskId
          ? { title: task.title, number: numbers.get(message.taskId) ?? null }
          : null,
    repliedTo:
      thread && message.alsoInChannel
        ? {
            id: thread.id,
            title:
              thread.task?.title ??
              (thread.text || filesLine(thread.files.map(({ name }) => name)) || 'Message deleted'),
          }
        : null,
    alsoInChannel: message.alsoInChannel,
    replies: null,
    edited: message.editedAt !== null,
    mentions: message.mentions.map(({ user }) => named(user)),
    atChannel: message.atChannel,
    reactions: reactionsOf(message.reactions, me, named),
    card: aboutGroup
      ? { kind: 'group', group: aboutGroup, opens: opens.has(aboutGroup.id) }
      : aboutFeedback
        ? {
            kind: 'feedback',
            id: aboutFeedback.id,
            feedback: aboutFeedback.kind,
            at: aboutFeedback.createdAt,
            text: aboutFeedback.text,
            opens: opens.has(aboutFeedback.id),
          }
        : null,
    files: message.files.map(({ id, name, size, type, width, height }) => ({
      id,
      name,
      size,
      image: type && width && height ? { width, height } : null,
    })),
  }
}

/**
 * M 13: of the messages that `here` names, a conversation's or a thread's replies, those that a
 * page shows, in the order written: the newest `NEWEST`, or from the message with the id `from`
 * on, the newest `FROM_AT_MOST` of them; and where "Show earlier messages" (or replies) would show
 * from, `NEWEST` further back: none where nothing is earlier, nor where the page shows as many as
 * it may already, where it would show the same again.
 */
async function shownFrom(
  here: Prisma.MessageWhereInput,
  from: string | null,
): Promise<{ shown: Selected[]; earlier: string | null }> {
  const start = from
    ? await prisma.message.findFirst({
        where: { AND: [{ id: from }, here] },
        select: { createdAt: true },
      })
    : null
  const newest = await prisma.message.findMany({
    where: start ? { AND: [here, { createdAt: { gte: start.createdAt } }] } : here,
    orderBy: NEWEST_FIRST,
    take: start ? FROM_AT_MOST : NEWEST,
    select: SHOWN,
  })
  const first = newest.at(-1)
  const before =
    first && newest.length < FROM_AT_MOST
      ? await prisma.message.findMany({
          where: {
            AND: [
              here,
              {
                OR: [
                  { createdAt: { lt: first.createdAt } },
                  { createdAt: first.createdAt, id: { lt: first.id } },
                ],
              },
            ],
          },
          orderBy: NEWEST_FIRST,
          take: NEWEST,
          select: { id: true },
        })
      : []
  return { shown: newest.reverse(), earlier: before.at(-1)?.id ?? null }
}

/**
 * M 13: the messages that a page shows of a conversation, of a channel what stands in it
 * (`IN_CHANNEL`), as `shownFrom` reads them, and where "Show earlier messages" would show from.
 */
async function shownOf(
  person: Person,
  conversationId: string | null,
  from: string | null,
  numbers: Numbers = new Map(),
  leads = false,
): Promise<Pick<Shown, 'messages' | 'earlier'>> {
  if (!conversationId) return { messages: [], earlier: null }
  const { shown, earlier } = await shownFrom({ conversationId, ...IN_CHANNEL }, from)
  const [groups, named] = await Promise.all([
    opening(
      person,
      shown.flatMap(({ aboutGroup }) => (aboutGroup ? [aboutGroup.id] : [])),
    ),
    namesFor(person),
  ])
  // A card's feedback opens on Feedback for an admin alone (rule 18).
  const opens = isAdmin(person)
    ? new Set([...groups, ...shown.flatMap(({ aboutFeedback: one }) => (one ? [one.id] : []))])
    : groups
  return {
    messages: shown.map((message) =>
      shownMessage(message, person.id, named, numbers, opens, leads),
    ),
    earlier,
  }
}

/** Of these groups, those whose page opens for the person (rule 14): what a card links to. */
async function opening(person: Person, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set()
  const groups = await prisma.group.findMany({
    where: { AND: [{ id: { in: ids } }, visibleTo(person)] },
    select: { id: true },
  })
  return new Set(groups.map(({ id }) => id))
}

/**
 * Whether a reply counts as unread for the person, written after what they read (M 2.6, 12):
 * somebody else's; the hub's line that somebody else marked a task done; the line that a task's
 * due day passed, also for whoever has the task (M 11); the other lines of a task where they
 * mention the person (`TOLD`); not the line that somebody joined. Every line but what they did
 * themselves where they lead the group (`leads`: `LEAD`). `mentions`: of the person.
 */
const countsFor = (
  person: Person,
  message: {
    authorId: string | null
    line: string | null
    personId: string | null
    mentions: { userId: string }[]
  },
  leads = false,
) =>
  message.authorId
    ? message.authorId !== person.id
    : message.line === 'overdue' ||
      (message.line === 'done' && message.personId !== person.id) ||
      (isTold(message.line) && message.mentions.some(({ userId }) => userId === person.id)) ||
      (leads && message.line !== null && message.personId !== person.id)

/** What `countsFor` reads of whom a message mentions: the person alone. */
const mentionOf = (person: Person) =>
  ({ where: { userId: person.id }, select: { userId: true } }) satisfies Prisma.Message$mentionsArgs

/**
 * M 7: from when what is in the channels of these groups counts for the person, by group: the
 * latest of since when they are a member, when it, its team or the team that either is a
 * sub-team of (`pa`; rule 76) was last shown again, and what `countsFrom` says.
 */
async function countsFromIn(person: Person, groupIds: string[]): Promise<Map<string, Date>> {
  if (groupIds.length === 0) return new Map()
  const rows = await prisma.$queryRaw<{ id: string; from: Date }[]>`
    SELECT g.id,
      coalesce(greatest(m.member_since, g.shown_at, t.shown_at, pa.shown_at, ${countsFrom(person)}::timestamptz), 'epoch') AS "from"
    FROM groups g
    LEFT JOIN groups t ON t.id = g.team_id
    LEFT JOIN groups pa ON pa.id = coalesce(t.parent_id, g.parent_id)
    LEFT JOIN memberships m ON m.group_id = g.id AND m.user_id = ${person.id} AND m.status = 'member'
    WHERE g.id = ANY(${groupIds}::text[])`
  return new Map(rows.map(({ id, from }) => [id, from]))
}

/** A thread's replies, as `repliesOf` reads them: the newest first. */
type Reply = {
  threadId: string | null
  authorId: string | null
  line: string | null
  personId: string | null
  createdAt: Date
  author: { name: string } | null
  mentions: { userId: string }[]
}

/** How many of a thread's replies count as unread for the person, after `read` (M 12). */
const unreadOf = (person: Person, replies: Reply[], read: Date, leads: boolean) =>
  replies.filter((reply) => reply.createdAt > read && countsFor(person, reply, leads)).length

/**
 * Who wrote a reply, as its thread's first message names them: by first name; the hub's line,
 * "PFP"; a deleted account's, `DELETED_ACCOUNT` (M 6).
 */
const firstName = (reply: Pick<Reply, 'author' | 'line'>) =>
  reply.author ? firstNameOf(reply.author.name) : reply.line ? 'PFP' : DELETED_ACCOUNT

/**
 * The person's threads (the module's head), of those whose first message is one of `roots` where
 * that is given, with their replies, the newest first, and up to when each counts as read for
 * them (M 7, 12): a thread is theirs where they wrote in it or were mentioned in it (not by
 * `@channel`: the prototype's Uncertain choice 34), it has a reply, and its channel is one they
 * open and that runs. Without what any of them says: every page of Messages asks this, and a
 * thread's replies may be many and long (2,000 of 40,000 characters, an hour's writing within
 * the limits of M 14, made each page of whoever follows it read 80 MB, 330 MB of the hub's
 * memory); `threadsOf` reads what its cards show of them (`PREVIEWED`).
 */
async function followedOf(person: Person, roots?: string[]) {
  const wrote = await prisma.message.findMany({
    where: following(person, roots),
    select: {
      id: true,
      authorId: true,
      line: true,
      createdAt: true,
      author: { select: { name: true } },
      person: { select: { id: true, name: true } },
      task: { select: { title: true } },
      conversation: { select: { groupId: true, group: { select: TEAM_NAMED } } },
      replies: {
        orderBy: NEWEST_FIRST,
        select: {
          id: true,
          threadId: true,
          authorId: true,
          line: true,
          personId: true,
          createdAt: true,
          author: { select: { name: true } },
          person: { select: { id: true, name: true } },
          mentions: mentionOf(person),
        },
      },
      threadReads: { where: { userId: person.id }, select: { upTo: true } },
    },
  })
  const reads = await readsOf(person, wrote)
  const led = await ledOf(person, [
    ...new Set(wrote.map(({ conversation }) => conversation.groupId!)),
  ])
  return wrote
    .filter(({ id }) => reads.has(id))
    .map((thread) => {
      const read = reads.get(thread.id)!
      const groupId = thread.conversation.groupId!
      const unread = unreadOf(person, thread.replies, read, led.has(groupId))
      return { thread, groupId, read, unread }
    })
}

/** The threads that `followedOf` says the person follows, of those whose first message is one of `roots`. */
function following(person: Person, roots?: string[]): Prisma.MessageWhereInput {
  // A mention of them, the hub's line that a task of theirs is past its day too (`noteOverdue`;
  // the prototype's `followedThreads`).
  const mentioned = { mentions: { some: { userId: person.id } } } satisfies Prisma.MessageWhereInput
  return {
    threadId: null,
    ...(roots && { id: { in: roots } }),
    conversation: { groupId: { not: null } },
    replies: { some: {} },
    OR: [
      { authorId: person.id },
      mentioned,
      // Whoever has a task counts as having written in its thread (the vault's item "map the
      // hub's triggers and notifications as a flowchart", Decided changes, 1).
      { task: { people: { some: { userId: person.id } } } },
      { replies: { some: { OR: [{ authorId: person.id }, mentioned] } } },
    ],
  }
}

/**
 * Of these threads the person may follow, up to when each counts as read for them, by its first
 * message's id (M 7, 12): those of channels they open and that run alone.
 */
async function readsOf(
  person: Person,
  threads: {
    id: string
    conversation: { groupId: string | null }
    threadReads: { upTo: Date }[]
  }[],
): Promise<Map<string, Date>> {
  const groupIds = [...new Set(threads.map(({ conversation }) => conversation.groupId!))]
  const open = new Set(
    (
      await prisma.group.findMany({
        where: { id: { in: groupIds }, AND: [opens(person), { ended: null }] },
        select: { id: true },
      })
    ).map(({ id }) => id),
  )
  const from = await countsFromIn(person, [...open])
  return new Map(
    threads
      .filter(({ conversation }) => open.has(conversation.groupId!))
      .map(({ id, conversation, threadReads }) => {
        const counted = from.get(conversation.groupId!) ?? new Date(0)
        const mark = threadReads[0]?.upTo
        return [id, mark && mark > counted ? mark : counted]
      }),
  )
}

/**
 * Of the threads whose first message is one of `roots`, how many replies the person has not
 * read, by its first message's id, of those they follow (as `followedOf` counts them, M 12):
 * what a list of tasks and a task's page show, which read no reply that was read already, and
 * no text (the Report of the vault's item "build the pages around Messages in the hub", 1.4).
 */
async function unreadReplies(person: Person, roots: string[]): Promise<Map<string, number>> {
  const threads = await prisma.message.findMany({
    where: following(person, roots),
    select: {
      id: true,
      conversation: { select: { groupId: true } },
      threadReads: { where: { userId: person.id }, select: { upTo: true } },
    },
  })
  const reads = await readsOf(person, threads)
  if (reads.size === 0) return new Map()
  const since = new Date(Math.min(...[...reads.values()].map((read) => read.getTime())))
  const replies = await prisma.message.findMany({
    where: { threadId: { in: [...reads.keys()] }, createdAt: { gt: since } },
    select: {
      threadId: true,
      createdAt: true,
      authorId: true,
      line: true,
      personId: true,
      mentions: mentionOf(person),
    },
  })
  const led = await ledOf(person, [
    ...new Set(threads.map(({ conversation }) => conversation.groupId!)),
  ])
  const groupOf = new Map(threads.map(({ id, conversation }) => [id, conversation.groupId!]))
  const unread = new Map([...reads.keys()].map((id) => [id, 0]))
  for (const reply of replies) {
    const read = reads.get(reply.threadId!)!
    const leads = led.has(groupOf.get(reply.threadId!)!)
    if (reply.createdAt > read && countsFor(person, reply, leads)) {
      unread.set(reply.threadId!, unread.get(reply.threadId!)! + 1)
    }
  }
  return unread
}

/**
 * How much of a message a list shows, at most: its row and a thread's card show a line or two
 * of it, and a message may be 40,000 characters long (M 14; one sent before 2026-11-30 a
 * megabyte), which every page of Messages would else carry.
 */
const PREVIEWED = 200

/**
 * A message, or a reply, as a list shows it (the prototype's `preview`), its first `PREVIEWED`
 * characters, to a reader who reads names as `named` (rule 6).
 */
function previewOf(
  person: Person,
  named: Names,
  message: {
    authorId: string | null
    author: { name: string } | null
    line: string | null
    person: { id: string; name: string } | null
    text: string
    /** Its files' names, of a message of files alone (rule 70): what a list says of it. */
    files?: string | null
    createdAt: Date
  },
): Preview {
  const { author, line, createdAt: at } = message
  const text = message.text || (message.files ? `📎 ${message.files}` : '')
  if (line) {
    const name = message.person ? named(message.person) : ''
    const said: Record<HubLine, string> = {
      joined: `${name} joined`,
      left: `${name} left`,
      role_claimed: `${name} claimed the role ${text}`,
      role_given_back: `${name} gave the role ${text} back`,
      done: `${name} marked ${text} done`,
      overdue: `${text} is overdue`,
      given: `${name} changed who has ${text}`,
      taken_off: `${name} changed who has ${text}`,
      claimed: `${name} claimed ${text}`,
      given_back: `${name} gave ${text} back`,
      due_changed: `${name} changed the due date of ${text}`,
      removed: `${name} removed ${text}`,
      due_soon: `${text} is due soon`,
    }
    return { by: null, text: said[line as HubLine] ?? '', at }
  }
  const words = cut(cut(text, PREVIEWED * 2).replace(/\s+/g, ' '), PREVIEWED)
  if (!author)
    return text
      ? { by: DELETED_ACCOUNT, text: words, at }
      : { by: null, text: 'Message deleted', at }
  const by = message.authorId === person.id ? 'You' : firstNameOf(author.name)
  return { by, text: words, at }
}

/** The first `length` characters of a text, without half of an emoji at the end. */
function cut(text: string, length: number): string {
  const part = text.slice(0, length)
  return /[\uD800-\uDBFF]$/.test(part) ? part.slice(0, -1) : part
}

/** A preview as one line of text: "Laura: Thursday.", "Priya Raman joined". */
const lineOf = ({ by, text }: Preview) => (by ? `${by}: ${text}` : text)

/**
 * The person's threads as Threads shows them (the prototype's Spec 9, its Uncertain choice
 * 26): unread first, then by their newest reply, the newest first.
 */
async function threadsOf(person: Person, named: Names): Promise<ThreadCard[]> {
  const threads = await followedOf(person)
  if (threads.length === 0) return []
  // What a card shows of its thread's first message and of its newest reply, and no more of
  // either (`PREVIEWED`, as `standingsOf` reads a row's).
  const shown = threads.flatMap(({ thread }) => [thread.id, thread.replies[0].id])
  const said = new Map(
    (
      await prisma.$queryRaw<{ id: string; text: string; files: string | null }[]>`
        SELECT x.id, left(x.text, ${Prisma.raw(String(PREVIEWED * 2))}) AS text, ${FILES_OF}
        FROM messages x WHERE x.id = ANY(${shown}::text[])`
    ).map(({ id, text, files }) => [id, { text, files }]),
  )
  return threads
    .map(({ thread, groupId, unread }) => {
      const newest = thread.replies[0]
      return {
        id: thread.id,
        groupId,
        channel: thread.conversation.group ? teamName(thread.conversation.group) : '',
        title:
          thread.task?.title ??
          lineOf(previewOf(person, named, { ...thread, text: '', ...said.get(thread.id) })),
        last: previewOf(person, named, { ...newest, text: '', ...said.get(newest.id) }),
        replies: thread.replies.length,
        unread,
      }
    })
    .sort(
      (a, b) =>
        Number(b.unread > 0) - Number(a.unread > 0) || b.last.at.getTime() - a.last.at.getTime(),
    )
}

/**
 * Of a channel's messages that a page shows, the replies of each thread's first message (the
 * prototype's Spec 7): how many, who, and how many the reader has not read, of a thread they
 * follow.
 */
async function withReplies(person: Person, messages: ShownMessage[]): Promise<ShownMessage[]> {
  const roots = messages.filter(
    (message) =>
      (!message.line || message.line.kind === 'overdue' || message.line.kind === 'due_soon') &&
      !message.repliedTo,
  )
  if (roots.length === 0) return messages
  const ids = roots.map(({ id }) => id)
  const [replies, followed] = await Promise.all([
    prisma.message.findMany({
      where: { threadId: { in: ids } },
      orderBy: NEWEST_FIRST,
      select: {
        threadId: true,
        authorId: true,
        line: true,
        personId: true,
        createdAt: true,
        author: { select: { id: true, name: true } },
      },
    }),
    followedOf(person, ids),
  ])
  const named = await namesFor(person)
  const unread = new Map(followed.map(({ thread, unread }) => [thread.id, unread]))
  return messages.map((message) => {
    const own = replies.filter(({ threadId }) => threadId === message.id)
    if (own.length === 0) return message
    const who = [...new Set(own.flatMap(({ author }) => (author ? [named(author)] : [])))]
    return {
      ...message,
      replies: {
        count: own.length,
        who: who.slice(0, 3),
        last: firstName(own[0]),
        unread: unread.get(message.id) ?? 0,
      },
    }
  })
}

/**
 * Of a project, its tasks in their order, who has each as a reader reads names (`named`: rule
 * 6), or "Everyone", and where each one's page is among them.
 */
async function tasksOf(groupId: string, kind: GroupKind, named: Names) {
  const tasks = isProject(kind)
    ? await prisma.task.findMany({
        where: { groupId },
        orderBy: taskOrder,
        select: {
          id: true,
          title: true,
          everyone: true,
          done: true,
          due: true,
          people: {
            orderBy: taskPeopleOrder,
            select: { user: { select: { id: true, name: true } } },
          },
        },
      })
    : []
  const today = hubToday()
  const listed: ChannelTask[] = tasks.map(({ id, title, everyone, done, due, people }) => ({
    id,
    title,
    who: everyone ? EVERYONE : people.map(({ user }) => named(user)).join(', ') || null,
    done,
    due: dayOfDate(due),
    dueToday: dayOfDate(due) === today,
  }))
  return { tasks: listed, numbers: new Map(tasks.map(({ id }, index) => [id, index + 1])) }
}

/** What the database says of each conversation of a list (M 7, 12): how far it counts as read, how much is unread, its newest message. */
type Standing = {
  id: string
  groupId: string | null
  otherId: string | null
  readUpTo: Date | null
  unread: number
  text: string | null
  files: string | null
  at: Date | null
  authorId: string | null
  authorName: string | null
  line: string | null
  personId: string | null
  personName: string | null
}

/**
 * M 7 and 12, for the conversations that `which` picks of those in the person's list (a channel
 * that stands in it, or a DM of theirs: the caller holds that): up to when each counts as read
 * for them, how many of the messages that stand in it count as unread for them (`countsFor`),
 * and its newest one. The moment from which a conversation counts is the latest of what
 * `countsFrom` and the module's head say; how far they read it, their read mark.
 */
function standingsOf(person: Person, which: Prisma.Sql): Promise<Standing[]> {
  const me = person.id
  return prisma.$queryRaw<Standing[]>`
    SELECT c.id, c.group_id AS "groupId",
      CASE WHEN c.group_id IS NULL THEN
        CASE WHEN c.first_id = ${me} THEN c.second_id ELSE c.first_id END
      END AS "otherId",
      ${readIn(person)} AS "readUpTo",
      (SELECT count(*)::int FROM messages x WHERE ${unreadIn(person)}) AS unread,
      newest.text, newest.files, newest.created_at AS at, newest.author_id AS "authorId", newest.name AS "authorName",
      newest.line::text, newest.person_id AS "personId", newest.person_name AS "personName"
    ${standingOf(person)}
    LEFT JOIN LATERAL (
      SELECT left(x.text, ${Prisma.raw(String(PREVIEWED * 2))}) AS text, ${FILES_OF},
        x.created_at, x.author_id, u.name, x.line, x.person_id, p.name AS person_name FROM messages x
      LEFT JOIN users u ON u.id = x.author_id
      LEFT JOIN users p ON p.id = x.person_id
      WHERE x.conversation_id = c.id AND ${STANDS}
      ORDER BY x.created_at DESC, x.id DESC LIMIT 1
    ) newest ON true
    WHERE ${which}`
}

/**
 * Of a message `x`, the names of its files (rule 70), as far as a list shows them
 * (`PREVIEWED`), with commas between them: `files`; none where it has none.
 */
const FILES_OF = Prisma.sql`left((SELECT string_agg(f.name, ', ' ORDER BY f.created_at, f.id)
    FROM message_files f WHERE f.message_id = x.id), ${Prisma.raw(String(PREVIEWED))}) AS files`

/** Of a message `x` of a conversation `c`: it stands in it (`IN_CHANNEL`): no reply but one also sent there. */
const STANDS = Prisma.sql`(x.thread_id IS NULL OR x.also_in_channel)`

/**
 * A conversation `c` of the person's, with what says how far it counts as read for them: their
 * mark (`r`), their membership of its group (`m`), the group (`g`) and its team (`t`).
 */
const standingOf = (person: Person) => Prisma.sql`
    FROM conversations c
    LEFT JOIN groups g ON g.id = c.group_id
    LEFT JOIN groups t ON t.id = g.team_id
    LEFT JOIN groups pa ON pa.id = coalesce(t.parent_id, g.parent_id)
    LEFT JOIN memberships m ON m.group_id = c.group_id AND m.user_id = ${person.id} AND m.status = 'member'
    LEFT JOIN read_marks r ON r.conversation_id = c.id AND r.user_id = ${person.id}`

/**
 * Up to when a conversation counts as read for the person (M 7, 12), of `standingOf`: the
 * latest of their mark and the moments of the module's head; where none of them is known, all
 * of it counts, from the beginning.
 */
const readIn = (person: Person) =>
  Prisma.sql`coalesce(greatest(r.up_to, m.member_since, g.shown_at, t.shown_at, pa.shown_at, ${countsFrom(person)}::timestamptz), 'epoch')`

/** Of a message `x`: it is unread for the person in the conversation `c` (`countsFor`, M 2.6). */
const unreadIn = (person: Person) => Prisma.sql`x.conversation_id = c.id AND ${STANDS}
  AND x.created_at > ${readIn(person)} AND ${countsIn(person.id)}`

/** A conversation's newest message, as a list shows it to a reader who reads names as `named`. */
function lastOf(person: Person, named: Names, standing: Standing | undefined): Row['last'] {
  if (!standing?.at || standing.text === null) return null
  return previewOf(person, named, {
    authorId: standing.authorId,
    author: standing.authorName === null ? null : { name: standing.authorName },
    line: standing.line,
    person:
      standing.personId === null || standing.personName === null
        ? null
        : { id: standing.personId, name: standing.personName },
    text: standing.text,
    files: standing.files,
    createdAt: standing.at,
  })
}

/**
 * Rules 56 and 57: the person's list (`ConversationList`): the channels of the teams and
 * projects they are a member of or lead, and their DMs that have a message, the newest first;
 * each with its newest message and how much of it is unread; and the threads they follow (the
 * module's head). Null for whoever has no messaging (rule 55).
 */
export async function listConversations(person: Person): Promise<ConversationList | null> {
  if (!hasMessaging(person)) return null
  const named = await namesFor(person)
  const threads = await threadsOf(person, named)
  const groups = await prisma.group.findMany({
    where: listed(person),
    select: { id: true, kind: true, ...TEAM_NAMED },
  })
  const ids = groups.map(({ id }) => id)
  const standings = await standingsOf(
    person,
    Prisma.sql`c.group_id = ANY(${ids}::text[]) OR c.first_id = ${person.id} OR c.second_id = ${person.id}`,
  )
  const ofGroup = new Map(standings.map((standing) => [standing.groupId, standing]))
  const channels = groups.map(({ id, kind, ...group }): Row => {
    const standing = ofGroup.get(id)
    return {
      id,
      kind: isTeam(kind) ? 'team' : 'project',
      name: teamName(group),
      last: lastOf(person, named, standing),
      unread: standing?.unread ?? 0,
    }
  })
  // A DM whose other person deleted their account has none, and is named by its own id (M 6).
  const dms = standings.filter((standing) => standing.groupId === null && standing.at)
  const others = await prisma.user.findMany({
    where: { id: { in: dms.flatMap(({ otherId }) => (otherId ? [otherId] : [])) } },
    select: { id: true, name: true },
  })
  const names = new Map(others.map((other) => [other.id, named(other)]))
  const direct = dms.map((standing): Row => ({
    id: standing.otherId ?? standing.id,
    kind: 'dm',
    name: standing.otherId ? (names.get(standing.otherId) ?? '') : DELETED_ACCOUNT,
    last: lastOf(person, named, standing),
    unread: standing.unread,
    ...(!standing.otherId && { deleted: true as const }),
  }))
  const at = ({ last }: Row) => last?.at.getTime() ?? 0
  return {
    rows: [...channels, ...direct].sort((a, b) => at(b) - at(a) || byName(a, b)),
    threads,
  }
}

/**
 * Rule 56: the channel of the group with this id, with its newest messages, or those from the
 * message `from` on (M 13), and up to when it counts as read for the person (M 7, 12), with
 * whether they write there; null for whoever may not read it, has no messaging (rule 55), or
 * names a group that has none.
 */
export async function getChannel(
  person: Person,
  id: string,
  from: string | null = null,
): Promise<ChannelPage | null> {
  if (!hasMessaging(person)) return null
  const group = await prisma.group.findFirst({
    where: { id, ...reads(person) },
    select: {
      id: true,
      kind: true,
      ...TEAM_NAMED,
      slug: true,
      ended: true,
      conversation: { select: { id: true } },
    },
  })
  if (!group) return null
  const conversationId = group.conversation?.id ?? null
  const inList = (await prisma.group.count({ where: { AND: [{ id }, listed(person)] } })) > 0
  const { tasks, numbers } = await tasksOf(group.id, group.kind, await namesFor(person))
  // Its lines count for its lead where it stands in their list, as `standingsOf` counts them.
  const leads = inList && (await ledOf(person, [group.id])).has(group.id)
  const [people, shown, standings, manages, email, writes] = await Promise.all([
    peopleOf(group.id),
    shownOf(person, conversationId, from, numbers, leads),
    inList && conversationId ? standingsOf(person, Prisma.sql`c.id = ${conversationId}`) : [],
    managesGroup(person, group.id),
    inList ? settingOf(person.id, conversationId, false) : null,
    opensChannel(person, group.id),
  ])
  return {
    id: group.id,
    name: teamName(group),
    team: isTeam(group.kind),
    kind: group.kind,
    slug: group.slug,
    people: people.length,
    mentionable: writes
      ? people
          .filter((one) => one.id !== person.id)
          .map((one) => ({ ...one, written: mentionText(one, people) }))
      : [],
    manages,
    writes,
    everyoneReads: group.kind === EVERYONE_READS.kind,
    ended: group.ended !== null,
    tasks,
    ...shown,
    messages: await withReplies(person, shown.messages),
    readUpTo: standings[0]?.readUpTo ?? null,
    email,
  }
}

/**
 * M 4.1: who is in the channel of the group with this id: of its members and its lead, whoever
 * has messaging (rule 55), by name as everyone reads it (rule 6), since what an @ puts into a
 * text everyone there reads. They read it, an @ offers them (M 9), `@channel` reaches them.
 */
async function peopleOf(groupId: string): Promise<Mentionable[]> {
  const [people, named] = await Promise.all([
    prisma.user.findMany({
      where: {
        AND: [
          withMessaging(),
          {
            OR: [
              { memberships: { some: { groupId, status: 'member' } } },
              { ledGroups: { some: { id: groupId } } },
            ],
          },
        ],
      },
      select: { id: true, name: true },
    }),
    namesFor(null),
  ])
  return people.map((one) => ({ id: one.id, name: named(one) })).sort(byName)
}

/** Rules 29 and 39: whether the person manages the group with this id (M 4.3). */
async function managesGroup(person: Person, groupId: string): Promise<boolean> {
  // An admin's `managedBy` is the empty filter, which Prisma would pass among others (fact 64).
  if (person.isAdmin) return inHub(person)
  return (await prisma.group.count({ where: { AND: [{ id: groupId }, managedBy(person)] } })) > 0
}

/**
 * Rule 56: of the channel of the group with this id, the thread whose first message has the id
 * `first` (the prototype's Spec 7): that message and its replies, its newest or from the reply
 * `from` on (M 13: `ThreadPage`), and up to when it counts as read for the person (M 12; the
 * module's head). Null for whoever may not read the channel, has no messaging (rule 55), and for
 * a message that begins no thread there: a reply, or the hub's line, which takes none (the
 * prototype's Uncertain choice 29).
 */
export async function getThread(
  person: Person,
  id: string,
  first: string,
  from: string | null = null,
): Promise<ThreadPage | null> {
  if (!hasMessaging(person)) return null
  const group = await prisma.group.findFirst({
    where: { id, ...reads(person) },
    select: { id: true, kind: true, ended: true },
  })
  if (!group) return null
  const root = await prisma.message.findFirst({
    where: { id: first, threadId: null, ...BEGINS, conversation: { groupId: group.id } },
    select: SHOWN,
  })
  if (!root) return null
  const named = await namesFor(person)
  const [{ numbers }, replies, count, inList, followed, since, mark] = await Promise.all([
    tasksOf(group.id, group.kind, named),
    shownFrom({ threadId: root.id }, from),
    prisma.message.count({ where: { threadId: root.id } }),
    prisma.group.count({ where: { AND: [{ id }, listed(person)] } }),
    followedOf(person, [root.id]),
    countsFromIn(person, [group.id]),
    prisma.threadRead.findUnique({
      where: { userId_threadId: { userId: person.id, threadId: root.id } },
      select: { upTo: true },
    }),
  ])
  const counts = group.ended === null && (inList > 0 || followed.length > 0)
  const counted = since.get(group.id) ?? new Date(0)
  const leads = inList > 0 && (await ledOf(person, [group.id])).has(group.id)
  return {
    first: shownMessage(root, person.id, named, numbers, undefined, leads),
    replies: replies.shown.map((reply) => ({
      ...shownMessage(reply, person.id, named, numbers, undefined, leads),
      // In its thread's pane a reply names no thread: it stands in it.
      repliedTo: null,
    })),
    count,
    earlier: replies.earlier,
    readUpTo: counts ? (mark && mark.upTo > counted ? mark.upTo : counted) : null,
  }
}

/** Rule 56: whether the person opens the channel of the group with this id (`opens`). */
async function opensChannel(person: Person, groupId: string): Promise<boolean> {
  return (await prisma.group.count({ where: { AND: [{ id: groupId }, opens(person)] } })) > 0
}

/** Who a page names as whom a question goes to, as `writesTo` asks of them. */
const ASKED = { id: true, name: true, standing: true, isAdmin: true, email: true } as const

/**
 * What a team's or a project's page offers of messaging (rule 62; M 31.1; the prototype's Spec
 * 14, screens 16 to 19): "Open channel" to whoever reads its channel (`opens`: rule 56, M 4.1 and
 * 4.2), with whether they write there (`writes`: not who only reads a local circle's), and to
 * anyone else "Ask a question" (`asks`), a DM with whom its page names: its lead, of a project
 * without one whoever started it, else its team's lead; none where that person has no
 * messaging, and where there is nobody.
 */
export type GroupMessaging = {
  opens: boolean
  writes: boolean
  asks: { id: string; name: string } | null
}

/**
 * Rule 62: what the page of the team or project with this id offers the person of messaging
 * (`GroupMessaging`). Null for whoever has no messaging (rule 55), and of a group that has no
 * channel or that the person may not see.
 */
export async function groupMessaging(
  person: Person,
  groupId: string,
): Promise<GroupMessaging | null> {
  if (!hasMessaging(person)) return null
  const group = await prisma.group.findFirst({
    where: { AND: [{ id: groupId }, WITH_CHANNEL, visibleTo(person)] },
    select: {
      kind: true,
      followsId: true,
      lead: { select: ASKED },
      creator: { select: ASKED },
      team: { select: { lead: { select: ASKED } } },
    },
  })
  if (!group) return null
  if (await opensChannel(person, groupId)) return { opens: true, writes: true, asks: null }
  if ((await prisma.group.count({ where: { AND: [{ id: groupId }, reads(person)] } })) > 0) {
    return { opens: true, writes: false, asks: null }
  }
  // Of a project that follows a template, nobody: admins alone manage it (rule 67).
  const named = isProject(group.kind)
    ? (group.lead ?? (group.followsId ? null : (group.creator ?? group.team?.lead ?? null)))
    : group.lead
  return {
    opens: false,
    writes: false,
    asks:
      named && writesTo(person, named)
        ? { id: named.id, name: (await namesFor(person))(named) }
        : null,
  }
}

/** A task's discussion as a list of tasks shows it (the prototype's Spec 15, its Uncertain choice 17). */
export type TaskTalk = {
  /** How many messages its thread has: its first, its replies, the hub's line among them. */
  count: number
  /** How many of its replies the reader has not read, of a thread they follow (`followedOf`). */
  unread: number
}

/**
 * Rule 62 (M 8, 31; the prototype's Spec 15, screen 16): of the project with this id, the task
 * of each discussion, by its id, with how many messages it has and how many of them the reader
 * has not read, where they follow it, as its channel shows them below its first message. For
 * whoever opens its channel (rule 56) alone; null for anybody else, and without messaging (55).
 */
export async function listTaskTalks(
  person: Person,
  groupId: string,
): Promise<Record<string, TaskTalk> | null> {
  if (!hasMessaging(person) || !(await opensChannel(person, groupId))) return null
  const firsts = await prisma.message.findMany({
    where: { threadId: null, taskId: { not: null }, ...BEGINS, conversation: { groupId } },
    select: { id: true, taskId: true, _count: { select: { replies: true } } },
  })
  if (firsts.length === 0) return {}
  const unread = await unreadReplies(
    person,
    firsts.map(({ id }) => id),
  )
  return Object.fromEntries(
    firsts.map(({ id, taskId, _count }) => [
      taskId!,
      { count: 1 + _count.replies, unread: unread.get(id) ?? 0 },
    ]),
  )
}

/**
 * A task's discussion as its page shows it (M 8; the prototype's Spec 8 and 15, its Uncertain
 * choices 15 to 17; screens 20 and 21): what its panes need of its project's channel, its thread
 * where it has one, how many messages that has and how many of them the reader has not read,
 * where they follow it (`TaskTalk`).
 */
export type Discussion = TaskTalk & {
  channel: Pick<
    ChannelPage,
    | 'id'
    | 'name'
    | 'team'
    | 'kind'
    | 'slug'
    | 'people'
    | 'mentionable'
    | 'manages'
    | 'writes'
    | 'ended'
  >
  thread: ThreadPage | null
}

/**
 * Rule 62 (M 8, 31): the discussion of the task with this id, for whoever opens its project's
 * channel (rule 56), as its pane in the channel shows it (`getThread`), its newest replies or
 * those from the reply `from` on; a task without one has none yet, which its first message
 * begins. Null for anybody else, and without messaging (55).
 */
export async function getDiscussion(
  person: Person,
  taskId: string,
  from: string | null = null,
): Promise<Discussion | null> {
  if (!hasMessaging(person)) return null
  const task = await prisma.task.findUnique({ where: { id: taskId }, select: { groupId: true } })
  if (!task) return null
  const group = await prisma.group.findFirst({
    where: { AND: [{ id: task.groupId }, opens(person)] },
    select: { id: true, kind: true, name: true, slug: true, ended: true },
  })
  if (!group) return null
  const first = await prisma.message.findFirst({
    where: { taskId, threadId: null, ...BEGINS, conversation: { groupId: group.id } },
    select: { id: true },
  })
  const [people, manages, thread, unread] = await Promise.all([
    peopleOf(group.id),
    managesGroup(person, group.id),
    first ? getThread(person, group.id, first.id, from) : null,
    first ? unreadReplies(person, [first.id]) : new Map<string, number>(),
  ])
  return {
    channel: {
      id: group.id,
      name: group.name,
      team: false,
      kind: group.kind,
      slug: group.slug,
      people: people.length,
      mentionable: people
        .filter((one) => one.id !== person.id)
        .map((one) => ({ ...one, written: mentionText(one, people) })),
      manages,
      writes: true,
      ended: group.ended !== null,
    },
    thread,
    count: thread ? 1 + thread.count : 0,
    unread: first ? (unread.get(first.id) ?? 0) : 0,
  }
}

/**
 * Rule 62 (M 31.3): the count beside the tab on every page that is not Messages, as Messages
 * counts it (`unreadCount` in components/messages/view.tsx): the conversations of the person's
 * list with something unread (as `standingsOf` says) and the threads they follow with a reply
 * they have not read (as `followedOf` says), each once; but the thread whose first message is
 * `except`, which the page shows itself, a task's discussion. Two reads of the database at once,
 * of whether anything is unread rather than how much, where the list's are six one after the
 * other with all it shows: so that no page feels it (Purpose, success 4). Null without
 * messaging (rule 55).
 */
export async function countUnread(
  person: Person,
  except: string | null = null,
): Promise<number | null> {
  if (!hasMessaging(person)) return null
  const me = person.id
  // Both at once, so that a page waits for one of them: the channels the person opens that run
  // (`opens`), those they are in standing in their list (`listed`); and, of every conversation
  // that may be theirs and every thread they wrote in or were named in, those with something
  // unread for them, by its group. The first then says which of the second count.
  const [groups, unread] = await Promise.all([
    prisma.group.findMany({
      where: { AND: [opens(person), { ended: null }] },
      select: {
        id: true,
        leadId: true,
        memberships: { where: { userId: me, status: 'member' }, select: { id: true } },
      },
    }),
    // Of their list, whether anything is unread, not how much (`standingsOf`); of the threads
    // they follow, found from what is theirs (their messages, and the mentions of them, the
    // lines of their tasks past their day among them, and the threads of their tasks: each by an
    // index), not from every channel's threads (`followedOf`).
    prisma.$queryRaw<{ thread: boolean; groupId: string | null }[]>`
      WITH theirs AS (
        SELECT coalesce(x.thread_id, x.id) AS id FROM messages x WHERE x.author_id = ${me}
        UNION
        SELECT coalesce(x.thread_id, x.id) FROM mentions n
          JOIN messages x ON x.id = n.message_id WHERE n.user_id = ${me}
        UNION
        SELECT x.id FROM task_people tp
          JOIN messages x ON x.task_id = tp.task_id AND x.thread_id IS NULL WHERE tp.user_id = ${me}
      )
      SELECT false AS thread, c.group_id AS "groupId" ${standingOf(person)}
        WHERE (c.first_id = ${me} OR c.second_id = ${me} OR m.id IS NOT NULL OR g.lead_id = ${me})
          AND EXISTS (SELECT 1 FROM messages x WHERE ${unreadIn(person)})
      UNION ALL
      SELECT true, c.group_id FROM theirs
        JOIN messages f ON f.id = theirs.id AND f.thread_id IS NULL
        JOIN conversations c ON c.id = f.conversation_id
        JOIN groups g ON g.id = c.group_id
        LEFT JOIN groups t ON t.id = g.team_id
        LEFT JOIN groups pa ON pa.id = coalesce(t.parent_id, g.parent_id)
        LEFT JOIN memberships m ON m.group_id = g.id AND m.user_id = ${me} AND m.status = 'member'
        LEFT JOIN thread_reads r ON r.thread_id = f.id AND r.user_id = ${me}
        WHERE f.id IS DISTINCT FROM ${except}
          AND EXISTS (SELECT 1 FROM messages x WHERE x.thread_id = f.id
            AND x.created_at > ${readIn(person)} AND ${countsIn(me)})`,
  ])
  const open = new Set(groups.map(({ id }) => id))
  const inList = new Set(
    groups
      .filter(({ leadId, memberships }) => leadId === me || memberships.length > 0)
      .map(({ id }) => id),
  )
  // A DM has no group; a channel counts where it stands in the list, a thread where it opens.
  return unread.filter(({ thread, groupId }) =>
    groupId === null ? !thread : (thread ? open : inList).has(groupId),
  ).length
}

/** That an admin answered a piece of feedback in a DM: who, and when. Never what the DM says. */
export type FeedbackAnswer = { by: string; at: Date }

/**
 * Rules 18, 57 and 62 (the vault's item `let admins reply to feedback by email from the hub`,
 * Spec 8): of each of these pieces of feedback, by its id, who answered it in a DM and when, the
 * oldest first: the message that carries the feedback as its card ("Reply in a DM", rule 60).
 * It is what Feedback's line "<name> replied in a DM <day>" says, to the admins who have
 * messaging, and all that anybody but the DM's two people has of it: no word of the DM. A
 * message that was deleted leaves no line, nor one whose author deleted their account since.
 * Null for anybody but an admin, and without messaging (rule 55).
 */
export async function feedbackAnswers(
  person: Person,
  feedbackIds: string[],
): Promise<Record<string, FeedbackAnswer[]> | null> {
  if (!hasMessaging(person) || !person.isAdmin) return null
  const answers = await prisma.message.findMany({
    where: { aboutFeedbackId: { in: feedbackIds }, authorId: { not: null } },
    orderBy: { createdAt: 'asc' },
    select: {
      aboutFeedbackId: true,
      createdAt: true,
      author: { select: { name: true, email: true } },
    },
  })
  const of: Record<string, FeedbackAnswer[]> = {}
  for (const { aboutFeedbackId, createdAt, author } of answers) {
    if (!aboutFeedbackId || !author) continue
    ;(of[aboutFeedbackId] ??= []).push({ by: author.name || author.email, at: createdAt })
  }
  return of
}

/**
 * Rule 57: the DM of the person with the person whose id this is, with its newest messages, or
 * those from the message `from` on (M 13), and up to when it counts as read for them (M 7,
 * 12). A DM without a message opens with anybody who has messaging, for its first; one that
 * has messages opens for either of its two people who has messaging, who writes there while
 * the other has it too. Null for anybody else, and for oneself. `about`: what the page's address
 * names for a card (M 10), which the reader's next message carries where `cardOf` allows it.
 * Once the other person deleted their account, the DM's own id names it (`deletedDm`).
 */
export async function getDm(
  person: Person,
  otherId: string,
  from: string | null = null,
  about: About = {},
): Promise<DmPage | null> {
  if (!hasMessaging(person) || otherId === person.id) return null
  const other = await prisma.user.findUnique({
    where: { id: otherId },
    select: {
      id: true,
      name: true,
      zip: true,
      state: true,
      standing: true,
      isAdmin: true,
      email: true,
    },
  })
  if (!other) return deletedDm(person, otherId, from)
  const conversation = await prisma.conversation.findUnique({
    where: { firstId_secondId: pairOf(person.id, other.id) },
    select: { id: true },
  })
  const writes = writesTo(person, other)
  if (!conversation && !writes) return null
  const [shown, standings, card, email] = await Promise.all([
    shownOf(person, conversation?.id ?? null, from),
    conversation ? standingsOf(person, Prisma.sql`c.id = ${conversation.id}`) : [],
    writes ? cardOf(person, other.id, conversation?.id ?? null, about) : null,
    settingOf(person.id, conversation?.id ?? null, true),
  ])
  return {
    other: {
      id: other.id,
      name: (await namesFor(person))(other),
      // Rule 6: what everyone in the hub reads of whoever is in it.
      town: inHub(other) ? placeOf(other) : null,
      inHub: inHub(other),
      deleted: false,
    },
    writes,
    ...shown,
    readUpTo: standings[0]?.readUpTo ?? null,
    offered: card && { card: card.shown, about: card.about },
    email,
  }
}

/**
 * Rule 57 (M 6): the person's DM with this id, whose other person deleted their account: read
 * there, and written no more, with no card and nothing more to email. Null where it is none of
 * theirs, or its other person is still there (`getDm` names that one by their id).
 */
async function deletedDm(person: Person, id: string, from: string | null): Promise<DmPage | null> {
  const conversation = await prisma.conversation.findFirst({
    where: {
      id,
      groupId: null,
      OR: [
        { firstId: person.id, secondId: null },
        { firstId: null, secondId: person.id },
      ],
    },
    select: { id: true },
  })
  if (!conversation) return null
  const [shown, standings] = await Promise.all([
    shownOf(person, conversation.id, from),
    standingsOf(person, Prisma.sql`c.id = ${conversation.id}`),
  ])
  return {
    other: { id: conversation.id, name: DELETED_ACCOUNT, town: null, inHub: false, deleted: true },
    writes: false,
    ...shown,
    readUpTo: standings[0]?.readUpTo ?? null,
    offered: null,
    email: null,
  }
}

/**
 * Rule 60 (M 10): the card that the person's next message in their DM with `otherId` carries,
 * from what the DM's address names: a team or project whose page shows to the person (rule 14:
 * "Ask a question"), or a piece of feedback of `otherId`'s where the person is an admin ("Reply
 * in a DM"). Only the first message sent after it carries it (the prototype's Uncertain choice
 * 13): none where they sent one with it there already. What the message stores (`stored`), what
 * a page shows of it (`shown`), and what names it to the box (`about`).
 */
async function cardOf(
  person: Person,
  otherId: string,
  conversationId: string | null,
  about: About,
): Promise<{
  stored: { aboutGroupId: string } | { aboutFeedbackId: string }
  shown: Card
  about: About
} | null> {
  const sent = (where: Prisma.MessageWhereInput) =>
    conversationId
      ? prisma.message.count({ where: { conversationId, authorId: person.id, ...where } })
      : Promise.resolve(0)
  if (about.group) {
    const group = await prisma.group.findFirst({
      where: {
        AND: [{ id: about.group, kind: { in: [...PROJECTS, ...TEAMS] } }, visibleTo(person)],
      },
      select: { id: true, name: true, kind: true, slug: true, template: true },
    })
    if (!group || (await sent({ aboutGroupId: group.id })) > 0) return null
    return {
      stored: { aboutGroupId: group.id },
      shown: { kind: 'group', group, opens: true },
      about: { group: group.id },
    }
  }
  if (about.feedback && person.isAdmin) {
    const feedback = await prisma.feedback.findFirst({
      where: { id: about.feedback, userId: otherId },
      select: { id: true, kind: true, createdAt: true, text: true },
    })
    if (!feedback || (await sent({ aboutFeedbackId: feedback.id })) > 0) return null
    return {
      stored: { aboutFeedbackId: feedback.id },
      shown: {
        kind: 'feedback',
        id: feedback.id,
        feedback: feedback.kind,
        at: feedback.createdAt,
        text: feedback.text,
        opens: true,
      },
      about: { feedback: feedback.id },
    }
  }
  return null
}

/**
 * What came of a message that was sent: `sent` (also one that had come before, and is stored
 * once: M 14), `ended` in a project that has ended (M 4.5), `minute`, `day` and `dms` where one of
 * the limits of M 14 refuses it (`LIMITS`), `long` where it has more than `LONGEST` characters
 * (M 14), `files` where a file it sends is not there to send any more (rule 70), and null where
 * the person may not write there (rules 55 to 57). Nothing but `sent` stores anything.
 */
export type Sent = 'sent' | 'ended' | 'minute' | 'day' | 'dms' | 'long' | 'files' | null

/**
 * M 14: what one person does at most, which nobody meets in normal use, all of it counted in the
 * database: in a minute, and in a day (the last 24 hours), messages sent, edits and reactions
 * together (Simon, 2026-11-30: each of them is recorded in `history`, an edit with the message
 * whole, which a script would else fill); in a day also the characters that their messages and
 * edits wrote. So one person, or a script gone wrong, adds some 36 MB a day to the database,
 * writing all they may into a channel of 20 (measured on 2026-12-01: history 16, the messages 7,
 * and 11 that say which messages each email held, which grow with the channel's people), where
 * 30 a minute of 40,000 characters added some 3.5 GB (M 14 as rewritten that day); and DMs begun
 * in a day. A limit that is reached refuses what comes next: the day's characters may end one
 * message beyond theirs. A message has `LONGEST` characters at most (lib/messages.ts).
 */
export const LIMITS = {
  perMinute: 30,
  perDay: 2_000,
  charactersPerDay: 1_000_000,
  dmsPerDay: 50,
}

/**
 * Where a message goes in its channel: in reply to a thread's first message (`threadId`), and
 * then also into the channel (`alsoInChannel`), or as the first message of a task's thread
 * (`taskId`). None of them: it stands in the conversation.
 */
type Placed = { threadId?: string; alsoInChannel?: boolean; taskId?: string }

/**
 * What a message carries besides its text, fixed as it is sent: whom it mentions (M 9) and its
 * `@channel` (M 4.3), of a channel; its card, of a DM (M 10).
 */
type Carried = {
  mentions?: string[]
  atChannel?: boolean
  aboutGroupId?: string
  aboutFeedbackId?: string
}

/** A thread's first message that is gone while a reply to it was being written. */
class Gone extends Error {}

/** A message whose files are not all there to send any more (rule 70). */
class NoFiles extends Error {}

/**
 * Holds a thread (its first message's id) for the rest of the transaction: a reply and the
 * deletion of its first message wait for each other, so that neither takes the other's away.
 */
async function lockThread(tx: Prisma.TransactionClient, first: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`thread ${first}`}))`
}

/** A limit of M 14 that refuses what the person does, found in the transaction that would do it. */
class Limited extends Error {
  constructor(readonly limit: 'minute' | 'day' | 'dms') {
    super(limit)
  }
}

const MINUTE = 60_000
const DAY = 86_400_000

/**
 * M 14: which of the limits of a minute and of a day (`LIMITS`) the person has reached, by what
 * they did that those count (`message_acts`): the messages they sent, also those deleted since,
 * their edits and their reactions, and what those wrote. The day's first, which lasts longer.
 * Null where both leave room for one more.
 */
async function limitReached(db: Db, person: Person): Promise<'minute' | 'day' | null> {
  const now = Date.now()
  const [done] = await db.$queryRaw<{ minute: number; day: number; characters: number }[]>`
    SELECT count(*) FILTER (WHERE at > ${new Date(now - MINUTE)}::timestamptz)::int AS minute,
      count(*)::int AS day, coalesce(sum(characters), 0)::int AS characters
    FROM message_acts
    WHERE user_id = ${person.id} AND at > ${new Date(now - DAY)}::timestamptz`
  if (done.day >= LIMITS.perDay || done.characters >= LIMITS.charactersPerDay) return 'day'
  return done.minute >= LIMITS.perMinute ? 'minute' : null
}

/**
 * M 14: holds the person's lock for the rest of the transaction, so that what they do at once,
 * as a script does it, which a browser does not, is counted and written one after the other. A
 * wait of more than 2 seconds for it is refused as one too many (`isLocked`).
 */
async function holdActs(tx: Prisma.TransactionClient, person: Person): Promise<void> {
  await tx.$executeRaw`SET LOCAL lock_timeout = '2s'`
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`sends ${person.id}`}))`
}

/** M 14: refuses (`Limited`) where the person did as much as a limit of a minute or a day allows. */
async function withinLimits(tx: Prisma.TransactionClient, person: Person): Promise<void> {
  const reached = await limitReached(tx, person)
  if (reached) throw new Limited(reached)
}

/**
 * M 14: notes one more act of the person's, which wrote this many characters, and takes away
 * theirs that count no more.
 */
async function noteAct(
  tx: Prisma.TransactionClient,
  person: Person,
  characters: number,
): Promise<void> {
  await tx.messageAct.deleteMany({
    where: { userId: person.id, at: { lte: new Date(Date.now() - DAY) } },
  })
  await tx.messageAct.create({ data: { userId: person.id, characters } })
}

/**
 * M 14: does `act`, an edit or a reaction of the person's, which writes this many characters,
 * behind their lock, where the limits of a minute and of a day leave room for it, and notes it.
 * `minute` or `day` where one of them refuses it.
 */
async function counted<T>(
  person: Person,
  characters: number,
  act: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T | 'minute' | 'day'> {
  try {
    return await prisma.$transaction(async (tx) => {
      await holdActs(tx, person)
      await withinLimits(tx, person)
      const done = await act(tx)
      await noteAct(tx, person, characters)
      return done
    })
  } catch (error) {
    if (error instanceof Limited && error.limit !== 'dms') return error.limit
    if (isLocked(error)) return 'minute'
    throw error
  }
}

/**
 * Writes a message into the conversation with this id (or the one `make` makes, for a first
 * message), by the person, under the id `key` that its box made (M 14: a message that arrives
 * twice is stored once), as read by them up to it, since they see where they wrote it (M 12):
 * its thread, and the conversation where it stands there, where the limits of a minute and of a
 * day leave room for it (M 14). `place` says where it goes in a channel, from within the
 * transaction that writes it; `carried`, what it carries besides; `dm`, that it is a DM's, which
 * its first message begins, against the limit of DMs begun in a day (M 14). `files`: the ids of
 * the files it sends (rule 70), each one the person uploaded and has not sent yet: where one is
 * not, or no longer, there, nothing is sent (`files`).
 */
async function write(
  person: Person,
  conversation: () => Promise<{ id: string }>,
  text: string,
  key: string,
  place: (tx: Prisma.TransactionClient) => Promise<Placed> = async () => ({}),
  carried: Carried = {},
  dm = false,
  files: string[] = [],
): Promise<'sent' | 'minute' | 'day' | 'dms' | 'files' | null> {
  const sent = await prisma.message.findUnique({
    where: { id: key },
    select: { authorId: true },
  })
  if (sent) return sent.authorId === person.id ? 'sent' : null
  // Before a conversation's row is made for it; the transaction asks again, for what was done
  // meanwhile.
  const reached = await limitReached(prisma, person)
  if (reached) return reached
  const { id: conversationId } = await conversation()
  try {
    await prisma.$transaction(async (tx) => {
      await holdActs(tx, person)
      // The same message twice at once: the second waits for the first, stores nothing (below)
      // and counts nothing, however near the limit the first brought it.
      if ((await tx.message.count({ where: { id: key } })) === 0) {
        await withinLimits(tx, person)
        const begins = dm && (await tx.message.count({ where: { conversationId } })) === 0
        if (begins && (await dmsBegunToday(tx, person)) >= LIMITS.dmsPerDay) {
          throw new Limited('dms')
        }
      }
      const { threadId, alsoInChannel = false, taskId } = await place(tx)
      const { mentions = [], ...card } = carried
      const message = await tx.message.create({
        data: {
          id: key,
          conversationId,
          authorId: person.id,
          text,
          threadId,
          alsoInChannel,
          taskId,
          ...card,
        },
        select: { createdAt: true },
      })
      await noteAct(tx, person, charactersOf(text))
      if (files.length > 0) {
        // Each of them the person's and unsent: one was not sent within its day (`sweepFiles`).
        const { count } = await tx.messageFile.updateMany({
          where: { id: { in: files }, uploaderId: person.id, messageId: null },
          data: { messageId: key },
        })
        if (count < new Set(files).size) throw new NoFiles()
      }
      if (mentions.length > 0) {
        await tx.mention.createMany({
          data: mentions.map((userId) => ({ messageId: key, userId })),
        })
      }
      if (threadId) await readThreadUpTo(tx, person.id, threadId, message.createdAt)
      if (!threadId || alsoInChannel) {
        await readUpTo(tx, person.id, conversationId, message.createdAt)
      }
    })
  } catch (error) {
    // The thread it answers was deleted meanwhile: there is nowhere to write it.
    if (error instanceof Gone) return null
    if (error instanceof NoFiles) return 'files'
    if (error instanceof Limited) return error.limit
    // Waited too long behind the person's other messages, which a script sent at once.
    if (isLocked(error)) return 'minute'
    // Twice at one moment: the other one stored it.
    if (!isTaken(error)) throw error
    const there = await prisma.message.findUnique({
      where: { id: key },
      select: { authorId: true },
    })
    return there?.authorId === person.id ? 'sent' : null
  }
  return 'sent'
}

/** A unique value that somebody else wrote at the same moment (Prisma's P2002). */
function isTaken(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

/** A lock that was not had within `lock_timeout`: Postgres's 55P03, which Prisma's raw query passes on (P2010). */
function isLocked(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2010' &&
    error.meta?.code === '55P03'
  )
}

/**
 * Where in a channel a message goes (the prototype's Spec 7 and 8): `thread`, the first message
 * of the thread it answers, and `also`, that it goes into the channel too; or `task`, one of the
 * channel's project's tasks that it is linked to. `mentions`: the people that the box's
 * suggestions put into its text (M 9), by their ids.
 */
export type To = {
  thread?: string | null
  also?: boolean
  task?: string | null
  mentions?: string[]
  /** The files it sends (rule 70), by their ids, as `write` takes them. */
  files?: string[]
}

/**
 * Rule 56: writes the person's message into the channel of the group with this id, and says so
 * to whoever has it on a page, and of a reply to whoever follows its thread. `text` is what the
 * box held, read by `readMessage`, and `key` the id its box made for it (lib/messages.ts; a new
 * one where none is given): no text is nothing to send. `to` (the prototype's Spec 7 and 8): a
 * reply in the thread of the channel's message `thread`, which takes replies (no line of the
 * hub's: its Uncertain choice 29), also sent to the channel where `also` says so; or, linked to
 * the project's `task`, the first message of the task's thread, or, where it has one, a reply
 * there that is also sent to the channel (one thread per task: M 8). A task that is gone leaves
 * a plain message. Whom it mentions is fixed here (rule 59; M 9): of the channel's people, but
 * the sender, those its text names by @ and a name only one of them has, and those of
 * `to.mentions` whose name it says; and `@channel` where the sender manages the group (M 4.3).
 * What came of it: `Sent`.
 */
export async function sendMessage(
  person: Person,
  id: string,
  text: string,
  key: string = crypto.randomUUID(),
  to: To = {},
): Promise<Sent> {
  const files = to.files ?? []
  if (!hasMessaging(person) || (!text && files.length === 0)) return null
  if (tooLong(text)) return 'long'
  const group = await prisma.group.findFirst({
    where: { id, ...opens(person) },
    select: { id: true, ended: true },
  })
  if (!group) return null
  if (group.ended) return 'ended'
  const inChannel = { conversation: { groupId: group.id } } satisfies Prisma.MessageWhereInput
  let place: Parameters<typeof write>[4]
  let thread: string | null = null
  if (to.thread) {
    const first = await prisma.message.findFirst({
      where: { AND: [{ id: to.thread, threadId: null, ...inChannel }, BEGINS] },
      select: { id: true },
    })
    if (!first) return null
    thread = first.id
    place = async (tx) => {
      // Its first message may have been deleted meanwhile, which waits for a reply that is
      // being written, as a reply waits for it (deleteMessage).
      await lockThread(tx, first.id)
      if (!(await tx.message.count({ where: { id: first.id } }))) throw new Gone()
      return { threadId: first.id, alsoInChannel: to.also === true }
    }
  } else if (to.task) {
    const task = await prisma.task.findFirst({
      where: { id: to.task, groupId: group.id },
      select: { id: true },
    })
    if (task) {
      // One thread per task, also of two first messages at one moment: the second waits for
      // the first, and answers it.
      place = async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`task thread ${task.id}`}))`
        const first = await tx.message.findFirst({
          where: { AND: [{ taskId: task.id, threadId: null, ...inChannel }, BEGINS] },
          select: { id: true },
        })
        thread = first?.id ?? null
        if (first) await lockThread(tx, first.id)
        if (first && !(await tx.message.count({ where: { id: first.id } }))) throw new Gone()
        return first ? { threadId: first.id, alsoInChannel: true } : { taskId: task.id }
      }
    }
  }
  const [people, manages] = await Promise.all([peopleOf(group.id), managesGroup(person, group.id)])
  const mentionable = people.filter(({ id }) => id !== person.id)
  const carried = {
    mentions: mentionsIn(text, mentionable, to.mentions ?? []),
    atChannel: manages && saysChannel(text),
  }
  const sent = await write(
    person,
    () => conversationOf({ groupId: group.id }),
    text,
    key,
    place,
    carried,
    false,
    files,
  )
  if (sent !== 'sent') return sent
  await tell({ groupId: group.id, firstId: null, secondId: null }, thread)
  return sent
}

/**
 * Says to whoever has the conversation on a page that something changed in it (lib/live.ts,
 * M 24): a channel by its group, a DM to both of its people; and of a thread (`thread`, its first
 * message), to whoever wrote in it and still opens its channel, also one they only manage, which
 * their pages listen to by their own topic alone (listWatched). Whoever left the group, was
 * removed or taken out of the hub, or no longer sees it hidden hears nothing more of it (M 4.4).
 */
async function tell(
  conversation: { groupId: string | null; firstId: string | null; secondId: string | null },
  thread: string | null,
): Promise<void> {
  const { groupId } = conversation
  if (groupId) signal(groupId)
  for (const id of [conversation.firstId, conversation.secondId]) if (id) signal(personTopic(id))
  if (!thread || !groupId) return
  const writers = await prisma.user.findMany({
    where: { messages: { some: { OR: [{ id: thread }, { threadId: thread }] } } },
  })
  for (const writer of writers) {
    if (hasMessaging(writer) && (await opensChannel(writer, groupId))) {
      signal(personTopic(writer.id))
    }
  }
}

/**
 * M 11: the hub's line that the person marked the task with this id done, in its project's
 * channel, after they did (`setTaskDone` of data/projects.ts, `updateTask` of data/manage.ts),
 * and only where it went from open to done; it says so to whoever has the channel on a page.
 * It mentions the task's other people who have messaging (since 2026-12-08: the vault's item
 * "map the hub's triggers and notifications as a flowchart", Decided changes, 1). None where the
 * person has no messaging (rule 55, M 34), and none in a project that has ended.
 */
export async function noteDone(person: Person, taskId: string): Promise<void> {
  if (!hasMessaging(person)) return
  const task = await prisma.task.findFirst({
    where: { id: taskId, done: true, group: { ...WITH_CHANNEL, ended: null } },
    select: { id: true, title: true, groupId: true, people: { select: { user: true } } },
  })
  if (!task) return
  const { id: conversationId } = await conversationOf({ groupId: task.groupId })
  await prisma.message.create({
    data: {
      conversationId,
      text: task.title,
      line: 'done',
      personId: person.id,
      taskId: task.id,
      mentions: {
        create: toldOf(
          person,
          task.people.map(({ user }) => user),
        ),
      },
    },
  })
  signal(task.groupId)
}

/**
 * The vault's item "map the hub's triggers and notifications as a flowchart", Decided changes,
 * 4: the hub's line that the person left the group with this id of their own accord (`leave` of
 * data/memberships.ts), in its channel, after they did (`noteToLead`).
 */
export async function noteLeft(person: Person, groupId: string): Promise<void> {
  await noteToLead(person, groupId, 'left')
}

/**
 * Rule 73: the hub's line that the person claimed a role of the team with this id, or gave it
 * back (data/roles.ts), by the role's name, in its channel, after they did (`noteToLead`).
 */
export async function noteRole(
  person: Person,
  groupId: string,
  did: RoleLine,
  role: string,
): Promise<void> {
  await noteToLead(person, groupId, did, role)
}

/**
 * Writes the hub's line of what the person did in a group into its channel, where all who read
 * it see it, and it counts for the group's lead alone (`LEAD`); and says so to whoever has the
 * channel on a page. None where the person has no messaging (rule 55), and of a group that has
 * no channel or has ended.
 */
async function noteToLead(
  person: Person,
  groupId: string,
  line: 'left' | RoleLine,
  text = '',
): Promise<void> {
  if (!hasMessaging(person)) return
  const group = await prisma.group.findFirst({
    where: { id: groupId, ...WITH_CHANNEL, ended: null },
    select: { id: true },
  })
  if (!group) return
  const { id: conversationId } = await conversationOf({ groupId })
  await prisma.message.create({
    data: { conversationId, text, line, personId: person.id },
  })
  signal(groupId)
}

/** Of these people, whom the person's line of a task mentions (M 9): who has messaging, but them. */
const toldOf = (person: Person, people: Person[]) =>
  people
    .filter((one) => one.id !== person.id && hasMessaging(one))
    .map((one) => ({ userId: one.id }))

/**
 * The vault's item "map the hub's triggers and notifications as a flowchart", Decided changes,
 * 1: the hub's line that the person did this to the task with this id (M 11), after they did,
 * which tells `told`: those of them it mentions, who have messaging, but the person, and for
 * whom alone it counts (`TOLD`), and the group's lead (`LEAD`); of `given` and `taken_off`, whom
 * they gave it to or took off it; else, where `told` is not given, the task's people. It goes into the task's thread where it
 * has one (`writeTaskLine`), and stands alone in its project's channel where it has none, as the
 * line that a task was done does: it begins no thread, which would go with whoever it names
 * (M 6). None where it tells nobody (but a claim or a give-back of a group whose lead is
 * somebody else), where the person has no messaging (rule 55, M 34), and in a project that has
 * ended; of a task that is removed, it is written before the task goes.
 */
export async function noteTask(
  person: Person,
  taskId: string,
  did: Did,
  told?: string[],
): Promise<void> {
  if (!hasMessaging(person)) return
  const task = await prisma.task.findFirst({
    where: { id: taskId, group: { ...WITH_CHANNEL, ended: null } },
    select: { id: true, title: true, groupId: true, people: { select: { user: true } } },
  })
  if (!task) return
  const people = told
    ? await prisma.user.findMany({ where: { id: { in: told } } })
    : task.people.map(({ user }) => user)
  const mentions = toldOf(person, people)
  // A claim or a give-back that tells nobody else still tells the group's lead, where that is
  // somebody else (`LEAD`; Decided changes, 4).
  const forLead =
    mentions.length === 0 &&
    (did === 'claimed' || did === 'given_back') &&
    ![null, person.id].includes(await leadOf(task.groupId))
  if (mentions.length === 0 && !forLead) return
  await writeTaskLine(task, {
    text: task.title,
    line: did,
    personId: person.id,
    mentions: { create: mentions },
  })
}

/**
 * Writes the hub's line of a task (M 11) into the task's thread, where it has one; where it has
 * none, the line begins it if it is one that may (`BEGINS`), and else stands alone in the channel.
 * One thread per task (M 8), as `sendMessage` holds it. Of a line with a day, one per task, kind
 * and day: false, writing nothing, where it is there. Says so to whoever has the channel on a
 * page, and to whoever follows the thread.
 */
async function writeTaskLine(
  task: { id: string; groupId: string },
  data: Omit<Prisma.MessageUncheckedCreateInput, 'conversationId' | 'taskId' | 'threadId'>,
): Promise<boolean> {
  const { id: conversationId } = await conversationOf({ groupId: task.groupId })
  const thread = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`task thread ${task.id}`}))`
    const { line, day } = data
    if (day && (await tx.message.count({ where: { taskId: task.id, line, day } }))) return null
    const first = await tx.message.findFirst({
      where: { AND: [{ taskId: task.id, threadId: null, conversationId }, BEGINS] },
      select: { id: true },
    })
    // Its first message may have been deleted meanwhile, as `sendMessage` finds.
    if (first) await lockThread(tx, first.id)
    const root = first && (await tx.message.count({ where: { id: first.id } })) ? first.id : null
    await tx.message.create({ data: { ...data, conversationId, taskId: task.id, threadId: root } })
    return root ?? ''
  })
  if (thread === null) return false
  await tell({ groupId: task.groupId, firstId: null, secondId: null }, thread || null)
  return true
}

/**
 * Rule 57: writes the person's message into their DM with the person whose id this is, which
 * its first message begins, and says so to both. As `sendMessage`; null where either has no
 * messaging. Beginning a DM counts against the person's limit of DMs a day (M 14). `about`: what
 * the DM's address named for a card, which the message carries where `cardOf` allows it
 * (rule 60; M 10).
 */
export async function sendDm(
  person: Person,
  otherId: string,
  text: string,
  key: string = crypto.randomUUID(),
  about: About = {},
  files: string[] = [],
): Promise<Sent> {
  if (!hasMessaging(person) || (!text && files.length === 0)) return null
  if (tooLong(text)) return 'long'
  const other = await prisma.user.findUnique({
    where: { id: otherId },
    select: { id: true, standing: true, isAdmin: true, email: true },
  })
  if (!other || !writesTo(person, other)) return null
  const pair = pairOf(person.id, other.id)
  const there = await prisma.conversation.findUnique({
    where: { firstId_secondId: pair },
    select: { id: true, messages: { take: 1, select: { id: true } } },
  })
  // A DM is begun by its first message, also where its row stands without one (its email
  // setting makes it: `setEmailSetting`); `write` asks again as it writes.
  const begins = !there || there.messages.length === 0
  if (begins && (await dmsBegunToday(prisma, person)) >= LIMITS.dmsPerDay) return 'dms'
  const card = await cardOf(person, other.id, there?.id ?? null, about)
  const sent = await write(
    person,
    () => (there ? Promise.resolve(there) : conversationOf(pair)),
    text,
    key,
    undefined,
    card?.stored,
    true,
    files,
  )
  if (sent === 'sent') await tell({ groupId: null, ...pair }, null)
  return sent
}

/**
 * M 14: how many DMs the person began in the last 24 hours: whose first message is theirs and
 * was written then.
 */
async function dmsBegunToday(db: Db, person: Person): Promise<number> {
  const [{ count }] = await db.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int AS count FROM conversations c
    CROSS JOIN LATERAL (
      SELECT x.author_id, x.created_at FROM messages x WHERE x.conversation_id = c.id
      ORDER BY x.created_at, x.id LIMIT 1
    ) f
    WHERE c.group_id IS NULL AND (c.first_id = ${person.id} OR c.second_id = ${person.id})
      AND f.author_id = ${person.id} AND f.created_at > now() - interval '1 day'`
  return count
}

/**
 * The row of a channel (its group's id) or a DM (its two people, `pairOf`), made here where it
 * has none. Two first messages at one moment both make it, and one of them fails on what is
 * unique: that one reads it.
 */
async function conversationOf(
  where: { groupId: string } | { firstId: string; secondId: string },
): Promise<{ id: string }> {
  const unique = 'groupId' in where ? where : { firstId_secondId: where }
  const select = { id: true }
  const there = await prisma.conversation.findUnique({ where: unique, select })
  if (there) return there
  try {
    return await prisma.conversation.create({ data: where, select })
  } catch (error) {
    if (!isTaken(error)) throw error
    return prisma.conversation.findUniqueOrThrow({ where: unique, select })
  }
}

/**
 * A message that stands as "Message deleted" (M 2.5), as a filter on messages, besides the
 * hub's lines (`line`): no author, no text and no file (rule 70); a message of files alone
 * whose author deleted their account has its files.
 */
const DELETED = { authorId: null, text: '', files: { none: {} } } satisfies Prisma.MessageWhereInput

/** What a message is read with to act on it. */
const ACTED_ON = {
  id: true,
  authorId: true,
  threadId: true,
  text: true,
  conversation: {
    select: { groupId: true, firstId: true, secondId: true, group: { select: { ended: true } } },
  },
} satisfies Prisma.MessageSelect

/**
 * Rules 56 to 58: the message with this id, which somebody wrote, also one whose author deleted
 * their account since (M 6), where the person reads it (a channel they read, their own DM), with
 * whether they write in its conversation (`writes`: a channel they open whose project runs, a DM
 * whose other person has messaging: M 4.5, rule 57) and whether its project has ended (`ended`).
 * Null for the hub's line, a message deleted, and anything the person does not read.
 */
async function actedOn(person: Person, messageId: string) {
  const message = await prisma.message.findFirst({
    where: {
      id: messageId,
      line: null,
      NOT: DELETED,
      conversation: { OR: [{ group: reads(person) }, ...dmsOf(person).OR] },
    },
    select: ACTED_ON,
  })
  if (!message) return null
  const { groupId, firstId, secondId, group } = message.conversation
  if (groupId) {
    const ended = group?.ended !== null
    return { message, ended, writes: !ended && (await opensChannel(person, groupId)) }
  }
  const otherId = firstId === person.id ? secondId : firstId
  const other =
    otherId &&
    (await prisma.user.findUnique({
      where: { id: otherId },
      select: { id: true, standing: true, isAdmin: true, email: true },
    }))
  return { message, ended: false, writes: !!other && writesTo(person, other) }
}

/**
 * What came of an edit: `edited` (also where the text was the same), `ended` in a project that
 * has ended (M 4.5), `long`, `minute` and `day` where M 14 refuses it (more than `LONGEST`
 * characters; the limits of a minute and of a day), and null where the person may not edit it:
 * not theirs, or a conversation they no longer write in (rules 56 to 58).
 */
export type Edited = 'edited' | 'ended' | 'long' | 'minute' | 'day' | null

/**
 * Rule 58: the person's own message with this id now says `text` (read by `readMessage`; empty
 * is nothing), where they write (the prototype's Spec 10): marked "(edited)", and said to whoever
 * has it on a page. It mentions and emails nobody anew (M 9): whom it mentioned stays as it was
 * sent, and so does its `@channel`. An edit counts against the limits of a minute and of a day,
 * with its new text's characters (M 14).
 */
export async function editMessage(
  person: Person,
  messageId: string,
  text: string,
): Promise<Edited> {
  if (!hasMessaging(person) || !text) return null
  if (tooLong(text)) return 'long'
  const found = await actedOn(person, messageId)
  if (!found || found.message.authorId !== person.id) return null
  if (!found.writes) return found.ended ? 'ended' : null
  if (found.message.text === text) return 'edited'
  const done = await counted(person, charactersOf(text), (tx) =>
    tx.message.update({ where: { id: messageId }, data: { text, editedAt: new Date() } }),
  )
  if (done === 'minute' || done === 'day') return done
  await tell(found.message.conversation, found.message.threadId)
  return 'edited'
}

/**
 * Rule 58: deletes the person's own message with this id, where they read it, also in a project
 * that has ended (M 4.5), and says so to whoever has it on a page. Nobody deletes somebody else's
 * on a page, whoever manages the group and an admin neither (M 4.3): whoever administers the hub
 * takes one out with a command (`takeOutMessage`). False where nothing was deleted.
 */
export async function deleteMessage(person: Person, messageId: string): Promise<boolean> {
  if (!hasMessaging(person)) return false
  const found = await actedOn(person, messageId)
  if (!found || found.message.authorId !== person.id) return false
  const { threadId, conversation } = found.message
  await removeMessage(messageId, threadId)
  await tell(conversation, threadId ?? messageId)
  return true
}

/** What whoever administers the hub took out, or would (`takeOutMessage`), without its words. */
export type TakenOut = {
  /** Its channel's team or project, by name; null of a DM. */
  channel: string | null
  /** Who wrote it; null where they deleted their account since (M 6). */
  author: { name: string; email: string } | null
  at: Date
  /** It begins a thread that has replies, and leaves "Message deleted" in its place (M 2.5). */
  answered: boolean
}

/**
 * The message with this id, of a channel or a DM, taken out by whoever administers the hub
 * (`npm run delete-message`; README, Messaging), as its author's Delete takes it
 * (`deleteMessage`): on a report, or on request, as the privacy page offers of a message in a
 * channel its writer has left, also of a writer who deleted their account since (M 6). What it
 * was, for the command to say, without its words (CLAUDE.md, Layout, 9); null where there is no
 * such message, the hub's line or one deleted already.
 * `dryRun` deletes nothing. It runs outside the server, whose open pages show it at their next
 * render (the signal is the server's: lib/live.ts).
 */
export async function takeOutMessage(messageId: string, dryRun = false): Promise<TakenOut | null> {
  const message = await prisma.message.findFirst({
    where: { id: messageId, line: null, NOT: DELETED },
    select: {
      threadId: true,
      createdAt: true,
      author: { select: { name: true, email: true } },
      conversation: { select: { group: { select: { name: true } } } },
      _count: { select: { replies: true } },
    },
  })
  if (!message) return null
  if (!dryRun) await removeMessage(messageId, message.threadId)
  return {
    channel: message.conversation.group?.name ?? null,
    author: message.author,
    at: message.createdAt,
    answered: message.threadId === null && message._count.replies > 0,
  }
}

/**
 * Deletes the message with this id, of the thread `threadId` where it is a reply (M 2.5): a
 * thread's first message that has replies leaves "Message deleted" in its place, with its
 * replies: its text, its author, whom it mentioned, its reactions and its files go, its task
 * stays. A message without replies goes whole, and so does such a "Message deleted" with its last
 * reply. What it said stays in history until its author's account is deleted (M 27); its files
 * are deleted in the store after it (data/files.ts, `dropStored`), and history has none of them.
 */
async function removeMessage(messageId: string, threadId: string | null): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockThread(tx, threadId ?? messageId)
    const answered =
      threadId === null && (await tx.message.count({ where: { threadId: messageId } })) > 0
    if (answered) {
      await tx.mention.deleteMany({ where: { messageId } })
      await tx.reaction.deleteMany({ where: { messageId } })
      await tx.messageFile.deleteMany({ where: { messageId } })
      await tx.message.update({
        where: { id: messageId },
        data: { authorId: null, text: '', atChannel: false, editedAt: null },
      })
      return
    }
    await tx.message.deleteMany({ where: { id: messageId } })
    if (threadId) {
      await tx.message.deleteMany({
        where: { id: threadId, ...DELETED, line: null, replies: { none: {} } },
      })
    }
  })
}

/**
 * M 6: takes away all that the person with this id wrote in Messages, in the transaction that
 * deletes them, where they are deleted with it (data/deletion.ts: on request, against a flood,
 * the accounts of a check), as every deletion did until 2026-12-01. Their DMs go whole, the
 * other person's half too, also from history. In channels, as `deleteMessage` takes one message
 * away: a thread's first message of theirs that somebody else answered leaves "Message
 * deleted", with its replies and its task, without whom it mentioned, its reactions or its files; every
 * other message of theirs goes whole, and a "Message deleted" goes with its last reply; history
 * forgets what each of them said with the deletion of their row. No signed-in person runs it.
 */
export async function deleteWritten(tx: Db, personId: string): Promise<void> {
  const dms = await tx.conversation.findMany({
    where: { groupId: null, OR: [{ firstId: personId }, { secondId: personId }] },
    select: { id: true, messages: { select: { id: true } } },
  })
  if (dms.length > 0) {
    const ids = dms.map(({ id }) => id)
    await tx.conversation.deleteMany({ where: { id: { in: ids } } })
    // Every row of history that names one of them goes, their messages' among them, which name
    // their conversation; and the reactions to those messages, which name only the message.
    const written = dms.flatMap(({ messages }) => messages.map(({ id }) => id))
    await tx.$executeRaw`SELECT history_forget(${ids}::text[])`
    await tx.$executeRaw`
      DELETE FROM history WHERE table_name = 'reactions'
        AND coalesce(after, before)->>'message_id' IN (SELECT unnest(${written}::text[]))`
  }
  const kept = (
    await tx.$queryRaw<{ id: string }[]>`
      UPDATE messages m SET author_id = NULL, text = '', at_channel = false, edited_at = NULL
      WHERE m.author_id = ${personId} AND m.thread_id IS NULL
        AND EXISTS (
          SELECT FROM messages r WHERE r.thread_id = m.id AND r.author_id IS DISTINCT FROM ${personId}
        )
      RETURNING m.id`
  ).map(({ id }) => id)
  await tx.mention.deleteMany({ where: { messageId: { in: kept } } })
  await tx.reaction.deleteMany({ where: { messageId: { in: kept } } })
  await tx.messageFile.deleteMany({ where: { messageId: { in: kept } } })
  const answered = await tx.message.findMany({
    where: { authorId: personId, threadId: { not: null } },
    distinct: ['threadId'],
    select: { threadId: true },
  })
  await tx.message.deleteMany({ where: { authorId: personId } })
  await tx.message.deleteMany({
    where: {
      id: { in: answered.map(({ threadId }) => threadId!) },
      ...DELETED,
      line: null,
      replies: { none: {} },
    },
  })
}

/** Every emoji a reaction may be (lib/emoji.ts). */
const REACTIONS = new Set(EMOJI.flatMap(([, emoji]) => emoji.map(([one]) => one)))

/**
 * Rule 58: the person's reaction `emoji` (one of lib/emoji.ts) on the message with this id is
 * there (`on`) or not, where they write (the prototype's Spec 10; M 4.5), and whoever has it on
 * a page is told. The same twice changes nothing the second time. Each counts against the limits
 * of a minute and of a day, writing no characters (M 14). False where the person may not react
 * there, and where a limit refuses it: nothing changes, and nothing says why (the vault's
 * project's Uncertain choices).
 */
export async function react(
  person: Person,
  messageId: string,
  emoji: string,
  on: boolean,
): Promise<boolean> {
  if (!hasMessaging(person) || !REACTIONS.has(emoji)) return false
  const found = await actedOn(person, messageId)
  if (!found?.writes) return false
  const theirs = { messageId, userId: person.id, emoji }
  const done = await counted(person, 0, (tx) =>
    on
      ? tx.reaction.createMany({ data: [theirs], skipDuplicates: true })
      : tx.reaction.deleteMany({ where: theirs }),
  )
  if (done === 'minute' || done === 'day') return false
  await tell(found.message.conversation, found.message.threadId)
  return true
}

/** Notes that the person has read the conversation up to `upTo`, never back (M 12). */
async function readUpTo(
  db: Prisma.TransactionClient,
  userId: string,
  conversationId: string,
  upTo: Date,
): Promise<void> {
  await db.$executeRaw`
    INSERT INTO read_marks (user_id, conversation_id, up_to)
    VALUES (${userId}, ${conversationId}, ${upTo})
    ON CONFLICT (user_id, conversation_id)
    DO UPDATE SET up_to = greatest(read_marks.up_to, excluded.up_to)`
}

/** Notes that the person has read the thread of this first message up to `upTo`, never back (M 12). */
async function readThreadUpTo(
  db: Prisma.TransactionClient,
  userId: string,
  threadId: string,
  upTo: Date,
): Promise<void> {
  await db.$executeRaw`
    INSERT INTO thread_reads (user_id, thread_id, up_to)
    VALUES (${userId}, ${threadId}, ${upTo})
    ON CONFLICT (user_id, thread_id)
    DO UPDATE SET up_to = greatest(thread_reads.up_to, excluded.up_to)`
}

/**
 * M 12: the person has read the conversation of the message with this id up to it, or, where
 * `inThread` says so, its thread: their browser says so of the newest message that stood on
 * their screen in that pane while the page was in front (components/messages/conversation.tsx).
 * Only where it counts for them (rules 56 and 57; the module's head): a conversation in their
 * list, not a channel that they only manage nor one of a project that has ended; and a thread
 * of a channel in their list, or one they wrote in of a channel they only manage. False where
 * nothing was noted.
 */
export async function markRead(
  person: Person,
  messageId: string,
  inThread = false,
): Promise<boolean> {
  if (!hasMessaging(person)) return false
  if (inThread) {
    const message = await prisma.message.findFirst({
      where: {
        id: messageId,
        // A reply, or a thread's first message: no line of the hub's, which takes no replies,
        // but the one of a task past its day.
        OR: [{ threadId: { not: null } }, BEGINS],
        conversation: { group: { AND: [opens(person), { ended: null }] } },
      },
      select: {
        id: true,
        threadId: true,
        createdAt: true,
        conversation: { select: { groupId: true } },
      },
    })
    const first = message && (message.threadId ?? message.id)
    if (!message || !first) return false
    const inList = await prisma.group.count({
      where: { AND: [{ id: message.conversation.groupId! }, listed(person)] },
    })
    if (inList === 0 && (await followedOf(person, [first])).length === 0) return false
    await readThreadUpTo(prisma, person.id, first, message.createdAt)
    return true
  }
  const message = await prisma.message.findFirst({
    where: {
      id: messageId,
      conversation: { OR: [{ group: listed(person) }, ...dmsOf(person).OR] },
    },
    select: { conversationId: true, createdAt: true },
  })
  if (!message) return false
  await readUpTo(prisma, person.id, message.conversationId, message.createdAt)
  return true
}

/**
 * M 24: what the person's page is told of when it changes: the channels in their list, the one
 * their page has open (`open`, its group's id), if they may read it, and their own DMs, all
 * of which `personTopic` stands for. Null for whoever has no messaging (rule 55).
 */
export async function listWatched(person: Person, open: string | null): Promise<string[] | null> {
  if (!hasMessaging(person)) return null
  const groups = await prisma.group.findMany({
    where: open ? { OR: [listed(person), { id: open, ...reads(person) }] } : listed(person),
    select: { id: true },
  })
  return [personTopic(person.id), ...groups.map(({ id }) => id)]
}

/**
 * M 7 and 34: notes where messaging's switch stands, at the hub's start (instrumentation.ts),
 * which every change of its variables is: where it moved since the last start, whoever it now
 * gives messaging that it gave none then counts from this moment (`users.messaging_from`), and
 * what was written before counts as read for them. The first start that notes it has nothing
 * to compare with, and notes only where it stands. No signed-in person runs it.
 */
export async function noteSwitch(now = new Date()): Promise<void> {
  const position = env.messaging
  const named = [...env.messagingFor].sort()
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('messaging_switch'))`
    const before = await tx.messagingSwitch.findUnique({ where: { id: 1 } })
    if (before?.position === position && before.named.join() === named.join()) return
    if (before) {
      await tx.user.updateMany({
        where: {
          AND: [
            withMessaging(position, named),
            { NOT: withMessaging(before.position, before.named) },
          ],
        },
        data: { messagingFrom: now },
      })
    }
    const at = { position, named, at: now }
    await tx.messagingSwitch.upsert({ where: { id: 1 }, create: at, update: at })
  })
}

// The emails (M 16 to 20 and 26; the prototype's Spec 12 and its Uncertain choices 33 and 34):
// what each person is emailed of a conversation (`email_settings`, a row only where they chose),
// and what the loop (lib/message-emails.ts) claims and sends of it: within 10 minutes, and in
// the morning, each message once per person (`emailed`), each email once (`message_emails`).
// Whether a message goes into an email of somebody's is asked as their pages ask it: it counts as
// unread for them (M 7, 12), in a conversation they read (rules 55 to 57), and by the line of their
// setting that it falls under. What an email holds is read again as it leaves (M 17.3: `readEmail`).

/** The reader's email setting of a conversation (M 16): each line's frequency; a DM has no `rest`. */
export type EmailSetting = { mentions: Frequency; rest: Frequency | null }

/** The database's client, or a transaction's. */
type Db = Prisma.TransactionClient

/** M 16: the person's setting of the conversation with this id, a DM's or a channel's; none yet: the defaults. */
async function settingOf(
  userId: string,
  conversationId: string | null,
  dm: boolean,
): Promise<EmailSetting> {
  const rows = conversationId
    ? await prisma.emailSetting.findMany({
        where: { userId, conversationId },
        select: { line: true, frequency: true },
      })
    : []
  const chosen = new Map(rows.map(({ line, frequency }) => [line, frequency]))
  return {
    mentions: chosen.get('mentions') ?? EMAIL_DEFAULTS.mentions,
    rest: dm ? null : (chosen.get('rest') ?? EMAIL_DEFAULTS.rest),
  }
}

/**
 * What a form names a conversation by to set what is emailed of it: a channel by its group's id
 * and a DM by the other person's, as their pages are named (lib/links.ts), or either by its own
 * id, which an email's links name (M 19).
 */
export type Of = { channel: string } | { dm: string } | { conversation: string }

/**
 * A conversation on a list of what is emailed (the prototype's `NotifyList`): what names it to a
 * form (`of`), a team's, a project's or a DM, its name, and the reader's setting of it.
 */
export type EmailRow = {
  of: Of
  kind: 'team' | 'project' | 'dm'
  name: string
  email: EmailSetting
}

/**
 * Rules 56 and 57: the conversation that `of` names, where it is one whose emails the person
 * sets (M 16): a channel in their list (M 4.1), or their DM, which has a message or which they
 * may begin (rule 57). Its row's id where it has one, and else what makes it (`conversationOf`).
 */
async function emailedConversation(
  person: Person,
  of: Of,
): Promise<{
  id: string | null
  dm: boolean
  make: { groupId: string } | { firstId: string; secondId: string }
} | null> {
  if ('channel' in of) {
    const group = await prisma.group.findFirst({
      where: { AND: [{ id: of.channel }, listed(person)] },
      select: { id: true, conversation: { select: { id: true } } },
    })
    return group && { id: group.conversation?.id ?? null, dm: false, make: { groupId: group.id } }
  }
  if ('dm' in of) {
    const other = await prisma.user.findUnique({
      where: { id: of.dm },
      select: { id: true, standing: true, isAdmin: true, email: true },
    })
    if (!other || other.id === person.id) return null
    const pair = pairOf(person.id, other.id)
    const there = await prisma.conversation.findUnique({
      where: { firstId_secondId: pair },
      select: { id: true },
    })
    if (!there && !writesTo(person, other)) return null
    return { id: there?.id ?? null, dm: true, make: pair }
  }
  const conversation = await prisma.conversation.findFirst({
    where: { id: of.conversation, OR: [{ group: listed(person) }, ...withOther(person).OR] },
    select: { id: true, groupId: true, firstId: true, secondId: true },
  })
  if (!conversation) return null
  const { id, groupId, firstId, secondId } = conversation
  return groupId
    ? { id, dm: false, make: { groupId } }
    : { id, dm: true, make: { firstId: firstId!, secondId: secondId! } }
}

/**
 * M 16 (the prototype's Spec 12, its screen 24): what the person is emailed of each conversation
 * of their list, the channels of their teams and then of their projects, by name, and then their
 * DMs that have a message, the newest first. Null for whoever has no messaging (rule 55).
 */
export async function listEmailSettings(person: Person): Promise<EmailRow[] | null> {
  if (!hasMessaging(person)) return null
  const [groups, dms] = await Promise.all([
    prisma.group.findMany({
      where: listed(person),
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: { id: true, kind: true, name: true, conversation: { select: { id: true } } },
    }),
    prisma.conversation.findMany({
      where: { ...withOther(person), messages: { some: {} } },
      select: {
        id: true,
        firstId: true,
        secondId: true,
        messages: { orderBy: NEWEST_FIRST, take: 1, select: { createdAt: true } },
      },
    }),
  ])
  const others = await prisma.user.findMany({
    where: {
      id: {
        in: dms.map(({ firstId, secondId }) => (firstId === person.id ? secondId! : firstId!)),
      },
    },
    select: { id: true, name: true },
  })
  const named = await namesFor(person)
  const names = new Map(others.map((other) => [other.id, named(other)]))
  const settings = await settingsOf(person.id, [
    ...groups.flatMap(({ conversation }) => (conversation ? [conversation.id] : [])),
    ...dms.map(({ id }) => id),
  ])
  const channels = groups
    .map(({ id, kind, name, conversation }) => ({
      of: { channel: id },
      kind: isTeam(kind) ? ('team' as const) : ('project' as const),
      name,
      email: settings(conversation?.id ?? null, false),
    }))
    .sort((a, b) => Number(a.kind === 'project') - Number(b.kind === 'project'))
  const direct = dms
    .sort((a, b) => b.messages[0].createdAt.getTime() - a.messages[0].createdAt.getTime())
    .map(({ id, firstId, secondId }) => {
      const other = firstId === person.id ? secondId! : firstId!
      return {
        of: { dm: other },
        kind: 'dm' as const,
        name: names.get(other) ?? '',
        email: settings(id, true),
      }
    })
  return [...channels, ...direct]
}

/** The person's settings of these conversations, by their ids, as `settingOf` gives each. */
async function settingsOf(userId: string, ids: string[]) {
  const rows = await prisma.emailSetting.findMany({
    where: { userId, conversationId: { in: ids } },
    select: { conversationId: true, line: true, frequency: true },
  })
  return (id: string | null, dm: boolean): EmailSetting => {
    const chosen = new Map(
      rows
        .filter((row) => row.conversationId === id)
        .map(({ line, frequency }) => [line, frequency]),
    )
    return {
      mentions: chosen.get('mentions') ?? EMAIL_DEFAULTS.mentions,
      rest: dm ? null : (chosen.get('rest') ?? EMAIL_DEFAULTS.rest),
    }
  }
}

/**
 * M 19: of the conversations with these ids, which the links of an email name, those whose
 * emails the person sets (`emailedConversation`), with what they get of each, for the page that
 * an email's link opens without signing in: its name and its setting, and nothing else. Null
 * for whoever has no messaging (rule 55).
 */
export async function getEmailSettings(person: Person, ids: string[]): Promise<EmailRow[] | null> {
  if (!hasMessaging(person)) return null
  const conversations = await prisma.conversation.findMany({
    where: { id: { in: ids }, OR: [{ group: listed(person) }, ...withOther(person).OR] },
    select: {
      id: true,
      firstId: true,
      secondId: true,
      group: { select: { kind: true, ...TEAM_NAMED } },
    },
  })
  const others = await prisma.user.findMany({
    where: {
      id: {
        in: conversations.flatMap(({ group, firstId, secondId }) =>
          group ? [] : [firstId === person.id ? secondId! : firstId!],
        ),
      },
    },
    select: { id: true, name: true },
  })
  const named = await namesFor(person)
  const names = new Map(others.map((other) => [other.id, named(other)]))
  const settings = await settingsOf(
    person.id,
    conversations.map(({ id }) => id),
  )
  return ids.flatMap((id) => {
    const conversation = conversations.find((one) => one.id === id)
    if (!conversation) return []
    const { group, firstId, secondId } = conversation
    return [
      {
        of: { conversation: id },
        kind: group
          ? isTeam(group.kind)
            ? ('team' as const)
            : ('project' as const)
          : ('dm' as const),
        name: group
          ? teamName(group)
          : (names.get(firstId === person.id ? secondId! : firstId!) ?? ''),
        email: settings(id, !group),
      },
    ]
  })
}

/**
 * M 16: the person is emailed of the conversation that `of` names by its `line` as `frequency`
 * says, for what is written from now on (`set_at`: what was written before is emailed by that
 * line no more), where they set its emails (`emailedConversation`). The same again changes
 * nothing. False where they may not, and for a DM's `rest`, which it has not.
 */
export async function setEmailSetting(
  person: Person,
  of: Of,
  line: EmailLine,
  frequency: Frequency,
): Promise<boolean> {
  if (!hasMessaging(person)) return false
  const conversation = await emailedConversation(person, of)
  if (!conversation || (conversation.dm && line !== 'mentions')) return false
  const conversationId = conversation.id ?? (await conversationOf(conversation.make)).id
  const key = { userId: person.id, conversationId, line }
  const there = await prisma.emailSetting.findUnique({
    where: { userId_conversationId_line: key },
    select: { frequency: true },
  })
  if (there?.frequency === frequency) return true
  await prisma.emailSetting.upsert({
    where: { userId_conversationId_line: key },
    create: { ...key, frequency },
    update: { frequency, setAt: new Date() },
  })
  return true
}

/** M 17.1: an email within 10 minutes leaves once something of its setting has stood unread this long, */
const SOON_AFTER = 10 * 60_000
/** and the next one to the same person this long after it at the earliest. */
const SOON_APART = 15 * 60_000
/**
 * How far back the loop looks for what to email: a message older is emailed no more, also where
 * the hub could send nothing for so long (no key, no address: lib/message-emails.ts).
 */
const EMAILED_WITHIN = 7 * 86_400_000
/** M 17.4: how long a try holds an email; another process takes it up only after. */
const LEASE = 2 * 60_000
/** An email that has not gone a day after it was claimed is given up (M 17.4). */
const GIVE_UP = 86_400_000

/**
 * How long a transaction of the loop may take. A claim reads, and takes, every message of the
 * week that is due for one person, and the look at what is due reads them for everyone. Prisma's
 * own 5 seconds ended both where one of a channel's 20 people had written 30 messages a minute
 * into it for a day (43,200, within the limits of M 14: a claim took 3.5 s, the look 5 s), and
 * with them every run of the loop: the hub emailed nobody anything until those messages were a
 * week old (the vault's item "check messaging in the hub a second time with fresh eyes",
 * 2026-11-30). No page waits for the loop, which runs one at a time (instrumentation.ts).
 */
const LOOP_TIME = { maxWait: 10_000, timeout: 120_000 }

/**
 * Has the rest of the transaction planned for its values. Prisma prepares each query, and from
 * the sixth run of one on a connection Postgres may keep a plan made for any values, which for
 * `candidatesOf` is a bad one: with 1,000 people in 83 groups and 4,000 messages a week, the
 * loop's look at what is due took 3.5 s a minute so, against 0.4 s planned for its values
 * (README, Messaging, 12).
 */
async function planForValues(tx: Db): Promise<void> {
  await tx.$executeRaw`SET LOCAL plan_cache_mode = force_custom_plan`
}

/** A message that may go into an email of a person's (M 17), as `candidatesOf` finds it. */
type Candidate = {
  userId: string
  messageId: string
  conversationId: string
  groupId: string | null
  threadId: string | null
  createdAt: Date
  /** The line of the person's setting that it goes by (M 16; the prototype's `isForMe`). */
  line: EmailLine
  /** The person wrote in its thread (M 4.2: what a channel they only manage emails them). */
  wrote: boolean
}

/**
 * M 17: of the messages written since `since`, and of `ids` where they are given, those that
 * count as unread for these people (M 7, 12: as `standingsOf` and `followedOf` count, where each
 * stands: in the channel, in its thread, or in both, read where either was read) and go by
 * `kind` as their setting of its conversation says for its line, since that was set (M 16):
 * "Mentions and replies" for a mention of them (the hub's lines of their task among them),
 * `@channel`, a reply in a thread they wrote in before it, what is written in the discussion of
 * a task they had by then, and every message of a DM;
 * "Everything else" for the rest; and with `unemailed`, none that an email of theirs took.
 * Whom a message reaches: of a DM its other person, of a channel its group's members and its
 * lead, of a reply whoever wrote in its thread. Who may read it now `readable` holds.
 */
function candidatesOf(
  db: Db,
  people: string[],
  {
    since,
    kind,
    ids,
    unemailed = false,
  }: { since: Date; kind?: 'soon' | 'daily'; ids?: string[]; unemailed?: boolean },
): Promise<Candidate[]> {
  const read = (mark: Prisma.Sql) =>
    Prisma.sql`coalesce(greatest(${mark}, mb.member_since, g.shown_at, t.shown_at, pa.shown_at, p.accepted_at, p.messaging_from), 'epoch')`
  const wroteBefore = (before: Prisma.Sql) => Prisma.sql`EXISTS (
    SELECT FROM messages w WHERE x.thread_id IS NOT NULL AND w.author_id = p.id ${before}
      AND (w.id = x.thread_id OR w.thread_id = x.thread_id))`
  // Whoever has a task counts as having written in its thread, from when they got it (the
  // vault's item "map the hub's triggers and notifications as a flowchart", Decided changes, 1).
  const hadTask = Prisma.sql`EXISTS (
    SELECT FROM task_people tp WHERE tp.user_id = p.id AND tp.created_at < x.created_at
      AND tp.task_id = coalesce(x.task_id, (SELECT f.task_id FROM messages f WHERE f.id = x.thread_id)))`
  // `recent` holds only what may reach one of them, as `reached` says it, so that the query for
  // one person (each claim) reads that person's conversations and not every one of the week.
  return db.$queryRaw<Candidate[]>`
    WITH who AS (SELECT unnest(${people}::text[]) AS id),
    recent AS (
      SELECT x.*, c.group_id, c.first_id, c.second_id FROM messages x
      JOIN conversations c ON c.id = x.conversation_id
      WHERE x.created_at > ${since}
        ${ids ? Prisma.sql`AND x.id = ANY(${ids}::text[])` : Prisma.empty}
        AND (c.first_id IN (SELECT id FROM who) OR c.second_id IN (SELECT id FROM who)
          OR c.group_id IN (SELECT m.group_id FROM memberships m
            WHERE m.user_id IN (SELECT id FROM who) AND m.status = 'member')
          OR c.group_id IN (SELECT g.id FROM groups g WHERE g.lead_id IN (SELECT id FROM who))
          OR (x.thread_id IS NOT NULL AND EXISTS (SELECT FROM messages w
            WHERE w.author_id IN (SELECT id FROM who)
              AND (w.id = x.thread_id OR w.thread_id = x.thread_id))))
    ),
    reached AS (
      SELECT DISTINCT x.id AS message_id, u.user_id FROM recent x
      CROSS JOIN LATERAL (
        SELECT x.first_id AS user_id WHERE x.group_id IS NULL
        UNION ALL SELECT x.second_id WHERE x.group_id IS NULL
        UNION ALL SELECT m.user_id FROM memberships m
          WHERE m.group_id = x.group_id AND m.status = 'member'
        UNION ALL SELECT g.lead_id FROM groups g WHERE g.id = x.group_id AND g.lead_id IS NOT NULL
        UNION ALL SELECT w.author_id FROM messages w
          WHERE x.thread_id IS NOT NULL AND w.author_id IS NOT NULL
            AND (w.id = x.thread_id OR w.thread_id = x.thread_id)
      ) u
      WHERE u.user_id = ANY(${people}::text[])
    ),
    lined AS (
      SELECT p.id AS user_id, x.id AS message_id, x.conversation_id, x.group_id, x.thread_id,
        x.created_at, ${wroteBefore(Prisma.empty)} AS wrote,
        CASE WHEN x.group_id IS NULL OR x.at_channel
          OR EXISTS (SELECT FROM mentions n WHERE n.message_id = x.id AND n.user_id = p.id)
          OR ${wroteBefore(Prisma.sql`AND w.created_at < x.created_at`)} OR ${hadTask}
        THEN 'mentions' ELSE 'rest' END AS line
      FROM reached
      JOIN recent x ON x.id = reached.message_id
      JOIN users p ON p.id = reached.user_id
      LEFT JOIN groups g ON g.id = x.group_id
      LEFT JOIN groups t ON t.id = g.team_id
      LEFT JOIN groups pa ON pa.id = coalesce(t.parent_id, g.parent_id)
      LEFT JOIN memberships mb
        ON mb.group_id = x.group_id AND mb.user_id = p.id AND mb.status = 'member'
      LEFT JOIN read_marks r ON r.conversation_id = x.conversation_id AND r.user_id = p.id
      LEFT JOIN thread_reads tr ON tr.thread_id = x.thread_id AND tr.user_id = p.id
      WHERE (g.id IS NULL OR g.ended IS NULL) AND ${countsIn(Prisma.sql`p.id`)}
        AND ((x.thread_id IS NOT NULL AND NOT x.also_in_channel) OR x.created_at > ${read(Prisma.sql`r.up_to`)})
        AND (x.thread_id IS NULL OR x.created_at > ${read(Prisma.sql`tr.up_to`)})
        ${
          unemailed
            ? Prisma.sql`AND NOT EXISTS (SELECT FROM emailed e WHERE e.user_id = p.id AND e.message_id = x.id)`
            : Prisma.empty
        }
    )
    SELECT k.user_id AS "userId", k.message_id AS "messageId", k.conversation_id AS "conversationId",
      k.group_id AS "groupId", k.thread_id AS "threadId", k.created_at AS "createdAt", k.line, k.wrote
    FROM lined k
    LEFT JOIN email_settings s
      ON s.user_id = k.user_id AND s.conversation_id = k.conversation_id AND s.line::text = k.line
    WHERE (s.set_at IS NULL OR k.created_at > s.set_at)
      ${
        kind
          ? Prisma.sql`AND coalesce(s.frequency::text,
              CASE k.line WHEN 'mentions' THEN ${EMAIL_DEFAULTS.mentions} ELSE ${EMAIL_DEFAULTS.rest} END) = ${kind}`
          : Prisma.empty
      }
    ORDER BY k.created_at, k.message_id`
}

/**
 * Rules 55 to 57, as the person's pages hold them now: of these candidates of theirs, those
 * they may read, of a DM of theirs while they have messaging, of a channel in their list (M 4.1,
 * 4.5; a hidden group's is whoever manages it alone), and of a channel they only open, a reply
 * in a thread they wrote in (M 4.2).
 */
async function readable(db: Db, person: Person, found: Candidate[]): Promise<Candidate[]> {
  if (!hasMessaging(person) || found.length === 0) return []
  const ids = [...new Set(found.flatMap(({ groupId }) => (groupId ? [groupId] : [])))]
  const [inList, opened] = await Promise.all([
    db.group.findMany({
      where: { AND: [{ id: { in: ids } }, listed(person)] },
      select: { id: true },
    }),
    db.group.findMany({
      where: { AND: [{ id: { in: ids } }, opens(person), { ended: null }] },
      select: { id: true },
    }),
  ])
  const listedIds = new Set(inList.map(({ id }) => id))
  const openIds = new Set(opened.map(({ id }) => id))
  return found.filter(
    ({ groupId, threadId, wrote }) =>
      groupId === null ||
      listedIds.has(groupId) ||
      (threadId !== null && wrote && openIds.has(groupId)),
  )
}

/** The zone of a person's clock for what is emailed (M 15): their ZIP code's state's, Eastern where that says nothing. */
const zoneFor = ({ state }: { state: string | null }) =>
  state ? timeZoneOf(state) : 'America/New_York'

/**
 * How many emails within 10 minutes the person was claimed since `from` that went or are still
 * to go (`SOON_A_DAY`): one that left empty, or was given up, counts for nothing.
 */
const soonSince = (db: Db, userId: string, from: Date): Promise<number> =>
  db.messageEmail.count({
    where: {
      userId,
      kind: 'soon',
      createdAt: { gte: from },
      OR: [{ doneAt: null }, { outcome: 'sent' }],
    },
  })

/** A person's last morning (`lastMorning`): its day by their clock, and the moment it began. */
type Morning = { day: string; from: Date }

/**
 * M 17.1 and 17.2: claims the emails that are due at `now` for whoever has messaging (rule 55):
 * within 10 minutes for whoever has had something of that setting unread for 10 minutes, 15
 * minutes after their last at the earliest and `SOON_A_DAY` since their last morning at the
 * most; and the morning's for whoever's clock has passed 8
 * since their last morning, also where there is nothing to send. A person seen for the first time
 * has had this morning. Each claim is its own transaction, which holds the person's mark (a
 * second process waits for it, and then finds nothing due), and takes each message once (M
 * 17.4). A claim that fails is one person's: it is logged, without a word of any message, changes
 * nothing, and is made again at the next run, and everybody else's are made all the same; so is
 * the morning's where the look at who waited fails. How many emails it claimed. No signed-in
 * person runs it.
 */
export async function claimEmails(now = new Date()): Promise<number> {
  const people = await prisma.user.findMany({
    where: withMessaging(),
    select: { id: true, state: true },
  })
  if (people.length === 0) return 0
  const ids = people.map(({ id }) => id)
  // The day of each zone's last morning, once per zone: a person's takes 0.2 ms (lib/days.ts).
  const mornings = new Map<string, Morning>()
  const morningOf = (person: { state: string | null }) => {
    const zone = zoneFor(person)
    if (!mornings.has(zone)) {
      const day = lastMorning(now, zone)
      mornings.set(zone, { day, from: momentIn(day, MORNING, zone) })
    }
    return mornings.get(zone)!
  }
  await prisma.emailState.createMany({
    data: people.map((person) => ({
      userId: person.id,
      morningOn: new Date(morningOf(person).day),
    })),
    skipDuplicates: true,
  })
  let claimed = 0
  const since = new Date(now.getTime() - EMAILED_WITHIN)
  const soon = await prisma
    .$transaction(async (tx) => {
      await planForValues(tx)
      return candidatesOf(tx, ids, { since, kind: 'soon', unemailed: true })
    }, LOOP_TIME)
    .catch((error: unknown) => {
      console.error('[messages] the look at what is due within 10 minutes failed', error)
      return []
    })
  const waited = new Set(
    soon
      .filter(({ createdAt }) => now.getTime() - createdAt.getTime() >= SOON_AFTER)
      .map(({ userId }) => userId),
  )
  const states = await prisma.emailState.findMany({ where: { userId: { in: ids } } })
  const claim = (userId: string, kind: 'soon' | 'daily', morning: Morning) =>
    claimFor(userId, kind, now, morning).catch((error: unknown) => {
      console.error('[messages] a claim failed', error)
      return false
    })
  for (const person of people) {
    const state = states.find(({ userId }) => userId === person.id)
    const spaced = !state?.soonAt || now.getTime() - state.soonAt.getTime() >= SOON_APART
    const morning = morningOf(person)
    if (waited.has(person.id) && spaced && (await claim(person.id, 'soon', morning))) claimed += 1
    if (state?.morningOn && dayOfDate(state.morningOn)! >= morning.day) continue
    if (await claim(person.id, 'daily', morning)) claimed += 1
  }
  return claimed
}

/**
 * One email of the person's, of `kind`, at `now`, as `claimEmails` says (`morning`: their last
 * morning, whose day the morning's email is of, and since which the emails within 10 minutes
 * count): in one transaction, which holds their mark of the loop;
 * whatever of what would go into it they may no longer read is marked as taken by no email, so
 * that the loop asks no more of it. Whether it claimed one.
 */
function claimFor(
  userId: string,
  kind: 'soon' | 'daily',
  now: Date,
  morning: Morning,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    await planForValues(tx)
    await tx.$executeRaw`INSERT INTO email_states (user_id) VALUES (${userId}) ON CONFLICT DO NOTHING`
    const [state] = await tx.$queryRaw<{ soonAt: Date | null; morningOn: Date | null }[]>`
      SELECT soon_at AS "soonAt", morning_on AS "morningOn" FROM email_states
      WHERE user_id = ${userId} FOR UPDATE`
    if (kind === 'soon') {
      if (state.soonAt && now.getTime() - state.soonAt.getTime() < SOON_APART) return false
      if ((await soonSince(tx, userId, morning.from)) >= SOON_A_DAY) return false
    }
    if (kind === 'daily') {
      if (state.morningOn && dayOfDate(state.morningOn)! >= morning.day) return false
      await tx.emailState.update({ where: { userId }, data: { morningOn: new Date(morning.day) } })
    }
    const person = await tx.user.findUnique({ where: { id: userId } })
    if (!person) return false
    const since = new Date(now.getTime() - EMAILED_WITHIN)
    const found = await candidatesOf(tx, [userId], { since, kind, unemailed: true })
    const kept = await readable(tx, person, found)
    const keeps = new Set(kept.map(({ messageId }) => messageId))
    const gone = found.filter(({ messageId }) => !keeps.has(messageId))
    if (gone.length > 0) {
      await tx.emailed.createMany({
        data: gone.map(({ messageId, line }) => ({ userId, messageId, line })),
        skipDuplicates: true,
      })
    }
    const waited = kept.some(({ createdAt }) => now.getTime() - createdAt.getTime() >= SOON_AFTER)
    if (kept.length === 0 || (kind === 'soon' && !waited)) return false
    const email = await tx.messageEmail.create({
      data: { userId, kind, createdAt: now, nextAt: now },
      select: { id: true },
    })
    await tx.emailed.createMany({
      data: kept.map(({ messageId, line }) => ({ userId, messageId, line, emailId: email.id })),
    })
    if (kind === 'soon') await tx.emailState.update({ where: { userId }, data: { soonAt: now } })
    return true
  }, LOOP_TIME)
}

/**
 * M 17.4: the emails to try at `now`, the oldest first: not done, not waiting after a refusal,
 * and not held by a try that is under way (`LEASE`). No signed-in person runs it.
 */
export async function dueEmails(now = new Date()): Promise<string[]> {
  const due = await prisma.messageEmail.findMany({
    where: {
      doneAt: null,
      nextAt: { lte: now },
      OR: [{ triedAt: null }, { triedAt: { lte: new Date(now.getTime() - LEASE) } }],
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: 100,
    select: { id: true },
  })
  return due.map(({ id }) => id)
}

/** A try of an email (`takeEmail`): whose it is, and the idempotency key it goes under. */
export type Taken = { userId: string; key: string }

/**
 * M 17.4: takes the email with this id for a try at `now`, where it is due (`dueEmails`), so
 * that no other process tries it while this one does: under the key of its last try, or a new
 * one where the transport refused that, so that a try whose answer was lost goes again under
 * its key, which Resend sends once. One claimed a day ago and not gone is given up: where its
 * last try was refused, or none was made, nothing of it went, and its messages may go into a
 * later email; else they stay its own, so that nothing goes twice. Null where it is not to be
 * tried. No signed-in person runs it.
 */
export async function takeEmail(id: string, now = new Date()): Promise<Taken | null> {
  const lease = new Date(now.getTime() - LEASE)
  const stale = await prisma.messageEmail.findFirst({
    where: { id, doneAt: null, createdAt: { lte: new Date(now.getTime() - GIVE_UP) } },
    select: { refused: true, tries: true },
  })
  if (stale) {
    await prisma.$transaction([
      ...(stale.refused || stale.tries === 0
        ? [prisma.emailed.deleteMany({ where: { emailId: id } })]
        : []),
      prisma.messageEmail.updateMany({
        where: { id, doneAt: null },
        data: { doneAt: now, outcome: 'given_up' },
      }),
    ])
    return null
  }
  const [taken] = await prisma.$queryRaw<{ userId: string; attempt: number }[]>`
    UPDATE message_emails SET tried_at = ${now}, tries = tries + 1,
      attempt = CASE WHEN refused THEN attempt + 1 ELSE attempt END, refused = false
    WHERE id = ${id} AND done_at IS NULL AND next_at <= ${now}
      AND (tried_at IS NULL OR tried_at <= ${lease})
    RETURNING user_id AS "userId", attempt`
  return taken ? { userId: taken.userId, key: `messages/${id}/${taken.attempt}` } : null
}

/**
 * M 17.4: the email with this id is done at `now`: it went (`sent`), or nothing of it was left to
 * send as it was to leave (`empty`, M 17.3). No signed-in person runs it.
 */
export async function settleEmail(
  id: string,
  outcome: 'sent' | 'empty',
  now = new Date(),
): Promise<void> {
  await prisma.messageEmail.updateMany({
    where: { id, doneAt: null },
    data: { doneAt: now, outcome },
  })
}

/**
 * M 17.4: the transport refused the email with this id: its try is over, and it is tried again,
 * under a new key, after a minute, then two, four and so on, an hour at most. No signed-in
 * person runs it.
 */
export async function refuseEmail(id: string, now = new Date()): Promise<void> {
  await prisma.$executeRaw`
    UPDATE message_emails SET refused = true, tried_at = NULL,
      next_at = ${now}::timestamptz + least(power(2, greatest(tries - 1, 0)), 60) * interval '1 minute'
    WHERE id = ${id} AND done_at IS NULL`
}

/** A conversation that an email of messaging holds something of (M 18, 19). */
export type EmailedConversation = {
  /** Its own id, which the links that change its setting without signing in name (M 19). */
  id: string
  /** Its group's name, or the other person's. */
  name: string
  /** Of a DM, the other person's first name ("Answer Priya"). */
  dm: string | null
  /** Its page (M 23), where the morning's email's button leads. */
  page: string
  /** The lines of the reader's setting that put it into the email (M 19: the one click). */
  lines: EmailLine[]
  /** How many of its messages the email holds without quoting them (M 17.3: `QUOTED`). */
  more: number
}

/** A message that an email of messaging holds, as it says it (the prototype's screens/emails.tsx). */
export type EmailedMessage = {
  id: string
  at: Date
  /**
   * What it says as it leaves, edited too, as far as an email quotes it (M 17.3: `QUOTED`), with
   * "…" where it says more; of the hub's line nothing.
   */
  text: string
  /** Who wrote it; none: the hub's line. */
  by: string | null
  conversation: EmailedConversation
  /** Where its button leads (M 18): its thread, its channel or its DM, which open as M 13 says. */
  page: string
  /** Of a reply, its thread, with the task whose discussion it is, if any. */
  thread: { task: string | null } | null
  /** Of a thread's first message, the task it begins the discussion of. */
  task: string | null
  /** It mentions the reader (M 9); it says `@channel` (M 4.3). */
  mentionsMe: boolean
  atChannel: boolean
  /** The names of the files sent with it (rule 70), which the email names and never attaches. */
  files: string[]
  /** Of a DM's message, its card (M 10): the team or project asked about, or feedback answered. */
  card: { group: string } | { feedback: true } | null
  /**
   * The hub's line (M 11): who joined or left, or claimed or gave back which role (to the
   * group's lead: `LEAD`); a task done, or something else done to it (`Did`), who did it and whom it mentions; a task past its day, or
   * due the next day, and who had it.
   */
  line:
    | { kind: 'joined' | 'left'; who: string }
    | { kind: RoleLine; who: string; role: string }
    | { kind: 'done' | Did; who: string; task: string; people: string[] }
    | { kind: 'overdue' | 'due_soon'; task: string; day: string; who: string[] }
    | null
}

/** What an email of messaging holds as it leaves (M 17.3): its kind, its messages, their conversations. */
export type EmailContent = {
  kind: 'soon' | 'daily'
  /**
   * Of an email within 10 minutes: it is the last of its reader's day (`SOON_A_DAY`), and says
   * that what comes after it waits until 8 the next morning.
   */
  last: boolean
  /** Those it quotes (`QUOTED`), in the order written. */
  messages: EmailedMessage[]
  /** All it holds something of, those it quotes nothing of too, in the order of their first message. */
  conversations: EmailedConversation[]
}

/**
 * M 17.3 (Simon, 2026-11-30): how much an email quotes, so that a flood of messages within the
 * limits, or long ones, makes no email bigger than its reader would read or Resend takes: of a
 * message its first 2,000 characters, and its first 50 messages as it lists them. It says how
 * many more it holds, and the conversation shows each whole.
 */
export const QUOTED = { characters: 2_000, messages: 50 }

/** A message's words as an email quotes them: its first `QUOTED.characters`, and "…" where it says more. */
const quoteOf = (text: string) => shortened(text, QUOTED.characters)

/**
 * M 17.3: the person's email with this id as it is to leave: of what it was claimed with, what
 * they may still read as their pages hold it (rules 55 to 57), unread and of its kind still by
 * their setting (M 16), as it stands now, edited, and nothing deleted, of which it quotes the
 * first `QUOTED.messages` as it lists them (within 10 minutes in the order written, the
 * morning's conversation by conversation), each to its first `QUOTED.characters`, and counts the
 * rest of each conversation (`more`). Each name in it, of a person, a team or a project, and each
 * task's, to its first 100 characters (`emailName`). Null where nothing is left, for an email
 * that is not theirs or is done, and for whoever has no messaging.
 */
export async function readEmail(person: Person, emailId: string): Promise<EmailContent | null> {
  if (!hasMessaging(person)) return null
  const email = await prisma.messageEmail.findFirst({
    where: { id: emailId, userId: person.id, doneAt: null },
    select: { kind: true, createdAt: true, items: { select: { messageId: true } } },
  })
  if (!email || email.kind === 'never' || email.items.length === 0) return null
  const kind = email.kind
  const found = await candidatesOf(prisma, [person.id], {
    since: new Date(0),
    kind,
    ids: email.items.map(({ messageId }) => messageId),
  })
  const kept = await readable(prisma, person, found)
  if (kept.length === 0) return null
  // Each conversation's messages, in the order of its first one: as the morning's email lists them.
  const byConversation = new Map<string, Candidate[]>()
  for (const each of kept) {
    const of = byConversation.get(each.conversationId)
    if (of) of.push(each)
    else byConversation.set(each.conversationId, [each])
  }
  const listed = kind === 'daily' ? [...byConversation.values()].flat() : kept
  const quoted = new Set(listed.slice(0, QUOTED.messages).map(({ messageId }) => messageId))
  const [rows, held] = await Promise.all([
    prisma.message.findMany({
      where: { id: { in: [...quoted] } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        text: true,
        createdAt: true,
        line: true,
        day: true,
        threadId: true,
        atChannel: true,
        conversationId: true,
        author: { select: { id: true, name: true } },
        person: { select: { id: true, name: true } },
        task: { select: { title: true } },
        thread: { select: { task: { select: { title: true } } } },
        mentions: { select: { user: { select: { id: true, name: true } } } },
        aboutGroup: { select: { name: true } },
        aboutFeedbackId: true,
        files: { orderBy: FILE_ORDER, select: { name: true } },
      },
    }),
    prisma.conversation.findMany({
      where: { id: { in: [...byConversation.keys()] } },
      select: {
        id: true,
        groupId: true,
        firstId: true,
        secondId: true,
        group: { select: TEAM_NAMED },
      },
    }),
  ])
  // A DM whose other person deleted their account holds nothing to email (M 6): it has none.
  const otherOf = ({ firstId, secondId }: { firstId: string | null; secondId: string | null }) =>
    firstId === person.id ? secondId : firstId
  const others = await prisma.user.findMany({
    where: { id: { in: held.flatMap((c) => (c.groupId ? [] : [otherOf(c) ?? ''])) } },
    select: { id: true, name: true },
  })
  const read = await namesFor(person)
  const named = (one: { id: string; name: string }) => emailName(read(one))
  const titleOf = (task: { title: string } | null | undefined) =>
    task ? emailName(task.title) : null
  const names = new Map(others.map((other) => [other.id, named(other)]))
  const conversations = new Map<string, EmailedConversation>()
  for (const [id, its] of byConversation) {
    const c = held.find((each) => each.id === id)
    const other = c && otherOf(c)
    if (!c || (!c.groupId && !other)) continue
    const name = c.group ? emailName(teamName(c.group)) : (names.get(other!) ?? '')
    conversations.set(id, {
      id,
      name,
      dm: c.groupId ? null : firstNameOf(name),
      page: c.groupId ? channelPath(c.groupId) : dmPath(other!),
      lines: [...new Set(its.map(({ line }) => line))],
      more: its.filter(({ messageId }) => !quoted.has(messageId)).length,
    })
  }
  const messages = rows.flatMap((row): EmailedMessage[] => {
    const conversation = conversations.get(row.conversationId)
    if (!conversation) return []
    const groupId = held.find(({ id }) => id === row.conversationId)?.groupId
    const mentioned = row.mentions
      .map(({ user }) => named(user))
      .sort((one, other) => one.localeCompare(other))
    const message: EmailedMessage = {
      id: row.id,
      at: row.createdAt,
      text: row.line ? '' : quoteOf(row.text),
      by: row.author ? named(row.author) : null,
      conversation,
      page: groupId && row.threadId ? threadPath(groupId, row.threadId) : conversation.page,
      thread: row.threadId ? { task: titleOf(row.thread?.task) } : null,
      task: !row.line && !row.threadId ? titleOf(row.task) : null,
      mentionsMe: row.mentions.some(({ user }) => user.id === person.id),
      atChannel: row.atChannel,
      files: row.files.map(({ name }) => emailName(name)),
      card: row.aboutGroup
        ? { group: emailName(row.aboutGroup.name) }
        : row.aboutFeedbackId
          ? { feedback: true }
          : null,
      line:
        row.line === 'overdue' || row.line === 'due_soon'
          ? {
              kind: row.line,
              task: emailName(row.text),
              day: dayOfDate(row.day) ?? '',
              who: mentioned,
            }
          : row.line === 'joined' || row.line === 'left'
            ? { kind: row.line, who: row.person ? named(row.person) : '' }
            : isOfRole(row.line)
              ? {
                  kind: row.line,
                  who: row.person ? named(row.person) : '',
                  role: emailName(row.text),
                }
              : row.line
                ? {
                    kind: row.line,
                    who: row.person ? named(row.person) : '',
                    task: emailName(row.text),
                    people: mentioned,
                  }
                : null,
    }
    return [message]
  })
  // What it quotes was deleted in the moment since it was read: nothing is left to say.
  if (messages.length === 0) return null
  const zone = zoneFor(person)
  const from = momentIn(lastMorning(email.createdAt, zone), MORNING, zone)
  const last = kind === 'soon' && (await soonSince(prisma, person.id, from)) >= SOON_A_DAY
  return { kind, last, messages, conversations: [...conversations.values()] }
}

/**
 * M 19: the key that signs the links of messaging's emails (lib/email-links.ts), made with the
 * first of them: the database's, so that a new `BETTER_AUTH_SECRET` leaves the links working.
 * No signed-in person runs it.
 */
export async function emailLinkKey(): Promise<string> {
  const there = await prisma.emailLinkKey.findUnique({ where: { id: 1 } })
  if (there) return there.secret
  await prisma.emailLinkKey.createMany({
    data: [{ id: 1, secret: randomBytes(32).toString('base64url') }],
    skipDuplicates: true,
  })
  return (await prisma.emailLinkKey.findUniqueOrThrow({ where: { id: 1 } })).secret
}

/**
 * M 11: the hub's line that a task's due day passed while it was not done, once per task and due
 * day, at 8 in the morning after it in the time zone of whoever has the task (M 15; of several,
 * the first who got it; Eastern where nobody has it), written by the loop until the end of that
 * day (so that a hub that was down at 8 writes it when it is back, and nothing of before). It
 * goes into the task's thread; where the task has none it begins it, standing in the channel
 * under the task's name (M 8). As the hub's other lines (the vault's project's Uncertain choice
 * 19): written where whoever has the task has messaging, from the moment it counts for them
 * (M 7; of several, for the first it counts for), and of a task nobody has once the switch
 * stands at `everyone`; none in a project that has ended. It mentions each of the task's people
 * who has messaging, which reaches them as any mention does (since 2026-12-04, before which it
 * named one person, `person_id`). Says so to whoever has the channel on a page, and follows its
 * thread. How many it wrote. No signed-in person runs it.
 */
export async function noteOverdue(now = new Date()): Promise<number> {
  if (env.messaging === 'off') return 0
  const tasks = await prisma.task.findMany({
    where: {
      // Of a task for everyone, nothing (the vault's item "consider revamping projects so it's
      // not project level quest vs collab but task level", Spec 9).
      everyone: false,
      done: false,
      // A task due as long ago as two days, by any clock of the US, can be due yesterday by one.
      due: { gte: new Date(dayAfter(now.toISOString().slice(0, 10), -3)), lt: now },
      group: { ...WITH_CHANNEL, ended: null },
    },
    select: {
      id: true,
      title: true,
      due: true,
      groupId: true,
      people: { orderBy: taskPeopleOrder, select: { user: true } },
    },
  })
  const noted = await prisma.messagingSwitch.findUnique({ where: { id: 1 } })
  let written = 0
  for (const { id, title, due, groupId, people } of tasks) {
    const named = people.map(({ user }) => user).filter((one) => hasMessaging(one))
    const day = dayOfDate(due)!
    const at = momentIn(dayAfter(day), MORNING, zoneFor(named[0] ?? { state: null }))
    if (now < at || now.getTime() - at.getTime() >= 86_400_000) continue
    const froms = named.map((one) => (countsFrom(one) ?? new Date(0)).getTime())
    const from =
      people.length > 0
        ? froms.length > 0
          ? new Date(Math.min(...froms))
          : null
        : env.messaging === 'everyone' && noted?.position === 'everyone'
          ? noted.at
          : null
    if (!from || from > at) continue
    const line = {
      text: title,
      line: 'overdue',
      day: due,
      mentions: { create: named.map((one) => ({ userId: one.id })) },
    } as const
    if (await writeTaskLine({ id, groupId }, line)) written += 1
  }
  return written
}

/**
 * The vault's item "map the hub's triggers and notifications as a flowchart", Decided changes,
 * 1: the hub's line that a task that is not done is due the next day, once per task and due day,
 * at 8 in the morning of the day before, by the clock of whoever has it (M 15; of several, the
 * first who got it who has messaging), written by the loop until the due day begins there. As
 * the line that a task is past its day (`noteOverdue`): into the task's thread, which it begins
 * where it has none, from the moment it counts for them; but only of a task that somebody with
 * messaging has, whom it mentions, and for whom alone it counts (`TOLD`). None in a project that
 * has ended. How many it wrote. No signed-in person runs it.
 */
export async function noteDueSoon(now = new Date()): Promise<number> {
  if (env.messaging === 'off') return 0
  const today = now.toISOString().slice(0, 10)
  const tasks = await prisma.task.findMany({
    where: {
      // Of a task for everyone, nothing (as `noteOverdue`).
      everyone: false,
      done: false,
      // Tomorrow by any clock of the US is one of these days by the hub's.
      due: { gte: new Date(dayAfter(today, -1)), lte: new Date(dayAfter(today, 2)) },
      people: { some: {} },
      group: { ...WITH_CHANNEL, ended: null },
    },
    select: {
      id: true,
      title: true,
      due: true,
      groupId: true,
      people: { orderBy: taskPeopleOrder, select: { user: true } },
    },
  })
  let written = 0
  for (const { id, title, due, groupId, people } of tasks) {
    const named = people.map(({ user }) => user).filter((one) => hasMessaging(one))
    if (named.length === 0) continue
    const day = dayOfDate(due)!
    const zone = zoneFor(named[0])
    const at = momentIn(dayAfter(day, -1), MORNING, zone)
    if (now < at || now >= momentIn(day, 0, zone)) continue
    const from = Math.min(...named.map((one) => (countsFrom(one) ?? new Date(0)).getTime()))
    if (from > at.getTime()) continue
    const line = {
      text: title,
      line: 'due_soon',
      day: due,
      mentions: { create: named.map((one) => ({ userId: one.id })) },
    } as const
    if (await writeTaskLine({ id, groupId }, line)) written += 1
  }
  return written
}

/**
 * A week of messaging (M 32.5): from its Monday, by the hub's day; `most`, the most of its emails
 * that one person got that week.
 */
export type WeekOfUse = {
  week: string
  writers: number
  messages: number
  emails: number
  most: number
}

/**
 * M 32.5: per week, from its Monday by the hub's day (Pacific: lib/days.ts), how many people
 * wrote in messaging, how many messages they wrote (in channels, threads and DMs), how many of
 * its emails went out, and the most of them that one person got (Simon, 2026-12-01: whether
 * somebody gets too many is what to watch), the oldest week first. It counts what stands: the
 * hub's own lines are nobody's, and a message deleted, or of an account deleted, counts no more,
 * nor an email to whoever was deleted. Numbers alone, no person and no text. No signed-in person
 * runs it (`npm run messaging-use`).
 */
export async function weeklyUse(): Promise<WeekOfUse[]> {
  const rows = await prisma.$queryRaw<
    { week: Date; writers: bigint; messages: bigint; emails: bigint; most: bigint }[]
  >`
    WITH written AS (
      SELECT date_trunc('week', created_at AT TIME ZONE 'America/Los_Angeles')::date AS week,
        count(DISTINCT author_id) AS writers, count(*) AS messages
      FROM messages WHERE author_id IS NOT NULL GROUP BY 1
    ),
    each AS (
      SELECT date_trunc('week', done_at AT TIME ZONE 'America/Los_Angeles')::date AS week,
        count(*) AS emails
      FROM message_emails WHERE outcome = 'sent' GROUP BY 1, user_id
    ),
    sent AS (SELECT week, sum(emails) AS emails, max(emails) AS most FROM each GROUP BY 1)
    SELECT coalesce(w.week, s.week) AS week, coalesce(w.writers, 0) AS writers,
      coalesce(w.messages, 0) AS messages, coalesce(s.emails, 0) AS emails,
      coalesce(s.most, 0) AS most
    FROM written w FULL JOIN sent s ON s.week = w.week
    ORDER BY 1`
  return rows.map(({ week, writers, messages, emails, most }) => ({
    week: dayOfDate(week)!,
    writers: Number(writers),
    messages: Number(messages),
    emails: Number(emails),
    most: Number(most),
  }))
}
