import { cookies } from 'next/headers'
import Link from 'next/link'
import { Fragment, type ReactNode } from 'react'
import { react, remove, setEmail } from '@/app/messages/actions'
import { join } from '@/app/projects/actions'
import type {
  Card,
  ChannelPage,
  ConversationList,
  Discussion,
  DmPage,
  Preview,
  Row,
  ShownFile,
  ShownMessage,
  ThreadCard,
  ThreadPage,
} from '@/data/messages'
import type { Person } from '@/data/people'
import { FEEDBACK_KINDS } from '@/lib/feedback'
import { filesOn } from '@/lib/file-store'
import { filePath, shownSize, sizeLabel } from '@/lib/files'
import {
  clockLabel,
  dayIn,
  dayLine,
  dueLabel,
  eventDayLabel,
  firstNameOf,
  membersLabel,
  whenLabel,
} from '@/lib/format'
import { isTeam } from '@/lib/kinds'
import {
  channelPath,
  dmPath,
  editPath,
  feedbackPath,
  fromPath,
  groupPath,
  MESSAGES_PATH,
  profilePath,
  taskPath,
  threadPath,
  THREADS_PATH,
  withBack,
} from '@/lib/links'
import { timeZoneOf } from '@/lib/map'
import { DELETED_ACCOUNT, partsOf, QUICK_REACTIONS } from '@/lib/messages'
import { ZONE_COOKIE, zoneIn } from '@/lib/zone'
import { EmailChoices } from '../email-settings'
import { AskTheTeam, FeedbackButton } from '../feedback'
import { PrivacyLink } from '../hub-frame'
import { Icon, type IconName } from '../icon'
import { button, feedbackRoom, quietAction, Stamp, textLink } from '../ui'
import { Composer } from './composer'
import { Conversation, DiscussionBox, NewLine, PendingMessages } from './conversation'
import { EditForm } from './edit'
import { AddReaction } from './emoji-picker'
import { LiveSignal } from './live'
import { CopyText, MessageMenu } from './menu'
import { EmailMenu } from './notify'
import { Avatar, GroupMark, MENU_ITEM } from './parts'
import { ZoneNote } from './zone'

// Messages (the vault's project ",implement messaging in the hub", whose Spec is "M N" here;
// its look is the prototype's, the vault's project ",create messaging prototype", whose markup
// and styles these are: M 29). The page fills the window below the top bar (`fill` of
// HubFrame): on a laptop the list of conversations on the left, the conversation beside it,
// and a thread beside that; on a phone each a screen of its own. All of it is rendered on the
// server, with every request (M 21); what runs in the browser is the signal (live.tsx), the box
// (composer.tsx), what a pane of messages keeps and tells (conversation.tsx), the note of the
// browser's time zone (zone.tsx), a message's menu (menu.tsx), its edit (edit.tsx) and the
// reaction picker (emoji-picker.tsx).

/**
 * The time zone a reader's times are said in (M 15): their browser's, once it has said it
 * (lib/zone.ts); before, that of their ZIP code's state, Eastern where that says nothing.
 */
export async function zoneOf(person: Person): Promise<string> {
  const noted = zoneIn((await cookies()).get(ZONE_COOKIE)?.value)
  return noted ?? (person.state ? timeZoneOf(person.state) : 'America/New_York')
}

/**
 * What a page has open: a channel, with one of its threads where the address names one, a DM,
 * or Threads, the threads the reader follows (the prototype's Spec 9).
 */
export type Open =
  | {
      channel: ChannelPage
      thread: ThreadPage | null
      from?: string | null
      /** Where "Show earlier replies" led the thread (`repliesPath`). */
      replies?: string | null
      /** Where the thread's way back leads, where the page was told one (`backTo`): Threads. */
      back?: string | null
    }
  | { dm: DmPage; from?: string | null }
  | { threads: true }

/**
 * What the reader may do to the messages of a pane (rule 58; the prototype's Spec 10 and 13),
 * besides what it says of each: react, and edit their own, where they write (`writes`); and
 * delete their own. `me`: the reader; `here`: the page's address, where a form leads back to
 * without scripts; `editing`: the message the page has open to edit; `back`: where a profile or
 * a task's page opened from the pane leads back to (`withBack`), a page of Messages, the
 * conversation as it stands; none on a task's page.
 */
type Acts = {
  me: string
  writes: boolean
  here: string
  editing: string | null
  back: string | null
}

/** What names a conversation among a list's rows and on its page. */
const keyOf = (row: Pick<Row, 'id' | 'kind'>) => `${row.kind === 'dm' ? 'dm' : 'channel'}:${row.id}`
const openKey = (open: Open | null) =>
  !open
    ? null
    : 'channel' in open
      ? `channel:${open.channel.id}`
      : 'dm' in open
        ? `dm:${open.dm.other.id}`
        : 'threads'

/** The thread a page has open, by its first message's id. */
const openThread = (open: Open | null) =>
  open && 'channel' in open ? (open.thread?.first.id ?? null) : null

/**
 * The count beside the tab (the prototype's Spec 9 and its Uncertain choice 2): the
 * conversations of the list that have something unread, and the threads one follows that have
 * a reply one has not read, each once, but for the conversation and the thread the page has
 * open, which its reader is reading.
 */
export function unreadCount(list: ConversationList, open: Open | null): number {
  const opened = openKey(open)
  const thread = openThread(open)
  return (
    list.rows.filter((row) => row.unread > 0 && keyOf(row) !== opened).length +
    list.threads.filter((card) => card.unread > 0 && card.id !== thread).length
  )
}

/**
 * The whole of Messages: the list of the person's conversations and, where one is open, that
 * conversation, and its thread. `now` is the moment the page was rendered at, before it read
 * anything: the signal asks the hub what changed since (live.tsx).
 */
export function MessagesView({
  person,
  list,
  open,
  now,
  zone,
  edit = null,
}: {
  person: Person
  list: ConversationList
  open: Open | null
  now: Date
  zone: string
  /** The message the page has open to edit, by its id (`editPath`). */
  edit?: string | null
}) {
  // Nothing to list and nothing open: the list's pane alone, at every width.
  const nothing = list.rows.length + list.threads.length === 0 && !open
  const channel = open && 'channel' in open ? open : null
  const thread = channel?.thread ?? null
  // The page's address as it stands, but for an edit: where a form leads back to.
  const here = channel
    ? thread
      ? channel.back
        ? withBack(
            threadPath(channel.channel.id, thread.first.id, channel.from, channel.replies),
            channel.back,
          )
        : threadPath(channel.channel.id, thread.first.id, channel.from, channel.replies)
      : channel.from
        ? fromPath(channelPath(channel.channel.id), channel.from)
        : channelPath(channel.channel.id)
    : open && 'dm' in open
      ? open.from
        ? fromPath(dmPath(open.dm.other.id), open.from)
        : dmPath(open.dm.other.id)
      : MESSAGES_PATH
  // A reply that also stands in the channel is edited in its thread's pane, where that is open.
  const inThread =
    thread !== null && (thread.first.id === edit || thread.replies.some(({ id }) => id === edit))
  return (
    <div
      className="flex min-h-0 w-full flex-1 border-line bg-paper lg:border-x"
      data-testid="messages-page"
    >
      {/* Scrolled, it stays so as a message moves its row up: a browser's scroll anchoring would go with the row. */}
      <aside
        className={`${open ? 'hidden' : 'flex'} min-h-0 w-full flex-col overflow-y-auto border-line bg-paper-2 [overflow-anchor:none] lg:flex ${nothing ? '' : 'lg:w-[360px] lg:flex-none lg:border-r'}`}
        data-testid="conversation-list"
      >
        <ConversationsList list={list} open={openKey(open)} now={now} zone={zone} wide={nothing} />
      </aside>
      {!nothing && (
        <section
          className={`${open && !thread ? 'flex' : 'hidden'} min-h-0 min-w-0 flex-1 flex-col lg:flex`}
        >
          {channel ? (
            <ChannelPane
              key={keyOf({ kind: 'team', id: channel.channel.id })}
              channel={channel.channel}
              thread={thread?.first.id ?? null}
              from={channel.from ?? null}
              replies={channel.replies ?? null}
              person={person}
              now={now}
              zone={zone}
              here={here}
              edit={inThread ? null : edit}
            />
          ) : open && 'dm' in open ? (
            <DmPane
              key={keyOf({ kind: 'dm', id: open.dm.other.id })}
              dm={open.dm}
              person={person}
              now={now}
              zone={zone}
              here={here}
              edit={edit}
            />
          ) : open ? (
            <ThreadsPane threads={list.threads} now={now} zone={zone} />
          ) : (
            <div className="grid flex-1 place-items-center text-muted" data-testid="placeholder">
              <p className="flex flex-col items-center gap-3 text-[17px] font-semibold">
                <Icon name="message" className="text-4xl text-line-strong" />
                Pick a conversation
              </p>
            </div>
          )}
        </section>
      )}
      {channel && thread && (
        <aside className="flex min-h-0 w-full flex-col border-line lg:w-[390px] lg:flex-none lg:border-l">
          <ThreadPane
            key={thread.first.id}
            channel={channel.channel}
            thread={thread}
            from={channel.from ?? null}
            back={channel.back ?? null}
            person={person}
            now={now}
            zone={zone}
            here={here}
            edit={inThread ? edit : null}
          />
        </aside>
      )}
      <LiveSignal open={channel?.channel.id ?? null} renderedAt={now.getTime()} />
      <ZoneNote zone={zone} />
      <FeedbackButton reader={person.id} compact offPhone={open !== null} messaging />
    </div>
  )
}

