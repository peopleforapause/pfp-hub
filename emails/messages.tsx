import { Text } from '@react-email/components'
import { Fragment } from 'react'
import type {
  Did,
  EmailContent,
  EmailedConversation,
  EmailedMessage,
  RoleLine,
} from '@/data/messages'
import { filesLine } from '@/lib/files'
import { clockLabel, dayIn, eventDayLabel, firstNameOf, namesLabel } from '@/lib/format'
import { SOON_A_DAY } from '@/lib/messages'
import { ActionButton, EmailLayout, Foot, Paragraph } from './layout'

// Messaging's two emails, by which a message reaches somebody who doesn't have the hub open (the
// vault's project ",implement messaging in the hub", Spec 17 to 19; its prototype's
// screens/emails.tsx and screens 28 to 30, whose words these are): within 10 minutes, every
// message of that setting that was unread, each with its words and a button; the morning's,
// conversation by conversation, with a button each. Each quotes no more than its first 50
// messages, each to its first 2,000 characters, and says how many more it holds (M 17.3:
// `QUOTED` of data/messages.ts), which their conversation shows. Every button goes through the
// one sign-in link of the email (`link`), which leads on to its page; the line at the foot says
// why the email came and opens, without signing in, the setting of each conversation in it
// (`settings`). Times are by the reader's clock (`zone`: their ZIP code's state's, M 15).

const muted = '#5b6370'
const quote = {
  margin: '0 0 16px',
  padding: '0 0 0 12px',
  borderLeft: '4px solid #d6dae0',
  fontSize: '16px',
  lineHeight: '24px',
  color: '#0e1116',
}
const line = { margin: '0 0 16px', fontSize: '16px', lineHeight: '24px', color: muted }

export type MessageEmailProps = {
  content: EmailContent
  /** When it leaves. */
  now: Date
  zone: string
  /** A page of the hub behind the email's one sign-in link (M 18). */
  link: (page: string) => string
  /** The page that opens the setting of each conversation in it without signing in (M 19). */
  settings: string
}

/** How many messages an email holds without quoting them (M 17.3). */
const moreIn = (conversations: EmailedConversation[]) =>
  conversations.reduce((sum, { more }) => sum + more, 0)

/** What an email says of the messages it holds without quoting them (M 17.3). */
const moreLine = (more: number) =>
  `${more.toLocaleString('en-US')} more ${more === 1 ? 'message' : 'messages'}.`

/** The subject of an email of messaging (the prototype's, but the morning's: M 2.7). */
export function messageEmailSubject({ kind, messages, conversations }: EmailContent): string {
  if (kind === 'daily') {
    return conversations.length === 1 ? `Unread in ${conversations[0].name}` : 'Unread in the hub'
  }
  // Who wrote what it does not quote, it does not say.
  const more = moreIn(conversations)
  if (messages.length === 1 && more === 0) return happened(messages[0])
  const count = (messages.length + more).toLocaleString('en-US')
  const authors = new Set(messages.map(({ by }) => by))
  const [first] = messages
  return more === 0 && authors.size === 1 && first.by
    ? `${count} new messages from ${first.by}`
    : `${count} new messages in the volunteer hub`
}

/** When a message was written, by the reader's clock: its hour, and its day where that is not the email's. */
function whenOf(at: Date, now: Date, zone: string): string {
  const day = dayIn(at, zone)
  const hour = clockLabel(at, zone)
  return day === dayIn(now, zone) ? hour : `${eventDayLabel(day)}, ${hour}`
}

/** Where a reply was written: "in the discussion of Order signs and a banner", "in a thread". */
const threadOf = ({ thread }: EmailedMessage) =>
  thread && (thread.task ? `in the discussion of ${thread.task}` : 'in a thread')

/**
 * What somebody did to a task, as the hub's line says it (M 11), to its reader: "you" where it
 * mentions them (data/messages.ts, `TOLD`), else whom it mentions, as the group's lead reads it
 * (`LEAD`).
 */
