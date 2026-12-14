import { readFileSync, readdirSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGroup, createMembership, createPerson, secondsAgo } from '@/test/factories'
import { historyNaming } from '@/test/history'
import { changedSince, listen, personTopic, resetLive } from '@/lib/live'
import { added } from '@/lib/manage'
import { LONGEST, partsOf } from '@/lib/messages'
import { deleteOwnAccount, deletePersonRow, ownAccount } from './deletion'
import { enterByLink } from './direct-links'
import { listFeedback } from './feedback'
import { takeOut } from './hub'
import {
  addGroup,
  addTask,
  moveTask,
  removeGroup,
  removeTask,
  setLead,
  updateSettings,
  updateTask,
} from './manage'
import {
  addMember,
  admitAdmin,
  applyTo,
  decide,
  joinOpen,
  leave,
  makeTeamMember,
  removeMember,
} from './memberships'
import * as messaging from './messages'
import {
  claimEmails,
  countUnread,
  deleteMessage,
  dueEmails,
  editMessage,
  feedbackAnswers,
  FROM_AT_MOST,
  getChannel,
  getDiscussion,
  getDm,
  getEmailSettings,
  getThread,
  groupMessaging,
  LIMITS,
  listConversations,
  listEmailSettings,
  listTaskTalks,
  listWatched,
  markRead,
  messagesReadBy,
  NEWEST,
  noteDone,
  noteDueSoon,
  noteLeft,
  noteRole,
  noteOverdue,
  noteTask,
  noteSwitch,
  react,
  readEmail,
  sendDm,
  sendMessage,
  setEmailSetting,
  takeEmail,
  takeOutMessage,
  weeklyUse,
  type ConversationList,
} from './messages'
import type { Person } from './people'
import { prisma } from './prisma'
import { byName, getProfile, listPeople } from './profiles'
import {
  createProject,
  endProject,
  getProject,
  giveTaskBack,
  reopenProject,
  setTaskDone,
  takeTask,
} from './projects'
import { hasMessaging } from './rules'
import { createCommunity, getTeam } from './teams'

// One test per rule of messaging (data/rules.ts, 55 to 62; the vault's project ",implement
// messaging in the hub", Spec 2.5, 3 to 7, 9, 10, 12 to 14 and 34, with what Spec 6 and 27 ask of its
// tables), on a small world: a local group with its lead and a member; a project of that
// group, which its creator and a manager manage; a project that anybody joins (Calls); an admin, who is
// in none of them; and a stranger, who is in the hub and in nothing. Everyone of them is a
// member of what they are in since an hour ago.

let admin: Person, lead: Person, member: Person, creator: Person, manager: Person, stranger: Person
let team: { id: string; slug: string }, project: { id: string; slug: string }
let calls: { id: string; slug: string }

const fresh = (person: Person) => prisma.user.findUniqueOrThrow({ where: { id: person.id } })
const rowsOf = (list: ConversationList | null) => list?.rows ?? []
/** The channels of the person's list, by name: which they are, whatever their order there. */
const channelsOf = async (person: Person) => {
  const list = await listConversations(person)
  return list && list.rows.filter(({ kind }) => kind !== 'dm').sort(byName)
}
/** The DMs of the person's list, in its order. */
const dmsOf = async (person: Person) =>
  rowsOf(await listConversations(person)).filter(({ kind }) => kind === 'dm')
const names = (rows: { name: string }[] | null) => rows?.map(({ name }) => name) ?? null
const texts = async (person: Person, id: string) =>
  (await getChannel(person, id))?.messages.map(({ text }) => text) ?? null
const dmTexts = async (person: Person, other: Person) =>
  (await getDm(person, other.id))?.messages.map(({ text }) => text) ?? null
