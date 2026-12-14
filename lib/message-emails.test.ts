import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addTask } from '@/data/manage'
import { leave } from '@/data/memberships'
import {
  claimEmails,
  deleteMessage,
  editMessage,
  noteDueSoon,
  noteOverdue,
  readEmail,
  sendDm,
  sendMessage,
  setEmailSetting,
  takeEmail,
  weeklyUse,
} from '@/data/messages'
import type { Person } from '@/data/people'
import { prisma } from '@/data/prisma'
import { takeTask } from '@/data/projects'
import { claimRole, giveRoleBack } from '@/data/roles'
import { createGroup, createMembership, createPerson, secondsAgo } from '@/test/factories'
import { dayAfter, lastMorning, momentIn } from './days'
import { EmailError, setEmailTransport, type OutgoingEmail } from './email'
import { forgetEmailLinkKey, readStops, stopLinks, type Stops } from './email-links'
import { runMessaging } from './message-emails'
import type { EmailLine } from './messages'
import { GET, POST } from '@/app/api/messages/unsubscribe/route'

// Messaging's emails and its loop (the vault's project ",implement messaging in the hub", Spec 11
// and 16 to 19, and 26), on a small world: a local group with its lead and two members, and a
// project of the group's that its creator manages. Time is the loop's `now`, which a test moves
// ahead of the messages it wrote. The transport is Resend as its documentation has it: one email
// per idempotency key, the same key with another body refused as already sent.
//
// `later` counts from the clock of the machine that runs the tests, and a morning can fall into
// a test's minutes: 8 in the East is 13:00 UTC in winter, in the West 16:00. The loop then sends
// the morning's email, rightly, to whoever has something of "Everything else" unread (Cora, Otto),
// as it did in CI at 12:46 UTC on 2026-11-30. So a test that is not about the morning looks at
// the emails of the person it is about alone (`to`), never at all that was delivered.

let lead: Person, member: Person, other: Person, creator: Person
let team: { id: string }, project: { id: string }

/** What the fake Resend delivered, and what it is to do with the next emails it is handed. */
let delivered: OutgoingEmail[]
let next: ('refuse' | 'lose-before' | 'lose-after')[]

const MINUTE = 60_000
const BASE = process.env.LOOP_TEST_BASE ? Date.parse(process.env.LOOP_TEST_BASE) : null
const later = (minutes: number) => new Date((BASE ?? Date.now()) + minutes * MINUTE)

/** The next 8 in the morning by a zone's clock. */
const nextMorning = (zone: string) => momentIn(dayAfter(lastMorning(later(0), zone)), 8, zone)

/** A state, with its zone, whose next morning is hours from the test's minutes: Hawaii or New York. */
function farFromMorning(): [state: string, zone: string] {
  return nextMorning('Pacific/Honolulu') > nextMorning('America/New_York')
    ? ['HI', 'Pacific/Honolulu']
    : ['NY', 'America/New_York']
}

/** A channel's message as the database has it, written `seconds` ago. */
async function wrote(person: Person, groupId: string, text: string, seconds = 0) {
  const conversation = await prisma.conversation.upsert({
    where: { groupId },
    create: { groupId },
    update: {},
  })
  return prisma.message.create({
    data: {
      conversationId: conversation.id,
      authorId: person.id,
      text,
      createdAt: secondsAgo(seconds),
    },
  })
}

/** The person's emails as the fake Resend delivered them. */
const to = (person: Person) => delivered.filter((email) => email.to === person.email)

/** An email's text on one line, as its words read. */
const words = (email: OutgoingEmail) => email.text.replace(/\s+/g, ' ')