function didOf(message: EmailedMessage, kind: Did | 'done', task: string, people: string[]) {
  const whom = message.mentionsMe ? 'you' : namesLabel(people)
  switch (kind) {
    case 'done':
      return `marked ${task} done`
    case 'given':
      return message.mentionsMe ? `gave you ${task}` : `gave ${task} to ${whom}`
    case 'taken_off':
      return `took ${whom} off ${task}`
    case 'claimed':
      return people.length > 0 ? `also claimed ${task}` : `claimed ${task}`
    case 'given_back':
      return `gave ${task} back`
    case 'due_changed':
      return `changed the due date of ${task}`
    case 'removed':
      return `removed ${task}`
  }
}

/** What somebody did to a role of their team (rule 73), as the hub's line says it to its lead. */
const didToRole = ({ kind, role }: { kind: RoleLine; role: string }) =>
  kind === 'role_claimed' ? `claimed the role ${role}` : `gave the role ${role} back`

/** What the hub wrote itself (M 11), as a sentence. */
function lineOf(message: EmailedMessage): string {
  const { line: said } = message
  if (!said) return ''
  if ('role' in said) return `${said.who} ${didToRole(said)}.`
  if (!('task' in said)) return `${said.who} ${said.kind}.`
  if ('people' in said) {
    const sentence = `${said.who} ${didOf(message, said.kind, said.task, said.people)}`
    // No second full stop after a name that ends in one ("Mia M.").
    return sentence.endsWith('.') ? sentence : `${sentence}.`
  }
  if (said.kind === 'due_soon') return `${said.task} is due tomorrow, ${eventDayLabel(said.day)}.`
  return `${said.task} was due ${eventDayLabel(said.day)} and is still open.${said.who.length > 0 ? ` ${namesLabel(said.who)} ${said.who.length > 1 ? 'have' : 'has'} it.` : ''}`
}

/** What happened, as the line above a message in the email within 10 minutes, and as its subject when it is alone. */
function happened(message: EmailedMessage): string {
  const { by, conversation, card, line: said } = message
  if (said) {
    if ('role' in said) return `${said.who} ${didToRole(said)} in ${conversation.name}`
    if (!('task' in said)) return `${said.who} ${said.kind} ${conversation.name}`
    if ('people' in said)
      return `${said.who} ${didOf(message, said.kind, said.task, said.people)} in ${conversation.name}`
    if (said.kind === 'due_soon') return `${said.task} is due tomorrow in ${conversation.name}`
    return `${said.task} was due ${eventDayLabel(said.day)} and is still open in ${conversation.name}`
  }
  const name = by ?? ''
  if (conversation.dm) {
    if (card && 'group' in card) return `${name} asked about ${card.group}`
    return card ? `${name} answered your feedback` : `${name} wrote to you`
  }
  const did = message.mentionsMe
    ? 'mentioned you'
    : message.atChannel
      ? 'wrote to everyone'
      : message.thread
        ? 'replied'
        : 'wrote'
  const where = threadOf(message)
  return `${name} ${did} in ${conversation.name}${where ? `, ${where}` : ''}`
}

/**
 * A message's words as an email quotes them, its line breaks kept, in its text version too, and
 * below them the names of its files (rule 70), which the email never attaches.
 */
function Quote({ message }: { message: EmailedMessage }) {
  const lines = [
    ...(message.text ? message.text.split('\n') : []),
    ...message.files.map((name) => filesLine([name])),
  ]
  return (
    <Text style={quote}>
      {lines.map((part, index) => (
        <Fragment key={index}>
          {index > 0 && <br />}
          {part}
        </Fragment>
      ))}
    </Text>
  )
}

/** What a message says as an email's preview: its words, or of a message of files alone its files. */
const saidIn = (message: EmailedMessage) => message.text || filesLine(message.files)