/** How many rows of history hold these words, anywhere in them. */
async function historySaying(words: string): Promise<number> {
  const like = `%${words}%`
  const [{ count }] = await prisma.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int AS count FROM history WHERE before::text LIKE ${like} OR after::text LIKE ${like}`
  return count
}
/** The tables, but history, that hold one of these words in a row, as "<table>: <word>". */
async function tablesHolding(...words: string[]): Promise<string[]> {
  const tables = await prisma.$queryRaw<{ name: string }[]>`
    SELECT c.relname AS name FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
      AND c.relname NOT IN ('history', '_prisma_migrations')
    ORDER BY 1`
  const holding: string[] = []
  for (const { name } of tables) {
    for (const word of words) {
      const [{ count }] = await prisma.$queryRawUnsafe<{ count: number }[]>(
        `SELECT count(*)::int AS count FROM "${name}" t WHERE t::text LIKE $1`,
        `%${word}%`,
      )
      if (count > 0) holding.push(`${name}: ${word}`)
    }
  }
  return holding
}
/** How much of each conversation of the person's list is unread, by its name. */
const unread = async (person: Person) =>
  Object.fromEntries(rowsOf(await listConversations(person)).map((row) => [row.name, row.unread]))

/** A message as the database has it, written `seconds` ago: the order of a channel is by then. */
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

/** A DM's message as the database has it, written `seconds` ago. */
async function wroteTo(person: Person, other: Person, text: string, seconds = 0) {
  const [firstId, secondId] = [person.id, other.id].sort()
  const conversation = await prisma.conversation.upsert({
    where: { firstId_secondId: { firstId, secondId } },
    create: { firstId, secondId },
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

beforeEach(async () => {
  resetLive()
  admin = await createPerson({ name: 'Admin', isAdmin: true })
  lead = await createPerson({ name: 'Lead' })
  member = await createPerson({ name: 'Member' })
  creator = await createPerson({ name: 'Creator' })
  manager = await createPerson({ name: 'Manager' })
  stranger = await createPerson({ name: 'Stranger' })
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
  calls = await createGroup({ kind: 'project', byApplication: false, name: 'Calls', slug: 'calls' })
  const since = secondsAgo(3600)
  for (const person of [lead, member, creator, manager]) {
    await createMembership(person.id, team.id, 'member', null, since)
  }
  for (const person of [member, creator, manager]) {
    await createMembership(person.id, project.id, 'member', null, since)
  }
  await prisma.manager.create({ data: { userId: manager.id, groupId: project.id } })
  await createMembership(member.id, calls.id, 'member', null, since)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('rule 55: messaging is for whoever is in the hub and has it by its switch', () => {
  /** What messaging gives a member of the team's channel, in which the lead wrote. */
  async function has(person: Person) {
    const [list, channel, watched, dm] = await Promise.all([
      listConversations(person),
      getChannel(person, team.id),
      listWatched(person, team.id),
      getDm(person, stranger.id),
    ])
    const sent = await sendMessage(person, team.id, 'Mine')
    await prisma.message.deleteMany({ where: { text: 'Mine' } })
    const all = rowsOf(list).length > 0 && channel !== null && watched !== null && sent === 'sent'
    const none =
      list === null && channel === null && watched === null && dm === null && sent === null
    expect(all || none, 'has some of it').toBe(true)
    expect(hasMessaging(person)).toBe(all)
    return all
  }

  it('gives it to nobody while it is off: no admin, no lead, no member', async () => {
    vi.stubEnv('MESSAGING', 'off')
    await wrote(lead, team.id, 'Before')
    for (const person of [lead, member]) expect(await has(person)).toBe(false)
    // An admin is in none of the channels: they would open one at its address.
    expect(await getChannel(admin, team.id)).toBeNull()
    expect(await sendMessage(admin, team.id, 'Mine')).toBeNull()
    expect(await sendDm(admin, member.id, 'Mine')).toBeNull()
    expect(hasMessaging(admin)).toBe(false)
    expect(await prisma.message.count()).toBe(1)
  })

  it('gives it at some to the admins and to the accounts it names, by their addresses', async () => {
    vi.stubEnv('MESSAGING', 'some')
    vi.stubEnv('MESSAGING_FOR', ` ${member.email.toUpperCase()} , nobody@example.com,`)
    expect(await has(member)).toBe(true)
    expect(await has(lead)).toBe(false)
    expect(hasMessaging(admin)).toBe(true)
    expect(await texts(admin, team.id)).toEqual([])
    // An admin who is in a channel has it in their list.
    await createMembership(admin.id, team.id, 'member')
    expect(await has(admin)).toBe(true)
    // Nobody counts as being in a channel who has no messaging: of its five, these two.
    expect((await getChannel(member, team.id))?.people).toBe(2)
    vi.stubEnv('MESSAGING_FOR', '')
    expect(await has(member)).toBe(false)
  })

  it('gives it at everyone to whoever is in the hub, on trial or not, and to nobody outside it', async () => {
    vi.stubEnv('MESSAGING', 'everyone')
    expect(await has(member)).toBe(true)
    await prisma.user.update({ where: { id: lead.id }, data: { standing: 'trial' } })
    expect(await has(await fresh(lead))).toBe(true)
    expect((await getChannel(member, team.id))?.people).toBe(4)
    for (const standing of ['signed_up', 'invited', 'applied'] as const) {
      await prisma.user.update({ where: { id: member.id }, data: { standing, isAdmin: true } })
      expect(await has(await fresh(member)), standing).toBe(false)
    }
    // Named to the switch, and outside the hub all the same.
    vi.stubEnv('MESSAGING', 'some')
    vi.stubEnv('MESSAGING_FOR', member.email)
    expect(await has(await fresh(member))).toBe(false)
    // Whoever is outside the hub is counted in no channel either.
    vi.stubEnv('MESSAGING', 'everyone')
    expect((await getChannel(lead, team.id))?.people).toBe(3)
  })

  it('is off in production until it is set, on for everyone anywhere else, and off for anything it does not know', async () => {
    vi.stubEnv('MESSAGING', '')
    expect(hasMessaging(member)).toBe(true)
    vi.stubEnv('NODE_ENV', 'production')
    expect(hasMessaging(member)).toBe(false)
    expect(hasMessaging(admin)).toBe(false)
    vi.stubEnv('MESSAGING', 'everyone')
    expect(hasMessaging(member)).toBe(true)
    for (const unknown of ['on', 'true', 'Everyone', 'some ']) {
      vi.stubEnv('MESSAGING', unknown)
      vi.stubEnv('MESSAGING_FOR', member.email)
      expect(hasMessaging(member), unknown).toBe(false)
      expect(hasMessaging(admin), unknown).toBe(false)
    }
  })
})

describe('rule 56: a team and a project have a channel, for whoever is in it or manages it', () => {
  it('gives a channel to a team and to a project, and none to a template, a vacancy or a project nobody joins', async () => {
    expect(await texts(lead, team.id)).toEqual([])
    expect(await texts(creator, project.id)).toEqual([])
    expect(await texts(member, calls.id)).toEqual([])
    const without = [
      await createGroup({ kind: 'project', template: true, creatorId: admin.id }),
      await createGroup({ kind: 'vacancy' }),
      await createGroup({ kind: 'project', byApplication: false, enrolls: 'everyone' }),
    ]
    for (const group of without) {
      // Not for an admin, who manages everything, nor for somebody with a row in it.
      await createMembership(member.id, group.id, 'member')
      for (const person of [admin, member]) {
        expect(await getChannel(person, group.id)).toBeNull()
        expect(await sendMessage(person, group.id, 'Hello')).toBeNull()
        expect(await listWatched(person, group.id)).not.toContain(group.id)
      }
    }
    expect(names(await channelsOf(member))).toEqual(['Asheville', 'Calls', 'Movie night'])
    expect(await prisma.conversation.count()).toBe(0)
    expect(await getChannel(member, 'no-such-group')).toBeNull()
  })

  it('is read and written in by its members, its lead and whoever manages it, and by nobody else', async () => {
    // The team's: its lead, its members, and admins, who manage everything.
    for (const person of [lead, member, creator, admin]) {
      expect(await sendMessage(person, team.id, `From ${person.name}`), person.name).toBe('sent')
    }
    expect(await texts(member, team.id)).toHaveLength(4)
    expect(await texts(stranger, team.id)).toBeNull()
    expect(await sendMessage(stranger, team.id, 'Let me in')).toBeNull()
    // The project's: its members; its creator and its manager; its team's lead, who is not in it.
    for (const person of [member, creator, manager, lead, admin]) {
      expect(await sendMessage(person, project.id, `From ${person.name}`), person.name).toBe('sent')
      expect(await texts(person, project.id), person.name).not.toBeNull()
    }
    expect(await texts(stranger, project.id)).toBeNull()
    // Nor whoever only waits on it or was rejected, nor a lead of another group.
    const other = await createGroup({ kind: 'national_team', leadId: stranger.id })
    await createMembership(stranger.id, other.id, 'member')
    for (const status of ['pending', 'rejected'] as const) {
      const membership = await createMembership(stranger.id, team.id, status)
      expect(await texts(stranger, team.id), status).toBeNull()
      expect(await sendMessage(stranger, team.id, 'Let me in'), status).toBeNull()
      expect(names(await channelsOf(stranger)), status).toEqual([other.name])
      await prisma.membership.delete({ where: { id: membership.id } })
    }
    expect(await prisma.message.count({ where: { text: 'Let me in' } })).toBe(0)
  })

  it('shows a message with who wrote it and when, in the order written', async () => {
    await wrote(member, team.id, 'Second', 60)
    await wrote(lead, team.id, 'First', 120)
    expect(await sendMessage(member, team.id, 'Third\nwith a second line')).toBe('sent')
    const channel = (await getChannel(lead, team.id))!
    expect(channel).toMatchObject({
      id: team.id,
      name: 'Asheville',
      team: true,
      kind: 'local_group',
      slug: 'asheville',
      people: 4,
      ended: false,
      earlier: null,
    })
    expect(channel.messages.map(({ text, author }) => [author?.name, text])).toEqual([
      ['Lead', 'First'],
      ['Member', 'Second'],
      ['Member', 'Third\nwith a second line'],
    ])
    expect(channel.messages[2].author).toEqual({
      id: member.id,
      name: 'Member',
      inHub: true,
    })
    expect(Date.now() - channel.messages[2].at.getTime()).toBeLessThan(5000)
    expect((await getChannel(member, project.id))?.team).toBe(false)
    // Nothing to send is not sent.
    expect(await sendMessage(member, team.id, '')).toBeNull()
  })

  it('makes a channel’s row with its first message, and one row of two first messages at once', async () => {
    expect(await prisma.conversation.count()).toBe(0)
    expect(await getChannel(member, team.id)).toMatchObject({ messages: [] })
    expect(await prisma.conversation.count()).toBe(0)
    const sent = await Promise.all(
      [lead, member, creator, manager].map((person) => sendMessage(person, team.id, person.name)),
    )
    expect(sent).toEqual(['sent', 'sent', 'sent', 'sent'])
    expect(await prisma.conversation.count()).toBe(1)
    expect(await texts(member, team.id)).toHaveLength(4)
  })

  it('stands in the list of its members and its lead, by name, and in no list of whoever only manages it', async () => {
    const none = { last: null, unread: 0 }
    expect(await listConversations(member)).toEqual({
      rows: [
        { id: team.id, name: 'Asheville', kind: 'team', ...none },
        { id: calls.id, name: 'Calls', kind: 'project', ...none },
        { id: project.id, name: 'Movie night', kind: 'project', ...none },
      ],
      threads: [],
    })
    // The team's lead, who manages its project without being in it; an admin, in nothing.
    expect(names(await channelsOf(lead))).toEqual(['Asheville'])
    expect(await channelsOf(admin)).toEqual([])
    expect(await channelsOf(stranger)).toEqual([])
    // A lead whose membership is gone leads it still, and has it.
    await prisma.membership.deleteMany({ where: { userId: lead.id } })
    expect(names(await channelsOf(lead))).toEqual(['Asheville'])
    expect(await sendMessage(lead, team.id, 'Still here')).toBe('sent')
    // A creator who left their project manages it still: it opens, and stands in no list.
    await prisma.membership.deleteMany({ where: { userId: creator.id, groupId: project.id } })
    expect(names(await channelsOf(creator))).toEqual(['Asheville'])
    expect(await sendMessage(creator, project.id, 'From outside')).toBe('sent')
  })

  it('lists channels and DMs in one, the newest message first, whatever is unread (the vault’s item "sort the hub’s messages list by recency instead of by kind")', async () => {
    const list = async () =>
      rowsOf(await listConversations(member)).map(({ name, unread }) => [name, unread])
    const inTeam = await wrote(lead, team.id, 'In the team', 300)
    const direct = await wroteTo(stranger, member, 'A DM', 200)
    const newest = await wrote(creator, project.id, 'In the project', 100)
    // A DM between two channels, and the channel without a message last.
    expect(await list()).toEqual([
      ['Movie night', 1],
      ['Stranger', 1],
      ['Asheville', 1],
      ['Calls', 0],
    ])
    // Read, it stays above what is unread.
    expect(await markRead(member, newest.id)).toBe(true)
    expect((await list())[0]).toEqual(['Movie night', 0])
    // A reply moves its channel where it stands in the channel too, as the row then shows it.
    await replied(lead, inTeam, 'In the thread', 50)
    expect((await list())[0]).toEqual(['Movie night', 0])
    await replied(lead, inTeam, 'And in the channel', 40, true)
    expect((await list())[0]).toEqual(['Asheville', 2])
    // So does a line of the hub's, which counts as unread for nobody but a lead.
    const { id: conversationId } = await prisma.conversation.create({ data: { groupId: calls.id } })
    await prisma.message.create({
      data: { conversationId, text: '', line: 'joined', personId: stranger.id },
    })
    expect((await list())[0]).toEqual(['Calls', 0])
    // Written at the same moment: by name.
    await prisma.message.deleteMany({ where: { threadId: inTeam.id } })
    await prisma.message.updateMany({
      where: { id: { in: [inTeam.id, direct.id] } },
      data: { createdAt: secondsAgo(250) },
    })
    expect(await list()).toEqual([
      ['Calls', 0],
      ['Movie night', 0],
      ['Asheville', 1],
      ['Stranger', 1],
    ])
  })

  it('leaves a hidden group’s channel to whoever manages it alone', async () => {
    await wrote(member, project.id, 'Before it was hidden')
    await updateSettings(admin, team.id, { hidden: true })
    // The team's: its lead and admins; its project's with it: its creator, its manager, the team's lead.
    expect(await texts(member, team.id)).toBeNull()
    expect(await sendMessage(member, team.id, 'Hidden from me')).toBeNull()
    expect(names(await channelsOf(member))).toEqual(['Calls'])
    expect(await listWatched(member, team.id)).toEqual([personTopic(member.id), calls.id])
    expect(await sendMessage(lead, team.id, 'For those who manage it')).toBe('sent')
    expect(names(await channelsOf(lead))).toEqual(['Asheville'])
    expect(await texts(admin, team.id)).toEqual(['For those who manage it'])
    for (const person of [creator, manager, lead, admin]) {
      expect(await texts(person, project.id), person.name).toEqual(['Before it was hidden'])
    }
    expect(names(await channelsOf(manager))).toEqual(['Movie night'])
    // Shown again, it is its members' again, with what was written meanwhile.
    await updateSettings(admin, team.id, { hidden: false })
    expect(await texts(member, team.id)).toEqual(['For those who manage it'])
  })

  it('lets everyone in the hub read a local circle’s channel, which only its people write in, list, count and are emailed of (since 2026-12-06)', async () => {
    const circle = await createGroup({
      kind: 'local_community',
      byApplication: false,
      name: 'Boston circle',
      slug: 'boston',
      creatorId: member.id,
    })
    await createMembership(member.id, circle.id, 'member', null, secondsAgo(3600))
    await createMembership(creator.id, circle.id, 'member', null, secondsAgo(3600))
    expect(await sendMessage(member, circle.id, 'Hello Boston')).toBe('sent')
    expect(await sendMessage(creator, circle.id, 'Hi @Member', undefined)).toBe('sent')
    const [hello] = await prisma.message.findMany({ where: { text: 'Hello Boston' } })
    expect(
      await sendMessage(creator, circle.id, 'Saturday?', undefined, { thread: hello.id }),
    ).toBe('sent')
    // Whoever is in the hub reads it, its threads too, at its address; writes nothing there.
    const read = await getChannel(stranger, circle.id)
    expect(read?.messages.map(({ text }) => text)).toEqual(['Hello Boston', 'Hi @Member'])
    expect(read).toMatchObject({ writes: false, everyoneReads: true, mentionable: [], email: null })
    expect(read?.readUpTo).toBeNull()
    expect(
      (await getThread(stranger, circle.id, hello.id))?.replies.map(({ text }) => text),
    ).toEqual(['Saturday?'])
    expect(await getChannel(member, circle.id)).toMatchObject({ writes: true, everyoneReads: true })
    expect(await groupMessaging(stranger, circle.id)).toEqual({
      opens: true,
      writes: false,
      asks: null,
    })
    expect(await sendMessage(stranger, circle.id, 'Let me in')).toBeNull()
    expect(
      await sendMessage(stranger, circle.id, 'Me too', undefined, { thread: hello.id }),
    ).toBeNull()
    expect(await react(stranger, hello.id, '👍', true)).toBe(false)
    expect(await prisma.message.count({ where: { authorId: stranger.id } })).toBe(0)
    expect(await prisma.reaction.count()).toBe(0)
    // Its page tells them as it changes, while it is open; it stands in no list of theirs, and
    // counts nothing and marks nothing read for them.
    expect(await listWatched(stranger, circle.id)).toEqual([personTopic(stranger.id), circle.id])
    expect(await listWatched(stranger, null)).toEqual([personTopic(stranger.id)])
    expect(await channelsOf(stranger)).toEqual([])
    expect(await countUnread(stranger)).toBe(0)
    expect(await markRead(stranger, hello.id)).toBe(false)
    expect(await markRead(stranger, hello.id, true)).toBe(false)
    expect(await prisma.readMark.count({ where: { userId: stranger.id } })).toBe(0)
    expect(await prisma.threadRead.count({ where: { userId: stranger.id } })).toBe(0)
    expect(await setEmailSetting(stranger, { channel: circle.id }, 'rest', 'soon')).toBe(false)
    // Whoever leaves it reads it still, as anyone: deletes their own message, edits none.
    expect(await leave(creator, circle.slug, 'member')).not.toBeNull()
    const [theirs] = await prisma.message.findMany({ where: { text: 'Hi @Member' } })
    expect(await editMessage(creator, theirs.id, 'Edited')).toBeNull()
    expect(await react(creator, hello.id, '👍', true)).toBe(false)
    expect(
      await sendMessage(member, circle.id, 'Saturday it is', undefined, { thread: hello.id }),
    ).toBe('sent')
    expect(await countUnread(creator)).toBe(0)
    expect((await listConversations(creator))?.threads).toEqual([])
    expect(await deleteMessage(creator, theirs.id)).toBe(true)
    // With the hub's line that they left (the vault's item "map the hub's triggers and
    // notifications as a flowchart", Decided changes, 4).
    expect(await texts(stranger, circle.id)).toEqual(['Hello Boston', ''])
    // Nobody but its people is emailed of it.
    await claimEmails(new Date(Date.now() + 2 * 86_400_000))
    expect(
      await prisma.messageEmail.count({ where: { userId: { in: [stranger.id, creator.id] } } }),
    ).toBe(0)
    // Once joined, they write there, as any member; a hidden circle is its managers' alone.
    expect(await joinOpen(stranger, circle.slug)).not.toBeNull()
    expect(await sendMessage(stranger, circle.id, 'Count me in')).toBe('sent')
    expect(names(await channelsOf(stranger))).toEqual(['Boston circle'])
    await updateSettings(admin, circle.id, { hidden: true })
    expect(await getChannel(lead, circle.id)).toBeNull()
    expect(await groupMessaging(lead, circle.id)).toBeNull()
    // A local group's channel stays its people's (the team of this world).
    expect(await getChannel(stranger, team.id)).toBeNull()
    expect(await groupMessaging(stranger, team.id)).toMatchObject({ opens: false, writes: false })
  })

  it('puts whoever leaves or is removed out at once, and keeps what they wrote, under their name', async () => {
    await sendMessage(member, team.id, 'I was here')
    await sendMessage(manager, team.id, 'So was I')
    expect(await leave(member, team.slug, 'member')).not.toBeNull()
    expect(await removeMember(lead, team.id, manager.id)).toBe(true)
    for (const person of [member, manager]) {
      expect(await texts(person, team.id), person.name).toBeNull()
      expect(await sendMessage(person, team.id, 'Once more'), person.name).toBeNull()
      // With the team's membership went the project's (rule 38).
      expect(await texts(person, project.id), person.name).toBeNull()
    }
    expect(names(await channelsOf(member))).toEqual(['Calls'])
    // That the member left is the hub's line, for the lead; of the manager removed, none.
    expect((await getChannel(lead, team.id))?.messages).toMatchObject([
      { text: 'I was here', author: { name: 'Member', inHub: true } },
      { text: 'So was I', author: { name: 'Manager', inHub: true } },
      { text: '', author: null, line: { kind: 'left', about: { name: 'Member' }, forMe: true } },
    ])
    expect((await getChannel(lead, team.id))?.people).toBe(2)
  })

  it('keeps what somebody wrote who is taken out of the hub, who reads and writes no more', async () => {
    await sendMessage(member, team.id, 'I was here')
    expect(await takeOut(admin, member.id)).toBe(true)
    const out = await fresh(member)
    expect(await texts(out, team.id)).toBeNull()
    expect(await listConversations(out)).toBeNull()
    expect(await sendMessage(out, team.id, 'Once more')).toBeNull()
    expect((await getChannel(lead, team.id))?.messages).toMatchObject([
      { text: 'I was here', author: { id: member.id, name: 'Member', inHub: false } },
    ])
  })

  it('takes no message in a project that has ended, which leaves the lists and still opens', async () => {
    await sendMessage(member, project.id, 'While it ran')
    expect(await endProject(creator, project.slug, 'done')).not.toBeNull()
    for (const person of [member, creator, admin]) {
      expect(await sendMessage(person, project.id, 'After the end'), person.name).toBe('ended')
      expect(await getChannel(person, project.id), person.name).toMatchObject({
        ended: true,
        messages: [{ text: 'While it ran' }],
      })
    }
    expect(names(await channelsOf(member))).toEqual(['Asheville', 'Calls'])
    expect(await listWatched(member, null)).not.toContain(project.id)
    // Open on a page, it is watched still.
    expect(await listWatched(member, project.id)).toContain(project.id)
    expect(await prisma.message.count()).toBe(1)
    await reopenProject(creator, project.slug)
    expect(await sendMessage(member, project.id, 'It runs again')).toBe('sent')
    expect(names(await channelsOf(member))).toEqual(['Asheville', 'Calls', 'Movie night'])
  })

  it('goes with its group', async () => {
    await sendMessage(member, team.id, 'In the team')
    await sendMessage(member, project.id, 'In its project')
    await sendMessage(member, calls.id, 'In Calls')
    // A team takes its projects along (rule 11), and each its channel.
    expect(await removeGroup(admin, team.id)).toBe('local_group')
    expect(await prisma.conversation.count()).toBe(1)
    expect(await prisma.message.findMany({ select: { text: true } })).toEqual([
      { text: 'In Calls' },
    ])
    expect(await getChannel(admin, team.id)).toBeNull()
  })

  it('tells whoever has the channel in their list or open that something changed, and nobody else', async () => {
    expect(await listWatched(member, null)).toEqual(
      expect.arrayContaining([personTopic(member.id), team.id, project.id, calls.id]),
    )
    expect(await listWatched(member, null)).toHaveLength(4)
    // An admin has it in no list: open on their page, it is watched; one they may not open is not.
    expect(await listWatched(admin, null)).toEqual([personTopic(admin.id)])
    expect(await listWatched(admin, team.id)).toEqual([personTopic(admin.id), team.id])
    expect(await listWatched(stranger, team.id)).toEqual([personTopic(stranger.id)])
    const heard: string[] = []
    const ends = [
      listen(lead.id, (await listWatched(lead, null))!, () => heard.push('lead')),
      listen(admin.id, (await listWatched(admin, team.id))!, () => heard.push('admin')),
      listen(stranger.id, (await listWatched(stranger, team.id))!, () => heard.push('stranger')),
    ]
    const before = Date.now()
    expect(await sendMessage(member, team.id, 'Hello')).toBe('sent')
    expect(heard.sort()).toEqual(['admin', 'lead'])
    expect(changedSince([team.id], before)).toBe(true)
    expect(changedSince([project.id, calls.id], before)).toBe(false)
    // What is not sent changes nothing.
    await sendMessage(stranger, team.id, 'Let me in')
    await sendMessage(member, team.id, '')
    expect(heard).toHaveLength(2)
    for (const end of ends) end?.()
    await sendMessage(member, team.id, 'Nobody listens')
    expect(heard).toHaveLength(2)
  })
})

describe('rule 57: a DM is between two people, and theirs alone', () => {
  it('opens with anybody who has messaging, also before its first message, which begins it', async () => {
    const page = await getDm(member, stranger.id)
    expect(page).toEqual({
      other: { id: stranger.id, name: 'Stranger', town: null, inHub: true, deleted: false },
      writes: true,
      messages: [],
      earlier: null,
      readUpTo: null,
      offered: null,
      email: { mentions: 'soon', rest: null },
    })
    expect(await prisma.conversation.count()).toBe(0)
    expect(await sendDm(member, stranger.id, 'Hi, are you coming Thursday?')).toBe('sent')
    expect(await sendDm(stranger, member.id, 'Yes!')).toBe('sent')
    // One DM of the two, whoever began it.
    expect(await prisma.conversation.count({ where: { groupId: null } })).toBe(1)
    for (const [one, other] of [
      [member, stranger],
      [stranger, member],
    ]) {
      expect(await dmTexts(one, other)).toEqual(['Hi, are you coming Thursday?', 'Yes!'])
    }
    // Not with oneself, nor with nobody.
    expect(await getDm(member, member.id)).toBeNull()
    expect(await sendDm(member, member.id, 'Note to self')).toBeNull()
    expect(await getDm(member, 'no-such-person')).toBeNull()
    expect(await sendDm(member, 'no-such-person', 'Hello?')).toBeNull()
  })

  it('makes one DM of two first messages at one moment, from both sides', async () => {
    const sent = await Promise.all([
      sendDm(member, stranger.id, 'One'),
      sendDm(stranger, member.id, 'Two'),
      sendDm(member, stranger.id, 'Three'),
    ])
    expect(sent).toEqual(['sent', 'sent', 'sent'])
    expect(await prisma.conversation.count()).toBe(1)
    expect((await dmTexts(member, stranger))?.sort()).toEqual(['One', 'Three', 'Two'])
  })

  it('offers no DM with whoever has no messaging, and is read, not written, once one of the two has none', async () => {
    vi.stubEnv('MESSAGING', 'some')
    vi.stubEnv('MESSAGING_FOR', member.email)
    // The stranger has no messaging: no DM is begun with them.
    expect(await getDm(member, stranger.id)).toBeNull()
    expect(await sendDm(member, stranger.id, 'Hello')).toBeNull()
    expect(await getDm(member, admin.id)).toMatchObject({ writes: true })
    expect(await sendDm(member, admin.id, 'Hello')).toBe('sent')
    // Taken out of the hub, the member reads nothing; the admin reads it, and writes no more.
    vi.stubEnv('MESSAGING', 'everyone')
    expect(await takeOut(admin, member.id)).toBe(true)
    const out = await fresh(member)
    expect(await getDm(out, admin.id)).toBeNull()
    expect(await sendDm(out, admin.id, 'Hello?')).toBeNull()
    expect(await getDm(admin, member.id)).toMatchObject({
      other: { name: 'Member', town: null, inHub: false },
      writes: false,
      messages: [{ text: 'Hello' }],
    })
    expect(await sendDm(admin, member.id, 'Are you there?')).toBeNull()
    expect(names(rowsOf(await listConversations(admin)))).toEqual(['Member'])
    // One that has no message opens with nobody outside the hub.
    expect(await getDm(admin, (await createPerson({ standing: 'applied' })).id)).toBeNull()
  })

  it('names the other person’s town as the hub shows it, of whoever is in it', async () => {
    await prisma.user.update({ where: { id: stranger.id }, data: { zip: '28801', state: 'NC' } })
    expect((await getDm(member, stranger.id))?.other.town).toBe('Asheville, NC')
  })

  it('gives a DM to nobody but its two people: no function of data/ does, to an admin, a lead or anybody else', async () => {
    await sendDm(member, stranger.id, 'Between the two of us')
    const [dm] = await prisma.conversation.findMany({ where: { groupId: null } })
    const [said] = await prisma.message.findMany({ where: { conversationId: dm.id } })
    // Every id of it that a page or a form could name, and its people's.
    const ids = [dm.id, said.id, member.id, stranger.id, team.id]
    const calls: Record<string, (person: Person, id: string) => Promise<unknown>> = {
      listConversations: (person) => listConversations(person),
      getChannel: (person, id) => getChannel(person, id),
      getDm: (person, id) => getDm(person, id),
      sendMessage: (person, id) => sendMessage(person, id, 'Mine'),
      sendDm: (person, id) => sendDm(person, id, 'Mine'),
      markRead: (person, id) => markRead(person, id),
      listWatched: (person, id) => listWatched(person, id),
      noteSwitch: () => noteSwitch(),
      getThread: (person, id) => getThread(person, team.id, id),
      noteDone: (person, id) => noteDone(person, id),
      noteTask: (person, id) => noteTask(person, id, 'given', [id]),
      noteLeft: (person, id) => noteLeft(person, id),
      noteRole: (person, id) => noteRole(person, id, 'role_claimed', 'Host'),
      editMessage: (person, id) => editMessage(person, id, 'Mine'),
      deleteMessage: (person, id) => deleteMessage(person, id),
      react: (person, id) => react(person, id, '👍', true),
      // The emails (M 16 to 19): the person's settings, of a DM's id too, an email's content, and
      // what the loop does, which no signed-in person runs and which says nothing of a message.
      listEmailSettings: (person) => listEmailSettings(person),
      getEmailSettings: (person, id) => getEmailSettings(person, [id]),
      setEmailSetting: (person, id) =>
        setEmailSetting(person, { conversation: id }, 'mentions', 'never'),
      readEmail: (person, id) => readEmail(person, id),
      claimEmails: () => claimEmails(),
      dueEmails: () => dueEmails(),
      takeEmail: (_, id) => takeEmail(id),
      settleEmail: async () => null,
      refuseEmail: async () => null,
      emailLinkKey: async () => null,
      noteOverdue: () => noteOverdue(),
      noteDueSoon: () => noteDueSoon(),
      // What the hub's other pages show of messaging (rule 62): of a group, of a task, the tab's
      // count.
      groupMessaging: (person, id) => groupMessaging(person, id),
      listTaskTalks: (person, id) => listTaskTalks(person, id),
      getDiscussion: (person, id) => getDiscussion(person, id),
      countUnread: (person, id) => countUnread(person, id),
      // The count of M 32.5: numbers alone.
      weeklyUse: () => weeklyUse(),
      // The command that takes a message out (rule 58), which no signed-in person runs and which
      // says nothing of a message's words; here as a dry run, which takes nothing out.
      takeOutMessage: (_, id) => takeOutMessage(id, true),
      // What a person wrote, taken away with them by the command (M 6): no signed-in person runs it.
      deleteWritten: async () => null,
      // That an admin answered a piece of feedback in a DM, who and when (rule 18), is all that
      // anybody else has of a DM: data/rules.test.ts holds that it says nothing of what was written.
      feedbackAnswers: (person, id) => feedbackAnswers(person, [id]),
      // Who reads a message, as a filter that data/files.ts asks of a file's (rule 70): no message.
      messagesReadBy: async (person) => messagesReadBy(person),
    }
    // The test knows every function of data/messages.ts.
    const exported = Object.entries(messaging)
      .filter(([, value]) => typeof value === 'function')
      .map(([name]) => name)
    expect(exported.sort()).toEqual(Object.keys(calls).sort())
    for (const person of [admin, lead, manager, creator]) {
      for (const id of ids) {
        for (const [name, call] of Object.entries(calls)) {
          const answer = JSON.stringify((await call(person, id)) ?? null)
          expect(answer, `${name}(${person.name}, ${id})`).not.toContain('Between the two of us')
        }
      }
    }
    // What they sent went nowhere near it, and they changed nothing of it.
    expect(await dmTexts(member, stranger)).toEqual(['Between the two of us'])
    expect(await prisma.readMark.count({ where: { conversationId: dm.id } })).toBe(1)
    expect(await prisma.reaction.count()).toBe(0)
    expect((await prisma.message.findUniqueOrThrow({ where: { id: said.id } })).editedAt).toBeNull()
    // Nobody else set what the DM emails its people, nor holds an email of it.
    expect(await prisma.emailSetting.count({ where: { conversationId: dm.id } })).toBe(0)
    expect(await prisma.emailed.count({ where: { messageId: said.id } })).toBe(0)
    // No other module of data/ reads a table of messaging: deletion counts a person's own rows.
    const reading = readdirSync('data')
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
      .filter((file) =>
        /prisma\.(message|conversation|readMark|threadRead|mention|reaction)\b|FROM (messages|conversations|read_marks|thread_reads|mentions|reactions)\b/.test(
          readFileSync(`data/${file}`, 'utf8'),
        ),
      )
    expect(reading).toEqual(['messages.ts'])
  })

  it('stands in the list of its two people once it has a message, the newest first', async () => {
    expect(await dmsOf(member)).toEqual([])
    await wroteTo(stranger, member, 'Older', 120)
    await wroteTo(member, admin, 'Newer', 60)
    expect(await dmsOf(member)).toMatchObject([
      {
        id: admin.id,
        kind: 'dm',
        name: 'Admin',
        last: { by: 'You', text: 'Newer' },
        unread: 0,
      },
      {
        id: stranger.id,
        kind: 'dm',
        name: 'Stranger',
        last: { by: 'Stranger', text: 'Older' },
        unread: 1,
      },
    ])
    expect(await dmsOf(lead)).toEqual([])
    // A DM whose messages are all gone stands in no list.
    await prisma.message.deleteMany({ where: { text: 'Newer' } })
    expect(names(await dmsOf(member))).toEqual(['Stranger'])
  })

  it('tells both of its people, on every page of theirs, and nobody else', async () => {
    const heard: string[] = []
    for (const person of [member, stranger, admin]) {
      listen(person.id, (await listWatched(person, null))!, () => heard.push(person.name))
    }
    expect(await sendDm(member, stranger.id, 'Hello')).toBe('sent')
    expect(heard.sort()).toEqual(['Member', 'Stranger'])
  })

  it('stays for the other person once one of the two deletes their account, who reads it and writes no more, and goes once both are deleted (M 6)', async () => {
    await wroteTo(member, stranger, 'Mine to you', 300)
    await wroteTo(stranger, member, 'Yours to me', 200)
    await wroteTo(stranger, lead, 'To somebody else', 100)
    const dm = await prisma.conversation.findFirstOrThrow({
      where: { groupId: null, OR: [{ firstId: member.id }, { secondId: member.id }] },
    })
    expect((await ownAccount(member))?.rows).toMatchObject({ messages: 1 })
    expect(await deleteOwnAccount(member)).toBe(true)
    // The stranger reads both halves at the DM's own id, the member's under "Deleted account".
    expect(await getDm(stranger, dm.id)).toMatchObject({
      other: { id: dm.id, name: 'Deleted account', town: null, inHub: false, deleted: true },
      writes: false,
      offered: null,
      email: null,
      messages: [
        { text: 'Mine to you', author: null, byDeletedAccount: true },
        { text: 'Yours to me', author: { id: stranger.id }, byDeletedAccount: false },
      ],
    })
    expect(await dmsOf(stranger)).toMatchObject([
      { name: 'Lead', last: { by: 'You', text: 'To somebody else' } },
      { id: dm.id, kind: 'dm', name: 'Deleted account', deleted: true, unread: 0 },
    ])
    // Nothing more is written there, nor is anything more emailed of it.
    expect(await sendDm(stranger, dm.id, 'Hello?')).toBeNull()
    expect(await setEmailSetting(stranger, { conversation: dm.id }, 'mentions', 'never')).toBe(
      false,
    )
    expect(await listEmailSettings(stranger)).toEqual([
      { of: { dm: lead.id }, kind: 'dm', name: 'Lead', email: { mentions: 'soon', rest: null } },
    ])
    // Nobody else opens it, by its id or any other.
    for (const other of [admin, lead, creator]) expect(await getDm(other, dm.id)).toBeNull()
    expect(await historyNaming(member.id)).toBe(0)
    // Once the stranger deletes their account too, it goes, with what both wrote, also from
    // history; their other DM stays for the lead.
    expect(await deleteOwnAccount(stranger)).toBe(true)
    expect(await prisma.conversation.count({ where: { id: dm.id } })).toBe(0)
    expect(await historySaying('Mine to you')).toBe(0)
    expect(await historySaying('Yours to me')).toBe(0)
    expect(await historyNaming(dm.id)).toBe(0)
    expect(await dmsOf(lead)).toMatchObject([
      {
        name: 'Deleted account',
        deleted: true,
        last: { by: 'Deleted account', text: 'To somebody else' },
      },
    ])
  })
})

describe('what is unread (Spec 7 and 12)', () => {
  it('counts what others wrote after the reader’s mark, never their own, and moves the mark forward alone', async () => {
    await wrote(lead, team.id, 'One', 50)
    await wrote(manager, team.id, 'Two', 40)
    const three = await wrote(lead, team.id, 'Three', 30)
    expect((await unread(member)).Asheville).toBe(3)
    expect((await unread(lead)).Asheville).toBe(1)
    // Read up to the second: the third is unread.
    const two = await prisma.message.findFirstOrThrow({ where: { text: 'Two' } })
    expect(await markRead(member, two.id)).toBe(true)
    expect((await unread(member)).Asheville).toBe(1)
    expect((await getChannel(member, team.id))?.readUpTo).toEqual(two.createdAt)
    // Never back.
    const one = await prisma.message.findFirstOrThrow({ where: { text: 'One' } })
    expect(await markRead(member, one.id)).toBe(true)
    expect((await unread(member)).Asheville).toBe(1)
    expect(await markRead(member, three.id)).toBe(true)
    expect((await unread(member)).Asheville).toBe(0)
    // On every device: the mark is the person's.
    expect(await prisma.readMark.count()).toBe(1)
  })

  it('reads a conversation up to one’s own message', async () => {
    await wrote(lead, team.id, 'Are you coming?', 30)
    expect((await unread(member)).Asheville).toBe(1)
    expect(await sendMessage(member, team.id, 'Yes')).toBe('sent')
    expect((await unread(member)).Asheville).toBe(0)
    expect((await unread(lead)).Asheville).toBe(1)
    expect(await sendDm(lead, member.id, 'Great')).toBe('sent')
    expect(await unread(member)).toMatchObject({ Lead: 1 })
    expect(await unread(lead)).toMatchObject({ Member: 0 })
  })

  it('marks only a conversation in the reader’s list: not one they only manage, nor of a project that has ended, nor somebody else’s', async () => {
    const message = await wrote(member, project.id, 'For the project', 30)
    // The team's lead manages its project without being in it: nothing counts for them.
    expect(await markRead(lead, message.id)).toBe(false)
    expect((await getChannel(lead, project.id))?.readUpTo).toBeNull()
    expect(await markRead(stranger, message.id)).toBe(false)
    expect(await markRead(admin, message.id)).toBe(false)
    expect(await markRead(manager, message.id)).toBe(true)
    await endProject(creator, project.slug, 'done')
    expect(await markRead(creator, message.id)).toBe(false)
    expect((await getChannel(creator, project.id))?.readUpTo).toBeNull()
    expect(await markRead(member, 'no-such-message')).toBe(false)
    const dm = await wroteTo(member, stranger, 'Private', 10)
    expect(await markRead(admin, dm.id)).toBe(false)
    expect(await markRead(stranger, dm.id)).toBe(true)
    expect(await prisma.readMark.count()).toBe(2)
  })

  it('counts from when somebody became a member: what was written before counts as read, also anew when they come back', async () => {
    await wrote(lead, team.id, 'Before the stranger came', 60)
    const membership = await createMembership(stranger.id, team.id, 'member', null, secondsAgo(30))
    expect(membership.memberSince).toEqual(membership.createdAt)
    await wrote(lead, team.id, 'After', 10)
    expect((await unread(stranger)).Asheville).toBe(1)
    const page = (await getChannel(stranger, team.id))!
    expect(page.readUpTo).toEqual(membership.memberSince)
    // Leaving and joining again counts from then: what was written while they were gone too.
    expect(await leave(stranger, team.slug, 'member')).not.toBeNull()
    await wrote(lead, team.id, 'While they were gone', 5)
    expect(await joinOpen(stranger, team.slug)).not.toBeNull()
    expect((await unread(stranger)).Asheville).toBe(0)
  })

  it('notes since when a member is one, whatever makes them one, and of nobody else', async () => {
    const applied = await createMembership(
      stranger.id,
      team.id,
      'pending',
      'Let me in',
      secondsAgo(600),
    )
    expect(applied.memberSince).toBeNull()
    const accepted = await prisma.membership.update({
      where: { id: applied.id },
      data: { status: 'member' },
    })
    expect(Date.now() - accepted.memberSince!.getTime()).toBeLessThan(5000)
    // Changing what else a membership has changes nothing of it.
    const trial = await prisma.membership.update({
      where: { id: applied.id },
      data: { trial: true },
    })
    expect(trial.memberSince).toEqual(accepted.memberSince)
    const undone = await prisma.membership.update({
      where: { id: applied.id },
      data: { status: 'pending' },
    })
    expect(undone.memberSince).toBeNull()
  })

  it('counts from when the reader got into the hub, and from when the switch gave them messaging', async () => {
    await wrote(lead, team.id, 'Long ago', 120)
    await wrote(lead, team.id, 'Lately', 30)
    await prisma.user.update({ where: { id: member.id }, data: { acceptedAt: secondsAgo(60) } })
    expect((await unread(await fresh(member))).Asheville).toBe(1)
    await prisma.user.update({ where: { id: member.id }, data: { messagingFrom: secondsAgo(10) } })
    expect((await unread(await fresh(member))).Asheville).toBe(0)
    expect((await getChannel(await fresh(member), team.id))?.readUpTo).toEqual(
      (await fresh(member)).messagingFrom,
    )
    // A DM too.
    await wroteTo(stranger, member, 'Before', 20)
    await wroteTo(stranger, member, 'After', 0)
    expect((await unread(await fresh(member))).Stranger).toBe(1)
  })

  it('counts what was written while a group was hidden as read for its members, once it is shown again', async () => {
    await wrote(member, team.id, 'Unread before', 120)
    await updateSettings(admin, team.id, { hidden: true })
    await wrote(lead, team.id, 'While hidden', 60)
    await wrote(lead, project.id, 'While its team was hidden', 60)
    await updateSettings(admin, team.id, { hidden: false })
    const { shownAt } = await prisma.group.findUniqueOrThrow({ where: { id: team.id } })
    expect(Date.now() - shownAt!.getTime()).toBeLessThan(5000)
    // A moment that the test's clock and the database's do not share.
    await prisma.group.update({ where: { id: team.id }, data: { shownAt: secondsAgo(30) } })
    await wrote(lead, team.id, 'Shown again', 10)
    expect(await unread(member)).toMatchObject({ Asheville: 1, 'Movie night': 0 })
    expect(await unread(manager)).toMatchObject({ Asheville: 1, 'Movie night': 0 })
  })

  it('gives every page of a conversation up to when it counts as read, as it renders: the New line’s place', async () => {
    const one = await wrote(lead, team.id, 'One', 30)
    await wrote(lead, team.id, 'Two', 20)
    await markRead(member, one.id)
    expect((await getChannel(member, team.id))?.readUpTo).toEqual(one.createdAt)
    // Without a mark, from when they became a member; nothing for whoever is in no list of it.
    expect((await getChannel(manager, team.id))?.readUpTo).toEqual(
      (
        await prisma.membership.findFirstOrThrow({
          where: { userId: manager.id, groupId: team.id },
        })
      ).memberSince,
    )
    expect((await getChannel(admin, team.id))?.readUpTo).toBeNull()
  })

  it('counts nothing of a channel that somebody only manages, or of a project that has ended', async () => {
    await wrote(member, project.id, 'For the project', 30)
    expect(await unread(lead)).toEqual({ Asheville: 0 })
    expect((await unread(manager))['Movie night']).toBe(1)
    await endProject(creator, project.slug, 'done')
    expect(await unread(manager)).toEqual({ Asheville: 0 })
  })
})

describe('how a conversation opens (Spec 13)', () => {
  it('opens with its newest messages, and shows earlier ones from where "Show earlier messages" leads', async () => {
    const conversation = await prisma.conversation.create({ data: { groupId: team.id } })
    await prisma.message.createMany({
      data: Array.from({ length: NEWEST * 2 + 10 }, (_, index) => ({
        conversationId: conversation.id,
        authorId: lead.id,
        text: `Message ${index}`,
        createdAt: secondsAgo(1000 - index),
      })),
    })
    const newest = (await getChannel(member, team.id))!
    expect(newest.messages).toHaveLength(NEWEST)
    expect(newest.messages[0].text).toBe(`Message ${NEWEST + 10}`)
    expect(newest.messages.at(-1)?.text).toBe(`Message ${NEWEST * 2 + 9}`)
    // "Show earlier messages" leads to where the next hundred begin, and then on to the first.
    const earlier = (await getChannel(member, team.id, newest.earlier))!
    expect(earlier.messages).toHaveLength(NEWEST * 2)
    expect(earlier.messages[0].text).toBe('Message 10')
    const first = (await getChannel(member, team.id, earlier.earlier))!
    expect(first.messages).toHaveLength(NEWEST * 2 + 10)
    expect(first.earlier).toBeNull()
    // An address of another conversation's message, or of none, opens with the newest.
    const elsewhere = await wrote(member, project.id, 'Elsewhere')
    expect((await getChannel(member, team.id, elsewhere.id))?.messages).toHaveLength(NEWEST)
    expect((await getChannel(member, team.id, 'no-such-message'))?.messages).toHaveLength(NEWEST)
  })

  it('shows from a message on its newest 1,000 at most, and then no way further back, which showed the same again', async () => {
    const conversation = await prisma.conversation.create({ data: { groupId: team.id } })
    await prisma.message.createMany({
      data: Array.from({ length: FROM_AT_MOST + 50 }, (_, index) => ({
        conversationId: conversation.id,
        authorId: lead.id,
        text: `Message ${index}`,
        createdAt: secondsAgo(2000 - index),
      })),
    })
    let page = (await getChannel(member, team.id))!
    for (let shown = NEWEST; shown < FROM_AT_MOST; shown += NEWEST) {
      page = (await getChannel(member, team.id, page.earlier))!
      expect(page.messages).toHaveLength(shown + NEWEST)
    }
    expect(page.messages[0].text).toBe('Message 50')
    expect(page.earlier).toBeNull()
  })

  it('opens a thread with its newest replies, and shows earlier ones from where "Show earlier replies" leads, on a task’s page too', async () => {
    const task = await prisma.task.create({
      data: { groupId: project.id, title: 'Print flyers', position: 1 },
    })
    expect(
      await sendMessage(member, project.id, 'About the task', undefined, { task: task.id }),
    ).toBe('sent')
    const first = await prisma.message.findFirstOrThrow({ where: { text: 'About the task' } })
    await prisma.message.updateMany({ data: { createdAt: secondsAgo(1000) } })
    await prisma.message.createMany({
      data: Array.from({ length: NEWEST * 2 + 10 }, (_, index) => ({
        conversationId: first.conversationId,
        threadId: first.id,
        authorId: creator.id,
        text: `Reply ${index}`,
        createdAt: secondsAgo(900 - index),
      })),
    })
    const newest = (await getThread(member, project.id, first.id))!
    expect(newest.first.text).toBe('About the task')
    expect(newest.count).toBe(NEWEST * 2 + 10)
    expect(newest.replies).toHaveLength(NEWEST)
    expect(newest.replies[0].text).toBe(`Reply ${NEWEST + 10}`)
    expect(newest.replies.at(-1)?.text).toBe(`Reply ${NEWEST * 2 + 9}`)
    const earlier = (await getThread(member, project.id, first.id, newest.earlier))!
    expect(earlier.replies).toHaveLength(NEWEST * 2)
    expect(earlier.replies[0].text).toBe('Reply 10')
    const all = (await getThread(member, project.id, first.id, earlier.earlier))!
    expect(all.replies).toHaveLength(NEWEST * 2 + 10)
    expect(all.earlier).toBeNull()
    // The task's discussion counts all of them, and shows them as the thread's pane does.
    const discussion = (await getDiscussion(member, task.id, newest.earlier))!
    expect(discussion.count).toBe(NEWEST * 2 + 11)
    expect(discussion.thread?.replies).toHaveLength(NEWEST * 2)
    // A message of the channel, or of another thread, is no place in it to show from.
    const elsewhere = await wrote(member, project.id, 'Elsewhere')
    expect((await getThread(member, project.id, first.id, elsewhere.id))?.replies).toHaveLength(
      NEWEST,
    )
  })
})

describe('what one person sends (Spec 14)', () => {
  it('stores a message that arrives twice once, and nobody’s under somebody else’s id', async () => {
    const key = crypto.randomUUID()
    const twice = await Promise.all([
      sendMessage(member, team.id, 'Once', key),
      sendMessage(member, team.id, 'Once', key),
    ])
    expect(twice).toEqual(['sent', 'sent'])
    expect(await sendMessage(member, team.id, 'Once', key)).toBe('sent')
    expect(await texts(member, team.id)).toEqual(['Once'])
    expect(await sendMessage(lead, team.id, 'Mine', key)).toBeNull()
    expect(await sendDm(stranger, member.id, 'Mine', key)).toBeNull()
    expect(await prisma.message.count()).toBe(1)
  })

  it('refuses a message too many in a minute, and a DM too many begun in a day', async () => {
    // What the limit of a minute counts (`message_acts`): thirty in the last minute.
    await prisma.messageAct.createMany({
      data: Array.from({ length: LIMITS.perMinute }, () => ({
        userId: member.id,
        at: secondsAgo(50),
      })),
    })
    expect(await sendMessage(member, team.id, 'One more')).toBe('minute')
    expect(await sendDm(member, stranger.id, 'One more')).toBe('minute')
    expect(await sendMessage(lead, team.id, 'Somebody else')).toBe('sent')
    await prisma.messageAct.updateMany({ data: { at: secondsAgo(61) } })
    expect(await sendMessage(member, team.id, 'One more')).toBe('sent')
    // What counts no more, a day on, goes with the next.
    await prisma.messageAct.updateMany({ data: { at: secondsAgo(86_401) } })
    expect(await sendMessage(member, team.id, 'And one more')).toBe('sent')
    expect(await prisma.messageAct.count({ where: { userId: member.id } })).toBe(1)
    // DMs: those the person began in the last day, not those somebody began with them.
    const people = await Promise.all(
      Array.from({ length: LIMITS.dmsPerDay }, () => createPerson({ name: 'Somebody' })),
    )
    for (const other of people) {
      const [firstId, secondId] = [member.id, other.id].sort()
      await prisma.conversation.create({
        data: {
          firstId,
          secondId,
          messages: { create: { authorId: member.id, text: 'Hi', createdAt: secondsAgo(120) } },
        },
      })
    }
    await wroteTo(stranger, lead, 'Begun by somebody else')
    expect(await sendDm(member, lead.id, 'Hello')).toBe('dms')
    expect(await sendDm(member, people[0].id, 'Hello again')).toBe('sent')
    expect(await sendDm(lead, member.id, 'Hello')).toBe('sent')
    expect(await sendDm(member, lead.id, 'Hello back')).toBe('sent')
    // A DM's row that its email setting made, without a message, is begun by its first one.
    expect(await setEmailSetting(member, { dm: admin.id }, 'mentions', 'never')).toBe(true)
    expect(await sendDm(member, admin.id, 'Hello')).toBe('dms')
    await prisma.message.updateMany({ data: { createdAt: secondsAgo(86_401) } })
    expect(await sendDm(member, admin.id, 'Hello')).toBe('sent')
  })

  it('counts what is sent at once against the limits too, as a script sends it', async () => {
    // Room for five more in this minute, and ten sent at once.
    const room = () =>
      prisma.messageAct.createMany({
        data: Array.from({ length: LIMITS.perMinute - 5 }, () => ({
          userId: member.id,
          at: secondsAgo(30),
        })),
      })
    await room()
    const sent = await Promise.all(
      Array.from({ length: 10 }, (_, index) => sendMessage(member, team.id, `At once ${index}`)),
    )
    expect(sent.sort()).toEqual([...Array(5).fill('minute'), ...Array(5).fill('sent')])
    expect(await prisma.message.count({ where: { authorId: member.id } })).toBe(5)
    // Reactions too.
    const theirs = await wrote(lead, team.id, 'React to me')
    await prisma.messageAct.deleteMany()
    await room()
    const reacted = await Promise.all(
      Array.from({ length: 10 }, (_, index) => react(member, theirs.id, '👍', index % 2 === 0)),
    )
    expect(reacted.sort()).toEqual([...Array(5).fill(false), ...Array(5).fill(true)])
    expect(await prisma.messageAct.count({ where: { userId: member.id } })).toBe(LIMITS.perMinute)
    // DMs begun at once, of which one more than the day's limit has room for.
    await prisma.messageAct.deleteMany()
    await prisma.message.updateMany({ data: { createdAt: secondsAgo(120) } })
    const people = await Promise.all(
      Array.from({ length: LIMITS.dmsPerDay + 2 }, () => createPerson({ name: 'Somebody' })),
    )
    for (const other of people.slice(0, LIMITS.dmsPerDay - 1)) {
      await wroteTo(member, other, 'Hi', 120)
    }
    const begun = await Promise.all(
      people.slice(LIMITS.dmsPerDay - 1).map((other) => sendDm(member, other.id, 'Hello')),
    )
    expect(begun.sort()).toEqual(['dms', 'dms', 'sent'])
  })

  it('counts edits and reactions against the limit of a minute, and a message deleted since (Simon, 2026-11-30)', async () => {
    const theirs = await wrote(lead, team.id, 'React to me')
    const keys = Array.from({ length: 10 }, () => crypto.randomUUID())
    for (const key of keys) expect(await sendMessage(member, team.id, 'Fast', key)).toBe('sent')
    const [first, ...rest] = keys
    for (let index = 0; index < 10; index++) {
      expect(await editMessage(member, first, `Fast, edited ${index}`)).toBe('edited')
      expect(await react(member, theirs.id, '👍', index % 2 === 0)).toBe(true)
    }
    // Thirty in this minute: no message, edit or reaction more, also once the messages went; an
    // edit that changes nothing writes nothing, and passes.
    for (const key of rest) expect(await deleteMessage(member, key)).toBe(true)
    expect(await sendMessage(member, team.id, 'One more')).toBe('minute')
    expect(await editMessage(member, first, 'Edited once more')).toBe('minute')
    expect(await react(member, theirs.id, '🎉', true)).toBe(false)
    expect(await editMessage(member, first, 'Fast, edited 9')).toBe('edited')
    expect(await texts(lead, team.id)).toEqual(['React to me', 'Fast, edited 9'])
    expect(await prisma.reaction.count()).toBe(0)
    // Nobody else's.
    expect(await react(lead, theirs.id, '🎉', true)).toBe(true)
    await prisma.messageAct.updateMany({ data: { at: secondsAgo(61) } })
    expect(await editMessage(member, first, 'Edited once more')).toBe('edited')
    expect(await react(member, theirs.id, '🎉', true)).toBe(true)
    expect(await sendMessage(member, team.id, 'One more')).toBe('sent')
    // No history of what was counted (M 27): it is what the limit keeps history from.
    expect(await prisma.history.count({ where: { table: 'message_acts' } })).toBe(0)
  })

  it('refuses what one person does beyond a day’s 2,000 messages, edits and reactions, and 1,000,000 characters (Spec 14, 2026-12-01)', async () => {
    const theirs = await wrote(lead, team.id, 'React to me', 20)
    const mine = await wrote(member, team.id, 'Mine', 10)
    // What the limits count: one short of the day's, an hour ago, none of them in this minute.
    const acts = (count: number, characters = 0, seconds = 3600) =>
      prisma.messageAct.createMany({
        data: Array.from({ length: count }, () => ({
          userId: member.id,
          at: secondsAgo(seconds),
          characters,
        })),
      })
    await acts(LIMITS.perDay - 1)
    expect(await sendMessage(member, team.id, 'The last of the day')).toBe('sent')
    expect(await sendMessage(member, team.id, 'One more')).toBe('day')
    expect(await sendDm(member, stranger.id, 'One more')).toBe('day')
    expect(await editMessage(member, mine.id, 'Mine, edited')).toBe('day')
    expect(await react(member, theirs.id, '👍', true)).toBe(false)
    expect(await texts(lead, team.id)).toEqual(['React to me', 'Mine', 'The last of the day'])
    expect(await prisma.reaction.count()).toBe(0)
    // Nobody else's; and a day on, theirs again.
    expect(await sendMessage(lead, team.id, 'Somebody else')).toBe('sent')
    await prisma.messageAct.updateMany({ data: { at: secondsAgo(86_401) } })
    expect(await sendMessage(member, team.id, 'One more')).toBe('sent')
    // The characters that messages and edits wrote, emoji counting one, as `LONGEST` counts
    // them: one short of the day's, and a message of 40,000 still goes, the day's last.
    await prisma.messageAct.deleteMany()
    await acts(24, LONGEST)
    await acts(1, LONGEST - 1)
    expect(await sendMessage(member, team.id, '🎉'.repeat(LONGEST))).toBe('sent')
    expect((await prisma.messageAct.findFirstOrThrow({ orderBy: { id: 'desc' } })).characters).toBe(
      LONGEST,
    )
    expect(await sendMessage(member, team.id, 'Short')).toBe('day')
    expect(await editMessage(member, mine.id, 'Mine, edited')).toBe('day')
    expect(await react(member, theirs.id, '👍', true)).toBe(false)
    // An edit counts the characters of its new text, a reaction none.
    await prisma.messageAct.deleteMany()
    await acts(1, LIMITS.charactersPerDay - 13)
    expect(await react(member, theirs.id, '👍', true)).toBe(true)
    expect(await editMessage(member, mine.id, 'Mine, edited')).toBe('edited')
    expect(await sendMessage(member, team.id, 'Short')).toBe('sent')
    expect(await sendMessage(member, team.id, 'Too much')).toBe('day')
    expect(
      (await prisma.messageAct.findMany({ orderBy: { id: 'asc' } })).map(
        ({ characters }) => characters,
      ),
    ).toEqual([LIMITS.charactersPerDay - 13, 0, 12, 5])
  })

  it('refuses a message of more than 40,000 characters, sent or edited, and counts an emoji as one (Simon, 2026-11-30)', async () => {
    const most = 'a'.repeat(LONGEST)
    const key = crypto.randomUUID()
    expect(await sendMessage(member, team.id, most, key)).toBe('sent')
    expect(await sendMessage(member, team.id, `${most}b`)).toBe('long')
    expect(await sendMessage(member, team.id, `${most}b`, undefined, { thread: key })).toBe('long')
    expect(await sendDm(member, stranger.id, `${most}b`)).toBe('long')
    expect(await editMessage(member, key, `${most}b`)).toBe('long')
    expect(await sendMessage(member, team.id, '😀'.repeat(LONGEST))).toBe('sent')
    expect(await texts(lead, team.id)).toEqual([most, '😀'.repeat(LONGEST)])
    expect(await prisma.message.count()).toBe(2)
  })

  it('shows a long message whole where it stands, and its first line in a list', async () => {
    const long = `${'A long message. '.repeat(2_400)}The end.`
    const key = crypto.randomUUID()
    expect(await sendMessage(member, team.id, long, key)).toBe('sent')
    expect(await sendMessage(lead, team.id, 'A reply', undefined, { thread: key })).toBe('sent')
    expect(await sendDm(member, stranger.id, long)).toBe('sent')
    expect(await texts(lead, team.id)).toEqual([long])
    const list = (await listConversations(member))!
    const [direct, channel] = list.rows
    expect(channel.last).toMatchObject({
      by: 'You',
      text: 'A long message. '.repeat(13).slice(0, 200),
    })
    expect(direct.last?.text).toHaveLength(200)
    expect(list.threads[0].title).toHaveLength(205)
    expect(JSON.stringify(list).length).toBeLessThan(5000)
  })

  it('reads for the list no message whole, however many long replies a thread one follows has', async () => {
    const long = 'A long reply. '.repeat(2_800)
    const key = crypto.randomUUID()
    expect(await sendMessage(member, team.id, long, key)).toBe('sent')
    for (const _ of [1, 2, 3]) {
      expect(await sendMessage(lead, team.id, long, undefined, { thread: key })).toBe('sent')
    }
    // Every page of Messages reads the list: what it asks the database for of a message's text
    // is what it shows (`PREVIEWED`), cut there, and never the text itself.
    const reads = vi.spyOn(prisma.message, 'findMany')
    const list = (await listConversations(member))!
    const asked = reads.mock.calls.map(([of]) => JSON.stringify(of))
    reads.mockRestore()
    expect(list.threads).toMatchObject([{ id: key, replies: 3, unread: 3 }])
    expect(list.threads[0].last).toMatchObject({ by: 'Lead', text: long.slice(0, 200) })
    expect(list.threads[0].title).toBe(`You: ${long.slice(0, 200)}`)
    expect(asked.length).toBeGreaterThan(0)
    expect(asked.filter((read) => read.includes('"text":true'))).toEqual([])
  })
})

describe('the switch’s moments (Spec 7 and 34)', () => {
  it('notes where the switch stands, and whom a change gave messaging since when', async () => {
    vi.stubEnv('MESSAGING', 'some')
    vi.stubEnv('MESSAGING_FOR', member.email)
    // The first start that notes it has nothing to compare with.
    await noteSwitch(secondsAgo(100))
    expect(await prisma.messagingSwitch.findUnique({ where: { id: 1 } })).toMatchObject({
      position: 'some',
      named: [member.email],
    })
    expect(await prisma.user.count({ where: { messagingFrom: { not: null } } })).toBe(0)
    // To everyone: whoever had none so far counts from then, the admins and the member not.
    vi.stubEnv('MESSAGING', 'everyone')
    const then = secondsAgo(50)
    await noteSwitch(then)
    const outside = await createPerson({ standing: 'signed_up' })
    expect(
      (await prisma.user.findMany({ where: { messagingFrom: then }, select: { name: true } }))
        .map(({ name }) => name)
        .sort(),
    ).toEqual(['Creator', 'Lead', 'Manager', 'Stranger'])
    expect((await fresh(outside)).messagingFrom).toBeNull()
    // A start that finds it where it stood changes nothing.
    await noteSwitch(secondsAgo(10))
    expect(await prisma.user.count({ where: { messagingFrom: then } })).toBe(4)
    // Off and on again: from then.
    vi.stubEnv('MESSAGING', 'off')
    await noteSwitch(secondsAgo(5))
    vi.stubEnv('MESSAGING', 'everyone')
    const again = secondsAgo(1)
    await noteSwitch(again)
    expect(await prisma.user.count({ where: { messagingFrom: again } })).toBe(6)
  })
})

describe('what deleting an account takes of messaging, and what history keeps (Spec 6, 27)', () => {
  it('keeps what the person wrote where it stands, without their name, and nothing of it in history', async () => {
    const one = await wrote(member, team.id, 'Mine, one', 30)
    await wrote(member, project.id, 'Mine, two', 20)
    await wrote(lead, team.id, 'The lead’s', 10)
    // An edit and a deletion of theirs, which history keeps until they delete their account (M 27).
    expect(await editMessage(member, one.id, 'Mine, one, edited')).toBe('edited')
    const gone = await sent(member, team.id, 'Taken back')
    expect(await deleteMessage(member, gone)).toBe(true)
    expect(await historySaying('Taken back')).toBe(2)
    expect((await ownAccount(member))?.rows).toMatchObject({ messages: 2, readMarks: 1 })
    expect(await deleteOwnAccount(member)).toBe(true)
    // Their messages stand, with their words and "(edited)", under "Deleted account".
    expect(await texts(lead, team.id)).toEqual(['Mine, one, edited', 'The lead’s'])
    expect(await texts(manager, project.id)).toEqual(['Mine, two'])
    expect(await shown(lead, team.id, one.id)).toMatchObject({
      author: null,
      byDeletedAccount: true,
      edited: true,
    })
    expect((await channelsOf(manager))?.at(-1)).toMatchObject({
      name: 'Movie night',
      last: { by: 'Deleted account', text: 'Mine, two' },
      unread: 0,
    })
    // History names them nowhere, and holds no word of theirs: not what stands, not what it said
    // before the edit, not what they deleted. What the lead wrote stays the lead's.
    expect(await historyNaming(member.id)).toBe(0)
    for (const words of ['Mine, one', 'Mine, two', 'Taken back']) {
      expect(await historySaying(words), words).toBe(0)
    }
    expect(await historySaying('The lead’s')).toBe(1)
    // What the limit of a minute counted of them goes with them (M 14), and so do their read marks.
    expect(await prisma.messageAct.count({ where: { userId: member.id } })).toBe(0)
    expect(await prisma.readMark.count()).toBe(0)
    // Taken away later, with its channel, it leaves nothing in history either.
    await prisma.group.delete({ where: { id: team.id } })
    expect(await historySaying('Mine, one')).toBe(0)
    expect(await historySaying('The lead’s')).toBe(2)
  })

  it('leaves nothing of a deleted account but its words where they stand: in no table and nowhere in history, by id, name or address (M 6)', async () => {
    // Everything one can have in messaging: messages in two channels, a thread of theirs that
    // somebody answered and a reply of theirs in somebody else's, `@channel` and a mention, an
    // edit, a deletion, DMs both ways with a card, reactions given and got, a mention of them,
    // read marks of conversations and threads, email settings and an email, the hub's lines
    // about them, and what the limit of a minute counted.
    const gone = await createPerson({ name: 'Quinn Zebulon', email: 'quinn.zebulon@example.com' })
    for (const group of [team, project]) {
      await createMembership(gone.id, group.id, 'member', null, secondsAgo(3600))
    }
    await prisma.manager.create({ data: { userId: gone.id, groupId: project.id } })
    await noteSwitch()
    await joinOpen(gone, calls.slug)
    const task = await prisma.task.create({
      data: { groupId: project.id, position: 1, title: 'Book the hall', done: true },
    })
    await noteDone(gone, task.id)
    const one = await sent(gone, project.id, '@channel Gamma words one, ask @Creator')
    const two = await sent(gone, team.id, 'Gamma words two')
    await sent(member, team.id, 'An answer to Quinn', { thread: two })
    const asks = await sent(member, team.id, 'The member asks')
    await sent(gone, team.id, 'Gamma words three', { thread: asks })
    const four = await sent(gone, team.id, 'Gamma words four')
    expect(await editMessage(gone, four, 'Gamma words four, edited')).toBe('edited')
    expect(await deleteMessage(gone, await sent(gone, team.id, 'Gamma words five'))).toBe(true)
    expect(await sendDm(gone, stranger.id, 'Gamma words six')).toBe('sent')
    expect(await sendDm(stranger, gone.id, 'The stranger to Quinn')).toBe('sent')
    expect(await sendDm(gone, lead.id, 'Gamma words seven', undefined, { group: team.id })).toBe(
      'sent',
    )
    await react(gone, asks, '👍', true)
    await react(member, two, '🎉', true)
    await sent(member, team.id, '@Quinn are you there?')
    await markRead(gone, asks, true)
    await setEmailSetting(gone, { channel: team.id }, 'rest', 'never')
    await setEmailSetting(gone, { dm: stranger.id }, 'mentions', 'daily')
    await claimEmails(new Date(Date.now() + 10 * 60_000))
    expect(await prisma.messageEmail.count({ where: { userId: gone.id } })).toBe(1)

    expect(await deleteOwnAccount(gone)).toBe(true)
    // Nothing names them anywhere, by id, name or address, but where somebody else typed their
    // first name into a message ("@Quinn"), which stays as it was written.
    const named = [gone.id, 'Zebulon', 'Quinn Z', gone.email]
    expect(await tablesHolding(...named)).toEqual([])
    for (const word of named) expect(await historySaying(word), word).toBe(0)
    // Their words stand where they stood, under "Deleted account", in channels and in DMs, and
    // nowhere else: not in history, not what they said before an edit, not what they deleted.
    const words = await prisma.message.findMany({
      where: { text: { contains: 'Gamma words' } },
      orderBy: { text: 'asc' },
      select: { text: true, authorId: true },
    })
    expect(words).toEqual(
      ['one, ask @Creator', 'two', 'three', 'four, edited', 'six', 'seven']
        .map((said) => ({
          text: `${said === 'one, ask @Creator' ? '@channel ' : ''}Gamma words ${said}`,
          authorId: null,
        }))
        .sort((a, b) => a.text.localeCompare(b.text)),
    )
    expect(await tablesHolding('Gamma words')).toEqual(['messages: Gamma words'])
    expect(await historySaying('Gamma words')).toBe(0)
    // As the others read them: the `@channel` and the mention as they were sent, the reaction on
    // it, the DM with its card, which the lead and the stranger read and write in no more.
    expect(await shown(manager, project.id, one)).toMatchObject({
      byDeletedAccount: true,
      atChannel: true,
      mentions: ['Creator'],
    })
    expect(await shown(lead, team.id, two)).toMatchObject({
      reactions: [{ emoji: '🎉', count: 1 }],
    })
    const toLead = (await dmsOf(lead)).find(({ deleted }) => deleted)!
    expect(await getDm(lead, toLead.id)).toMatchObject({
      writes: false,
      messages: [{ text: 'Gamma words seven', card: { kind: 'group' } }],
    })
    expect((await dmsOf(stranger)).map(({ name, last }) => [name, last?.text])).toEqual([
      ['Deleted account', 'The stranger to Quinn'],
    ])
  })

  it('deletes a person with all they wrote by the command: their messages, an answered one as "Message deleted", and their DMs whole, also from history (M 6)', async () => {
    const answered = await sent(member, team.id, 'Answered, to go')
    await sent(lead, team.id, 'An answer that stays', { thread: answered })
    const alone = await sent(member, team.id, 'Alone, to go')
    const asks = await sent(lead, team.id, 'The lead asks')
    await sent(member, team.id, 'My reply, to go', { thread: asks })
    await react(lead, answered, '👀', true)
    await sendDm(member, stranger.id, 'In a DM, to go')
    await sendDm(stranger, member.id, 'The stranger’s half, to go too')
    await react(
      stranger,
      (await prisma.message.findFirstOrThrow({ where: { text: 'In a DM, to go' } })).id,
      '👍',
      true,
    )
    expect(await deletePersonRow(member.id, true)).toBe(true)
    expect(await texts(lead, team.id)).toEqual(['', 'The lead asks'])
    expect(await shown(lead, team.id, answered)).toMatchObject({
      author: null,
      byDeletedAccount: false,
      reactions: [],
      replies: { count: 1 },
    })
    expect(await thread(lead, team.id, asks)).toEqual([])
    expect(await prisma.message.count({ where: { id: alone } })).toBe(0)
    expect(await prisma.conversation.count({ where: { groupId: null } })).toBe(0)
    expect(await dmsOf(stranger)).toEqual([])
    expect(await historyNaming(member.id)).toBe(0)
    expect(await historySaying(', to go')).toBe(0)
    // The stranger's reaction in the DM went with it from history; the lead's to a message of
    // theirs in the channel stays the lead's, as their answer does.
    expect(await historySaying('👍')).toBe(0)
    expect(await historySaying('👀')).toBe(2)
    expect(await historySaying('An answer that stays')).toBe(1)
  })

  it('keeps in history what a message said when its row is removed, until its author is deleted', async () => {
    const message = await wrote(manager, team.id, 'Said, then taken back')
    await prisma.message.delete({ where: { id: message.id } })
    expect(await texts(lead, team.id)).toEqual([])
    const removed = await prisma.$queryRaw<{ text: string }[]>`
      SELECT before->>'text' AS text FROM history WHERE table_name = 'messages' AND op = 'DELETE'`
    expect(removed).toEqual([{ text: 'Said, then taken back' }])
    expect(await deletePersonRow(manager.id)).toBe(true)
    expect(await prisma.history.count({ where: { table: 'messages' } })).toBe(0)
  })

  it('keeps no read mark in history, and where the switch stood as every table', async () => {
    await sendMessage(member, team.id, 'Read')
    await noteSwitch()
    expect(await prisma.history.count({ where: { table: 'read_marks' } })).toBe(0)
    expect(await prisma.history.count({ where: { table: 'messaging_switch' } })).toBe(1)
  })
})

/** A reply in the thread of the message `first`, as the database has it, written `seconds` ago. */
async function replied(
  person: Person,
  first: { id: string; conversationId: string },
  text: string,
  seconds = 0,
  also = false,
) {
  return prisma.message.create({
    data: {
      conversationId: first.conversationId,
      authorId: person.id,
      text,
      threadId: first.id,
      alsoInChannel: also,
      createdAt: secondsAgo(seconds),
    },
  })
}

/** The texts of the thread of the message `first` of the channel of `groupId`, as the person reads them. */
const thread = async (person: Person, groupId: string, first: string) =>
  (await getThread(person, groupId, first))?.replies.map(({ text }) => text) ?? null

/** The person's threads, by what they are about, with how many of their replies are unread. */
const threadsOf = async (person: Person) =>
  (await listConversations(person))?.threads.map(({ title, unread }) => [title, unread]) ?? null

describe('threads (the prototype’s Spec 7)', () => {
  it('answers a message in its thread, which the channel shows below it, and in the channel too where it is sent there', async () => {
    const first = await wrote(lead, team.id, 'Who can bring a projector?', 300)
    expect(
      await sendMessage(member, team.id, 'Curtis has one', undefined, { thread: first.id }),
    ).toBe('sent')
    expect(
      await sendMessage(creator, team.id, 'I’ll ask him', undefined, {
        thread: first.id,
        also: true,
      }),
    ).toBe('sent')
    // The thread: its first message and its replies, in the order written.
    const opened = (await getThread(lead, team.id, first.id))!
    expect(opened.first).toMatchObject({
      text: 'Who can bring a projector?',
      author: { name: 'Lead' },
    })
    expect(opened.replies.map(({ text, alsoInChannel }) => [text, alsoInChannel])).toEqual([
      ['Curtis has one', false],
      ['I’ll ask him', true],
    ])
    // The channel: the first message with its replies, and the reply that was also sent there,
    // which names its thread.
    const channel = (await getChannel(lead, team.id))!
    expect(channel.messages.map(({ text }) => text)).toEqual([
      'Who can bring a projector?',
      'I’ll ask him',
    ])
    expect(channel.messages[0].replies).toEqual({
      count: 2,
      who: ['Creator', 'Member'],
      last: 'Creator',
      unread: 2,
    })
    expect(channel.messages[1].repliedTo).toEqual({
      id: first.id,
      title: 'Who can bring a projector?',
    })
    // What counts in the channel is what stands in it: the reply also sent there.
    expect((await unread(lead))['Asheville']).toBe(1)
    // A message without replies has none.
    await wrote(lead, team.id, 'Anyone?')
    expect((await getChannel(lead, team.id))!.messages.at(-1)?.replies).toBeNull()
  })

  it('takes no reply to a reply, to the hub’s line, to a message of another channel, nor in a project that has ended; a DM has none', async () => {
    const first = await wrote(lead, team.id, 'First')
    const reply = await replied(member, first, 'A reply')
    const other = await wrote(member, project.id, 'Elsewhere')
    for (const to of [reply.id, other.id, 'nothing']) {
      expect(await sendMessage(member, team.id, 'Mine', undefined, { thread: to }), to).toBeNull()
      expect(await getThread(member, team.id, to), to).toBeNull()
    }
    await noteSwitch()
    await joinOpen(stranger, team.slug)
    const line = await prisma.message.findFirstOrThrow({ where: { line: 'joined' } })
    expect(await sendMessage(member, team.id, 'Mine', undefined, { thread: line.id })).toBeNull()
    expect(await getThread(member, team.id, line.id)).toBeNull()
    expect(await prisma.message.count({ where: { text: 'Mine' } })).toBe(0)
    // Somebody who may not open the channel opens none of its threads.
    const outsider = await createPerson({ name: 'Outsider' })
    expect(await getThread(outsider, team.id, first.id)).toBeNull()
    // A project that has ended takes no reply either.
    const ended = await wrote(member, project.id, 'Before the end')
    await endProject(creator, project.slug, 'done')
    expect(await sendMessage(member, project.id, 'After', undefined, { thread: ended.id })).toBe(
      'ended',
    )
    expect(await thread(member, project.id, ended.id)).toEqual([])
    // A DM's message begins no thread.
    await sendDm(member, stranger.id, 'Between us')
    const dm = await prisma.message.findFirstOrThrow({ where: { text: 'Between us' } })
    expect(await getThread(member, team.id, dm.id)).toBeNull()
    expect(await markRead(member, dm.id, true)).toBe(false)
  })

  it('counts a thread’s replies from its own read mark, which its pane moves and a reply of one’s own moves too', async () => {
    const first = await wrote(member, team.id, 'Posters?', 600)
    await replied(lead, first, 'Ten', 500)
    const later = await replied(creator, first, 'Twenty', 400)
    // Unread for its first message's author, and the New line's place in its pane.
    expect(await threadsOf(member)).toEqual([['You: Posters?', 2]])
    expect((await getThread(member, team.id, first.id))?.readUpTo?.getTime()).toBeLessThan(
      later.createdAt.getTime(),
    )
    // Its pane says what stood on the screen (M 12): read up to that reply, never back.
    expect(await markRead(member, later.id, true)).toBe(true)
    expect(await threadsOf(member)).toEqual([['You: Posters?', 0]])
    expect(await markRead(member, first.id, true)).toBe(true)
    expect(await threadsOf(member)).toEqual([['You: Posters?', 0]])
    // A reply that was also sent to the channel is unread in both, and read in each apart.
    const both = await replied(lead, first, 'Thirty', 300, true)
    expect(await threadsOf(member)).toEqual([['You: Posters?', 1]])
    expect((await unread(member))['Asheville']).toBe(1)
    await markRead(member, both.id)
    expect((await unread(member))['Asheville']).toBe(0)
    expect(await threadsOf(member)).toEqual([['You: Posters?', 1]])
    // A reply of one's own reads the thread up to it, and the channel only where it stands there.
    await replied(lead, first, 'Forty', 200)
    expect(await sendMessage(member, team.id, 'Fifty', undefined, { thread: first.id })).toBe(
      'sent',
    )
    expect(await threadsOf(member)).toEqual([['You: Posters?', 0]])
    expect((await unread(member))['Asheville']).toBe(0)
  })

  it('lists the threads somebody wrote in that have a reply, unread first, but not of a channel they left or of a project that ended', async () => {
    const mine = await wrote(member, team.id, 'Mine', 900)
    const theirs = await wrote(lead, team.id, 'Theirs', 800)
    const lonely = await wrote(member, team.id, 'Nobody answered', 700)
    const inProject = await wrote(creator, project.id, 'In the project', 600)
    await replied(lead, mine, 'Answer to mine', 500)
    await replied(member, theirs, 'My answer', 400)
    await replied(lead, theirs, 'Their answer to mine', 300)
    await replied(member, inProject, 'About the project', 200)
    await replied(creator, inProject, 'And back', 100)
    await markRead(member, (await replied(lead, mine, 'Read', 50)).id, true)
    expect(lonely.id).toBeDefined()
    const cards = (await listConversations(member))!.threads
    expect(
      cards.map(({ title, unread, replies, channel }) => [title, unread, replies, channel]),
    ).toEqual([
      // Unread first, the newest reply first.
      ['Creator: In the project', 1, 2, 'Movie night'],
      ['Lead: Theirs', 1, 2, 'Asheville'],
      ['You: Mine', 0, 2, 'Asheville'],
    ])
    expect(cards[0].last).toMatchObject({ by: 'Creator', text: 'And back' })
    expect(cards[0].groupId).toBe(project.id)
    // Whoever wrote in none has none.
    expect(await threadsOf(stranger)).toEqual([])
    // Out of the project, its thread is gone from the list; so is one of a project that ended.
    await leave(member, project.slug, 'member')
    expect((await threadsOf(member))?.map(([title]) => title)).toEqual([
      'Lead: Theirs',
      'You: Mine',
    ])
    expect((await threadsOf(creator))?.map(([title]) => title)).toEqual(['You: In the project'])
    await endProject(creator, project.slug, 'done')
    expect(await threadsOf(creator)).toEqual([])
  })

  it('gives whoever only manages a channel the threads they wrote in, as to anyone, and nothing else of it (M 4.2)', async () => {
    // The team's lead manages its project without being in it.
    const asked = await wrote(member, project.id, 'A question', 600)
    const other = await wrote(member, project.id, 'Another', 500)
    await replied(lead, asked, 'The lead’s answer', 400)
    await replied(member, asked, 'Thanks', 300)
    await replied(creator, other, 'Not the lead’s', 200)
    expect(await threadsOf(lead)).toEqual([['Member: A question', 1]])
    expect(await getThread(lead, project.id, other.id)).toMatchObject({ readUpTo: null })
    expect((await getThread(lead, project.id, asked.id))?.readUpTo).not.toBeNull()
    const thanks = await prisma.message.findFirstOrThrow({ where: { text: 'Thanks' } })
    const notTheirs = await prisma.message.findFirstOrThrow({ where: { text: 'Not the lead’s' } })
    expect(await markRead(lead, notTheirs.id, true)).toBe(false)
    expect(await markRead(lead, thanks.id, true)).toBe(true)
    expect(await threadsOf(lead)).toEqual([['Member: A question', 0]])
    // The channel's first message says how many are unread of a thread one follows, alone.
    const shown = (await getChannel(lead, project.id))!.messages
    expect(shown.map(({ replies }) => replies?.unread)).toEqual([0, 0])
  })

  it('tells whoever follows a thread of a reply, also on a page of a channel they only manage', async () => {
    const asked = await wrote(lead, project.id, 'The lead asks', 600)
    await replied(member, asked, 'An answer', 500)
    const heard: string[] = []
    listen(lead.id, [personTopic(lead.id)], () => heard.push('lead'))
    listen(stranger.id, [personTopic(stranger.id)], () => heard.push('stranger'))
    listen(member.id, [project.id], () => heard.push('channel'))
    expect(
      await sendMessage(creator, project.id, 'Another answer', undefined, { thread: asked.id }),
    ).toBe('sent')
    expect(heard.sort()).toEqual(['channel', 'lead'])
    // Whoever wrote in it hears of it while they open its channel, and nothing more once they
    // left the group (M 4.4) or were taken out of the hub.
    await replied(manager, asked, 'A third answer', 400)
    listen(member.id, [personTopic(member.id)], () => heard.push('member'))
    listen(manager.id, [personTopic(manager.id)], () => heard.push('manager'))
    heard.length = 0
    expect(
      await sendMessage(creator, project.id, 'A fourth', undefined, { thread: asked.id }),
    ).toBe('sent')
    expect(heard.sort()).toEqual(['channel', 'lead', 'manager', 'member'])
    expect(await leave(member, team.slug, 'member')).not.toBeNull()
    expect(await takeOut(admin, manager.id)).toBe(true)
    // (That the member left is a line in the channel, which its page heard of.)
    heard.length = 0
    expect(await sendMessage(creator, project.id, 'A fifth', undefined, { thread: asked.id })).toBe(
      'sent',
    )
    expect(heard.sort()).toEqual(['channel', 'lead'])
  })
})

describe('a task’s discussion (the prototype’s Spec 8; M 8)', () => {
  let tasks: { id: string }[]
  beforeEach(async () => {
    tasks = await Promise.all(
      ['Book a room', 'Design the poster'].map((title, index) =>
        prisma.task.create({ data: { groupId: project.id, position: index + 1, title } }),
      ),
    )
  })

  it('begins a task’s thread with the first message linked to it, and answers it with the next, also in the channel', async () => {
    expect(
      await sendMessage(member, project.id, 'Two rooms to look at', undefined, {
        task: tasks[0].id,
      }),
    ).toBe('sent')
    expect(
      await sendMessage(creator, project.id, 'St. Mark’s', undefined, { task: tasks[0].id }),
    ).toBe('sent')
    const channel = (await getChannel(member, project.id))!
    expect(channel.tasks.map(({ title, who, done }) => [title, who, done])).toEqual([
      ['Book a room', null, false],
      ['Design the poster', null, false],
    ])
    expect(
      channel.messages.map(({ text, task, repliedTo }) => [text, task, repliedTo?.title]),
    ).toEqual([
      ['Two rooms to look at', { title: 'Book a room', number: 1 }, undefined],
      ['St. Mark’s', null, 'Book a room'],
    ])
    expect(await thread(member, project.id, channel.messages[0].id)).toEqual(['St. Mark’s'])
    // A task of another project, or none that is there: a plain message.
    const elsewhere = await createGroup({
      kind: 'project',
      byApplication: false,
      slug: 'elsewhere',
    })
    const theirs = await prisma.task.create({
      data: { groupId: elsewhere.id, position: 1, title: 'Theirs' },
    })
    expect(await sendMessage(member, project.id, 'Plain', undefined, { task: theirs.id })).toBe(
      'sent',
    )
    expect(await sendMessage(member, project.id, 'Plain too', undefined, { task: 'gone' })).toBe(
      'sent',
    )
    expect(
      (await getChannel(member, project.id))!.messages
        .slice(2)
        .map(({ task, repliedTo }) => [task, repliedTo]),
    ).toEqual([
      [null, null],
      [null, null],
    ])
  })

  it('has one thread per task, also of two first messages at one moment', async () => {
    await Promise.all(
      [member, creator, manager].map((person) =>
        sendMessage(person, project.id, `From ${person.name}`, undefined, { task: tasks[1].id }),
      ),
    )
    const firsts = await prisma.message.findMany({ where: { taskId: tasks[1].id, threadId: null } })
    expect(firsts).toHaveLength(1)
    expect(
      await prisma.message.count({ where: { threadId: firsts[0].id, alsoInChannel: true } }),
    ).toBe(2)
  })

  it('keeps a task’s thread when the task moves, and as a plain one once it is removed', async () => {
    await sendMessage(member, project.id, 'About the poster', undefined, { task: tasks[1].id })
    expect(await moveTask(creator, tasks[1].id, -1)).not.toBeNull()
    expect((await getChannel(member, project.id))!.messages[0].task).toEqual({
      title: 'Design the poster',
      number: 1,
    })
    expect(await removeTask(creator, tasks[1].id)).not.toBeNull()
    const [plain] = (await getChannel(member, project.id))!.messages
    expect(plain).toMatchObject({ text: 'About the poster', task: null })
    // A message linked to it no more answers that thread: it begins none.
    expect(
      await sendMessage(member, project.id, 'Still the poster', undefined, { task: tasks[1].id }),
    ).toBe('sent')
    expect(await prisma.message.count({ where: { threadId: plain.id } })).toBe(0)
  })
})

describe('the hub’s own lines (M 11; the prototype’s Spec 11)', () => {
  /** Whom the lines that somebody joined name, in the channel of the group with this id. */
  const joined = async (groupId: string) =>
    (
      await prisma.message.findMany({
        where: { line: 'joined', conversation: { groupId } },
        orderBy: { createdAt: 'asc' },
        select: { person: { select: { name: true } } },
      })
    ).map(({ person }) => person?.name)

  it('writes that somebody joined, once each time they become a member, whatever makes them one', async () => {
    const national = await createGroup({ kind: 'national_team', slug: 'national', leadId: lead.id })
    await createMembership(lead.id, national.id, 'member')
    await noteSwitch()
    // Join, of what anybody joins: once, and not again for a member.
    expect(await joinOpen(stranger, team.slug)).not.toBeNull()
    await joinOpen(stranger, team.slug)
    expect(await joined(team.id)).toEqual(['Stranger'])
    // Accept, of an application, which makes a trial team member; who then becomes a team member is none.
    await applyTo(stranger, national.id, 'Hello')
    const application = await prisma.membership.findFirstOrThrow({
      where: { userId: stranger.id, groupId: national.id },
    })
    expect(await decide(lead, application.id, 'member')).not.toBeNull()
    expect(await makeTeamMember(lead, national.id, stranger.id)).toBe(true)
    expect(await joined(national.id)).toEqual(['Stranger'])
    // An admin's Join of what others apply to, an admin's "Add a member", a lead named.
    expect(await admitAdmin(admin, national.slug)).not.toBeNull()
    expect(await addMember(admin, national.id, member.id)).not.toBeNull()
    // A lead named among the members was one already: no line.
    expect(await setLead(admin, national.id, member.id)).toBe(true)
    expect(await joined(national.id)).toEqual(['Stranger', 'Admin', 'Member'])
    // Whoever creates a project or a local group is its first member.
    const made = await createProject(stranger, {
      name: 'Flyers',
      description: '',
      list: false,
      byApplication: false,
      template: null,
      team: null,
    })
    const flyers = await prisma.group.findUniqueOrThrow({ where: { slug: made!.slug } })
    expect(await joined(flyers.id)).toEqual(['Stranger'])
    const community = await createCommunity(admin, {
      town: 'Albuquerque',
      state: 'NM',
      description: '',
    })
    expect(await joined(community!.id)).toEqual(['Admin'])
    // An admin's "New national team", with them as its lead; a direct link to a project, which lets
    // in whoever opens it, and makes them a member of it.
    const lobbying = await addGroup(admin, added('national_team'), { name: 'Lobbying' })
    expect(await joined(lobbying!.id)).toEqual(['Admin'])
    await prisma.directLink.create({
      data: {
        token: 'a-link',
        label: 'Calls',
        groupId: calls.id,
        lastDay: new Date('2099-01-01'),
        createdById: admin.id,
      },
    })
    const newcomer = await createPerson({ name: 'Newcomer', standing: 'signed_up' })
    expect(await enterByLink(newcomer, 'a-link')).not.toBeNull()
    expect(await joined(calls.id)).toEqual(['Newcomer'])
    // Whoever leaves and comes back joins again.
    await leave(stranger, team.slug, 'member')
    await joinOpen(stranger, team.slug)
    expect(await joined(team.id)).toEqual(['Stranger', 'Stranger'])
    // The line names them, with their town, and stands in the channel at the moment they joined.
    const [line] = (await getChannel(lead, team.id))!.messages
    expect(line).toMatchObject({
      author: null,
      text: '',
      line: { kind: 'joined', about: { id: stranger.id } },
    })
  })

  it('writes none for whoever is outside the hub, in what has no channel or has ended, nor while the switch gives them no messaging', async () => {
    await noteSwitch()
    const invited = await createPerson({ name: 'Invited', standing: 'invited' })
    await createMembership(invited.id, team.id, 'member')
    const vacancy = await createGroup({ kind: 'vacancy', slug: 'a-vacancy' })
    const template = await createGroup({ kind: 'project', template: true, slug: 'a-template' })
    const ended = await createGroup({
      kind: 'project',
      byApplication: false,
      slug: 'ended',
      ended: 'done',
    })
    for (const { id } of [vacancy, template, ended])
      await createMembership(stranger.id, id, 'member')
    expect(await prisma.message.count()).toBe(0)
    // The switch (M 34), as it stood at the hub's last start, as `hasMessaging` has it.
    const named = await createPerson({ name: 'Named', email: 'named@example.com' })
    for (const [position, expected] of [
      ['off', []],
      ['some', ['Admin', 'Named']],
      ['everyone', ['Admin', 'Named', 'Stranger']],
    ] as const) {
      await prisma.message.deleteMany()
      await prisma.membership.deleteMany({
        where: { groupId: calls.id, userId: { not: member.id } },
      })
      vi.stubEnv('MESSAGING', position)
      vi.stubEnv('MESSAGING_FOR', 'named@example.com')
      await noteSwitch()
      for (const person of [admin, named, stranger]) {
        await createMembership(person.id, calls.id, 'member')
        expect(
          (await joined(calls.id)).includes(person.name),
          `${person.name} at ${position}`,
        ).toBe(hasMessaging(person))
      }
      expect(await joined(calls.id)).toEqual(expected)
    }
  })

  it('writes that a task was done, from its page and from its form, once where it went from open to done', async () => {
    const [own, other] = await Promise.all(
      ['Book a room', 'Design the poster'].map((title, index) =>
        prisma.task.create({
          data: {
            groupId: project.id,
            position: index + 1,
            title,
            people: { create: { userId: member.id } },
          },
        }),
      ),
    )
    expect(await setTaskDone(member, own.id, true, 'Booked')).not.toBeNull()
    // Again: no second line, and not when it is not done again.
    expect(await setTaskDone(member, own.id, true, 'Booked, really')).not.toBeNull()
    expect(await setTaskDone(member, own.id, false)).not.toBeNull()
    expect(await updateTask(manager, other.id, { done: true })).not.toBeNull()
    expect(
      await updateTask(manager, other.id, { done: true, title: 'Design the posters' }),
    ).not.toBeNull()
    const lines = (await getChannel(creator, project.id))!.messages
    expect(
      lines.map(({ line, task }) => [
        line?.kind,
        line && 'about' in line ? line.about.name : '',
        task,
      ]),
    ).toEqual([
      ['done', 'Member', { title: 'Book a room', number: 1 }],
      ['done', 'Manager', { title: 'Design the poster', number: 2 }],
    ])
    // It counts for everyone but whom it names, as a message does; the line that somebody joined counts for nobody (M 2.6).
    expect((await unread(creator))['Movie night']).toBe(2)
    expect((await unread(member))['Movie night']).toBe(1)
    await noteSwitch()
    await joinOpen(stranger, project.slug)
    expect((await unread(creator))['Movie night']).toBe(2)
    // A task removed leaves its line, by its title as it was, which leads nowhere.
    await removeTask(creator, own.id)
    expect((await getChannel(creator, project.id))!.messages[0].task).toEqual({
      title: 'Book a room',
      number: null,
    })
    // Whoever has no messaging marks a task done without a line.
    vi.stubEnv('MESSAGING', 'off')
    await updateTask(manager, other.id, { done: false })
    await updateTask(manager, other.id, { done: true })
    expect(await prisma.message.count({ where: { line: 'done' } })).toBe(2)
  })

  it('tells a task’s people what is done to it, in its thread where it has one, and nobody else (the vault’s item "map the hub’s triggers and notifications as a flowchart", Decided changes, 1)', async () => {
    // Of a project whose lead is none of its people (`LEAD`: its team's, who is not in it).
    await prisma.group.update({ where: { id: project.id }, data: { creatorId: null } })
    const task = { title: 'Book a room', body: '', people: [member.id], several: true }
    expect(await addTask(manager, project.id, task)).toBe(true)
    const { id } = await prisma.task.findFirstOrThrow({ where: { title: 'Book a room' } })
    // Given as it is added: with no thread yet, the line stands alone in the channel, and counts
    // for whom it mentions alone.
    const [given] = (await getChannel(member, project.id))!.messages
    expect(given).toMatchObject({
      line: { kind: 'given', about: { id: manager.id }, people: ['Member'], forMe: true },
      task: { title: 'Book a room', number: 1 },
    })
    expect((await unread(member))['Movie night']).toBe(1)
    expect((await unread(creator))['Movie night']).toBe(0)
    // Its discussion begun, what follows goes into its thread: whoever claims it beside them and
    // gives it back, a new due date, whom it is taken off and given to; a new text tells nobody.
    expect(await sendMessage(stranger, project.id, 'Which room?', undefined, { task: id })).toBe(
      null,
    )
    expect(await sendMessage(creator, project.id, 'Which room?', undefined, { task: id })).toBe(
      'sent',
    )
    expect(await takeTask(creator, id)).not.toBeNull()
    expect(await giveTaskBack(creator, id)).not.toBeNull()
    expect(await updateTask(manager, id, { due: '2026-12-20' })).not.toBeNull()
    expect(await updateTask(manager, id, { due: '2026-12-20', body: 'The big one' })).not.toBeNull()
    // Its replies, each of which mentions them (a thread's first message counts in the channel).
    expect(await listTaskTalks(member, project.id)).toEqual({ [id]: { count: 4, unread: 3 } })
    expect(await listTaskTalks(creator, project.id)).toEqual({ [id]: { count: 4, unread: 0 } })
    expect(await updateTask(manager, id, { people: [creator.id] })).not.toBeNull()
    expect(await removeTask(manager, id)).not.toBeNull()
    const lines = await prisma.message.findMany({
      where: { line: { not: null } },
      select: {
        line: true,
        threadId: true,
        person: { select: { name: true } },
        mentions: { select: { user: { select: { name: true } } } },
      },
    })
    expect(
      lines
        .map(({ line, threadId, person, mentions }) =>
          [
            line,
            threadId ? 'thread' : 'channel',
            person?.name,
            ...mentions.map(({ user }) => user.name),
          ].join(' '),
        )
        .sort(),
    ).toEqual([
      'claimed thread Creator Member',
      'due_changed thread Manager Member',
      'given channel Manager Member',
      'given thread Manager Creator',
      'given_back thread Creator Member',
      'removed thread Manager Creator',
      'taken_off thread Manager Member',
    ])
    // Whoever claims a task nobody else has tells nobody, nor does whoever has no messaging.
    expect(await addTask(manager, project.id, { title: 'Bring snacks', body: '' })).toBe(true)
    const snacks = await prisma.task.findFirstOrThrow({ where: { title: 'Bring snacks' } })
    expect(await takeTask(member, snacks.id)).not.toBeNull()
    vi.stubEnv('MESSAGING', 'off')
    expect(await updateTask(manager, snacks.id, { due: '2026-12-21' })).not.toBeNull()
    expect(await prisma.message.count({ where: { line: { not: null } } })).toBe(7)
  })

  it('tells a group’s lead, whom its applications go to, every line of its channel but what they did, on "Everything else" (the vault’s item "map the hub’s triggers and notifications as a flowchart", Decided changes, 4)', async () => {
    await noteSwitch()
    // The local group's lead; of Movie night, which has none, its creator. That somebody joined
    // counts for them alone.
    await createMembership(stranger.id, team.id, 'member')
    await createMembership(stranger.id, project.id, 'member')
    expect(await unread(lead)).toMatchObject({ Asheville: 1 })
    expect(await unread(creator)).toMatchObject({ Asheville: 0, 'Movie night': 1 })
    expect(await unread(manager)).toMatchObject({ Asheville: 0, 'Movie night': 0 })
    // What is done to a task: a claim and a give-back that tell nobody else are written for
    // them, but their own; whoever is not the lead counts what mentions them alone.
    const room = { title: 'Book a room', body: '', people: [member.id] }
    expect(await addTask(manager, project.id, room)).toBe(true)
    expect(await addTask(manager, project.id, { title: 'Bring snacks', body: '' })).toBe(true)
    const snacks = await prisma.task.findFirstOrThrow({ where: { title: 'Bring snacks' } })
    expect(await takeTask(member, snacks.id)).not.toBeNull()
    expect(await giveTaskBack(member, snacks.id)).not.toBeNull()
    expect(await takeTask(creator, snacks.id)).not.toBeNull()
    const lines = async (person: Person) =>
      (await getChannel(person, project.id))!.messages.map(({ line }) =>
        line ? `${line.kind} ${line.forMe}` : null,
      )
    expect(await lines(creator)).toEqual([
      'joined true',
      'given true',
      'claimed true',
      'given_back true',
    ])
    expect(await lines(manager)).toEqual([
      'joined false',
      'given false',
      'claimed false',
      'given_back false',
    ])
    expect(await unread(creator)).toMatchObject({ 'Movie night': 4 })
    expect(await unread(member)).toMatchObject({ 'Movie night': 1 })
    expect(await unread(manager)).toMatchObject({ 'Movie night': 0 })
    // Whoever leaves of their own accord is a line, in the team's channel and in that of its
    // project they left with it; whoever is removed, none.
    expect(await leave(stranger, team.slug, 'member')).not.toBeNull()
    expect(await removeMember(lead, team.id, manager.id)).toBe(true)
    const left = await prisma.message.findMany({
      where: { line: 'left' },
      select: { person: { select: { name: true } }, conversation: { select: { groupId: true } } },
    })
    expect(left.map(({ person, conversation }) => [person?.name, conversation.groupId])).toEqual(
      expect.arrayContaining([
        ['Stranger', team.id],
        ['Stranger', project.id],
      ]),
    )
    expect(left).toHaveLength(2)
    expect(await unread(lead)).toMatchObject({ Asheville: 2 })
    expect(await unread(creator)).toMatchObject({ Asheville: 0, 'Movie night': 5 })
    expect(await unread(member)).toMatchObject({ Asheville: 0, 'Movie night': 1 })
    // Their emails: none soon, by default, but the morning's, with every line.
    await claimEmails(new Date(Date.now() + 10 * 60_000))
    expect(
      await prisma.messageEmail.count({ where: { userId: { in: [lead.id, creator.id] } } }),
    ).toBe(0)
    await claimEmails(new Date(Date.now() + 2 * 86_400_000))
    const said = async (person: Person) => {
      const email = await prisma.messageEmail.findFirstOrThrow({ where: { userId: person.id } })
      return (await readEmail(person, email.id))!.messages.map(({ line }) => line)
    }
    expect(await said(lead)).toEqual([
      { kind: 'joined', who: 'Stranger' },
      { kind: 'left', who: 'Stranger' },
    ])
    expect(await said(creator)).toEqual([
      { kind: 'joined', who: 'Stranger' },
      { kind: 'given', who: 'Manager', task: 'Book a room', people: ['Member'] },
      { kind: 'claimed', who: 'Member', task: 'Bring snacks', people: [] },
      { kind: 'given_back', who: 'Member', task: 'Bring snacks', people: [] },
      { kind: 'left', who: 'Stranger' },
    ])
  })
})

describe('what deleting an account keeps of a thread (M 2.5, 6)', () => {
  it('keeps their first messages and replies with their words and replies, under "Deleted account", and takes the lines about them', async () => {
    const answered = await wrote(member, team.id, 'Answered', 600)
    const alone = await wrote(member, team.id, 'Only mine below', 500)
    const answer = await replied(lead, answered, 'An answer', 400)
    await replied(member, alone, 'My own reply', 300)
    await markRead(lead, answered.id, true)
    await markRead(member, answered.id, true)
    await noteSwitch()
    await prisma.membership.deleteMany({ where: { userId: member.id, groupId: calls.id } })
    await joinOpen(member, calls.slug)
    expect((await ownAccount(member))?.rows).toMatchObject({ messages: 3, hubLines: 1 })
    expect(await deleteOwnAccount(member)).toBe(true)
    const [first, second] = (await getChannel(lead, team.id))!.messages
    expect(first).toMatchObject({
      id: answered.id,
      author: null,
      text: 'Answered',
      byDeletedAccount: true,
    })
    expect(first.replies).toMatchObject({ count: 1, who: ['Lead'], last: 'Lead' })
    expect(second).toMatchObject({ id: alone.id, text: 'Only mine below', byDeletedAccount: true })
    expect(second.replies).toMatchObject({ count: 1, who: [], last: 'Deleted account' })
    expect(await thread(lead, team.id, alone.id)).toEqual(['My own reply'])
    expect(await prisma.message.count({ where: { line: 'joined' } })).toBe(0)
    expect(await prisma.threadRead.count()).toBe(1)
    expect(await historyNaming(member.id)).toBe(0)
    for (const words of ['Answered', 'Only mine below', 'My own reply']) {
      expect(await historySaying(words), words).toBe(0)
    }
    // It is answered and reacted to as any message, and stays when the last answer to it goes;
    // nobody edits it.
    expect(await deleteMessage(lead, answer.id)).toBe(true)
    expect(await texts(lead, team.id)).toEqual(['Answered', 'Only mine below'])
    expect(await react(lead, answered.id, '👍', true)).toBe(true)
    expect(await sent(lead, team.id, 'Another answer', { thread: answered.id })).toBeTruthy()
    expect(await thread(lead, team.id, answered.id)).toEqual(['Another answer'])
    expect(await editMessage(lead, answered.id, 'Changed')).toBeNull()
    expect(await shown(lead, team.id, answered.id)).toMatchObject({
      text: 'Answered',
      reactions: [{ emoji: '👍', count: 1, mine: true }],
    })
    // Whoever administers the hub takes one out with the command, which leaves "Message deleted"
    // where it has replies, and nothing of it in history.
    expect(await takeOutMessage(alone.id)).toMatchObject({ author: null, answered: true })
    expect(await shown(lead, team.id, alone.id)).toMatchObject({
      author: null,
      byDeletedAccount: false,
      text: '',
    })
    expect(await historySaying('Only mine below')).toBe(0)
  })
})

/** A message of the person's, sent through the hub, by its id: what the box made for it. */
async function sent(
  person: Person,
  groupId: string,
  text: string,
  to: Parameters<typeof sendMessage>[4] = {},
) {
  const key = crypto.randomUUID()
  expect(await sendMessage(person, groupId, text, key, to)).toBe('sent')
  return key
}

/** The message with this id as the person's page of the channel shows it. */
const shown = async (person: Person, groupId: string, id: string) =>
  (await getChannel(person, groupId))?.messages.find((message) => message.id === id) ?? null

describe('rule 58: a message is edited and deleted by its author alone, and reacted to', () => {
  it('lets its author edit it where they write, as "(edited)", and nobody else; the same text or none changes nothing', async () => {
    const id = await sent(member, team.id, 'Thursday at 7')
    expect(await editMessage(member, id, 'Thursday at 7:30')).toBe('edited')
    expect(await shown(lead, team.id, id)).toMatchObject({ text: 'Thursday at 7:30', edited: true })
    // Whoever manages the channel edits nothing of anybody's (M 4.3).
    for (const person of [lead, creator, admin, stranger]) {
      expect(await editMessage(person, id, 'Changed'), person.name).toBeNull()
    }
    expect(await editMessage(member, id, '')).toBeNull()
    expect(await editMessage(member, id, 'Thursday at 7:30')).toBe('edited')
    expect((await shown(member, team.id, id))?.text).toBe('Thursday at 7:30')
    // Nobody edits in a project that has ended (M 4.5), nor in a DM whose other has no messaging.
    const there = await sent(member, project.id, 'Before the end')
    expect(await endProject(creator, project.slug, 'done')).toBeTruthy()
    expect(await editMessage(member, there, 'After the end')).toBe('ended')
    expect(await sendDm(member, stranger.id, 'To you')).toBe('sent')
    const [dm] = await prisma.message.findMany({ where: { text: 'To you' } })
    expect(await editMessage(stranger, dm.id, 'Not mine')).toBeNull()
    expect(await editMessage(member, dm.id, 'To you, again')).toBe('edited')
    await prisma.user.update({ where: { id: stranger.id }, data: { standing: 'signed_up' } })
    expect(await editMessage(member, dm.id, 'Too late')).toBeNull()
    expect(await dmTexts(member, stranger)).toEqual(['To you, again'])
    // History keeps what it said before (M 27).
    const said = await prisma.$queryRaw<{ text: string }[]>`
      SELECT before->>'text' AS text FROM history WHERE table_name = 'messages' AND op = 'UPDATE'
      ORDER BY id`
    expect(said.map(({ text }) => text)).toEqual(['Thursday at 7', 'To you'])
  })

  it('lets its author delete it, also in a project that has ended, and nobody else, whoever manages the group and an admin neither', async () => {
    const mine = await sent(member, team.id, 'Mine')
    const theirs = await sent(creator, team.id, 'Theirs')
    const lead_s = await sent(lead, team.id, 'The lead’s')
    // Nobody but its author (Simon, 2026-12-01): not the team's lead, who manages it, nor an
    // admin, who manages every group, nor a member.
    for (const [person, id] of [
      [member, lead_s],
      [stranger, mine],
      [lead, theirs],
      [admin, lead_s],
      [admin, mine],
    ] as const) {
      expect(await deleteMessage(person, id), person.name).toBe(false)
    }
    expect(await texts(member, team.id)).toEqual(['Mine', 'Theirs', 'The lead’s'])
    expect(await deleteMessage(member, mine)).toBe(true)
    expect(await deleteMessage(lead, lead_s)).toBe(true)
    expect(await texts(member, team.id)).toEqual(['Theirs'])
    // In a project that has ended, its author's still, and neither its manager's nor its team's
    // lead's.
    const ended = await sent(member, project.id, 'In the project')
    const other = await sent(creator, project.id, 'By its creator')
    await endProject(creator, project.slug, 'done')
    expect(await deleteMessage(manager, ended)).toBe(false)
    expect(await deleteMessage(lead, other)).toBe(false)
    expect(await deleteMessage(member, ended)).toBe(true)
    expect(await deleteMessage(creator, other)).toBe(true)
    expect(await texts(member, project.id)).toEqual([])
    // A DM: its author's alone, also once the other has no messaging.
    expect(await sendDm(member, stranger.id, 'Between us')).toBe('sent')
    const [dm] = await prisma.message.findMany({ where: { text: 'Between us' } })
    expect(await deleteMessage(stranger, dm.id)).toBe(false)
    await prisma.user.update({ where: { id: stranger.id }, data: { standing: 'signed_up' } })
    expect(await deleteMessage(member, dm.id)).toBe(true)
    expect(await prisma.message.count({ where: { conversation: { groupId: null } } })).toBe(0)
    // The hub's own lines are nobody's to delete.
    await noteSwitch()
    await joinOpen(stranger, calls.slug)
    await prisma.user.update({ where: { id: stranger.id }, data: { standing: 'member' } })
    const line = await prisma.message.findFirst({ where: { line: { not: null } } })
    if (line) expect(await deleteMessage(admin, line.id)).toBe(false)
  })

  it('leaves "Message deleted" where a thread’s first message had replies, with its replies and its task, and nothing of what it said or who reacted', async () => {
    const [task] = await prisma.task.createManyAndReturn({
      data: [{ groupId: project.id, position: 1, title: 'Book a room' }],
    })
    const first = await sent(member, project.id, '@Creator could you call St. Mark’s?', {
      task: task.id,
    })
    expect(await react(creator, first, '👍', true)).toBe(true)
    const reply = await sent(creator, project.id, 'Will do', { thread: first })
    expect(await deleteMessage(member, first)).toBe(true)
    const kept = await shown(creator, project.id, first)
    expect(kept).toMatchObject({
      author: null,
      text: '',
      mentions: [],
      reactions: [],
      edited: false,
      task: { title: 'Book a room' },
      replies: { count: 1 },
    })
    expect(await thread(creator, project.id, first)).toEqual(['Will do'])
    expect(await prisma.mention.count()).toBe(0)
    // Its author's no more: nobody edits or reacts to it, and it can be deleted no more.
    expect(await editMessage(member, first, 'Back')).toBeNull()
    expect(await react(creator, first, '🎉', true)).toBe(false)
    // With its last reply it goes whole, and its thread with it.
    expect(await deleteMessage(creator, reply)).toBe(true)
    expect(await prisma.message.count({ where: { conversation: { groupId: project.id } } })).toBe(0)
    // A reply deleted leaves a first message that is there as it is.
    const root = await sent(member, project.id, 'Who brings snacks?')
    const one = await sent(creator, project.id, 'Me', { thread: root })
    expect(await deleteMessage(creator, one)).toBe(true)
    expect(await shown(member, project.id, root)).toMatchObject({
      text: 'Who brings snacks?',
      replies: null,
    })
    // A first message without replies goes whole; what it said stays in history (M 27).
    expect(await deleteMessage(member, root)).toBe(true)
    expect(await texts(member, project.id)).toEqual([])
    const removed = await prisma.$queryRaw<{ text: string }[]>`
      SELECT before->>'text' AS text FROM history WHERE table_name = 'messages' AND op = 'DELETE'
      ORDER BY id`
    expect(removed.map(({ text }) => text)).toContain('Who brings snacks?')
  })

  it('is taken out by whoever administers the hub, any message by its id, a channel’s or a DM’s, as its author’s Delete takes it', async () => {
    const first = await sent(member, team.id, 'Reported')
    await sent(lead, team.id, 'An answer', { thread: first })
    const plain = await sent(creator, team.id, 'Asked to go')
    expect(await sendDm(member, stranger.id, 'Between us')).toBe('sent')
    const [dm] = await prisma.message.findMany({ where: { text: 'Between us' } })
    // What it is, without its words; a dry run deletes nothing.
    expect(await takeOutMessage(first, true)).toEqual({
      channel: 'Asheville',
      author: { name: member.name, email: member.email },
      at: expect.any(Date),
      answered: true,
    })
    expect(await texts(lead, team.id)).toEqual(['Reported', 'Asked to go'])
    // Answered, it leaves "Message deleted" with its replies (M 2.5); else it goes whole.
    expect(await takeOutMessage(first)).toMatchObject({ answered: true })
    expect(await shown(lead, team.id, first)).toMatchObject({ author: null, text: '' })
    expect(await thread(lead, team.id, first)).toEqual(['An answer'])
    expect(await takeOutMessage(plain)).toMatchObject({ channel: 'Asheville', answered: false })
    expect(await takeOutMessage(dm.id)).toMatchObject({ channel: null, answered: false })
    expect(await dmTexts(member, stranger)).toEqual([])
    // Nothing of a message deleted already, of the hub's line, or of an id nobody has.
    expect(await takeOutMessage(first)).toBeNull()
    expect(await takeOutMessage(crypto.randomUUID())).toBeNull()
    await noteSwitch()
    await joinOpen(stranger, calls.slug)
    const line = await prisma.message.findFirst({ where: { line: { not: null } } })
    if (line) expect(await takeOutMessage(line.id)).toBeNull()
  })

  it('takes reactions of the standard emoji from whoever writes there, once each, which the message shows with who', async () => {
    const id = await sent(lead, team.id, 'Wednesday at 7, at my place')
    expect(await react(member, id, '👍', true)).toBe(true)
    expect(await react(member, id, '👍', true)).toBe(true)
    expect(await react(creator, id, '👍', true)).toBe(true)
    expect(await react(creator, id, '🎉', true)).toBe(true)
    expect((await shown(member, team.id, id))?.reactions).toEqual([
      { emoji: '👍', count: 2, mine: true, who: ['Member', 'Creator'] },
      { emoji: '🎉', count: 1, mine: false, who: ['Creator'] },
    ])
    expect(await react(member, id, '👍', false)).toBe(true)
    expect((await shown(member, team.id, id))?.reactions).toEqual([
      { emoji: '👍', count: 1, mine: false, who: ['Creator'] },
      { emoji: '🎉', count: 1, mine: false, who: ['Creator'] },
    ])
    // Not an emoji of the picker's (a skin tone, a flag, a word), nor from whoever does not write
    // there: somebody outside the channel, a project that has ended (M 4.5).
    for (const emoji of ['👍🏽', '🇺🇸', 'yes', ''])
      expect(await react(member, id, emoji, true)).toBe(false)
    expect(await react(stranger, id, '👍', true)).toBe(false)
    const there = await sent(member, project.id, 'In the project')
    await endProject(creator, project.slug, 'done')
    expect(await react(creator, there, '👍', true)).toBe(false)
    expect(await prisma.reaction.count()).toBe(2)
    // In a DM, its two people; a reaction is in history (M 27).
    expect(await sendDm(member, stranger.id, 'Hi')).toBe('sent')
    const [dm] = await prisma.message.findMany({ where: { text: 'Hi' } })
    expect(await react(stranger, dm.id, '❤️', true)).toBe(true)
    expect((await getDm(member, stranger.id))?.messages[0].reactions).toEqual([
      { emoji: '❤️', count: 1, mine: false, who: ['Stranger'] },
    ])
    // Four added, one taken away; the second 👍 of the same person added nothing.
    expect(await prisma.history.count({ where: { table: 'reactions' } })).toBe(5)
  })

  it('tells whoever has the conversation on a page of an edit, a deletion and a reaction', async () => {
    const id = await sent(lead, team.id, 'Wednesday')
    const heard: string[] = []
    for (const person of [member, stranger]) {
      listen(person.id, (await listWatched(person, null))!, () => heard.push(person.name))
    }
    await react(member, id, '👍', true)
    await editMessage(lead, id, 'Wednesday at 7')
    await deleteMessage(lead, id)
    expect(heard).toEqual(['Member', 'Member', 'Member'])
  })
})

describe('rule 59: a mention is of one person in the channel, and `@channel` comes from whoever manages its group', () => {
  it('mentions by @ and a name only one of them has, or as the box picked it, fixed when it is sent', async () => {
    const dana = await createPerson({ name: 'Dana Ruiz' })
    const other = await createPerson({ name: 'Dana Brooks' })
    for (const person of [dana, other]) await createMembership(person.id, team.id, 'member')
    const mentioned = async (id: string) =>
      (await prisma.mention.findMany({ where: { messageId: id }, select: { userId: true } })).map(
        ({ userId }) => userId,
      )
    expect(await mentioned(await sent(member, team.id, '@Lead and @creator, Wednesday?'))).toEqual([
      lead.id,
      creator.id,
    ])
    // Two Danas: the box puts in the name as everyone reads it (rule 6), "Dana B.", for each of
    // them as for anybody else, the team's lead too, who reads it whole; by the first name,
    // nobody; by that name, or picked by the box, the one. Their last names typed in mention
    // nobody, so that no text tells whether a last name is right.
    for (const reader of [member, dana, lead]) {
      const offered = (await getChannel(reader, team.id))?.mentionable
      expect(offered?.find(({ id }) => id === other.id)).toMatchObject({
        name: 'Dana B.',
        written: 'Dana B.',
      })
      expect(offered?.find(({ id }) => id === creator.id)?.written).toBe('Creator')
    }
    expect(await mentioned(await sent(member, team.id, '@Dana can you?'))).toEqual([])
    expect(await mentioned(await sent(member, team.id, '@Dana R. can you?'))).toEqual([dana.id])
    expect(await mentioned(await sent(member, team.id, '@Dana Ruiz can you?'))).toEqual([])
    expect(
      await mentioned(await sent(member, team.id, '@Dana can you?', { mentions: [other.id] })),
    ).toEqual([other.id])
    // Not whoever the text does not name, nor somebody outside the channel, nor the writer, nor
    // an address, nor a word that goes on ("@Leader").
    const nobody = await sent(
      member,
      team.id,
      'Ask lead@example.org, @Leader, @Member, @Stranger',
      {
        mentions: [stranger.id, admin.id, dana.id],
      },
    )
    expect(await mentioned(nobody)).toEqual([])
    // An edit mentions nobody anew (M 9).
    const id = await sent(member, team.id, '@Lead, the key')
    await editMessage(member, id, '@Creator, the key')
    expect(await mentioned(id)).toEqual([lead.id])
    expect(await shown(member, team.id, id)).toMatchObject({ mentions: ['Lead'], atChannel: false })
    // A DM mentions nobody.
    expect(await sendDm(member, lead.id, '@Lead hi')).toBe('sent')
    expect(
      await prisma.mention.count({ where: { message: { conversation: { groupId: null } } } }),
    ).toBe(0)
  })

  it('takes `@channel` from whoever manages the group, also without being in it, and from anybody else as plain text', async () => {
    const lead_s = await sent(lead, team.id, '@channel Wednesday at 7')
    const member_s = await sent(member, team.id, '@channel me too')
    const admin_s = await sent(admin, team.id, 'Thanks @Channel')
    const creator_s = await sent(creator, project.id, '@channel the poster is in')
    const flags = await prisma.message.findMany({
      where: { id: { in: [lead_s, member_s, admin_s, creator_s] } },
      select: { id: true, atChannel: true },
    })
    expect(Object.fromEntries(flags.map(({ id, atChannel }) => [id, atChannel]))).toEqual({
      [lead_s]: true,
      [member_s]: false,
      [admin_s]: true,
      [creator_s]: true,
    })
    expect((await shown(member, team.id, lead_s))?.atChannel).toBe(true)
  })

  it('offers whoever is in the channel and has messaging, but the reader, and tells the reader whether they write `@channel`', async () => {
    const page = await getChannel(member, team.id)
    expect(page?.mentionable.map(({ name }) => name)).toEqual(['Creator', 'Lead', 'Manager'])
    expect(page?.manages).toBe(false)
    expect((await getChannel(lead, team.id))?.manages).toBe(true)
    expect((await getChannel(admin, team.id))?.manages).toBe(true)
    expect((await getChannel(admin, team.id))?.mentionable.map(({ name }) => name)).toEqual([
      'Creator',
      'Lead',
      'Manager',
      'Member',
    ])
    // At some, whoever has no messaging is offered to nobody (M 34).
    vi.stubEnv('MESSAGING', 'some')
    vi.stubEnv('MESSAGING_FOR', member.email)
    expect((await getChannel(admin, team.id))?.mentionable.map(({ name }) => name)).toEqual([
      'Member',
    ])
  })

  it('puts the threads somebody was mentioned in under Threads, but not by `@channel`', async () => {
    const first = await sent(lead, team.id, 'Who can bring the sign-up sheet?')
    await sent(member, team.id, '@Creator you have it, right?', { thread: first })
    const everyone = await sent(lead, team.id, '@channel Wednesday')
    await sent(member, team.id, 'I’ll be there', { thread: everyone })
    expect(await threadsOf(creator)).toEqual([['Lead: Who can bring the sign-up sheet?', 1]])
    // A mention in a thread's first message counts too, once the thread has a reply.
    const asked = await sent(member, team.id, '@Manager could you?')
    expect(await threadsOf(manager)).toEqual([])
    await sent(lead, team.id, 'Thanks', { thread: asked })
    expect(await threadsOf(manager)).toEqual([['Member: @Manager could you?', 1]])
  })
})

describe('rule 6 in messaging: a person’s name as its reader reads it (since 2026-11-30)', () => {
  it('names authors, reactions, mentions, DMs and the list as the reader reads them: a member’s whole to the lead and admins, else its first word and initial', async () => {
    member = await prisma.user.update({ where: { id: member.id }, data: { name: 'Mia Member' } })
    creator = await prisma.user.update({
      where: { id: creator.id },
      data: { name: 'Cora Creator' },
    })
    const id = await sent(creator, team.id, 'The poster?')
    expect(await react(creator, id, '👍', true)).toBe(true)
    const answer = await sent(member, team.id, '@Cora C. yes', { mentions: [creator.id] })
    expect(await sendDm(creator, member.id, 'Hi')).toBe('sent')
    // The team's lead and an admin read Cora whole; Mia, a member as Cora is, does not.
    for (const [reader, cora] of [
      [lead, 'Cora Creator'],
      [admin, 'Cora Creator'],
      [member, 'Cora C.'],
    ] as const) {
      expect(await shown(reader, team.id, id), reader.name).toMatchObject({
        author: { name: cora },
        reactions: [{ who: [cora] }],
      })
    }
    // A mention, which the box wrote as everyone reads it, is the reader's to find in the text.
    expect((await shown(lead, team.id, answer))?.mentions).toEqual(['Cora Creator'])
    expect((await shown(member, team.id, answer))?.mentions).toEqual(['Cora C.'])
    expect((await getDm(member, creator.id))?.other.name).toBe('Cora C.')
    expect(names(await dmsOf(member))).toEqual(['Cora C.'])
    // Nothing that Mia's pages are given holds Cora's last name.
    for (const read of [
      getChannel(member, team.id),
      getDm(member, creator.id),
      listConversations(member),
      listEmailSettings(member),
    ]) {
      expect(JSON.stringify(await read)).not.toContain('Creator')
    }
  })

  it('names a lead as it names anybody, and finds them still where a message holds their whole name (since 2026-12-14)', async () => {
    lead = await prisma.user.update({ where: { id: lead.id }, data: { name: 'Lea Leadbetter' } })
    const asked = await sent(member, team.id, '@Lea the key?')
    await sent(lead, team.id, 'I have it', { thread: asked })
    expect(await react(lead, asked, '👍', true)).toBe(true)
    expect(await sendDm(lead, member.id, 'Hi')).toBe('sent')
    // What the box puts in, for her team's members as for anybody.
    const offered = (await getChannel(member, team.id))?.mentionable
    expect(offered?.find(({ id }) => id === lead.id)).toMatchObject({
      name: 'Lea L.',
      written: 'Lea',
    })
    expect((await groupMessaging(stranger, team.id))?.asks).toEqual({ id: lead.id, name: 'Lea L.' })
    for (const read of [
      getChannel(member, team.id),
      getThread(member, team.id, asked),
      getDm(member, lead.id),
      listConversations(member),
      listEmailSettings(member),
      groupMessaging(stranger, team.id),
    ]) {
      const given = JSON.stringify(await read)
      expect(given).toContain('Lea L.')
      expect(given).not.toContain('Leadbetter')
    }
    // A message of before, in which an @ wrote her name whole, reads as it was typed, marks her
    // first name, and mentions her still: its thread is one she follows.
    const text = '@Lea Leadbetter, the flyers?'
    const before = await wrote(member, team.id, text)
    await prisma.mention.create({ data: { messageId: before.id, userId: lead.id } })
    expect((await shown(member, team.id, before.id))?.mentions).toEqual(['Lea L.'])
    expect(partsOf(text, ['Lea L.'], false)).toEqual([
      { kind: 'mention', text: '@Lea' },
      { kind: 'text', text: ' Leadbetter, the flyers?' },
    ])
    expect(partsOf(text, ['Lea Leadbetter'], false)[0].text).toBe('@Lea Leadbetter')
    await sent(creator, team.id, 'In my car', { thread: before.id })
    expect(await threadsOf(lead)).toContainEqual([`Member: ${text}`, 1])
  })
})

describe('rule 60: a DM’s card says what it was begun from, as the server decides it', () => {
  it('carries a team or project whose page shows to the sender on their first message after it, and only that one', async () => {
    const about = { group: project.id }
    const page = await getDm(stranger, creator.id, null, about)
    expect(page?.offered).toEqual({
      card: {
        kind: 'group',
        group: {
          id: project.id,
          name: 'Movie night',
          kind: 'project',
          slug: 'movie-night',
          template: false,
        },
        opens: true,
      },
      about,
    })
    expect(await sendDm(stranger, creator.id, 'Can I bring my kids?', undefined, about)).toBe(
      'sent',
    )
    expect(await sendDm(stranger, creator.id, 'And parking?', undefined, about)).toBe('sent')
    const [first, second] = (await getDm(creator, stranger.id))!.messages
    expect(first.card).toMatchObject({ kind: 'group', group: { name: 'Movie night' }, opens: true })
    expect(second.card).toBeNull()
    // It is offered no more, and the other person's own first message may carry it.
    expect((await getDm(stranger, creator.id, null, about))?.offered).toBeNull()
    expect((await getDm(creator, stranger.id, null, about))?.offered).not.toBeNull()
    // Not a group that the sender's page does not show (a hidden one, of which they manage
    // nothing), nor one that has no page of a team or project (a vacancy).
    await prisma.group.update({ where: { id: team.id }, data: { hidden: true } })
    expect((await getDm(stranger, lead.id, null, { group: team.id }))?.offered).toBeNull()
    expect(await sendDm(stranger, lead.id, 'About your group', undefined, { group: team.id })).toBe(
      'sent',
    )
    expect((await getDm(lead, stranger.id))?.messages[0].card).toBeNull()
    const vacancy = await createGroup({ kind: 'vacancy', slug: 'lead-a-group' })
    expect((await getDm(stranger, lead.id, null, { group: vacancy.id }))?.offered).toBeNull()
    // A card that names what the reader no longer opens names it without its page.
    expect((await getDm(creator, stranger.id))?.messages[0].card).toMatchObject({ opens: true })
    await prisma.group.update({ where: { id: project.id }, data: { hidden: true } })
    expect((await getDm(stranger, creator.id))?.messages[0].card).toMatchObject({ opens: false })
  })

  it('carries a piece of feedback for an admin who writes to its writer, and for nobody else', async () => {
    const feedback = await prisma.feedback.create({
      data: {
        userId: member.id,
        kind: 'question',
        text: 'Can I post in local groups?',
        page: '/projects',
      },
    })
    const about = { feedback: feedback.id }
    expect((await getDm(lead, member.id, null, about))?.offered).toBeNull()
    expect((await getDm(admin, stranger.id, null, about))?.offered).toBeNull()
    expect((await getDm(admin, member.id, null, about))?.offered).toMatchObject({
      card: {
        kind: 'feedback',
        id: feedback.id,
        feedback: 'question',
        text: 'Can I post in local groups?',
        opens: true,
      },
      about,
    })
    expect(await sendDm(lead, member.id, 'Answer', undefined, about)).toBe('sent')
    expect(await sendDm(admin, member.id, 'There is a guide', undefined, about)).toBe('sent')
    const cards = async (person: Person, other: Person) =>
      (await getDm(person, other.id))?.messages.map(({ card }) => card?.kind ?? null)
    expect(await cards(member, lead)).toEqual([null])
    expect(await cards(member, admin)).toEqual(['feedback'])
    // It opens on Feedback for the admin, and for its writer, who has no Feedback, in place
    // (the vault's item "let the feedback card of a message open its feedback").
    const opens = async (person: Person, other: Person) =>
      (await getDm(person, other.id))?.messages[0].card
    expect(await opens(admin, member)).toMatchObject({ id: feedback.id, opens: true })
    expect(await opens(member, admin)).toMatchObject({ id: feedback.id, opens: false })
    // Its writer deletes it: the card goes, the message stays.
    await prisma.feedback.delete({ where: { id: feedback.id } })
    expect(await cards(member, admin)).toEqual([null])
  })
})

describe('what deleting an account takes of mentions and reactions (M 6, 27)', () => {
  it('takes their reactions and the mentions of them, and their messages keep whom they mentioned, but in history', async () => {
    const theirs = await sent(member, team.id, '@Lead and @Creator, Wednesday?')
    const lead_s = await sent(lead, team.id, '@Member yes')
    await react(member, lead_s, '👍', true)
    await react(lead, theirs, '🎉', true)
    expect((await ownAccount(member))?.rows).toMatchObject({ reactions: 1, mentions: 1 })
    expect(await deleteOwnAccount(member)).toBe(true)
    // Their reaction went, the lead's on their message stays; the lead's text keeps "@Member" as
    // it was typed, and mentions nobody now.
    expect(await prisma.reaction.findMany({ select: { emoji: true } })).toEqual([{ emoji: '🎉' }])
    expect(await shown(lead, team.id, lead_s)).toMatchObject({ text: '@Member yes', mentions: [] })
    expect(await shown(lead, team.id, theirs)).toMatchObject({
      byDeletedAccount: true,
      mentions: ['Lead', 'Creator'],
      reactions: [{ emoji: '🎉', count: 1 }],
    })
    expect(await historyNaming(member.id)).toBe(0)
    // Whom their message mentioned is what they wrote: history keeps none of it (M 27).
    const kept = await prisma.$queryRaw<{ id: string }[]>`
      SELECT coalesce(after, before)->>'message_id' AS id FROM history WHERE table_name = 'mentions'`
    expect(kept).toEqual([])
    // What the others did stays theirs: the lead's message, and their reaction's history.
    expect(await prisma.history.count({ where: { table: 'reactions', op: 'INSERT' } })).toBe(1)
  })
})

describe('rule 61: what somebody is emailed of messaging is theirs to set (M 16 to 19)', () => {
  it('sets each line of a channel in their list and of their DM, and nothing of anybody else’s', async () => {
    expect(await setEmailSetting(member, { channel: team.id }, 'rest', 'never')).toBe(true)
    expect(await setEmailSetting(member, { channel: project.id }, 'mentions', 'daily')).toBe(true)
    expect(await setEmailSetting(member, { dm: stranger.id }, 'mentions', 'never')).toBe(true)
    // A DM has one line; a channel one only manages, or is not in, none at all (M 4.2).
    expect(await setEmailSetting(member, { dm: stranger.id }, 'rest', 'never')).toBe(false)
    expect(await setEmailSetting(admin, { channel: team.id }, 'rest', 'never')).toBe(false)
    expect(await setEmailSetting(stranger, { channel: team.id }, 'rest', 'never')).toBe(false)
    const dm = await prisma.conversation.findFirstOrThrow({ where: { groupId: null } })
    expect(await setEmailSetting(admin, { conversation: dm.id }, 'mentions', 'soon')).toBe(false)
    expect(await prisma.emailSetting.count({ where: { userId: { not: member.id } } })).toBe(0)
    // As the page shows it: teams, projects, the DMs that have a message; the defaults where
    // nobody chose, which are stored nowhere.
    await sendDm(stranger, member.id, 'Hi')
    expect(await listEmailSettings(member)).toEqual([
      {
        of: { channel: team.id },
        kind: 'team',
        name: 'Asheville',
        email: { mentions: 'soon', rest: 'never' },
      },
      {
        of: { channel: calls.id },
        kind: 'project',
        name: 'Calls',
        email: { mentions: 'soon', rest: 'daily' },
      },
      {
        of: { channel: project.id },
        kind: 'project',
        name: 'Movie night',
        email: { mentions: 'daily', rest: 'daily' },
      },
      {
        of: { dm: stranger.id },
        kind: 'dm',
        name: 'Stranger',
        email: { mentions: 'never', rest: null },
      },
    ])
    expect(await prisma.emailSetting.count()).toBe(3)
    expect((await getChannel(member, team.id))?.email).toEqual({ mentions: 'soon', rest: 'never' })
    // Opened by an email's link: the conversations it names that are theirs, and no others.
    const channel = await prisma.conversation.findUniqueOrThrow({ where: { groupId: team.id } })
    expect((await getEmailSettings(lead, [channel.id, dm.id]))?.map(({ name }) => name)).toEqual([
      'Asheville',
    ])
    expect(await listEmailSettings(admin)).toEqual([])
    vi.stubEnv('MESSAGING', 'off')
    expect(await listEmailSettings(member)).toBeNull()
  })

  it('reads an email for its reader alone', async () => {
    await sendMessage(lead, team.id, '@Member the banner?')
    expect(await claimEmails(new Date(Date.now() + 10 * 60_000))).toBe(1)
    const email = await prisma.messageEmail.findFirstOrThrow()
    expect((await readEmail(member, email.id))?.messages.map(({ text }) => text)).toEqual([
      '@Member the banner?',
    ])
    for (const person of [admin, lead, manager, stranger]) {
      expect(await readEmail(person, email.id)).toBeNull()
    }
  })

  it('holds, as it leaves, nothing of a project ended or a group hidden since, nor for whoever lost messaging (M 17.3)', async () => {
    await sendMessage(lead, team.id, '@Member in the team')
    await sendMessage(creator, project.id, '@Member in the project')
    await sendDm(stranger, member.id, 'In a DM')
    expect(await claimEmails(new Date(Date.now() + 10 * 60_000))).toBe(1)
    const email = await prisma.messageEmail.findFirstOrThrow()
    const holds = async (person: Person) =>
      (await readEmail(person, email.id))?.messages.map(({ text }) => text) ?? null
    expect(await holds(member)).toEqual([
      '@Member in the team',
      '@Member in the project',
      'In a DM',
    ])
    expect(await endProject(creator, project.slug, 'done')).not.toBeNull()
    expect(await holds(member)).toEqual(['@Member in the team', 'In a DM'])
    await updateSettings(admin, team.id, { hidden: true })
    expect(await holds(member)).toEqual(['In a DM'])
    vi.stubEnv('MESSAGING', 'some')
    expect(await holds(member)).toBeNull()
    vi.unstubAllEnvs()
    expect(await holds(member)).toEqual(['In a DM'])
    expect(await takeOut(admin, member.id)).toBe(true)
    expect(await holds(await fresh(member))).toBeNull()
  })

  it('goes with the person’s account, also from history; the other person’s setting of their DM stays theirs (M 6, 27)', async () => {
    await sendDm(stranger, member.id, 'Hi')
    await setEmailSetting(member, { channel: team.id }, 'rest', 'never')
    await setEmailSetting(stranger, { dm: member.id }, 'mentions', 'daily')
    await sendDm(member, stranger.id, 'Hi, unread')
    await sendMessage(lead, team.id, '@Member hello')
    await claimEmails(new Date(Date.now() + 10 * 60_000))
    expect((await ownAccount(member))?.rows).toMatchObject({ emailSettings: 1, emails: 1 })
    expect(await prisma.history.count({ where: { table: 'email_settings' } })).toBe(2)
    expect(await deleteOwnAccount(member)).toBe(true)
    expect(await prisma.emailSetting.findMany({ select: { userId: true } })).toEqual([
      { userId: stranger.id },
    ])
    expect(await prisma.messageEmail.count()).toBe(0)
    expect(await prisma.emailed.count()).toBe(0)
    expect(await historyNaming(member.id)).toBe(0)
    expect(await prisma.history.count({ where: { table: 'email_settings' } })).toBe(1)
    // A message of a deleted account is emailed to nobody: the one the stranger has not read.
    await claimEmails(new Date(Date.now() + 2 * 86_400_000))
    expect(await prisma.messageEmail.count({ where: { userId: stranger.id } })).toBe(0)
  })
})

describe('rule 62: what messaging adds to the hub’s other pages (M 31, 2.3, 34)', () => {
  it('offers a team’s and a project’s channel to whoever opens it, and anyone else a question to whom the page names', async () => {
    for (const person of [lead, member, creator, manager, admin]) {
      expect(await groupMessaging(person, team.id), person.name).toEqual({
        opens: true,
        writes: true,
        asks: null,
      })
    }
    expect(await groupMessaging(stranger, team.id)).toEqual({
      opens: false,
      writes: false,
      asks: { id: lead.id, name: 'Lead' },
    })
    // The project: its members, its creator, its team's lead and admins open it; anyone else
    // asks its creator, who started it, as it has no lead.
    for (const person of [member, creator, manager, lead, admin]) {
      expect((await groupMessaging(person, project.id))?.opens, person.name).toBe(true)
    }
    expect(await groupMessaging(stranger, project.id)).toEqual({
      opens: false,
      writes: false,
      asks: { id: creator.id, name: 'Creator' },
    })
    // A project with a lead asks its lead; one nobody started, its team's lead.
    const led = await createGroup({ kind: 'project', leadId: manager.id, creatorId: creator.id })
    expect((await groupMessaging(stranger, led.id))?.asks?.id).toBe(manager.id)
    const teams = await createGroup({ kind: 'project', byApplication: false, teamId: team.id })
    expect((await groupMessaging(stranger, teams.id))?.asks?.id).toBe(lead.id)
    // A local circle, whose channel everyone in the hub reads (56), and a project of nobody's,
    // with nobody to ask.
    const community = await createGroup({
      kind: 'local_community',
      byApplication: false,
      creatorId: member.id,
    })
    expect(await groupMessaging(stranger, community.id)).toEqual({
      opens: true,
      writes: false,
      asks: null,
    })
    const nobodys = await createGroup({ kind: 'project', byApplication: false })
    expect(await groupMessaging(stranger, nobodys.id)).toEqual({
      opens: false,
      writes: false,
      asks: null,
    })
    // Nothing of what has no channel, nor of what the person may not see.
    const template = await createGroup({ kind: 'project', template: true, creatorId: creator.id })
    expect(await groupMessaging(stranger, template.id)).toBeNull()
    expect(await groupMessaging(admin, calls.id)).toEqual({ opens: true, writes: true, asks: null })
    const everyone = await createGroup({
      kind: 'project',
      byApplication: false,
      enrolls: 'everyone',
    })
    expect(await groupMessaging(member, everyone.id)).toBeNull()
    await prisma.group.update({ where: { id: team.id }, data: { hidden: true } })
    expect(await groupMessaging(stranger, team.id)).toBeNull()
    expect(await groupMessaging(lead, team.id)).toEqual({ opens: true, writes: true, asks: null })
  })

  it('offers no question to whom has no messaging, and none of it to whoever has none', async () => {
    vi.stubEnv('MESSAGING', 'some')
    vi.stubEnv('MESSAGING_FOR', stranger.email)
    // The lead has none: there is nobody to ask.
    expect(await groupMessaging(stranger, team.id)).toEqual({
      opens: false,
      writes: false,
      asks: null,
    })
    expect(await groupMessaging(member, team.id)).toBeNull()
    vi.stubEnv('MESSAGING_FOR', `${stranger.email},${lead.email}`)
    expect((await groupMessaging(stranger, team.id))?.asks?.id).toBe(lead.id)
    vi.stubEnv('MESSAGING', 'off')
    for (const person of [admin, lead, stranger]) {
      expect(await groupMessaging(person, team.id), person.name).toBeNull()
    }
  })

  it('shows a task’s discussion, and how many messages it has, to whoever opens its channel, and to nobody else', async () => {
    const room = await prisma.task.create({
      data: { groupId: project.id, position: 1, title: 'Book a room' },
    })
    // A task without one has none yet: its first message begins it.
    expect(await getDiscussion(member, room.id)).toMatchObject({
      thread: null,
      count: 0,
      unread: 0,
      channel: { id: project.id, name: 'Movie night', ended: false, manages: false },
    })
    expect(await listTaskTalks(member, project.id)).toEqual({})
    const first = await sent(member, project.id, 'Two rooms to look at', { task: room.id })
    await sent(creator, project.id, 'St. Mark’s has one', { thread: first })
    await sent(manager, project.id, 'And the library', { thread: first, also: true })
    // The member began it, and follows it: both replies are new to them.
    expect(await listTaskTalks(member, project.id)).toEqual({ [room.id]: { count: 3, unread: 2 } })
    const discussion = (await getDiscussion(member, room.id))!
    expect(discussion).toMatchObject({ count: 3, unread: 2 })
    expect(discussion.thread?.first.text).toBe('Two rooms to look at')
    expect(discussion.thread?.replies.map(({ text }) => text)).toEqual([
      'St. Mark’s has one',
      'And the library',
    ])
    expect(discussion.channel.mentionable.map(({ name }) => name)).toEqual(['Creator', 'Manager'])
    // Read up to its first reply, the second alone is new to them: what was read counts no more.
    const [replied] = discussion.thread!.replies
    await prisma.message.update({ where: { id: first }, data: { createdAt: secondsAgo(2) } })
    await prisma.message.update({ where: { id: replied.id }, data: { createdAt: secondsAgo(1) } })
    expect(await markRead(member, replied.id, true)).toBe(true)
    expect(await listTaskTalks(member, project.id)).toEqual({ [room.id]: { count: 3, unread: 1 } })
    expect(await getDiscussion(member, room.id)).toMatchObject({ count: 3, unread: 1 })
    // Whoever only reads it, or manages the project without being in it, follows it not.
    expect(await listTaskTalks(lead, project.id)).toEqual({ [room.id]: { count: 3, unread: 0 } })
    expect((await getDiscussion(lead, room.id))?.channel.manages).toBe(true)
    expect((await getDiscussion(admin, room.id))?.count).toBe(3)
    // Nobody else reads it, nor anything of a task that is none.
    expect(await listTaskTalks(stranger, project.id)).toBeNull()
    expect(await getDiscussion(stranger, room.id)).toBeNull()
    expect(await getDiscussion(member, 'gone')).toBeNull()
    // Read, nothing of it is new.
    await markRead(member, discussion.thread!.replies[1].id, true)
    expect(await listTaskTalks(member, project.id)).toEqual({ [room.id]: { count: 3, unread: 0 } })
    vi.stubEnv('MESSAGING', 'off')
    expect(await listTaskTalks(member, project.id)).toBeNull()
    expect(await getDiscussion(member, room.id)).toBeNull()
  })

  it('counts beside the tab on every page what Messages counts, but the thread the page shows itself', async () => {
    const people = [admin, lead, member, creator, manager, stranger]
    // What Messages counts beside its tab (unreadCount in components/messages/view.tsx).
    const onMessages = async (person: Person) => {
      const list = (await listConversations(person))!
      return [...list.rows, ...list.threads].filter(({ unread }) => unread > 0).length
    }
    const alike = async () => {
      for (const person of people) {
        expect(await countUnread(person), person.name).toBe(await onMessages(person))
      }
    }
    await alike()
    const asked = await wrote(member, team.id, 'Who has a projector?', 600)
    await replied(lead, asked, 'Curtis does', 500)
    await replied(creator, asked, 'I can ask him', 400, true)
    await wroteTo(stranger, member, 'Hi', 300)
    await wrote(creator, project.id, 'The poster draft is up', 200)
    // A thread of the project, which the team's lead manages without being in it, and began.
    const theirs = await wrote(lead, project.id, 'From the team’s lead', 150)
    await replied(member, theirs, 'Answer to the lead', 100)
    // One the manager was mentioned in, and one the hub's line of the manager's task past its day
    // began, which somebody answered: theirs too (`followedOf`).
    const cables = await sent(lead, team.id, '@Manager can you bring the cables?')
    await replied(creator, { id: cables, conversationId: asked.conversationId }, 'I have some too')
    const room = await prisma.task.create({
      data: {
        groupId: project.id,
        position: 1,
        title: 'Book a room',
        people: { create: { userId: manager.id } },
      },
    })
    const line = await prisma.message.create({
      data: {
        conversationId: (
          await prisma.conversation.findUniqueOrThrow({ where: { groupId: project.id } })
        ).id,
        line: 'overdue',
        mentions: { create: { userId: manager.id } },
        taskId: room.id,
        text: 'Book a room',
        day: new Date('2026-11-25'),
        createdAt: secondsAgo(80),
      },
    })
    await replied(member, line, 'I can call the library', 60)
    await alike()
    expect((await listConversations(manager))!.threads.map(({ unread }) => unread)).toEqual([1, 1])
    // The member: the team's channel, the project's, the DM, and the thread they began.
    expect(await countUnread(member)).toBe(4)
    expect(await countUnread(member, asked.id)).toBe(3)
    // The lead: the three threads they wrote in; their channel they read by writing in it.
    expect(await countUnread(lead)).toBe(3)
    // Read, it counts no more, there and on Messages alike.
    await markRead(member, (await prisma.message.findFirstOrThrow({ where: { text: 'Hi' } })).id)
    await markRead(lead, theirs.id, true)
    const answer = await prisma.message.findFirstOrThrow({ where: { text: 'Answer to the lead' } })
    await markRead(lead, answer.id, true)
    await alike()
    expect(await countUnread(member)).toBe(3)
    expect(await countUnread(lead)).toBe(2)
    vi.stubEnv('MESSAGING', 'off')
    expect(await countUnread(member)).toBeNull()
  })

  it('offers "Message" beside whoever has messaging but the reader, wherever a page names them', async () => {
    const offered = async (viewer: Person) => {
      const names = (people: { name: string; messaging: boolean }[] | null | undefined) =>
        (people ?? []).filter(({ messaging }) => messaging).map(({ name }) => name)
      return {
        people: names(await listPeople(viewer)),
        team: names((await getTeam(viewer, team.slug))?.members),
        project: names((await getProject(viewer, project.slug))?.members),
        profile: (await getProfile(viewer, lead.id))?.messaging,
      }
    }
    expect(await offered(member)).toEqual({
      people: ['Admin', 'Creator', 'Lead', 'Manager', 'Stranger'],
      team: ['Lead', 'Creator', 'Manager'],
      project: ['Creator', 'Manager'],
      profile: true,
    })
    // Nobody is offered somebody who has none, and whoever has none is offered nobody.
    vi.stubEnv('MESSAGING', 'some')
    vi.stubEnv('MESSAGING_FOR', member.email)
    expect(await offered(member)).toEqual({
      people: ['Admin'],
      team: [],
      project: [],
      profile: false,
    })
    expect(await offered(lead)).toEqual({ people: [], team: [], project: [], profile: false })
    vi.stubEnv('MESSAGING', 'off')
    expect(await offered(admin)).toEqual({ people: [], team: [], project: [], profile: false })
  })

  it('lists a project’s members who are in the hub to anybody who opens it, also without messaging (M 2.3)', async () => {
    const outside = await createPerson({ name: 'Outside', standing: 'invited' })
    await createMembership(outside.id, calls.id, 'member')
    await createMembership(lead.id, calls.id, 'member')
    const listed = async (person: Person, slug: string) =>
      (await getProject(person, slug))?.members?.map(({ name }) => name) ?? null
    // Of the project anybody joins, who is in it and in the hub, to anybody who opens it.
    expect(await listed(stranger, calls.slug)).toEqual(['Lead', 'Member'])
    // Every project alike since 2026-12-10, when quests and collabs became projects; before, a
    // collab listed whoever was outside the hub too.
    await createMembership(outside.id, project.id, 'member')
    expect(await listed(stranger, project.slug)).toEqual(['Creator', 'Manager', 'Member'])
    // Get started, which everyone is in without a membership, lists nobody.
    await createGroup({ kind: 'project', byApplication: false, enrolls: 'everyone', slug: 'start' })
    expect(await listed(member, 'start')).toBeNull()
    // Without messaging the same (since 2026-12-10; before, a calls listed nobody then).
    vi.stubEnv('MESSAGING', 'off')
    expect(await listed(stranger, calls.slug)).toEqual(['Lead', 'Member'])
    expect(await listed(stranger, project.slug)).toHaveLength(3)
  })

  it('lets an admin answer feedback in a DM where its writer has messaging (rule 18)', async () => {
    const applicant = await createPerson({ name: 'Applicant', standing: 'applied' })
    for (const [userId, text, seconds] of [
      [member.id, 'Somebody keeps writing to me', 30],
      [applicant.id, 'How long does the review take?', 20],
      [admin.id, 'My own', 10],
    ] as const) {
      await prisma.feedback.create({
        data: { userId, kind: 'report', text, page: '/messages', createdAt: secondsAgo(seconds) },
      })
    }
    const answers = async () => (await listFeedback(admin))?.open.map(({ text, dm }) => [text, dm])
    expect(await answers()).toEqual([
      ['My own', false],
      ['How long does the review take?', false],
      ['Somebody keeps writing to me', true],
    ])
    vi.stubEnv('MESSAGING', 'some')
    vi.stubEnv('MESSAGING_FOR', '')
    expect((await answers())?.map(([, dm]) => dm)).toEqual([false, false, false])
    vi.stubEnv('MESSAGING_FOR', member.email)
    expect((await answers())?.map(([, dm]) => dm)).toEqual([false, false, true])
    vi.stubEnv('MESSAGING', 'off')
    expect((await answers())?.map(([, dm]) => dm)).toEqual([false, false, false])
  })
})