/**
 * The left pane on a laptop, Messages' first screen on a phone (the prototype's Spec 9): the
 * threads one follows, behind one row at the top, then one's teams', projects' and direct
 * messages' conversations in one list, the newest first (`ConversationList`), each with what it
 * is, its newest message and when it was written, an unread one bold, with its count in blue.
 * For whoever is in no team or project, at its top, what gets them a channel (its Spec 17), also
 * once they have a DM (its Uncertain choice 27). `wide`: Messages holds nothing, and the list is
 * all there is. At its foot, at the left, the privacy page, which the frame's foot has on every
 * other page.
 */
function ConversationsList({
  list,
  open,
  now,
  zone,
  wide,
}: {
  list: ConversationList
  open: string | null
  now: Date
  zone: string
  wide: boolean
}) {
  const unreadThreads = list.threads.filter((card) => card.unread > 0).length
  return (
    <>
      <nav
        className={wide ? 'mx-auto w-full max-w-[560px] lg:pt-2' : ''}
        aria-label="Conversations"
      >
        <div className="px-4 pt-6 pb-2 lg:px-5">
          <h1 className="text-[34px] leading-[1.05] font-black tracking-[-0.035em] text-ink">
            Messages
          </h1>
        </div>
        {list.rows.every(({ kind }) => kind === 'dm') && <NoChannels />}
        {list.threads.length > 0 && (
          <div className="mt-2">
            <Link
              href={THREADS_PATH}
              prefetch={false}
              aria-current={open === 'threads' ? 'page' : undefined}
              className={`flex items-center gap-3 px-4 py-2.5 lg:mx-2 lg:rounded-control lg:px-3 lg:py-2 ${open === 'threads' ? 'bg-blue-tint' : 'hover:bg-paper'}`}
              data-testid="row-threads"
            >
              <span className="grid size-9 flex-none place-items-center rounded-full bg-paper text-lg text-blue ring-1 ring-line">
                <Icon name="threads" />
              </span>
              <span
                className={`min-w-0 flex-1 truncate ${unreadThreads > 0 ? 'font-extrabold' : 'font-semibold'}`}
              >
                Threads
              </span>
              <Count count={unreadThreads} />
            </Link>
          </div>
        )}
        <div className="mt-2">
          {list.rows.map((row) => (
            <ConversationRow
              key={keyOf(row)}
              row={row}
              current={open === keyOf(row)}
              now={now}
              zone={zone}
            />
          ))}
        </div>
      </nav>
      <p className="mt-auto flex px-4 pt-10 pb-6 sm:pb-8 lg:px-5">
        <PrivacyLink />
      </p>
    </>
  )
}

/** A conversation's unread count in the list, in blue (the prototype's Uncertain choice 5). */
function Count({ count }: { count: number }) {
  return count > 0 ? (
    <span
      className="inline-grid min-w-5 flex-none place-items-center rounded-full bg-blue px-1.5 text-xs leading-5 font-extrabold text-paper"
      data-testid="row-count"
    >
      {count}
    </span>
  ) : null
}

/** A message as one line of a list: "Laura: …", "You: …", or the hub's own words. */
const previewLine = ({ by, text }: Preview) => (by ? `${by}: ${text}` : text)

/** What a conversation is, as its row says it. */
const KINDS = { team: 'Team', project: 'Project', dm: 'DM' }

/**
 * A row of the list: the conversation's mark and name and when its newest message was written;
 * below them what it is and who wrote what, on one line, and its unread count, bold where it
 * has one. The one the page has open is marked, and counts nothing: it is being read.
 */