/** The button below a message of the email after 10 minutes: its thread, its channel, its DM. */
function buttonOf({ by, conversation, thread }: EmailedMessage): string {
  if (conversation.dm) return `Answer ${firstNameOf(by ?? conversation.name)}`
  return thread ? 'Open the thread' : 'Open the channel'
}

const SOON_FOOT =
  'You get this email when a message you set to “After 10 minutes” has been unread for 10 minutes.'
/**
 * What the last of a day's emails after 10 minutes adds (Simon, 2026-12-09: the vault's item
 * "cap the hub's emails after 10 minutes at 10 a day"), so that the silence after it is not read
 * as nothing written.
 */
const SOON_LAST = `You have now had ${SOON_A_DAY} of these since 8 in the morning, the most the hub sends in a day: what comes after it waits until 8 the next morning.`

/** The email after 10 minutes (M 17.1; the prototype's screens 28 and 29). */
export function SoonEmail({ content, now, zone, link, settings }: MessageEmailProps) {
  const [first] = content.messages
  const more = moreIn(content.conversations)
  return (
    <EmailLayout preview={first.line ? lineOf(first) : saidIn(first)}>
      {content.messages.map((message) => (
        <div key={message.id}>
          <Paragraph>
            <strong>{happened(message)}</strong>, {whenOf(message.at, now, zone)}
            {message.line ? '.' : ':'}
          </Paragraph>
          {!message.line && <Quote message={message} />}
          <ActionButton href={link(message.page)}>{buttonOf(message)}</ActionButton>
        </div>
      ))}
      {more > 0 && <Text style={line}>{moreLine(more)}</Text>}
      <Foot settings={settings}>{content.last ? `${SOON_FOOT} ${SOON_LAST}` : SOON_FOOT}</Foot>
    </EmailLayout>
  )
}

/** One conversation of the morning's email: its messages, and the button that opens it. */
function MorningPart({
  conversation,
  messages,
  heading,
  now,
  zone,
  link,
}: {
  conversation: EmailedConversation
  messages: EmailedMessage[]
  heading: boolean
  now: Date
  zone: string
  link: (page: string) => string
}) {
  return (
    <div>
      {heading && (
        <Text
          style={{ margin: '8px 0 12px', fontSize: '18px', lineHeight: '26px', fontWeight: 700 }}
        >
          {conversation.name}
        </Text>
      )}
      {messages.map((message) => {
        if (message.line) {
          return (
            <Text key={message.id} style={line}>
              {lineOf(message)}
            </Text>
          )
        }
        const where = threadOf(message)
        return (
          <div key={message.id}>
            <Paragraph>
              <strong>{message.by}</strong>, {whenOf(message.at, now, zone)}
              {where && `, ${where}`}
              {message.task && `, about ${message.task}`}:
            </Paragraph>
            <Quote message={message} />
          </div>
        )
      })}
      {conversation.more > 0 && <Text style={line}>{moreLine(conversation.more)}</Text>}
      <ActionButton href={link(conversation.page)}>
        {conversation.dm ? `Answer ${conversation.dm}` : 'Open the channel'}
      </ActionButton>
    </div>
  )
}

/** The morning's email (M 17.2; the prototype's screen 30): what is unread, conversation by conversation. */
export function MorningEmail({ content, now, zone, link, settings }: MessageEmailProps) {
  const { conversations, messages } = content
  const [first] = messages
  return (
    <EmailLayout preview={first.line ? lineOf(first) : `${first.by}: ${saidIn(first)}`}>
      {conversations.map((conversation) => (
        <MorningPart
          key={conversation.id}
          conversation={conversation}
          messages={messages.filter((message) => message.conversation.id === conversation.id)}
          heading={conversations.length > 1}
          now={now}
          zone={zone}
          link={link}
        />
      ))}
      <Foot settings={settings}>
        You get this every morning, about what you set to “Once a day” that you haven’t read.
      </Foot>
    </EmailLayout>
  )
}