beforeEach(async () => {
  vi.stubEnv('MESSAGE_EMAILS_FROM', 'no-reply@notify.example')
  forgetEmailLinkKey()
  delivered = []
  next = []
  const keys = new Map<string, string>()
  setEmailTransport({
    async send(email) {
      const key = email.idempotencyKey!
      const known = keys.get(key)
      if (known !== undefined) {
        if (known === email.html) return
        throw new EmailError('sent', 'invalid_idempotent_request')
      }
      const doing = next.shift()
      if (doing === 'refuse') throw new EmailError('refused', 'validation_error')
      if (doing === 'lose-before') throw new EmailError('unknown', 'no answer came')
      keys.set(key, email.html)
      delivered.push(email)
      if (doing === 'lose-after') throw new EmailError('unknown', 'no answer came')
    },
  })
  lead = await createPerson({ name: 'Laura Lead', state: 'NY' })
  member = await createPerson({ name: 'Mia Member', state: 'NY' })
  other = await createPerson({ name: 'Otto Other', state: 'CA' })
  creator = await createPerson({ name: 'Cora Creator' })
  team = await createGroup({
    kind: 'local_group',
    byApplication: false,
    name: 'Asheville',
    slug: 'asheville',
    leadId: lead.id,
  })
  project = await createGroup({
    kind: 'project',
    byApplication: false,
    listed: false,
    name: 'Movie night',
    slug: 'movie-night',
    teamId: team.id,
    creatorId: creator.id,
  })
  const since = secondsAgo(3600)
  for (const person of [lead, member, other, creator]) {
    await createMembership(person.id, team.id, 'member', null, since)
  }
  for (const person of [member, creator]) {
    await createMembership(person.id, project.id, 'member', null, since)
  }
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('the email within 10 minutes (Spec 17.1)', () => {
  it('leaves once a mention has stood unread for 10 minutes, with everything of its setting, and the next 15 minutes later at the earliest', async () => {
    await sendMessage(lead, team.id, '@Mia can you bring the banner?')
    await runMessaging(later(9))
    expect(delivered).toEqual([])
    await runMessaging(later(10))
    expect(to(member).map(({ subject }) => subject)).toEqual([
      'Laura L. mentioned you in Asheville',
    ])
    expect(to(lead)).toEqual([])
    const [email] = to(member)
    expect(email.from).toBe('People for a Pause <no-reply@notify.example>')
    expect(words(email)).toContain('@Mia can you bring the banner?')
    expect(words(email)).toContain(
      'You get this email when a message you set to “After 10 minutes” has been unread for 10 minutes.',
    )
    // A second mention: not within 15 minutes of the first email, then with it alone.
    await sendMessage(lead, team.id, '@Mia and the tape')
    await runMessaging(later(22))
    expect(to(member)).toHaveLength(1)
    await runMessaging(later(25))
    expect(to(member).map(({ subject }) => subject)).toEqual([
      'Laura L. mentioned you in Asheville',
      'Laura L. mentioned you in Asheville',
    ])
    expect(words(to(member)[1])).toContain('@Mia and the tape')
    expect(words(to(member)[1])).not.toContain('banner')
  })

  it('sends a person 10 in a day at most, from one 8 in the morning by their clock to the next: the last says so, and what waited goes at the next 8 (the vault’s item "cap the hub’s emails after 10 minutes at 10 a day")', async () => {
    const [state, zone] = farFromMorning()
    const reader = await createPerson({ name: 'Hana Reader', state })
    // One that left empty, or was given up, is none of the day's.
    await prisma.messageEmail.createMany({
      data: (['empty', 'given_up'] as const).flatMap((outcome) =>
        Array.from({ length: 5 }, () => ({
          userId: reader.id,
          kind: 'soon' as const,
          createdAt: later(0),
          doneAt: later(0),
          outcome,
        })),
      ),
    })
    const last =
      'You have now had 10 of these since 8 in the morning, the most the hub sends in a day: what comes after it waits until 8 the next morning.'
    for (let n = 1; n <= 10; n += 1) {
      await sendDm(other, reader.id, `Message ${n}.`)
      await runMessaging(later(15 * n))
      expect(to(reader)).toHaveLength(n)
      expect(words(to(reader)[n - 1]).includes(last)).toBe(n === 10)
    }
    // The eleventh waits, however long it stands unread that day,
    await sendDm(other, reader.id, 'Message 11.')
    await runMessaging(later(15 * 11))
    await runMessaging(new Date(nextMorning(zone).getTime() - MINUTE))
    expect(to(reader)).toHaveLength(10)
    // and goes at 8, in the first of the next day's.
    await runMessaging(nextMorning(zone))
    expect(to(reader)).toHaveLength(11)
    expect(words(to(reader)[10])).toContain('Message 11.')
    expect(words(to(reader)[10])).not.toContain(last)
  })

  it('holds a DM, a reply in a thread one wrote in and `@channel`, each with its button, and nothing one has read or wrote', async () => {
    await sendDm(other, member.id, 'Do you have a big piece of cardboard?')
    const first = await sendMessage(member, team.id, 'Who brings snacks?')
    expect(first).toBe('sent')
    const thread = await prisma.message.findFirstOrThrow({ where: { text: 'Who brings snacks?' } })
    await sendMessage(other, team.id, 'I will', undefined, { thread: thread.id })
    await sendMessage(lead, team.id, '@channel the room is booked')
    await runMessaging(later(10))
    const [email] = to(member)
    expect(email.subject).toBe('3 new messages in the volunteer hub')
    // Each as Mia reads them (rule 6): Otto, a member, and Laura, the lead (since 2026-12-14), by
    // first name and initial, nowhere whole.
    expect(words(email)).toContain('Otto O. wrote to you')
    expect(words(email)).toContain('Otto O. replied in Asheville, in a thread')
    expect(words(email)).toContain('Laura L. wrote to everyone in Asheville')
    expect(email.html + email.subject).not.toMatch(/\b(Other|Lead)\b/)
    expect(words(email)).not.toContain('Who brings snacks?')
    // Each button goes through one sign-in link, on to its page.
    const links = [...email.html.matchAll(/href="([^"]*sign-in\/link[^"]*)"/g)].map(([, href]) =>
      href.replaceAll('&amp;', '&'),
    )
    expect(links).toHaveLength(3)
    const tokens = new Set(links.map((link) => new URL(link).searchParams.get('token')))
    expect(tokens.size).toBe(1)
    expect(links.map((link) => new URL(link).searchParams.get('next'))).toEqual([
      `/messages/dm/${other.id}`,
      `/messages/${team.id}?thread=${thread.id}`,
      `/messages/${team.id}`,
    ])
    expect(await prisma.signInLink.count({ where: { userId: member.id } })).toBe(1)
    const link = await prisma.signInLink.findFirstOrThrow({ where: { userId: member.id } })
    expect(link.expiresAt.getTime() - Date.now()).toBeGreaterThan(6.9 * 86_400_000)
    expect(link.expiresAt.getTime() - Date.now()).toBeLessThan(7.1 * 86_400_000)
    // `@channel` reaches everyone in it; what they wrote themselves, nobody.
    expect(to(other).map(({ subject }) => subject)).toEqual([
      'Laura L. wrote to everyone in Asheville',
    ])
    expect(to(lead)).toEqual([])
  })

  it('goes by the setting: never sends none, and a changed one counts for what is written after it (Spec 16)', async () => {
    expect(await setEmailSetting(member, { channel: team.id }, 'mentions', 'never')).toBe(true)
    await sendMessage(lead, team.id, '@Mia one')
    await runMessaging(later(10))
    expect(to(member)).toEqual([])
    // Changed back: the mention before the change stays unemailed, the one after goes.
    expect(await setEmailSetting(member, { channel: team.id }, 'mentions', 'soon')).toBe(true)
    await new Promise((done) => setTimeout(done, 5))
    await sendMessage(lead, team.id, '@Mia two')
    await runMessaging(later(11))
    expect(to(member)).toHaveLength(1)
    expect(words(to(member)[0])).toContain('@Mia two')
    expect(words(to(member)[0])).not.toContain('@Mia one')
    // A DM has one line, and no "Everything else".
    expect(await setEmailSetting(member, { dm: other.id }, 'rest', 'never')).toBe(false)
    expect(await setEmailSetting(member, { dm: other.id }, 'mentions', 'never')).toBe(true)
  })
})

describe('the morning’s email (Spec 17.2)', () => {
  it('leaves at 8 in the morning in each person’s time zone, with what is unread and not yet emailed, and none where there is nothing', async () => {
    await wrote(lead, team.id, 'The paper has a piece on the data center', 60)
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(
      later(60 * 24),
    )
    const east = momentIn(day, 8, 'America/New_York')
    const west = momentIn(day, 8, 'America/Los_Angeles')
    // Seen first before 8 in the East: this morning is not theirs to have had.
    await runMessaging(new Date(east.getTime() - MINUTE))
    expect(delivered).toEqual([])
    await runMessaging(east)
    // Cora has no ZIP code: Eastern.
    expect(delivered.map(({ to: address, subject }) => [address, subject]).sort()).toEqual(
      [
        [member.email, 'Unread in Asheville'],
        [creator.email, 'Unread in Asheville'],
      ].sort(),
    )
    expect(words(delivered[0])).toContain('You get this every morning')
    // Once a morning; the West's comes at its 8, and Laura, who wrote it, has nothing.
    await runMessaging(new Date(east.getTime() + MINUTE))
    expect(delivered).toHaveLength(2)
    await runMessaging(west)
    expect(delivered.map(({ to: address }) => address).at(-1)).toBe(other.email)
    expect(to(lead)).toEqual([])
    // The next morning holds nothing that went already.
    await runMessaging(momentIn(dayAfter(day), 8, 'America/New_York'))
    expect(delivered).toHaveLength(3)
  })
})

describe('what an email holds as it leaves (Spec 17.3)', () => {
  it('holds nothing its reader may no longer read, nothing deleted, and what was edited as it stands', async () => {
    await sendMessage(lead, team.id, '@Mia first')
    await sendMessage(lead, team.id, '@Mia second')
    await sendMessage(lead, team.id, '@Mia third')
    const [first, second] = await prisma.message.findMany({ orderBy: { createdAt: 'asc' } })
    expect(await claimEmails(later(10))).toBe(1)
    const email = await prisma.messageEmail.findFirstOrThrow({ where: { userId: member.id } })
    await editMessage(lead, first.id, '@Mia first, edited')
    await deleteMessage(lead, second.id)
    expect((await readEmail(member, email.id))?.messages.map(({ text }) => text)).toEqual([
      '@Mia first, edited',
      '@Mia third',
    ])
    // Out of the group: nothing of it, and no email.
    await leave(member, 'asheville', 'member')
    expect(await readEmail(member, email.id)).toBeNull()
    await runMessaging(later(10))
    expect(to(member)).toEqual([])
    expect((await prisma.messageEmail.findUniqueOrThrow({ where: { id: email.id } })).outcome).toBe(
      'empty',
    )
  })

  it('emails whoever left a group nothing of a thread they wrote in there (M 4.4)', async () => {
    await sendMessage(member, team.id, 'A question')
    const { id: thread } = await prisma.message.findFirstOrThrow()
    await sendMessage(other, team.id, 'An answer', undefined, { thread })
    await leave(member, 'asheville', 'member')
    await sendMessage(lead, team.id, 'A second answer', undefined, { thread })
    await runMessaging(later(10))
    await runMessaging(later(60 * 26))
    // A reply reaches whoever wrote in its thread, but nobody who no longer opens its channel.
    expect(to(member)).toEqual([])
    expect(to(other).map(({ subject }) => subject)).toContain(
      'Laura L. replied in Asheville, in a thread',
    )
  })

  it('quotes of the morning’s the first 50 messages conversation by conversation, each to its first 2,000 characters, and says how many more each has (Simon, 2026-11-30)', async () => {
    // The group's channel: a message of 40,000 characters and 51 more; the project's: three.
    const long = `${'Word '.repeat(7_999)}last.`
    await wrote(lead, team.id, long, 900)
    for (let index = 1; index < 52; index++) {
      await wrote(lead, team.id, `Team ${index}.`, 900 - index)
    }
    for (let index = 1; index <= 3; index++) {
      await wrote(creator, project.id, `Project ${index}.`, 800 - index)
    }
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(
      later(60 * 24),
    )
    const east = momentIn(day, 8, 'America/New_York')
    await runMessaging(new Date(east.getTime() - MINUTE))
    await claimEmails(east)
    const claimed = await prisma.messageEmail.findFirstOrThrow({
      where: { userId: member.id, kind: 'daily' },
    })
    const content = (await readEmail(member, claimed.id))!
    expect(content.messages).toHaveLength(50)
    expect(content.messages[0].text).toBe(`${long.slice(0, 2_000).trimEnd()}…`)
    expect(content.conversations.map(({ name, more }) => [name, more])).toEqual([
      ['Asheville', 2],
      ['Movie night', 3],
    ])
    await runMessaging(east)
    const [email] = to(member)
    expect(email.subject).toBe('Unread in the hub')
    const text = words(email)
    expect(text).toContain(`${'Word '.repeat(399)}Word…`)
    expect(text).not.toContain('Word '.repeat(401))
    expect(text).not.toContain('Team 50.')
    expect(text).toContain('Team 49. 2 more messages.')
    expect(text).toContain('Movie night 3 more messages.')
    expect(text).not.toContain('Project 1.')
    // Each conversation's button and the one click hold all of it, what it did not quote too.
    expect(email.html.match(/Open the channel/g)).toHaveLength(2)
  })

  it('quotes of the email within 10 minutes the first 50 messages, and says how many more it holds', async () => {
    const [firstId, secondId] = [member.id, other.id].sort()
    const dm = await prisma.conversation.create({ data: { firstId, secondId } })
    await prisma.message.createMany({
      data: Array.from({ length: 55 }, (_, index) => ({
        conversationId: dm.id,
        authorId: other.id,
        text: `Note ${index + 1}.`,
        createdAt: secondsAgo(1200 - index),
      })),
    })
    await runMessaging(later(10))
    const email = to(member).find(({ subject }) => subject.includes('new messages'))!
    expect(email.subject).toBe('55 new messages in the volunteer hub')
    const text = words(email)
    expect(text).toContain('Note 50.')
    expect(text).not.toContain('Note 51.')
    expect(text.match(/Answer Otto/g)).toHaveLength(50)
    expect(text).toMatch(/Answer Otto \S+ 5 more messages\. You get this email/)
  })

  it('says a name, of a person, a channel, a task, to its first 100 characters, in its subject and its words (the item of a limit by the day)', async () => {
    // Names of a thousand characters, which no form and no function of `data/` writes since
    // 2026-12-01 (`NAME_MAX` of lib/text.ts) but a database may hold, and a task's title, which
    // has no limit.
    const long = (name: string) => `${name}${'x'.repeat(1_000)}`
    const cut = (name: string) => `${long(name).slice(0, 100)}…`
    // An admin, whose name everyone reads whole.
    await prisma.user.update({
      where: { id: lead.id },
      data: { name: long('Laura Lead '), isAdmin: true },
    })
    await prisma.user.update({ where: { id: other.id }, data: { name: long('Otto') } })
    await prisma.group.update({ where: { id: team.id }, data: { name: long('Asheville ') } })
    const task = await prisma.task.create({
      data: { groupId: project.id, title: long('Print the flyers '), position: 1 },
    })
    await sendMessage(lead, team.id, '@Mia can you bring the banner?')
    await sendDm(other, member.id, 'Do you have tape?')
    expect(await sendMessage(member, project.id, 'Who prints?', undefined, { task: task.id })).toBe(
      'sent',
    )
    const first = await prisma.message.findFirstOrThrow({ where: { text: 'Who prints?' } })
    await sendMessage(creator, project.id, 'I do', undefined, { thread: first.id })
    await runMessaging(later(10))
    const [email] = to(member)
    expect(email.subject).toBe('3 new messages in the volunteer hub')
    const text = words(email)
    expect(text).toContain(`${cut('Laura Lead ')} mentioned you in ${cut('Asheville ')}`)
    expect(text).toContain(`Answer ${cut('Otto')}`)
    expect(text).toContain(`in the discussion of ${cut('Print the flyers ')}`)
    expect(text).not.toContain('x'.repeat(100))
    // Alone, its subject says them.
    await sendMessage(lead, team.id, '@Mia and the tape')
    await runMessaging(later(30))
    expect(to(member).map(({ subject }) => subject)).toContain(
      `${cut('Laura Lead ')} mentioned you in ${cut('Asheville ')}`,
    )
  })
})

describe('each email once (Spec 17.4)', () => {
  it('sends an email whose process stopped between claiming and sending, once, when its hold is over', async () => {
    await sendMessage(lead, team.id, '@Mia one')
    expect(await claimEmails(later(10))).toBe(1)
    const email = await prisma.messageEmail.findFirstOrThrow({ where: { userId: member.id } })
    // A process takes it and stops before it sends.
    expect(await takeEmail(email.id, later(10))).toEqual({
      userId: member.id,
      key: `messages/${email.id}/1`,
    })
    await runMessaging(later(11))
    expect(to(member)).toEqual([])
    await runMessaging(later(13))
    expect(to(member).map(({ idempotencyKey }) => idempotencyKey)).toEqual([
      `messages/${email.id}/1`,
    ])
  })

  it('sends one that went while its answer was lost once: its next try goes under the same key', async () => {
    await sendMessage(lead, team.id, '@Mia one')
    next = ['lose-after']
    await runMessaging(later(10))
    expect(to(member)).toHaveLength(1)
    await runMessaging(later(13))
    expect(to(member)).toHaveLength(1)
    expect(
      (await prisma.messageEmail.findFirstOrThrow({ where: { userId: member.id } })).outcome,
    ).toBe('sent')
  })

  it('tries one that was refused again, under a new key, later; and one whose answer was lost before it went under the same', async () => {
    await sendMessage(lead, team.id, '@Mia one')
    next = ['refuse', 'lose-before']
    await runMessaging(later(10))
    expect(to(member)).toEqual([])
    await runMessaging(later(10.5))
    expect(to(member)).toEqual([])
    await runMessaging(later(11))
    expect(to(member)).toEqual([])
    await runMessaging(later(14))
    const email = await prisma.messageEmail.findFirstOrThrow({ where: { userId: member.id } })
    expect(to(member).map(({ idempotencyKey }) => idempotencyKey)).toEqual([
      `messages/${email.id}/2`,
    ])
  })

  it('claims and sends one email of two processes at the same moment', async () => {
    await sendMessage(lead, team.id, '@Mia one')
    await sendDm(other, member.id, 'Hello')
    await Promise.all([runMessaging(later(10)), runMessaging(later(10))])
    expect(to(member)).toHaveLength(1)
    expect(await prisma.messageEmail.count({ where: { userId: member.id } })).toBe(1)
    expect(await prisma.emailed.count({ where: { userId: member.id } })).toBe(2)
  })

  it('goes on where a claim fails: everybody else is claimed for, what was claimed is sent, and the claim is made again', async () => {
    // What the database refuses, as a claim that takes too long is ended (`LOOP_TIME`).
    const refusing = async (table: string, when: string) => {
      await prisma.$executeRawUnsafe(`
        CREATE FUNCTION refuse_claim() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF ${when} THEN RAISE EXCEPTION 'refused for the test'; END IF;
          RETURN NEW;
        END $$`)
      await prisma.$executeRawUnsafe(
        `CREATE TRIGGER refuse_claim BEFORE INSERT ON ${table} FOR EACH ROW EXECUTE FUNCTION refuse_claim()`,
      )
    }
    const accepting = () => prisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS refuse_claim CASCADE')
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    await sendMessage(lead, team.id, '@Mia and @Otto, the banner')
    try {
      // One person's claim fails: it changes nothing, and the others' are made and sent.
      await refusing('message_emails', `NEW.user_id = '${member.id}'`)
      expect(await runMessaging(later(10))).toMatchObject({ claimed: 1, sent: 1 })
      expect(to(other)).toHaveLength(1)
      expect(to(member)).toEqual([])
      expect(await prisma.emailed.count({ where: { userId: member.id } })).toBe(0)
      expect(logged.mock.calls.map(([said]) => said)).toEqual(['[messages] a claim failed'])
      await accepting()
      // The next run makes it again.
      await claimEmails(later(11))
      expect(await prisma.messageEmail.count({ where: { userId: member.id } })).toBe(1)
      // No claim can be made at all: what was claimed is sent all the same.
      await refusing('email_states', 'true')
      expect(await runMessaging(later(12))).toMatchObject({ claimed: 0 })
      expect(to(member)).toHaveLength(1)
    } finally {
      await accepting()
      logged.mockRestore()
    }
  })

  it('claims none where the hub has no key to send with, or no address to send from', async () => {
    await sendMessage(lead, team.id, '@Mia one')
    setEmailTransport(undefined)
    await runMessaging(later(10))
    vi.stubEnv('MESSAGE_EMAILS_FROM', '')
    setEmailTransport({ send: async () => {} })
    await runMessaging(later(10))
    expect(await prisma.messageEmail.count()).toBe(0)
    expect(await prisma.emailed.count()).toBe(0)
  })

  it('emails nobody who has no messaging by the switch (Spec 34)', async () => {
    vi.stubEnv('MESSAGING', 'some')
    await prisma.user.update({ where: { id: lead.id }, data: { isAdmin: true } })
    await wrote(member, team.id, '@Laura for the admin', 0)
    await wrote(lead, team.id, 'For the members', 0)
    await runMessaging(later(60 * 24))
    expect(delivered.map(({ to: address }) => address)).toEqual([])
    expect(await prisma.messageEmail.count({ where: { userId: { not: lead.id } } })).toBe(0)
  })
})

describe('the links of an email (Spec 18, 19)', () => {
  it('stops the lines that put each conversation into it with the one click, signed by the database’s key, which outlives a new BETTER_AUTH_SECRET', async () => {
    await sendMessage(lead, team.id, '@Mia one')
    await sendDm(other, member.id, 'Hello')
    await runMessaging(later(10))
    const [email] = to(member)
    const header = email.headers!['List-Unsubscribe']
    expect(email.headers!['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    const unsubscribe = new URL(header.slice(1, -1))
    expect(unsubscribe.pathname).toBe('/api/messages/unsubscribe')
    vi.stubEnv('BETTER_AUTH_SECRET', 'a-new-secret')
    const query = Object.fromEntries(unsubscribe.searchParams)
    const stops = await readStops(query)
    const channel = await prisma.conversation.findUniqueOrThrow({ where: { groupId: team.id } })
    const dm = await prisma.conversation.findFirstOrThrow({ where: { groupId: null } })
    expect(stops).toEqual({
      person: member.id,
      lines: [
        [channel.id, ['mentions']],
        [dm.id, ['mentions']],
      ],
    })
    // Anything else of it, and it is nothing.
    expect(await readStops({ ...query, for: lead.id })).toBeNull()
    expect(await readStops({ ...query, c: `${channel.id}.mr` })).toBeNull()
    // The page of its settings is named at the foot.
    expect(email.html).toContain(
      `/emails?${unsubscribe.searchParams.toString().replaceAll('&', '&amp;')}`,
    )
    // The one click, as a mail program posts it: the lines that put each conversation into the email go to never, and
    // nothing else; opened as a page, it leads to the settings and changes nothing.
    const opened = await GET(new Request(unsubscribe))
    expect(opened.status).toBe(303)
    expect(opened.headers.get('location')).toBe(`https://hub.test/emails${unsubscribe.search}`)
    expect(await prisma.emailSetting.count()).toBe(0)
    const tampered = new URL(unsubscribe)
    tampered.searchParams.set('c', `${channel.id}.mr`)
    expect((await POST(new Request(tampered, { method: 'POST' }))).status).toBe(400)
    const clicked = await POST(
      new Request(unsubscribe, { method: 'POST', body: 'List-Unsubscribe=One-Click' }),
    )
    expect(clicked.status).toBe(200)
    const set = await prisma.emailSetting.findMany({
      select: { userId: true, conversationId: true, line: true, frequency: true },
    })
    expect(set).toHaveLength(2)
    expect(set).toEqual(
      expect.arrayContaining([
        { userId: member.id, conversationId: channel.id, line: 'mentions', frequency: 'never' },
        { userId: member.id, conversationId: dm.id, line: 'mentions', frequency: 'never' },
      ]),
    )
  })
})

describe('the links of an email that holds much, or leaves while the database is away', () => {
  it('names the first conversations of its email, as many as a link may: 50 on the page of its settings, 18 by the one click', async () => {
    const lines = Array.from({ length: 60 }, (): [string, EmailLine[]] => [
      crypto.randomUUID(),
      ['mentions', 'rest'],
    ])
    const { settings, unsubscribe } = await stopLinks({ person: member.id, lines })
    const named = async (link: string) =>
      (await readStops(Object.fromEntries(new URL(link).searchParams)))?.lines
    expect(await named(settings)).toEqual(lines.slice(0, 50))
    expect(await named(unsubscribe)).toEqual(lines.slice(0, 18))
    // The one click's address stands in a header, whose line a mail server takes up to 998
    // characters long, at the hub's own address too (30 characters, where the tests' has 16).
    expect(`List-Unsubscribe: <${unsubscribe}>`.length + 14).toBeLessThan(950)
  })

  it('asks again for the key of its links where it could not be read', async () => {
    const away = vi.spyOn(prisma.emailLinkKey, 'findUnique')
    away.mockRejectedValueOnce(new Error('the database is away'))
    const stops = { person: member.id, lines: [[crypto.randomUUID(), ['rest']]] } satisfies Stops
    await expect(stopLinks(stops)).rejects.toThrow('the database is away')
    const { settings } = await stopLinks(stops)
    away.mockRestore()
    expect(await readStops(Object.fromEntries(new URL(settings).searchParams))).toEqual(stops)
  })
})

describe('the hub’s line of a task past its day (Spec 11)', () => {
  it('is written once per task and due day, at 8 in the morning after it by the clock of whoever has it, begins its thread, and emails them', async () => {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(
      new Date(),
    )
    const task = await prisma.task.create({
      data: {
        groupId: project.id,
        title: 'Book a room',
        due: new Date(day),
        people: { create: { userId: member.id } },
        position: 1,
      },
    })
    const eight = momentIn(dayAfter(day), 8, 'America/New_York')
    expect(await noteOverdue(new Date(eight.getTime() - MINUTE))).toBe(0)
    expect(await noteOverdue(eight)).toBe(1)
    expect(await noteOverdue(new Date(eight.getTime() + MINUTE))).toBe(0)
    const [line] = await prisma.message.findMany({ where: { line: 'overdue' } })
    expect(line).toMatchObject({
      taskId: task.id,
      personId: null,
      threadId: null,
      text: 'Book a room',
    })
    // It mentions whoever has it (since 2026-12-04, before which it named them in `person_id`).
    expect(await prisma.mention.findMany({ where: { messageId: line.id } })).toEqual([
      { messageId: line.id, userId: member.id },
    ])
    // Within 10 minutes for whoever has it: "Mentions and replies".
    await runMessaging(new Date(eight.getTime() + 10 * MINUTE))
    expect(to(member).map(({ subject }) => subject)).toEqual([
      `Book a room was due ${new Date(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })} and is still open in Movie night`,
    ])
    // A day later, too late for it; a task done gets none.
    await prisma.task.update({ where: { id: task.id }, data: { due: new Date(dayAfter(day)) } })
    expect(await noteOverdue(new Date(eight.getTime() + 86_400_000 + MINUTE))).toBe(1)
    const replies = await prisma.message.findMany({ where: { line: 'overdue', threadId: line.id } })
    expect(replies).toHaveLength(1)
  })

  it('mentions and emails each of the people of a task that several have (since 2026-12-04)', async () => {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(
      new Date(),
    )
    await prisma.task.create({
      data: {
        groupId: project.id,
        title: 'Put up posters',
        due: new Date(day),
        several: true,
        people: { create: [{ userId: member.id }, { userId: creator.id }] },
        position: 1,
      },
    })
    // By the clock of the first who got it, Mia's (New York).
    const eight = momentIn(dayAfter(day), 8, 'America/New_York')
    expect(await noteOverdue(eight)).toBe(1)
    const line = await prisma.message.findFirstOrThrow({ where: { line: 'overdue' } })
    const mentioned = await prisma.mention.findMany({ where: { messageId: line.id } })
    expect(mentioned.map(({ userId }) => userId).sort()).toEqual([member.id, creator.id].sort())
    await runMessaging(new Date(eight.getTime() + 10 * MINUTE))
    // Each within 10 minutes, as a mention: the line, with them all, is the email's preview.
    for (const person of [member, creator]) {
      expect(to(person)).toHaveLength(1)
      expect(to(person)[0].html).toContain('and Mia Member have it.')
    }
  })
})

describe('what reaches a group’s lead (the vault’s item "map the hub’s triggers and notifications as a flowchart", Decided changes, 4)', () => {
  it('emails whom a project’s applications go to every line of its channel in the morning, as it reads to them', async () => {
    // Movie night has no lead: Cora, its creator, is told its applications, and its lines.
    const room = { title: 'Book a room', body: '', people: [member.id] }
    expect(await addTask(lead, project.id, room)).toBe(true)
    expect(await addTask(lead, project.id, { title: 'Bring snacks', body: '' })).toBe(true)
    const snacks = await prisma.task.findFirstOrThrow({ where: { title: 'Bring snacks' } })
    expect(await takeTask(member, snacks.id)).not.toBeNull()
    expect(await leave(member, 'movie-night', 'member')).not.toBeNull()
    // "Everything else": nothing within 10 minutes, all of it in the morning's.
    await runMessaging(later(1))
    await runMessaging(later(60 * 26))
    expect(to(creator).map(({ subject }) => subject)).toEqual(['Unread in Movie night'])
    expect(words(to(creator)[0])).toContain(
      'Laura L. gave Book a room to Mia M. Mia M. claimed Bring snacks. Mia M. left.',
    )
  })
})

describe('what reaches a team’s lead of its roles (rule 73; since 2026-12-14)', () => {
  it('emails them in the morning that a member claimed one, and gave one back', async () => {
    const role = { groupId: team.id, name: 'Press officer' }
    const { id } = await prisma.role.create({ data: role })
    expect(await claimRole(member, id)).not.toBeNull()
    await runMessaging(later(60))
    expect(to(lead)).toEqual([])
    await runMessaging(later(60 * 26))
    expect(to(lead)).toHaveLength(1)
    expect(words(to(lead)[0])).toContain('Mia Member claimed the role Press officer.')
    // Its other members hear of it in the channel alone.
    expect(to(other)).toEqual([])
    expect(await giveRoleBack(member, id)).not.toBeNull()
    await runMessaging(later(60 * 50))
    expect(words(to(lead)[1])).toContain('Mia Member gave the role Press officer back.')
  })
})

describe('what reaches a task’s people (the vault’s item "map the hub’s triggers and notifications as a flowchart", Decided changes, 1)', () => {
  it('emails whom a task is given to, and what is written in its discussion, within 10 minutes, as a reply', async () => {
    const [state] = farFromMorning()
    await prisma.user.update({ where: { id: other.id }, data: { state } })
    await createMembership(other.id, project.id, 'member', null, secondsAgo(3600))
    const task = { title: 'Book a room', body: '', people: [member.id] }
    expect(await addTask(creator, project.id, task)).toBe(true)
    const { id } = await prisma.task.findFirstOrThrow({ where: { title: 'Book a room' } })
    await runMessaging(later(11))
    expect(to(member).map(({ subject }) => subject)).toEqual([
      'Cora C. gave you Book a room in Movie night',
    ])
    expect(await sendMessage(creator, project.id, 'Which room?', undefined, { task: id })).toBe(
      'sent',
    )
    await runMessaging(later(30))
    expect(to(member).map(({ subject }) => subject)).toEqual([
      'Cora C. gave you Book a room in Movie night',
      'Cora C. wrote in Movie night',
    ])
    // Whoever does not have it gets it in the morning's email, as before.
    expect(to(other)).toEqual([])
  })

  it('writes the line that a task is due the next day once, from 8 in the morning by the clock of whoever has it until the day begins, and emails them', async () => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(
      new Date(),
    )
    const day = dayAfter(today)
    await prisma.task.create({
      data: {
        groupId: project.id,
        title: 'Book a room',
        due: new Date(dayAfter(day)),
        people: { create: { userId: member.id } },
        position: 1,
      },
    })
    // None of a task nobody has.
    await prisma.task.create({
      data: {
        groupId: project.id,
        title: 'Bring snacks',
        due: new Date(dayAfter(day)),
        position: 2,
      },
    })
    const eight = momentIn(day, 8, 'America/New_York')
    expect(await noteDueSoon(new Date(eight.getTime() - MINUTE))).toBe(0)
    expect(await noteDueSoon(momentIn(dayAfter(day), 0, 'America/New_York'))).toBe(0)
    expect(await noteDueSoon(eight)).toBe(1)
    expect(await noteDueSoon(new Date(eight.getTime() + MINUTE))).toBe(0)
    const line = await prisma.message.findFirstOrThrow({ where: { line: 'due_soon' } })
    expect(line).toMatchObject({ threadId: null, text: 'Book a room', personId: null })
    expect(await prisma.mention.findMany({ where: { messageId: line.id } })).toEqual([
      { messageId: line.id, userId: member.id },
    ])
    await runMessaging(new Date(eight.getTime() + 10 * MINUTE))
    expect(to(member).map(({ subject }) => subject)).toEqual([
      'Book a room is due tomorrow in Movie night',
    ])
    expect(to(creator)).toEqual([])
  })
})

describe('what deleting an account keeps of the line of a task past its day (M 2.5, 6)', () => {
  it('keeps the line that begins a thread somebody answered, without the name, and its replies', async () => {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(
      new Date(),
    )
    await prisma.task.create({
      data: {
        groupId: project.id,
        title: 'Book a room',
        due: new Date(day),
        people: { create: { userId: member.id } },
        position: 1,
      },
    })
    await noteOverdue(momentIn(dayAfter(day), 8, 'America/New_York'))
    const line = await prisma.message.findFirstOrThrow({ where: { line: 'overdue' } })
    expect(
      await sendMessage(creator, project.id, 'I can book it', undefined, { thread: line.id }),
    ).toBe('sent')
    await prisma.user.delete({ where: { id: member.id } })
    expect(await prisma.message.findUnique({ where: { id: line.id } })).toMatchObject({
      personId: null,
    })
    expect(await prisma.mention.count({ where: { messageId: line.id } })).toBe(0)
    expect(await prisma.message.count({ where: { threadId: line.id } })).toBe(1)
  })
})

describe('the count of messaging’s use (Spec 32.5)', () => {
  it('says per week how many people wrote, how many messages, how many emails went out and the most to one person, of what stands', async () => {
    /** The Monday of a moment's week, by the hub's day (Pacific). */
    const mondayOf = (at: Date) => {
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(at)
      return dayAfter(day, -((new Date(day).getUTCDay() + 6) % 7))
    }
    await wrote(lead, team.id, 'Eight days ago', 8 * 86_400)
    await sendMessage(lead, team.id, '@Mia one')
    await sendDm(other, member.id, 'Hello')
    await sendMessage(other, team.id, 'Gone again')
    const gone = await prisma.message.findFirstOrThrow({ where: { text: 'Gone again' } })
    expect(await deleteMessage(other, gone.id)).toBe(true)
    await sendDm(member, other.id, 'Back to you')
    await runMessaging(later(10))
    // A second email to the member, 20 minutes after the first.
    await sendDm(other, member.id, 'Again')
    await runMessaging(later(30))
    expect(to(member)).toHaveLength(2)
    expect(to(other)).toHaveLength(1)
    const weeks = await weeklyUse()
    expect(weeks[0]).toEqual({
      week: mondayOf(secondsAgo(8 * 86_400)),
      writers: 1,
      messages: 1,
      emails: 0,
      most: 0,
    })
    const now = weeks.find(({ week }) => week === mondayOf(new Date()))
    expect(now).toMatchObject({ writers: 3, messages: 4 })
    // The emails by the week they went in, which the loop's minutes may have moved on, and the
    // most that one person got in a week.
    const sent = await prisma.messageEmail.findMany({ where: { outcome: 'sent' } })
    expect(weeks.reduce((sum, { emails }) => sum + emails, 0)).toBe(sent.length)
    const perWeek = new Map<string, number>()
    for (const { doneAt, userId } of sent) {
      const key = `${mondayOf(doneAt!)} ${userId}`
      perWeek.set(key, (perWeek.get(key) ?? 0) + 1)
    }
    expect(Math.max(...weeks.map(({ most }) => most))).toBe(Math.max(...perWeek.values()))
  })
})