function ConversationRow({
  row,
  current,
  now,
  zone,
}: {
  row: Row
  current: boolean
  now: Date
  zone: string
}) {
  const count = current ? 0 : row.unread
  const bold = count > 0
  const { last } = row
  return (
    <Link
      href={row.kind === 'dm' ? dmPath(row.id) : channelPath(row.id)}
      // A page of Messages renders anew with every message, and Next then asks again for what each
      // link it shows leads to: one request a row each time, as many as the list is long.
      prefetch={false}
      aria-current={current ? 'page' : undefined}
      className={`flex items-center gap-3 px-4 py-2.5 lg:mx-2 lg:rounded-control lg:px-3 lg:py-2 ${current ? 'bg-blue-tint' : 'hover:bg-paper'}`}
      data-testid="row"
    >
      {row.kind === 'dm' ? (
        <Avatar name={row.deleted ? '' : row.name} />
      ) : (
        <GroupMark team={row.kind === 'team'} />
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span
            className={`min-w-0 flex-1 truncate ${bold ? 'font-extrabold' : 'font-semibold'}`}
            data-testid="row-name"
          >
            {row.name}
          </span>
          {last && (
            <time
              dateTime={last.at.toISOString()}
              className={`flex-none text-[12px] ${bold ? 'font-bold text-ink' : 'text-muted'}`}
              data-testid="row-when"
            >
              {whenLabel(last.at, now, zone)}
            </time>
          )}
        </span>
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm text-muted">
            <span data-testid="row-kind">{KINDS[row.kind]}</span>
            {last && (
              <>
                {' · '}
                <span className={bold ? 'text-ink' : undefined} data-testid="row-line">
                  {previewLine(last)}
                </span>
              </>
            )}
          </span>
          <Count count={count} />
        </span>
      </span>
    </Link>
  )
}

/**
 * Messages for whoever is in no team or project (the prototype's Spec 17; screens 13 to 15): what
 * gets them a channel, and "Ask the PFP team", which opens Help & feedback with Question picked,
 * also once they have a DM (its Uncertain choice 27).
 */
function NoChannels() {
  return (
    <div className="px-4 pt-3 lg:px-5" data-testid="empty">
      <div className="panel p-5 sm:p-6">
        <p className="text-[22px] leading-tight font-extrabold tracking-[-0.02em] text-blue">
          No channels yet
        </p>
        <p className="mt-2">Every team and project has a channel. Join one and you’re in it.</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link href="/projects" prefetch={false} className={button.primary}>
            Find a project
          </Link>
          <Link href="/teams" prefetch={false} className="text-[15px] font-bold underline">
            Find a local group
          </Link>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 panel p-5 sm:p-6">
        <p className="min-w-0 flex-1 basis-48 font-bold">A question about anything?</p>
        <AskTheTeam />
      </div>
    </div>
  )
}

/** The way back, on a phone, where the list, a conversation and a thread are a screen each. */
function Back({ to = MESSAGES_PATH }: { to?: string }) {
  return (
    <Link
      href={to}
      prefetch={false}
      className="-ml-2 grid size-10 flex-none place-items-center rounded-full text-xl hover:bg-paper-2 lg:hidden"
      aria-label="Back"
      data-testid="back"
    >
      <Icon name="left" />
    </Link>
  )
}

/**
 * Where a message of a channel leads: its thread, and its task's page, for the pieces that a
 * message is drawn of (`MessageItem`). `from`: where "Show earlier messages" led the channel,
 * which its thread's address keeps; `back`: where the task's page leads back to (`Acts`).
 */
type Places = {
  thread: (firstId: string) => string
  task: (number: number) => string
}

/** A channel's places, of its group, and of the channel's page as its address has it. */
function placesOf(
  channel: Pick<ChannelPage, 'id' | 'kind' | 'slug'>,
  from: string | null,
  back: string | null,
): Places {
  return {
    thread: (firstId) => threadPath(channel.id, firstId, from),
    task: (number) =>
      back ? withBack(taskPath(channel, number), back) : taskPath(channel, number),
  }
}

/**
 * The middle pane on a laptop, a screen of its own on a phone: a channel's head, what stands in
 * it, and the box to write in, or in a project that has ended a line where the box stood, and
 * for whoever only reads it (a local circle's, which everyone in the hub reads: rule 56) Join.
 */
function ChannelPane({
  channel,
  thread,
  from,
  replies,
  person,
  now,
  zone,
  here,
  edit,
}: {
  channel: ChannelPage
  /** The thread the page has open beside it, which "Show earlier messages" keeps open. */
  thread: string | null
  from: string | null
  /** Where "Show earlier replies" led that thread, which "Show earlier messages" keeps. */
  replies: string | null
  person: Person
  now: Date
  zone: string
  here: string
  edit: string | null
}) {
  const path = channelPath(channel.id)
  return (
    <Conversation
      readUpTo={channel.readUpTo?.getTime() ?? null}
      newest={channel.messages.at(-1)?.id ?? null}
    >
      <PaneHead>
        <Back />
        <GroupMark team={channel.team} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg leading-tight font-extrabold tracking-[-0.01em] sm:text-xl">
            <Link
              href={groupPath(channel)}
              prefetch={false}
              className="hover:underline"
              data-testid="channel-name"
            >
              {channel.name}
            </Link>
          </h1>
          <p className="text-[13px] leading-snug text-muted" data-testid="channel-line">
            {channel.team ? 'Team' : 'Project'} · {membersLabel(channel.people)}
            {channel.everyoneReads && ' · Everyone in the hub can read it'}
          </p>
        </div>
        {channel.email && (
          <EmailMenu>
            <EmailChoices
              of={{ channel: channel.id }}
              email={channel.email}
              back={here}
              action={setEmail}
            />
          </EmailMenu>
        )}
      </PaneHead>
      <MessagesPane
        shown={channel}
        earlier={(id) =>
          thread ? threadPath(channel.id, thread, id, replies) : fromPath(path, id)
        }
        person={person}
        now={now}
        zone={zone}
        places={placesOf(channel, from, here)}
        acts={actsOf(channel, person, here, edit, here)}
      />
      {channel.ended ? (
        <ClosedLine testId="channel-ended">This project has ended.</ClosedLine>
      ) : !channel.writes ? (
        <JoinLine channel={channel} back={here} corner={thread === null} />
      ) : (
        <Composer
          to={{ channel: channel.id }}
          path={path}
          placeholder={`Message ${channel.name}`}
          sentAs={crypto.randomUUID()}
          tasks={channel.tasks}
          mentionable={channel.mentionable}
          everyone={channel.manages ? channel.people : null}
          focus={thread === null}
          corner={thread === null}
          attach={filesOn()}
        />
      )}
    </Conversation>
  )
}

/**
 * A thread (the prototype's Spec 7; screen 3): its head, which names its channel and closes it
 * on a laptop, where it stands beside the channel, or leads back on a phone, where it is a
 * screen of its own: to the channel, or to Threads where it was opened there (`back`); its first
 * message, its replies, and the box to reply, with "Also send to" the channel; in a project that
 * has ended a line where the box stood, and for whoever only reads the channel Join.
 */
function ThreadPane({
  channel,
  thread,
  from,
  back,
  person,
  now,
  zone,
  here,
  edit,
}: {
  channel: ChannelPage
  thread: ThreadPage
  from: string | null
  back: string | null
  person: Person
  now: Date
  zone: string
  here: string
  edit: string | null
}) {
  const toChannel = from ? fromPath(channelPath(channel.id), from) : channelPath(channel.id)
  const places = placesOf(channel, from, here)
  const acts = actsOf(channel, person, here, edit, here)
  const { first, replies } = thread
  return (
    <Conversation
      readUpTo={thread.readUpTo?.getTime() ?? null}
      newest={replies.at(-1)?.id ?? null}
      thread
    >
      <PaneHead>
        <Back to={back ?? toChannel} />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight font-extrabold">Thread</h2>
          <p className="truncate text-[13px] text-muted" data-testid="thread-channel">
            {channel.name}
          </p>
        </div>
        <Link
          href={toChannel}
          prefetch={false}
          className="hidden size-9 place-items-center rounded-full text-lg hover:bg-paper-2 lg:grid"
          aria-label="Close the thread"
          data-testid="close-thread"
        >
          <Icon name="close" />
        </Link>
      </PaneHead>
      <div
        className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto"
        data-pane
        data-testid="thread"
      >
        {/* A short thread stands at the pane's top, its first message first; a long one opens at its end. */}
        <div className="flex-1 pt-1 pb-3">
          <MessageItem
            message={first}
            follows={false}
            own={person.id}
            zone={zone}
            places={places}
            acts={acts}
            inThread
            first
          />
          {thread.count > 0 && (
            <p className="my-2 flex items-center gap-3 px-4 text-[13px] font-bold text-muted sm:px-5">
              {thread.count.toLocaleString('en-US')} {thread.count === 1 ? 'reply' : 'replies'}
              <span className="h-px flex-1 bg-line" />
            </p>
          )}
          {thread.earlier && (
            <EarlierReplies
              href={
                back
                  ? withBack(threadPath(channel.id, first.id, from, thread.earlier), back)
                  : threadPath(channel.id, first.id, from, thread.earlier)
              }
            />
          )}
          <MessageRun
            messages={replies}
            counts={thread.readUpTo !== null}
            person={person}
            now={now}
            zone={zone}
            places={places}
            acts={acts}
            inThread
          />
          <PendingMessages name={person.name} />
        </div>
      </div>
      {channel.ended ? (
        <ClosedLine testId="channel-ended">This project has ended.</ClosedLine>
      ) : !channel.writes ? (
        <JoinLine channel={channel} back={here} corner />
      ) : (
        <Composer
          to={{ channel: channel.id, thread: first.id }}
          path={threadPath(channel.id, first.id)}
          back={back ? here : undefined}
          placeholder="Reply"
          sentAs={crypto.randomUUID()}
          alsoTo={channel.name}
          mentionable={channel.mentionable}
          everyone={channel.manages ? channel.people : null}
          focus
          corner
          attach={filesOn()}
        />
      )}
    </Conversation>
  )
}

/**
 * A task's discussion on its page (M 8, 31; the prototype's Spec 8 and 15, its Uncertain
 * choices 15 to 17; screens 20 and 21), for whoever opens its project's channel: a blue bar at
 * the page's foot, "Discussion (n)", with how many of it the reader has not read where they
 * follow it, which opens the thread as the channel's pane has it, without the task's name above
 * its first message, which the page names; the box to reply, with "Also send to" the channel,
 * or, of a task that has none yet, to begin it; and "Open in channel". A `<details>`, closed
 * until it is opened, which opens without scripts too, and stands open at the address that
 * names it (`open`: `here`, where its forms lead back to without scripts). Its messages stand in
 * the page (`inline`): what the window shows of them is read. The page keeps the signal's
 * connection (M 24), and renders anew where something changed in its channel.
 */
export function TaskDiscussion({
  discussion,
  task,
  person,
  now,
  zone,
  here,
  earlier,
  open,
  edit,
}: {
  discussion: Discussion
  task: { id: string }
  person: Person
  now: Date
  zone: string
  /** The task's page with its discussion open, as its address names it. */
  here: string
  /** The task's page with its discussion open and its replies from the one with this id on. */
  earlier: (replyId: string) => string
  open: boolean
  /** The message the page has open to edit, by its id (`editPath`). */
  edit: string | null
}) {
  const { channel, thread, count, unread } = discussion
  const places = placesOf(channel, null, null)
  const acts = actsOf(channel, person, here, edit, null)
  const box = thread ? threadPath(channel.id, thread.first.id) : here
  const run = (messages: ShownMessage[], counts: boolean) => (
    <MessageRun
      messages={messages}
      counts={counts}
      person={person}
      now={now}
      zone={zone}
      places={places}
      acts={acts}
      inThread
      onTask
    />
  )
  return (
    <>
      <DiscussionBox
        open={open}
        // A group of its own: a message's bar shows while the pointer is on the message (`group`), not on the discussion.
        className="group/discussion mt-8 rounded-box border border-blue bg-paper"
      >
        <summary
          className="flex cursor-pointer list-none items-center gap-2.5 px-4 py-3 text-[17px] font-bold text-blue [&::-webkit-details-marker]:hidden"
          data-testid="discussion-toggle"
        >
          <Icon name="message" className="text-lg" />
          <span data-testid="discussion-count">Discussion ({count})</span>
          {unread > 0 && (
            <span className="text-sm text-red" data-testid="discussion-new">
              {unread} new
            </span>
          )}
          <Icon name="down" className="ml-auto group-open/discussion:rotate-180" />
        </summary>
        <div className="border-t border-line pt-1">
          <Conversation
            readUpTo={thread?.readUpTo?.getTime() ?? null}
            newest={thread?.replies.at(-1)?.id ?? thread?.first.id ?? null}
            thread
            inline
          >
            <div className="pb-2" data-pane data-testid="thread">
              {thread &&
                (thread.earlier ? (
                  // Its first message, then the way to earlier replies than those it shows,
                  // which stand below with the New line where they have it.
                  <>
                    {run([thread.first], false)}
                    <EarlierReplies href={earlier(thread.earlier)} />
                    {run(thread.replies, thread.readUpTo !== null)}
                  </>
                ) : (
                  run([thread.first, ...thread.replies], thread.readUpTo !== null)
                ))}
              <PendingMessages name={person.name} />
            </div>
            {channel.ended ? (
              <ClosedLine testId="channel-ended">This project has ended.</ClosedLine>
            ) : (
              <Composer
                to={
                  thread
                    ? { channel: channel.id, thread: thread.first.id }
                    : { channel: channel.id, task: task.id }
                }
                path={box}
                back={here}
                placeholder={thread ? 'Reply' : 'Write about this task'}
                sentAs={crypto.randomUUID()}
                alsoTo={thread ? channel.name : undefined}
                mentionable={channel.mentionable}
                everyone={channel.manages ? channel.people : null}
                attach={filesOn()}
              />
            )}
            {thread && (
              <p className="px-4 pb-3.5 text-[15px]">
                <Link
                  href={threadPath(channel.id, thread.first.id)}
                  prefetch={false}
                  className={textLink}
                  data-testid="open-in-channel"
                >
                  Open in channel
                </Link>
              </p>
            )}
          </Conversation>
        </div>
      </DiscussionBox>
      <LiveSignal open={channel.id} renderedAt={now.getTime()} />
      {/* A fresh render as the page opens would throw away a form of the page sent meanwhile. */}
      <ZoneNote zone={zone} again={false} />
    </>
  )
}

/**
 * Threads (the prototype's Spec 9 and its Uncertain choice 26; screen 4): a card for each
 * thread one follows, unread first, with its channel, what it is about, its newest reply, how
 * many replies it has and when the newest came, and how many one has not read.
 */
function ThreadsPane({ threads, now, zone }: { threads: ThreadCard[]; now: Date; zone: string }) {
  return (
    <>
      <PaneHead>
        <Back />
        <span className="grid size-9 flex-none place-items-center rounded-full bg-blue-tint text-lg text-blue">
          <Icon name="threads" />
        </span>
        <h1 className="flex-1 text-xl font-extrabold">Threads</h1>
      </PaneHead>
      <div className="min-h-0 flex-1 overflow-y-auto bg-paper-2 p-3 sm:p-5" data-testid="threads">
        {threads.length === 0 ? (
          <p className="text-center text-muted" data-testid="no-threads">
            No threads yet.
          </p>
        ) : (
          <ul className="mx-auto flex max-w-[680px] flex-col gap-3">
            {threads.map((card) => (
              <li key={card.id}>
                <Link
                  href={withBack(threadPath(card.groupId, card.id), THREADS_PATH)}
                  prefetch={false}
                  className="block panel px-4 py-3.5 hover:border-line-strong hover:shadow-md"
                  data-testid="thread-card"
                >
                  <span className="flex items-center gap-2 text-[13px] text-muted">
                    <span className="min-w-0 flex-1 truncate font-bold">{card.channel}</span>
                    {card.unread > 0 && (
                      <span
                        className="flex-none rounded-full bg-blue px-2 text-xs leading-5 font-extrabold text-paper"
                        data-testid="new-pill"
                      >
                        {card.unread} new
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block truncate font-extrabold" data-testid="thread-title">
                    {card.title}
                  </span>
                  <span
                    className={`mt-1 line-clamp-2 ${card.unread > 0 ? 'font-semibold' : 'text-muted'}`}
                    data-testid="thread-last"
                  >
                    {previewLine(card.last)}
                  </span>
                  <span className="mt-2 flex items-center gap-2 text-sm text-muted">
                    <Icon name="threads" className="text-blue" />
                    {card.replies} {card.replies === 1 ? 'reply' : 'replies'} ·{' '}
                    {whenLabel(card.last.at, now, zone)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}

/**
 * A DM (M 5; the prototype's Spec 5.2 and its Uncertain choice 39): its head names the other
 * person alone, whose profile it opens while they are in the hub, and once they deleted their
 * account "Deleted account", with a circle without initials and no bell, as nothing more comes
 * (M 6); without a message it shows their circle, name and town; and the box, or a line where it
 * stood once the other has no messaging (rule 57). A DM has no threads. The card that the
 * reader's next message carries (M 10; the prototype's screens 15 and 26) stands below the
 * other's town in a DM without a message, and else at the end of its messages, where that
 * message will stand.
 */
function DmPane({
  dm,
  person,
  now,
  zone,
  here,
  edit,
}: {
  dm: DmPage
  person: Person
  now: Date
  zone: string
  here: string
  edit: string | null
}) {
  const { other, offered } = dm
  const path = dmPath(other.id)
  const acts: Acts = { me: person.id, writes: dm.writes, here, editing: edit, back: here }
  return (
    <Conversation readUpTo={dm.readUpTo?.getTime() ?? null} newest={dm.messages.at(-1)?.id ?? null}>
      <PaneHead>
        <Back />
        <Avatar name={other.deleted ? '' : other.name} />
        <h1 className="min-w-0 flex-1 truncate text-lg leading-tight font-extrabold tracking-[-0.01em] sm:text-xl">
          {other.inHub ? (
            <Link
              href={withBack(profilePath(other.id), here)}
              prefetch={false}
              className="hover:underline"
              data-testid="dm-name"
            >
              {other.name}
            </Link>
          ) : (
            <span data-testid="dm-name">{other.name}</span>
          )}
        </h1>
        {dm.email && (
          <EmailMenu>
            <EmailChoices of={{ dm: other.id }} email={dm.email} back={here} action={setEmail} />
          </EmailMenu>
        )}
      </PaneHead>
      <MessagesPane
        shown={dm}
        earlier={(id) => fromPath(path, id)}
        person={person}
        now={now}
        zone={zone}
        places={null}
        acts={acts}
        after={
          offered &&
          dm.messages.length > 0 && (
            <div className="flex gap-3 px-4 pt-2 sm:px-5" data-testid="offered-card">
              <div className="w-9 flex-none" />
              <div className="min-w-0 flex-1">
                <CardView card={offered.card} now={now} zone={zone} />
              </div>
            </div>
          )
        }
      >
        {dm.messages.length === 0 && (
          <div
            className="flex flex-col items-center gap-2 px-6 pt-14 text-center"
            data-testid="dm-start"
          >
            <Avatar name={other.deleted ? '' : other.name} size={64} />
            <p className="text-xl font-extrabold">{other.name}</p>
            {other.town && <p className="text-muted">{other.town}</p>}
            {offered && <CardView card={offered.card} now={now} zone={zone} />}
          </div>
        )}
      </MessagesPane>
      {dm.writes ? (
        <Composer
          to={{ dm: other.id }}
          path={path}
          placeholder={`Message ${firstNameOf(other.name)}`}
          sentAs={crypto.randomUUID()}
          about={offered?.about ?? null}
          focus
          corner
          attach={filesOn()}
        />
      ) : (
        <ClosedLine testId="dm-closed">You can no longer write here.</ClosedLine>
      )}
    </Conversation>
  )
}

/**
 * Where the box stands, for whoever only reads a channel (a local circle's: rule 56): Join, with
 * one click (rule 7), which leads back to this page (`back`), now with the box. `corner`: in the
 * rightmost pane, beside the feedback button (`feedbackRoom`).
 */
function JoinLine({
  channel,
  back,
  corner = false,
}: {
  channel: Pick<ChannelPage, 'name' | 'slug'>
  back: string
  corner?: boolean
}) {
  return (
    <form
      action={join}
      className={`flex flex-none flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-line bg-paper px-4 py-3 sm:px-5 ${corner ? feedbackRoom : ''}`}
      data-testid="join-to-write"
    >
      <input type="hidden" name="slug" value={channel.slug} />
      <input type="hidden" name="back" value={back} />
      <p className="min-w-0 flex-1 basis-[200px] text-[15px] font-bold">
        Join {channel.name} to write here.
      </p>
      <button className={button.primary} data-testid="join-channel">
        Join
      </button>
    </form>
  )
}

/** Where the box stood, in a conversation that takes no message from the reader. */
function ClosedLine({ testId, children }: { testId: string; children: ReactNode }) {
  return (
    <p
      className="flex-none border-t border-line bg-paper px-4 py-4 text-[15px] text-muted sm:px-5"
      data-testid={testId}
    >
      {children}
    </p>
  )
}

/** A pane's head: one row, below which the pane scrolls. */
function PaneHead({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-16 flex-none items-center gap-3 border-b border-line bg-paper px-4 py-2.5 sm:px-5">
      {children}
    </div>
  )
}

/**
 * A conversation's messages (M 13): its newest, or those from where "Show earlier messages"
 * led, with the way to earlier ones above them, and below them what its box is sending. The
 * pane is laid out from its end (`flex-col-reverse` around the messages, which stand in the
 * order written): it opens at its newest message and stays there as messages come while the
 * reader is at its end, with or without scripts; one scrolled up stays where it is. `earlier`:
 * the page that shows from an earlier message on. `places`: of a channel, where its messages
 * lead (`Places`); a DM has no threads.
 */
function MessagesPane({
  shown,
  earlier,
  person,
  now,
  zone,
  places,
  acts,
  after,
  children,
}: {
  shown: Pick<ChannelPage, 'messages' | 'earlier' | 'readUpTo'>
  earlier: (messageId: string) => string
  person: Person
  now: Date
  zone: string
  places: Places | null
  acts: Acts
  /** What stands after its messages: a DM's card that the next message carries. */
  after?: ReactNode
  children?: ReactNode
}) {
  // Without a message, what stands in its place (a DM's other person) stands at the top.
  const none = shown.messages.length === 0
  return (
    <div
      className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto"
      data-pane
      data-testid="messages"
    >
      <div className={none ? 'flex-1 pb-3' : 'pb-3'}>
        {shown.earlier && (
          <p className="flex justify-center px-4 pt-4 pb-1">
            <Link
              href={earlier(shown.earlier)}
              replace
              scroll={false}
              prefetch={false}
              className={quietAction}
              data-testid="earlier"
            >
              Show earlier messages
            </Link>
          </p>
        )}
        {children}
        <MessageRun
          messages={shown.messages}
          counts={shown.readUpTo !== null}
          person={person}
          now={now}
          zone={zone}
          places={places}
          acts={acts}
        />
        {after}
        <PendingMessages name={person.name} />
      </div>
    </div>
  )
}

/**
 * "Show earlier replies" (M 13), above a thread's replies where it has earlier ones than it
 * shows, as "Show earlier messages" stands above a conversation's: `href`, the page with them
 * from `NEWEST` further back on (`repliesPath`), where the reader stays.
 */
function EarlierReplies({ href }: { href: string }) {
  return (
    <p className="flex justify-center px-4 pt-1 pb-1">
      <Link
        href={href}
        replace
        scroll={false}
        prefetch={false}
        className={quietAction}
        data-testid="earlier-replies"
      >
        Show earlier replies
      </Link>
    </p>
  )
}

/**
 * Whether a message counts as unread for the reader who has not read it (M 2.6, 12): one that
 * somebody else wrote, the hub's line that somebody else marked a task done, and the other lines
 * where they mention the reader or the reader leads the group (data/messages.ts, `countsFor`);
 * not, for anybody else, the line that somebody joined, nor a message whose author has gone.
 */
const counted = (message: ShownMessage, own: string) =>
  message.author
    ? message.author.id !== own
    : message.line?.kind === 'overdue' ||
      (message.line?.kind === 'done' && message.line.about.id !== own) ||
      message.line?.forMe === true

/**
 * Messages in the order written, with a line above each day, by the reader's clock, and the
 * New line above the first one that counts for the reader (`counted`) after what was read as
 * the conversation opened (M 12; conversation.tsx keeps where), where anything counts for them
 * (`counts`). One that follows its author's own within ten minutes stands without their name,
 * but below the New line, and but where it heads something: a task, a thread it answers.
 */
function MessageRun({
  messages,
  counts,
  person,
  now,
  zone,
  places,
  acts,
  inThread = false,
  onTask = false,
}: {
  messages: ShownMessage[]
  counts: boolean
  person: Person
  now: Date
  zone: string
  places: Places | null
  acts: Acts
  inThread?: boolean
  /** A task's discussion on its page, its first message among them (`MessageItem`). */
  onTask?: boolean
}) {
  const today = dayIn(now, zone)
  let others: ShownMessage | null = null
  return messages.map((message, index) => {
    const before = messages[index - 1]
    const day = dayIn(message.at, zone)
    const first = !before || dayIn(before.at, zone) !== day
    const follows =
      !first &&
      before.author !== null &&
      message.author !== null &&
      before.author.id === message.author.id &&
      !message.task &&
      !message.repliedTo &&
      message.at.getTime() - before.at.getTime() < 10 * 60_000
    const after = others
    const theirs = counted(message, person.id)
    if (theirs) others = message
    return (
      <Fragment key={message.id}>
        {first && (
          <p
            className="my-3 flex items-center gap-3 px-4 text-[13px] font-bold text-muted sm:px-5"
            data-testid="day-line"
          >
            <span className="h-px flex-1 bg-line" />
            {dayLine(day, today)}
            <span className="h-px flex-1 bg-line" />
          </p>
        )}
        {counts && theirs && (
          <NewLine at={message.at.getTime()} after={after?.at.getTime() ?? null}>
            {follows && (
              <AuthorLine message={message} own={person.id} zone={zone} back={acts.back} />
            )}
          </NewLine>
        )}
        <MessageItem
          message={message}
          follows={follows}
          own={person.id}
          zone={zone}
          places={places}
          acts={acts}
          inThread={inThread}
          onTask={onTask}
        />
      </Fragment>
    )
  })
}

/**
 * Where a message's author opens: one's own profile, another's while they are in the hub, whose
 * way back leads to `back`, the conversation it was opened from (`Acts`).
 */
function profileOf(
  author: { id: string; inHub: boolean },
  own: string,
  back: string | null,
): string | null {
  if (author.id === own) return '/me'
  if (!author.inHub) return null
  return back ? withBack(profilePath(author.id), back) : profilePath(author.id)
}

/** A message's author, or that they deleted their account (M 6), and its hour, as its first line. */
function Byline({
  message,
  own,
  zone,
  back,
}: {
  message: ShownMessage
  own: string
  zone: string
  back: string | null
}) {
  const { author } = message
  const profile = author && profileOf(author, own, back)
  return (
    <p className="flex flex-wrap items-baseline gap-x-2">
      {profile ? (
        <Link
          href={profile}
          prefetch={false}
          className="font-extrabold hover:underline"
          data-testid="author"
        >
          {author.name}
        </Link>
      ) : (
        <span className="font-extrabold" data-testid="author">
          {author?.name ?? DELETED_ACCOUNT}
        </span>
      )}
      <time dateTime={message.at.toISOString()} className="text-[13px] text-muted">
        {clockLabel(message.at, zone)}
      </time>
    </p>
  )
}

/** A person's circle beside their message, which opens their profile, as the name does. */
function AuthorMark({
  author,
  own,
  back,
}: {
  author: NonNullable<ShownMessage['author']>
  own: string
  back: string | null
}) {
  const profile = profileOf(author, own, back)
  // The name beside it is the link a keyboard and a screen reader get.
  return profile ? (
    <Link href={profile} prefetch={false} tabIndex={-1} aria-hidden="true">
      <Avatar name={author.name} />
    </Link>
  ) : (
    <Avatar name={author.name} />
  )
}

/** The author's circle, name and hour above a message that stands without them, below the New line. */
function AuthorLine({
  message,
  own,
  zone,
  back,
}: {
  message: ShownMessage
  own: string
  zone: string
  back: string | null
}) {
  if (!message.author) return null
  return (
    <div className="flex gap-3 px-4 pt-2.5 sm:px-5">
      <div className="w-9 flex-none">
        <AuthorMark author={message.author} own={own} back={back} />
      </div>
      <div className="min-w-0 flex-1">
        <Byline message={message} own={own} zone={zone} back={back} />
      </div>
    </div>
  )
}

/** Whom a line of the hub's mentions, as its words name them: "@Jane D., @Sam K. and @Ana M.". */
function Mentioned({ people }: { people: string[] }) {
  return people.map((one, index) => (
    <Fragment key={index}>
      {index === 0 ? '' : index === people.length - 1 ? ' and ' : ', '}
      <span className={MENTION}>@{one}</span>
    </Fragment>
  ))
}

/**
 * What a line of the hub's says (M 11), with its icon: of a role, by whom (`name`) and which; of
 * a task, by whom and which (`task`), and whom it mentions; that a task is past its day or due the next day stands in its
 * thread, under its name, and names it no more.
 */
function wordsOf(
  line: NonNullable<ShownMessage['line']>,
  name: ReactNode,
  task: ReactNode,
): [IconName, ReactNode] {
  const people = 'people' in line ? <Mentioned people={line.people} /> : null
  const has =
    'people' in line && line.people.length > 0 ? (
      <>
        {' '}
        {people} {line.people.length > 1 ? 'have' : 'has'} it.
      </>
    ) : null
  switch (line.kind) {
    case 'overdue':
      return [
        'clock',
        <>
          {dueLabel(line.day)} and still open.{has}
        </>,
      ]
    case 'due_soon':
      return [
        'bell',
        <>
          Due tomorrow, {eventDayLabel(line.day)}.{has}
        </>,
      ]
    case 'joined':
      return [
        'join',
        <>
          {name} joined{line.about.town ? ` from ${line.about.town}` : ''}.
        </>,
      ]
    case 'left':
      return ['leave', <>{name} left.</>]
    case 'role_claimed':
      return [
        'user',
        <>
          {name} claimed the role <span className="font-bold">{line.role}</span>.
        </>,
      ]
    case 'role_given_back':
      return [
        'user',
        <>
          {name} gave the role <span className="font-bold">{line.role}</span> back.
        </>,
      ]
    case 'done':
      return [
        'check',
        <>
          {name} marked {task} done.
        </>,
      ]
    case 'given':
      return [
        'user',
        <>
          {name} gave {task} to {people}
          {line.people.at(-1)?.endsWith('.') ? '' : '.'}
        </>,
      ]
    case 'taken_off':
      return [
        'user',
        <>
          {name} took {people} off {task}.
        </>,
      ]
    case 'claimed':
      return [
        'user',
        <>
          {name} {line.people.length > 0 ? 'also claimed' : 'claimed'} {task}.
        </>,
      ]
    case 'given_back':
      return [
        'user',
        <>
          {name} gave {task} back.
        </>,
      ]
    case 'due_changed':
      return [
        'calendar',
        <>
          {name} changed the due date of {task}.
        </>,
      ]
    case 'removed':
      return [
        'trash',
        <>
          {name} removed {task}.
        </>,
      ]
  }
}

/**
 * What the hub wrote itself (M 11; the prototype's Spec 11, its HubLine): that somebody joined,
 * from their town, or claimed a role or gave it back, or marked a task done or did something
 * else to it (`wordsOf`), which leads to the task's page while it is there, with its hour; these take no reply (the prototype's
 * Uncertain choice 29). And that a task's due day passed while it was not done, or comes the next
 * day, naming who had it then (each as a mention), in its thread: where it begins the thread
 * (`begins`), headed by the task as a task's discussion is, and in the channel with its replies
 * (`thread`, its thread's page), or "Reply" while it has none. Its id and moment are for the
 * browser, as a message's are (conversation.tsx).
 */
function HubLineItem({
  message,
  own,
  zone,
  places,
  back,
  begins = false,
  thread = null,
}: {
  message: ShownMessage
  own: string
  zone: string
  places: Places | null
  back: string | null
  begins?: boolean
  thread?: string | null
}) {
  const { line, task, replies } = message
  if (!line) return null
  const about = 'about' in line ? line.about : null
  const profile = about && profileOf(about, own, back)
  const name = profile ? (
    <Link href={profile} prefetch={false} className="font-bold hover:underline">
      {about?.name}
    </Link>
  ) : (
    <span className="font-bold">{about?.name}</span>
  )
  const taskName =
    task?.number && places ? (
      <Link href={places.task(task.number)} prefetch={false} className="font-bold hover:underline">
        {task.title}
      </Link>
    ) : (
      <span className="font-bold">{task?.title}</span>
    )
  const [icon, words] = wordsOf(line, name, taskName)
  return (
    <div
      className="flex items-start gap-3 px-4 py-2 text-[15px] text-muted sm:px-5"
      data-testid={`hub-${line.kind}`}
      data-id={message.id}
      data-at={message.at.getTime()}
    >
      <span className="grid w-9 flex-none place-items-center pt-0.5 text-lg text-ink">
        <Icon name={icon} />
      </span>
      <div className="min-w-0 flex-1">
        {begins && task && (
          <p className="mb-1 text-[15px] text-ink" data-testid="task-head">
            <span className="relative -top-px mr-2">
              <Stamp tone="blue">Task</Stamp>
            </span>
            <span className="font-extrabold">{taskName}</span>
          </p>
        )}
        <p>
          {words}{' '}
          <time dateTime={message.at.toISOString()} className="ml-1 text-[13px] whitespace-nowrap">
            {clockLabel(message.at, zone)}
          </time>
        </p>
        {thread && (
          <Link
            href={thread}
            scroll={false}
            prefetch={false}
            className="mt-1.5 -ml-1.5 flex w-fit max-w-full items-center gap-2 rounded-control px-1.5 py-1 text-sm hover:bg-paper hover:ring-1 hover:ring-line"
            data-testid={replies ? 'replies' : 'line-reply'}
          >
            {replies ? (
              <>
                <span className="flex -space-x-1.5">
                  {replies.who.map((who) => (
                    <Avatar key={who} name={who} size={22} />
                  ))}
                </span>
                <span className="font-bold text-blue">
                  {replies.count} {replies.count === 1 ? 'reply' : 'replies'}
                </span>
                {replies.unread > 0 ? (
                  <span className="font-bold text-red">{replies.unread} new</span>
                ) : (
                  <span className="truncate text-muted">Last: {replies.last}</span>
                )}
              </>
            ) : (
              <span className="font-bold text-blue">Reply</span>
            )}
          </Link>
        )}
      </div>
    </div>
  )
}

/**
 * What the reader may do in a channel's panes (rule 58): where it runs and they write there
 * (not who only reads a local circle's: rule 56), they react and edit.
 */
function actsOf(
  channel: Pick<ChannelPage, 'ended' | 'writes'>,
  person: Person,
  here: string,
  edit: string | null,
  back: string | null,
): Acts {
  return { me: person.id, writes: channel.writes && !channel.ended, here, editing: edit, back }
}

/**
 * One message: its author, who opens their profile, and its hour, both left out where it
 * follows the same author's, and its text, with its line breaks, links and mentions, and
 * "(edited)" once its author changed it; its card, of a DM's (M 10); its reactions. No profile
 * is fetched ahead: a channel names its authors many times over. Its id and moment are for the
 * browser, which tells the hub how far the reader has read (conversation.tsx).
 *
 * Its bar (the prototype's Uncertain choices 18 and 28; screen 5): "Add a reaction", which needs
 * scripts and stands on a laptop alone; in a channel, and not in a thread's pane (`inThread`),
 * "Reply", which opens its thread (the prototype's Spec 7); and ⋯, its menu (`MessageActions`).
 * On a phone (`pointer: coarse`) Reply and ⋯ stand on every message, at the end of its first
 * line; elsewhere the bar stands on its corner while the pointer is on it or the focus in it,
 * also where the browser has no pointer at all. Below it, in a channel, the thread's replies, and
 * above its text, of a reply also sent to the channel, the thread it answers. The first message
 * of a task's thread is headed by the task, which leads to its page (M 8). In a thread's pane a
 * reply that was also sent to the channel says so. One that was deleted after somebody answered
 * it stands as "Message deleted" (M 2.5); one whose author deleted their account since stands
 * with its words under "Deleted account", in a circle without initials, and never follows
 * another (M 6). One the page has open to edit (`acts.editing`) shows its edit in place of its
 * text.
 */
function MessageItem({
  message,
  follows,
  own,
  zone,
  places,
  acts,
  inThread = false,
  first = false,
  onTask = false,
}: {
  message: ShownMessage
  follows: boolean
  own: string
  zone: string
  places: Places | null
  acts: Acts
  inThread?: boolean
  /** In a thread's pane, its first message. */
  first?: boolean
  /** On its task's page, where the page names the task: the first message has no head. */
  onTask?: boolean
}) {
  const { author, repliedTo, replies, card } = message
  const task = onTask ? null : message.task
  const thread = places && !inThread ? places.thread(repliedTo?.id ?? message.id) : null
  if (message.line) {
    // The line of a task past its day, or due the next day, begins the task's thread where it
    // had none (M 11): in the channel, where nothing else of a thread stands, and as a thread's
    // pane's first.
    const begins =
      (message.line.kind === 'overdue' || message.line.kind === 'due_soon') &&
      (!inThread || first) &&
      !onTask
    return (
      <HubLineItem
        message={message}
        own={own}
        zone={zone}
        places={places}
        back={acts.back}
        begins={begins}
        thread={begins && !inThread ? thread : null}
      />
    )
  }
  const editing = author !== null && author.id === acts.me && acts.editing === message.id
  return (
    <div
      // Its edit's address leads to it (`editPath`): without scripts the page loads there. One
      // pane alone has it open to edit, so that no id stands twice.
      id={editing ? message.id : undefined}
      // Its menu open, it stands out; on a phone, where a long press opens the menu (menu.tsx),
      // its text is not selected by it.
      className={`group relative flex gap-3 px-4 hover:bg-paper-2/60 has-[details[open]]:z-20 has-[details[open]]:bg-paper-2/60 sm:px-5 pointer-coarse:has-[details]:select-none ${follows ? 'py-0.5' : 'pt-2.5 pb-1'}`}
      data-testid="message"
      data-id={message.id}
      data-at={message.at.getTime()}
    >
      <div className="w-9 flex-none">
        {!follows && author && <AuthorMark author={author} own={own} back={acts.back} />}
        {message.byDeletedAccount && <Avatar name="" />}
      </div>
      <div className="min-w-0 flex-1">
        {!editing && <MessageActions message={message} thread={thread} acts={acts} />}
        {!follows && (author || message.byDeletedAccount) && (
          <Byline message={message} own={own} zone={zone} back={acts.back} />
        )}
        {thread && repliedTo && (
          <Link
            href={thread}
            scroll={false}
            prefetch={false}
            className="mt-0.5 flex min-w-0 items-baseline gap-1.5 text-[13px] text-muted hover:text-ink"
            data-testid="replied-to"
          >
            <span className="flex-none">replied to a thread:</span>
            <span className="truncate font-semibold text-ink hover:underline">
              {repliedTo.title}
            </span>
          </Link>
        )}
        {task && (
          <p className="mt-1 mb-1 text-[15px]" data-testid="task-head">
            <span className="relative -top-px mr-2">
              <Stamp tone="blue">Task</Stamp>
            </span>
            {task.number && places ? (
              <Link
                href={places.task(task.number)}
                prefetch={false}
                className="font-extrabold hover:underline"
              >
                {task.title}
              </Link>
            ) : (
              <span className="font-extrabold">{task.title}</span>
            )}
          </p>
        )}
        {card && <CardView card={card} now={null} zone={zone} />}
        {!author && !message.byDeletedAccount ? (
          <p className="pt-1 text-muted italic" data-testid="message-deleted">
            Message deleted
          </p>
        ) : editing ? (
          <EditForm message={message.id} text={message.text} back={acts.here} />
        ) : (
          (message.text || message.edited) && <MessageText message={message} />
        )}
        {message.files.length > 0 && <MessageFiles files={message.files} />}
        {inThread && message.alsoInChannel && (
          <p className="mt-0.5 text-[13px] text-muted" data-testid="also-sent">
            Also sent to the channel
          </p>
        )}
        {message.reactions.length > 0 && <Reactions message={message} acts={acts} />}
        {thread && replies && (
          <Link
            href={thread}
            scroll={false}
            prefetch={false}
            className="mt-1.5 -ml-1.5 flex w-fit max-w-full items-center gap-2 rounded-control px-1.5 py-1 text-sm hover:bg-paper hover:ring-1 hover:ring-line"
            data-testid="replies"
          >
            <span className="flex -space-x-1.5">
              {replies.who.map((name) => (
                <Avatar key={name} name={name} size={22} />
              ))}
            </span>
            <span className="font-bold text-blue">
              {replies.count} {replies.count === 1 ? 'reply' : 'replies'}
            </span>
            {replies.unread > 0 ? (
              <span className="font-bold text-red">{replies.unread} new</span>
            ) : (
              <span className="truncate text-muted">Last: {replies.last}</span>
            )}
          </Link>
        )}
      </div>
    </div>
  )
}

/** A mention in a message's text, and `@channel` (the prototype's `MENTION`). */
const MENTION = 'rounded-[4px] bg-blue-tint px-1 font-semibold text-blue'

/**
 * A message's text (the prototype's `RichText`): its words as they were typed, with their line
 * breaks; its links, of http and https alone, which open in a tab of their own; whom it mentions
 * and its `@channel` (M 9, 4.3), as the hub stored them when it was sent; and "(edited)".
 */
function MessageText({ message }: { message: ShownMessage }) {
  return (
    <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
      <span data-testid="message-text">
        {partsOf(message.text, message.mentions, message.atChannel).map((part, index) =>
          part.kind === 'link' ? (
            <a
              key={index}
              href={part.href}
              target="_blank"
              rel="noopener noreferrer"
              className={textLink}
            >
              {part.text}
            </a>
          ) : part.kind === 'mention' ? (
            <span key={index} className={MENTION} data-testid="mention">
              {part.text}
            </span>
          ) : (
            <Fragment key={index}>{part.text}</Fragment>
          ),
        )}
      </span>
      {message.edited && (
        <span className="text-[13px] text-muted" data-testid="edited">
          {' '}
          (edited)
        </span>
      )}
    </p>
  )
}

/**
 * The files sent with a message (rule 70; the vault's item "let people send files in the hub's
 * messages", Files 4): a picture as itself, at most `shownSize` of it, which opens it whole in a
 * tab of its own; any other file as a card with its name and its size, which downloads it. Each
 * keeps its room before it loads, so that the conversation stays where it was scrolled to.
 */
function MessageFiles({ files }: { files: ShownFile[] }) {
  return (
    <div className="mt-1.5 flex flex-wrap items-start gap-2" data-testid="message-files">
      {files.map((file) =>
        file.image ? (
          <a
            key={file.id}
            href={filePath(file.id)}
            target="_blank"
            rel="noopener"
            className="block max-w-full overflow-hidden rounded-control border border-line"
            data-testid="message-picture"
          >
            {/* Not Next's <Image>: its optimizer fetches without the reader's session, which the
                file needs (app/api/files/[id]/route.ts). */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={filePath(file.id)}
              alt={file.name}
              {...shownSize(file.image.width, file.image.height)}
              loading="lazy"
              className="block h-auto max-w-full"
            />
          </a>
        ) : (
          <a
            key={file.id}
            href={filePath(file.id)}
            download={file.name}
            className="flex max-w-full min-w-0 items-center gap-2.5 panel px-3 py-2 hover:border-blue sm:max-w-[320px]"
            data-testid="message-file"
          >
            <Icon name="file" className="flex-none text-xl text-blue" />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{file.name}</span>
              <span className="block text-[13px] text-muted">{sizeLabel(file.size)}</span>
            </span>
          </a>
        ),
      )}
    </div>
  )
}

/**
 * A message's reactions (the prototype's Spec 10; screen 5): each emoji with how many put it
 * there, who as its title, the reader's own in blue. Where the reader writes, each is a button
 * of a form, also without scripts: theirs takes it away, another's adds theirs.
 */
function Reactions({ message, acts }: { message: ShownMessage; acts: Acts }) {
  const look = (mine: boolean) =>
    `inline-flex h-7 items-center gap-1 rounded-full border px-2 text-[13px] font-bold ${mine ? 'border-blue bg-blue-tint text-blue' : 'border-line bg-paper'}`
  const shown = message.reactions.map((reaction) => {
    const inside = (
      <>
        <span className="text-[15px]">{reaction.emoji}</span> {reaction.count}
      </>
    )
    const title = reaction.who.join(', ')
    return acts.writes ? (
      <button
        key={reaction.emoji}
        name={reaction.mine ? 'drop' : 'add'}
        value={reaction.emoji}
        className={`${look(reaction.mine)} cursor-pointer ${reaction.mine ? '' : 'hover:border-line-strong'}`}
        title={title}
        aria-label={`${reaction.emoji} ${reaction.count}: ${title}`}
        aria-pressed={reaction.mine}
        data-testid="reaction"
      >
        {inside}
      </button>
    ) : (
      <span
        key={reaction.emoji}
        className={look(reaction.mine)}
        title={title}
        data-testid="reaction"
      >
        {inside}
      </span>
    )
  })
  return acts.writes ? (
    <form action={react} className="mt-1.5 flex flex-wrap gap-1.5" data-testid="reactions">
      <input type="hidden" name="message" value={message.id} />
      <input type="hidden" name="back" value={acts.here} />
      {shown}
    </form>
  ) : (
    <div className="mt-1.5 flex flex-wrap gap-1.5" data-testid="reactions">
      {shown}
    </div>
  )
}

/**
 * A message's bar (the prototype's Uncertain choice 28; screen 5): "Add a reaction" where the
 * reader writes, with scripts, on a laptop; "Reply" in a channel's pane; and ⋯, its menu, where
 * it holds something for the reader (the prototype's Uncertain choice 18; screens 5 and 12): the
 * six reactions and "More reactions", where they write; on a phone "Copy text" (menu.tsx); Edit,
 * of their own, where they write; and Delete, of their own alone, also in a project that has
 * ended (M 4.3, 4.5). Who wrote it
 * is written to from their profile, which their name opens (Simon, 2026-12-01: no "Message" and
 * their name here). A message deleted has its Reply alone; one whose author deleted their
 * account since its reactions too (M 6).
 */
function MessageActions({
  message,
  thread,
  acts,
}: {
  message: ShownMessage
  thread: string | null
  acts: Acts
}) {
  const { author } = message
  const own = author !== null && author.id === acts.me
  const reacts = (author !== null || message.byDeletedAccount) && acts.writes
  const edits = own && acts.writes
  const menu = reacts || own
  if (!thread && !reacts && !menu) return null
  const mine = message.reactions.filter(({ mine }) => mine).map(({ emoji }) => emoji)
  return (
    <div
      className="absolute top-1 right-3 z-10 flex items-center gap-0.5 rounded-control border border-line bg-paper p-0.5 opacity-0 shadow-sm group-hover:opacity-100 has-focus-visible:opacity-100 has-[details[open]]:opacity-100 pointer-coarse:static pointer-coarse:float-right pointer-coarse:-mt-1 pointer-coarse:-mr-2 pointer-coarse:-mb-2 pointer-coarse:ml-2 pointer-coarse:rounded-none pointer-coarse:border-0 pointer-coarse:bg-transparent pointer-coarse:p-0 pointer-coarse:opacity-100 pointer-coarse:shadow-none"
      data-testid="message-actions"
    >
      {reacts && <AddReaction message={message.id} mine={mine} back={acts.here} />}
      {thread && (
        <Link
          href={thread}
          scroll={false}
          prefetch={false}
          className="flex h-8 items-center gap-1.5 rounded-[6px] px-2 text-[14px] font-bold hover:bg-paper-2 pointer-coarse:font-semibold pointer-coarse:text-muted"
          data-testid="reply"
        >
          <Icon name="threads" className="text-blue pointer-coarse:hidden" /> Reply
        </Link>
      )}
      {menu && (
        <MessageMenu>
          {reacts && (
            <form
              action={react}
              className="flex justify-between gap-0.5 border-b border-line px-2 pb-2"
              data-testid="quick-reactions"
            >
              <input type="hidden" name="message" value={message.id} />
              <input type="hidden" name="back" value={acts.here} />
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  name={mine.includes(emoji) ? 'drop' : 'add'}
                  value={emoji}
                  className={`grid size-9 cursor-pointer place-items-center rounded-control text-xl hover:bg-paper-2 ${mine.includes(emoji) ? 'bg-blue-tint' : ''}`}
                  aria-label={`React ${emoji}`}
                  aria-pressed={mine.includes(emoji)}
                  data-testid="quick-reaction"
                >
                  {emoji}
                </button>
              ))}
              <AddReaction message={message.id} mine={mine} back={acts.here} more />
            </form>
          )}
          <CopyText />
          {edits && (
            <Link
              href={editPath(acts.here, message.id)}
              replace
              scroll={false}
              prefetch={false}
              className={MENU_ITEM}
              data-testid="edit"
            >
              <Icon name="pencil" className="text-blue" /> Edit
            </Link>
          )}
          {own && (
            <form action={remove} data-testid="delete-form">
              <input type="hidden" name="message" value={message.id} />
              <input type="hidden" name="back" value={acts.here} />
              <button className={`${MENU_ITEM} text-red`} data-testid="delete">
                <Icon name="trash" /> Delete
              </button>
            </form>
          )}
        </MessageMenu>
      )}
    </div>
  )
}

/**
 * A DM's card (M 10; the prototype's AboutCard, screens 11, 15 and 26): the team or project it
 * asks about, "Question about" and its name, which opens its page where it opens for the
 * reader; or the feedback an admin answers, with its kind and its day, by the reader's clock
 * (`now`, of the page, gives a day of another year its year), and what it says, its first four
 * lines. A click on it (the vault's item "let the feedback card of a message open its
 * feedback"): for an admin (`opens`), the feedback on Feedback; for its writer, who has no
 * Feedback, the card opens in place to all it says, and closes again, without scripts.
 */
function CardView({ card, now, zone }: { card: Card; now: Date | null; zone: string }) {
  if (card.kind === 'group') {
    const { group } = card
    return (
      <div
        className="my-1.5 flex max-w-[420px] items-center gap-3 panel px-3.5 py-3 text-left"
        data-testid="question-card"
      >
        <GroupMark team={isTeam(group.kind)} size={34} />
        <div className="min-w-0">
          <p className="text-[13px] font-bold text-muted">Question about</p>
          {card.opens ? (
            <Link
              href={groupPath(group)}
              prefetch={false}
              className="font-extrabold hover:underline"
            >
              {group.name}
            </Link>
          ) : (
            <span className="font-extrabold">{group.name}</span>
          )}
        </div>
      </div>
    )
  }
  const day = eventDayLabel(dayIn(card.at, zone), dayIn(now ?? new Date(), zone))
  // Spans: a <summary> holds no <p>.
  const content = (
    <>
      <span className="block text-[13px] font-bold text-muted">
        Feedback · {card.feedback ? `${FEEDBACK_KINDS[card.feedback]} · ` : ''}
        {day}
      </span>
      <span className="mt-1.5 line-clamp-4 border-l-4 border-line pl-3 text-[15px] whitespace-pre-line group-open/card:line-clamp-none">
        {card.text}
      </span>
    </>
  )
  const box = 'my-1.5 block max-w-[420px] panel px-3.5 py-3 text-left hover:border-line-strong'
  return card.opens ? (
    <Link href={feedbackPath(card.id)} prefetch={false} className={box} data-testid="feedback-card">
      {content}
    </Link>
  ) : (
    <details className={`group/card ${box}`} data-testid="feedback-card">
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        {content}
      </summary>
    </details>
  )
}
