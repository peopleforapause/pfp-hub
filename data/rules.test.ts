import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Prisma } from '@/generated/prisma/client'
import { createGroup, createMembership, createPerson, secondsAgo } from '@/test/factories'
import type { AnnouncementContent } from '@/lib/announcement'
import { hubToday } from '@/lib/days'
import { added } from '@/lib/manage'
import { getGroup, listGroups } from './groups'
import {
  addGroup,
  addRole,
  addTask,
  getManaged,
  moveTask,
  removeGroup,
  removeTask,
  setLead,
  updateContent,
  updateSettings,
  updateTask,
} from './manage'
import {
  applyTo,
  decide,
  joinOpen,
  admitAdmin,
  listApplications,
  listMembers,
  listOwnMemberships,
  leave,
  listWaiting,
  removeMember,
  undoDecision,
} from './memberships'
import { getMap } from './map'
import { deleteMessage, sendDm } from './messages'
import type { Person } from './people'
import { prisma } from './prisma'
import {
  changeAnnouncement,
  currentAnnouncements,
  draftAnnouncement,
  getAnnouncement,
  listAnnouncements,
  postAnnouncement,
  postDraft,
  removeDraft,
  setAnnouncementDone,
  takeDownAnnouncement,
} from './announcement'
import { deleteOwnAccount, ownAccount } from './deletion'
import { canConnectDiscord, discordRolesOf, linkDiscord } from './discord'
import {
  countOpenFeedback,
  feedbackToReply,
  listFeedback,
  noteReply,
  sendFeedback,
  setFeedbackResolved,
} from './feedback'
import { getProfile, isNamedShort, listPeople, updateOwnProfile } from './profiles'
import { setOwnDone } from './progress'
import { getProject, listProjects, tickTaskStep } from './projects'
import {
  addResource,
  addSection,
  getResources,
  moveResource,
  moveSection,
  removeResource,
  removeSection,
  renameSection,
  updateResource,
} from './resources'
import { getRole, getTeam, listTeams } from './teams'

// One test per access rule of data/rules.ts, on the same small world:
// a stream (a project joined by application) led by `lead` with a member, an applicant and a
// rejected applicant; a local group of another lead, which anyone joins with one click (since
// 2026-11-28), that only `member` is in too; an admin; and a stranger who is in nothing.

let lead: Person, otherLead: Person, member: Person, applicant: Person, rejected: Person
let stranger: Person, admin: Person
let stream: { id: string; slug: string }, localGroup: { id: string; slug: string }

// What a group is, as v2 holds it (lib/kinds.ts): its kind and how one gets in. The rules
// are those of before v2, so the tests keep its words: a stream is a project joined by
// application, a stream without application a project anybody joins, Getting started the
// project everyone is in; a step is a task for everyone (since 2026-12-10, the vault's item
// "consider revamping projects so it's not project level quest vs collab but task level").
const PROJECT = added('project', false)
const OPEN_PROJECT = added('project', true)
const LOCAL_GROUP = added('local_group', false)
const NATIONAL_TEAM = added('national_team', false)
const VACANCY = added('vacancy', false)
const GET_STARTED = { kind: 'project', enrolls: 'everyone' } as const

/** Tasks for everyone, written as steps were: everyone's. */
const forEveryone = {
  create: ({ data }: { data: Prisma.TaskUncheckedCreateInput }) =>
    prisma.task.create({ data: { ...data, everyone: true } }),
  createMany: ({ data }: { data: Prisma.TaskCreateManyInput[] }) =>
    prisma.task.createMany({ data: data.map((task) => ({ ...task, everyone: true })) }),
}
/** A person's own, as Teams and Projects list it: their teams, then their projects. */
const ownOf = async (person: Person) => [
  ...(await listTeams(person)).yours,
  ...(await listProjects(person)).yours,
]

/** The hub's day `offset` days from today, as an event's DATE (lib/days.ts). */
const dayFrom = (offset: number) => new Date(Date.parse(hubToday()) + offset * 86_400_000)
const dayOf = (offset: number) => dayFrom(offset).toISOString().slice(0, 10)

describe('rule 18: anyone signed in sends feedback; admins alone read it', () => {
  const note = (text: string, page = '/') => ({ kind: 'other' as const, text, page })
  /** Stamps the feedback of these texts a second apart, in this order (`secondsAgo`). */
  const apart = async (...texts: string[]) => {
    for (const [i, text] of texts.entries()) {
      await prisma.feedback.updateMany({
        where: { text },
        data: { createdAt: secondsAgo(texts.length - i) },
      })
    }
  }

  it('stores what was sent with its kind and who sent it, for admins alone to read, newest first', async () => {
    expect(await sendFeedback(member, note('First'))).toBe('sent')
    expect(
      await sendFeedback(stranger, { kind: 'problem', text: 'Second', page: '/s/town-halls' }),
    ).toBe('sent')
    await apart('First', 'Second')
    for (const person of [lead, member, stranger]) expect(await listFeedback(person)).toBeNull()
    expect(await listFeedback(admin)).toMatchObject({
      open: [
        {
          kind: 'problem',
          text: 'Second',
          page: '/s/town-halls',
          resolvedAt: null,
          user: { id: stranger.id, name: 'Stranger' },
        },
        { kind: 'other', text: 'First', page: '/', user: { id: member.id } },
      ],
      resolved: [],
    })
  })

  it('is marked resolved, and open again, by admins alone; resolved, it stands apart, the last resolved first', async () => {
    for (const text of ['First', 'Second', 'Third']) await sendFeedback(member, note(text))
    await apart('First', 'Second', 'Third')
    const texts = async () => {
      const { open, resolved } = (await listFeedback(admin))!
      return {
        open: open.map(({ text }) => text),
        resolved: resolved.map(({ text }) => text),
      }
    }
    const idOf = async (text: string) =>
      (await prisma.feedback.findFirstOrThrow({ where: { text } })).id
    for (const person of [lead, member, stranger]) {
      expect(await setFeedbackResolved(person, await idOf('First'), true)).toBe(false)
    }
    expect(await texts()).toEqual({ open: ['Third', 'Second', 'First'], resolved: [] })

    expect(await setFeedbackResolved(admin, await idOf('First'), true)).toBe(true)
    expect(await setFeedbackResolved(admin, await idOf('Third'), true)).toBe(true)
    // Once is enough: resolving it again keeps the day it was resolved.
    const third = await prisma.feedback.findFirstOrThrow({ where: { text: 'Third' } })
    expect(await setFeedbackResolved(admin, third.id, true)).toBe(false)
    expect(
      (await prisma.feedback.findFirstOrThrow({ where: { text: 'Third' } })).resolvedAt,
    ).toEqual(third.resolvedAt)
    expect(await texts()).toEqual({ open: ['Second'], resolved: ['Third', 'First'] })
    const [resolved] = (await listFeedback(admin))!.resolved
    expect(resolved.resolvedAt).toBeInstanceOf(Date)
    // With who resolved it, whom another admin's Resolve of it leaves named.
    const other = await createPerson({ name: 'Other Admin', isAdmin: true })
    expect(await setFeedbackResolved(other, third.id, true)).toBe(false)
    expect((await listFeedback(admin))!.resolved[0]).toMatchObject({
      text: 'Third',
      resolvedBy: { name: 'Admin' },
    })

    // Reopened, it stands among the open again, in its place by when it was sent.
    for (const person of [lead, member, stranger]) {
      expect(await setFeedbackResolved(person, await idOf('Third'), false)).toBe(false)
    }
    expect(await setFeedbackResolved(admin, await idOf('Third'), false)).toBe(true)
    expect(await setFeedbackResolved(admin, await idOf('Third'), false)).toBe(false)
    expect(await setFeedbackResolved(admin, 'no-such-feedback', true)).toBe(false)
    expect(await texts()).toEqual({ open: ['Third', 'Second'], resolved: ['First'] })
    // Open again, it names nobody; resolved anew, whoever resolved it then.
    expect(
      (await prisma.feedback.findFirstOrThrow({ where: { text: 'Third' } })).resolvedById,
    ).toBeNull()
    expect(await setFeedbackResolved(other, await idOf('Third'), true)).toBe(true)
    expect((await listFeedback(admin))!.resolved[0]).toMatchObject({
      text: 'Third',
      resolvedBy: { name: 'Other Admin' },
    })
  })

  it('stays resolved, by nobody, once the account of whoever resolved it is deleted', async () => {
    await sendFeedback(member, note('First'))
    const other = await createPerson({ name: 'Other Admin', isAdmin: true })
    const { id } = await prisma.feedback.findFirstOrThrow()
    expect(await setFeedbackResolved(other, id, true)).toBe(true)
    await prisma.user.delete({ where: { id: other.id } })
    expect((await listFeedback(admin))!.resolved).toMatchObject([
      { text: 'First', resolvedAt: expect.any(Date), resolvedBy: null },
    ])
  })

  it('counts what is open, for admins alone', async () => {
    expect(await countOpenFeedback(admin)).toBe(0)
    for (const text of ['First', 'Second', 'Third']) await sendFeedback(member, note(text))
    for (const person of [lead, member, stranger])
      expect(await countOpenFeedback(person)).toBeNull()
    expect(await countOpenFeedback(admin)).toBe(3)
    const { id } = await prisma.feedback.findFirstOrThrow({ where: { text: 'Second' } })
    await setFeedbackResolved(admin, id, true)
    expect(await countOpenFeedback(admin)).toBe(2)
    await setFeedbackResolved(admin, id, false)
    expect(await countOpenFeedback(admin)).toBe(3)
  })

  // The vault's item "let admins reply to feedback by email from the hub", Spec 4, 7 and 8.
  it('is replied to by email by admins alone, where they answer it in no DM: each reply is kept with its text, and it resolves nothing', async () => {
    const outsider = await createPerson({ name: 'Outsider', standing: 'applied' })
    await sendFeedback(outsider, note('From outside'))
    await sendFeedback(member, note('From inside'))
    await sendFeedback(admin, note('Of my own'))
    await apart('From outside', 'From inside', 'Of my own')
    const idOf = async (text: string) =>
      (await prisma.feedback.findFirstOrThrow({ where: { text } })).id
    const [first, second, third] = [1, 2, 3].map((n) => `0b7e4a9e-2d1c-4f7a-9a51-3c6d2f1e8b4${n}`)
    for (const person of [lead, member, stranger, outsider]) {
      expect(await feedbackToReply(person, await idOf('From outside'))).toBeNull()
      expect(await noteReply(person, await idOf('From outside'), first, 'Mine')).toBe(false)
    }
    expect(await prisma.feedbackReply.count()).toBe(0)
    // Everyone in the hub has messaging here (lib/env.ts): the member's is answered in a DM
    // ("Reply in a DM": `dm`, rule 62), every other one by email.
    const inDm = async () => (await listFeedback(admin))!.open.map(({ text, dm }) => [text, dm])
    expect(await inDm()).toEqual([
      ['Of my own', false],
      ['From inside', true],
      ['From outside', false],
    ])
    expect(await feedbackToReply(admin, await idOf('From inside'))).toBeNull()
    expect(await feedbackToReply(admin, await idOf('From outside'))).toEqual({
      writer: { name: 'Outsider', email: outsider.email },
      text: 'From outside',
      createdAt: expect.any(Date),
    })
    // What the reply needs keeps nothing: the reply is kept once its email went.
    expect(await prisma.feedbackReply.count()).toBe(0)
    const other = await createPerson({ name: 'Other Admin', isAdmin: true })
    expect(await noteReply(admin, await idOf('From outside'), first, 'Hi,\n\nA day.')).toBe(true)
    // The same form once more, under its key: one reply.
    expect(await noteReply(admin, await idOf('From outside'), first, 'Hi,\n\nA day.')).toBe(true)
    expect(await noteReply(other, await idOf('From outside'), second, 'Or two.')).toBe(true)
    await prisma.feedbackReply.update({ where: { id: first }, data: { sentAt: secondsAgo(60) } })
    // Each reply in the order it went, with who sent it, when and what it said; it stays open.
    const repliesTo = async (text: string) =>
      (await listFeedback(admin))!.open.find((one) => one.text === text)!.replies
    expect(await repliesTo('From outside')).toEqual([
      { how: 'email', by: 'Admin', at: expect.any(Date), text: 'Hi,\n\nA day.' },
      { how: 'email', by: 'Other Admin', at: expect.any(Date), text: 'Or two.' },
    ])
    expect(await repliesTo('From inside')).toEqual([])
    expect((await listFeedback(admin))!.resolved).toEqual([])
    expect(await countOpenFeedback(admin)).toBe(3)
    // With messaging off nobody has it: every feedback is answered by email.
    vi.stubEnv('MESSAGING', 'off')
    try {
      expect((await inDm()).every(([, dm]) => !dm)).toBe(true)
      expect(await feedbackToReply(admin, await idOf('From inside'))).not.toBeNull()
    } finally {
      vi.unstubAllEnvs()
    }
    expect(await feedbackToReply(admin, 'no-such-feedback')).toBeNull()
    expect(await noteReply(admin, 'no-such-feedback', third, 'Nowhere')).toBe(false)
    expect(await prisma.feedbackReply.count()).toBe(2)
    // By nobody once the account of whoever replied is deleted: the reply stays, with its text.
    await prisma.user.delete({ where: { id: other.id } })
    expect(await repliesTo('From outside')).toMatchObject([
      { by: 'Admin', text: 'Hi,\n\nA day.' },
      { by: null, text: 'Or two.' },
    ])
    // A reply from before the hub kept the texts has none (the migration `feedback_replies_kept`).
    await prisma.feedbackReply.update({ where: { id: first }, data: { text: null } })
    expect((await repliesTo('From outside'))[0]).toMatchObject({ how: 'email', text: null })
    // The replies go with the feedback, which goes with its writer.
    await prisma.user.delete({ where: { id: outsider.id } })
    expect(await prisma.feedbackReply.count()).toBe(0)
  })

  it('shows the admins who have messaging that it was answered in a DM, by whom and when, and never what the DM says', async () => {
    await sendFeedback(member, note('From inside'))
    const { id } = await prisma.feedback.findFirstOrThrow()
    const other = await createPerson({ name: 'Other Admin', isAdmin: true })
    const repliesOf = async (person: Person) =>
      (await listFeedback(person))!.open.find((one) => one.id === id)!.replies
    expect(await repliesOf(admin)).toEqual([])
    // "Reply in a DM": the admin's first message in the DM with its writer carries the feedback
    // (rule 60), and what follows it there does not.
    await sendDm(admin, member.id, 'Between the two of us', undefined, { feedback: id })
    await sendDm(admin, member.id, 'And more of it', undefined, { feedback: id })
    await sendDm(member, admin.id, 'My answer to that')
    await prisma.message.updateMany({
      where: { aboutFeedbackId: id },
      data: { createdAt: secondsAgo(60) },
    })
    for (const person of [admin, other]) {
      const replies = await repliesOf(person)
      expect(replies).toEqual([{ how: 'dm', by: 'Admin', at: expect.any(Date) }])
      expect(JSON.stringify(await listFeedback(person))).not.toContain('Between the two of us')
    }
    // Beside a reply by email, in the order they went.
    vi.stubEnv('MESSAGING', 'off')
    try {
      expect(
        await noteReply(other, id, '0b7e4a9e-2d1c-4f7a-9a51-3c6d2f1e8b44', 'By email too.'),
      ).toBe(true)
      // What messaging adds is for whoever has it (rule 62): with the switch off, no line of a DM.
      expect(await repliesOf(admin)).toMatchObject([{ how: 'email', by: 'Other Admin' }])
    } finally {
      vi.unstubAllEnvs()
    }
    expect((await repliesOf(other)).map(({ how, by }) => [how, by])).toEqual([
      ['dm', 'Admin'],
      ['email', 'Other Admin'],
    ])
    // A message that is deleted leaves no line.
    const [said] = await prisma.message.findMany({ where: { aboutFeedbackId: id } })
    expect(await deleteMessage(admin, said.id)).toBe(true)
    expect((await repliesOf(other)).map(({ how }) => how)).toEqual(['email'])
  })

  it('takes five from a person in 24 hours, and no more', async () => {
    for (let i = 0; i < 5; i++) {
      expect(await sendFeedback(member, note(`Note ${i}`))).toBe('sent')
    }
    expect(await sendFeedback(member, note('One more'))).toBe('limit')
    expect(await sendFeedback(stranger, note('Mine'))).toBe('sent')
    await prisma.feedback.updateMany({
      where: { userId: member.id },
      data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
    })
    expect(await sendFeedback(member, note('Next day'))).toBe('sent')
    expect(await prisma.feedback.count()).toBe(7)
  })

  it('takes it from whoever is signed in before acceptance too, within the same five (Spec 6)', async () => {
    for (const standing of ['signed_up', 'invited', 'applied'] as const) {
      const outside = await createPerson({ standing })
      expect(
        await sendFeedback(outside, { kind: 'question', text: 'How long?', page: '/apply' }),
      ).toBe('sent')
      expect(await listFeedback(outside)).toBeNull()
    }
    const applying = await createPerson({ standing: 'signed_up', isAdmin: true })
    for (let i = 0; i < 5; i++) await sendFeedback(applying, note(`Note ${i}`, '/apply'))
    expect(await sendFeedback(applying, note('One more', '/apply'))).toBe('limit')
    // An admin outside the hub reads none of it (rule 22).
    expect(await listFeedback(applying)).toBeNull()
    expect(await prisma.feedback.count({ where: { page: '/apply' } })).toBe(8)
  })
})

beforeEach(async () => {
  lead = await createPerson({ name: 'Lead' })
  otherLead = await createPerson({ name: 'Other Lead' })
  member = await createPerson({ name: 'Member', about: 'About the member', hours: 'from_2_to_5' })
  applicant = await createPerson({
    name: 'Applicant',
    about: 'About the applicant',
    whyAiRisk: 'Why the applicant cares',
    wantedWork: 'What the applicant would do',
    zip: '52240',
    state: 'IA',
  })
  rejected = await createPerson({ name: 'Rejected' })
  stranger = await createPerson({ name: 'Stranger', about: 'About the stranger' })
  admin = await createPerson({ name: 'Admin', isAdmin: true })

  stream = await createGroup({
    ...PROJECT,
    name: 'Town halls',
    slug: 'town-halls',
    leadId: lead.id,
    description: 'Public description',
    expectations: 'Public expectations',
    questions: 'Which workshop did you attend?',
    instructions: 'Instructions for members',
    resources: 'Resources for members',
    discordChannelId: '123',
  })
  await forEveryone.createMany({
    data: [
      { groupId: stream.id, position: 2, title: 'Second step' },
      { groupId: stream.id, position: 1, title: 'First step', body: 'How to' },
    ],
  })
  localGroup = await createGroup({
    ...LOCAL_GROUP,
    name: 'Iowa City',
    slug: 'iowa-city',
    leadId: otherLead.id,
    resources: 'Next meeting: Thursday 7 pm, the library',
  })
  // A second apart, in this order, for the lists that show them oldest or newest first.
  await createMembership(member.id, stream.id, 'member', 'I would like to help', secondsAgo(4))
  await createMembership(applicant.id, stream.id, 'pending', 'Please let me in', secondsAgo(3))
  await createMembership(rejected.id, stream.id, 'rejected', 'Me too', secondsAgo(2))
  await createMembership(member.id, localGroup.id, 'member', null, secondsAgo(1))
})

describe('rule 1: anyone signed in reads the public content', () => {
  it('lists every group with its lead and size, and the reader’s own status', async () => {
    const groups = await listGroups(stranger)

    expect(groups).toMatchObject([
      {
        name: 'Iowa City',
        kind: 'local_group',
        lead: { id: otherLead.id },
        memberCount: 1,
        membership: null,
      },
      {
        name: 'Town halls',
        kind: 'project',
        lead: { id: lead.id },
        memberCount: 1,
        membership: null,
      },
    ])
    expect(await listGroups(stranger, 'local_group')).toHaveLength(1)
    expect((await listGroups(applicant)).map((g) => g.membership)).toEqual([null, 'pending'])
  })

  it('shows a group’s page, and a project’s tasks in order, but not what it keeps for members', async () => {
    const page = await getGroup(stranger, 'town-halls')

    expect(page).toMatchObject({
      description: 'Public description',
      expectations: 'Public expectations',
      questions: 'Which workshop did you attend?',
      memberCount: 1,
      membership: null,
      canManage: false,
      memberContent: null,
    })
    expect((await getProject(stranger, 'town-halls'))?.tasks.map((task) => task.title)).toEqual([
      'First step',
      'Second step',
    ])
    expect(JSON.stringify(page)).not.toContain('for members')
    expect(JSON.stringify(await listGroups(stranger))).not.toContain('for members')
  })

  it('has nothing at an address no group has', async () => {
    expect(await getGroup(stranger, 'no-such-group')).toBeNull()
  })
})

describe('rule 2: a person reads their own rows', () => {
  it('lists their memberships and applications, with what they wrote, and nobody else’s', async () => {
    expect(await listOwnMemberships(member)).toMatchObject([
      { status: 'member', applicationText: null, group: { slug: 'iowa-city' } },
      { status: 'member', applicationText: 'I would like to help', group: { slug: 'town-halls' } },
    ])
    expect(await listOwnMemberships(applicant)).toMatchObject([
      { status: 'pending', applicationText: 'Please let me in' },
    ])
    expect(await listOwnMemberships(stranger)).toEqual([])
  })

  it('shows them their own profile in full', async () => {
    expect(await getProfile(applicant, applicant.id)).toMatchObject({
      name: 'Applicant',
      about: 'About the applicant',
      whyAiRisk: 'Why the applicant cares',
      wantedWork: 'What the applicant would do',
      zip: '52240',
      state: 'IA',
    })
  })

  it('lists what they are in, wait on or lead, with their own progress and nobody else’s', async () => {
    const [first] = (await getProject(member, 'town-halls'))!.tasks
    await setOwnDone(member, first.id, true)

    expect(await ownOf(member)).toMatchObject([
      { slug: 'iowa-city', access: 'member' },
      // Their first task for everyone that they have not done.
      { slug: 'town-halls', membership: 'member', task: 'Second step' },
    ])
    expect((await getProject(member, 'town-halls'))?.tasks.map((step) => step.done)).toEqual([
      true,
      false,
    ])
    // Somebody else's progress is not theirs.
    expect((await getProject(lead, 'town-halls'))?.tasks.map((step) => step.done)).toEqual([
      false,
      false,
    ])
    expect(await ownOf(applicant)).toMatchObject([{ slug: 'town-halls', membership: 'pending' }])
    expect(await ownOf(lead)).toMatchObject([{ slug: 'town-halls', membership: null }])
    expect(await ownOf(rejected)).toEqual([])
    expect(await ownOf(stranger)).toEqual([])
  })

  it('has how a project ended', async () => {
    await prisma.group.update({ where: { id: stream.id }, data: { ended: 'done' } })
    const { yours, yoursPast } = await listProjects(member)
    expect(yoursPast).toMatchObject([{ slug: 'town-halls', ended: 'done' }])
    expect(yours).toEqual([])
    // A local group is never over.
    expect(await ownOf(member)).toMatchObject([{ slug: 'iowa-city' }])
  })

  it('keeps what a group keeps for its members from an applicant’s list', async () => {
    await createMembership(applicant.id, localGroup.id, 'pending')

    const own = await ownOf(applicant)

    expect(own.map((group) => group.slug)).toEqual(['iowa-city', 'town-halls'])
    expect(JSON.stringify(own)).not.toContain('the library')
    // Nor from the list of whoever is in it: a member reads it on the group's page.
    expect(JSON.stringify(await ownOf(member))).not.toContain('the library')
  })
})

describe('rule 3: a member reads what their group keeps for members', () => {
  it('shows a member the instructions, resources and channel', async () => {
    expect((await getGroup(member, 'town-halls'))?.memberContent).toEqual({
      instructions: 'Instructions for members',
      resources: 'Resources for members',
      discordChannelId: '123',
    })
    // A local group's next meeting stands in its resources, for its members alone.
    expect((await getGroup(member, 'iowa-city'))?.memberContent).toMatchObject({
      resources: 'Next meeting: Thursday 7 pm, the library',
    })
    for (const person of [applicant, stranger, lead]) {
      expect(JSON.stringify(await getGroup(person, 'iowa-city'))).not.toContain('the library')
    }
  })

  it('shows a member who else is a member, and no applicants', async () => {
    expect(await listMembers(member, stream.id)).toEqual([
      { id: member.id, name: 'Member', trial: false, manager: false },
    ])
  })

  it('makes whoever is accepted for a vacancy a member of nothing', async () => {
    const vacancy = await createGroup({
      ...VACANCY,
      slug: 'start-a-local-group',
      instructions: 'For the core team',
      resources: 'For the core team',
      discordChannelId: '456',
    })
    await createMembership(stranger.id, vacancy.id, 'member')
    expect(await getGroup(stranger, 'start-a-local-group')).toMatchObject({
      membership: 'member',
      memberContent: null,
    })
    expect(await listMembers(stranger, vacancy.id)).toBeNull()
  })

  it('shows none of it to an applicant, a rejected applicant or a stranger', async () => {
    for (const person of [applicant, rejected, stranger]) {
      expect((await getGroup(person, 'town-halls'))?.memberContent).toBeNull()
      expect(await listMembers(person, stream.id)).toBeNull()
    }
  })

  it('shows none of it to a member or lead of another group', async () => {
    await createMembership(stranger.id, localGroup.id, 'member')

    for (const person of [stranger, otherLead]) {
      expect((await getGroup(person, 'town-halls'))?.memberContent).toBeNull()
      expect(await listMembers(person, stream.id)).toBeNull()
    }
  })
})

describe('rule 4: a lead reads every membership of their groups', () => {
  it('shows the lead every application, whatever came of it, with what a lead reviews', async () => {
    const applications = await listApplications(lead, stream.id)

    expect(applications).toMatchObject([
      {
        status: 'member',
        applicationText: 'I would like to help',
        user: { name: 'Member', hours: 'from_2_to_5' },
      },
      {
        status: 'pending',
        applicationText: 'Please let me in',
        user: {
          name: 'Applicant',
          about: 'About the applicant',
          whyAiRisk: 'Why the applicant cares',
          wantedWork: 'What the applicant would do',
          zip: '52240',
          state: 'IA',
        },
      },
      { status: 'rejected', applicationText: 'Me too', user: { name: 'Rejected' } },
    ])
  })

  it('lets the lead manage the group and see what members see, without being a member', async () => {
    expect(await getGroup(lead, 'town-halls')).toMatchObject({
      canManage: true,
      membership: null,
      memberContent: { instructions: 'Instructions for members' },
    })
    expect(await listMembers(lead, stream.id)).toHaveLength(1)
  })

  it('shows the applications to nobody else: not a member, not another group’s lead', async () => {
    for (const person of [member, applicant, stranger, otherLead]) {
      expect(await listApplications(person, stream.id)).toBeNull()
      expect((await getGroup(person, 'town-halls'))?.canManage).toBe(false)
    }
  })

  it('has nothing for a group that does not exist', async () => {
    expect(await listApplications(lead, 'no-such-id')).toBeNull()
    expect(await listMembers(lead, 'no-such-id')).toBeNull()
  })
})

describe('rule 5: admins read everything', () => {
  it('shows an admin every group’s member content, members and applications', async () => {
    for (const group of [stream, localGroup]) {
      expect(await getGroup(admin, group.slug)).toMatchObject({ canManage: true })
      expect((await getGroup(admin, group.slug))?.memberContent).not.toBeNull()
      expect(await listMembers(admin, group.id)).not.toBeNull()
      expect(await listApplications(admin, group.id)).not.toBeNull()
    }
    expect(await listApplications(admin, stream.id)).toHaveLength(3)
  })

  it('shows an admin every application that waits, hub-wide, oldest first, and nobody else', async () => {
    const vacancy = await createGroup({ ...VACANCY, name: 'Media', slug: 'media' })
    await createMembership(stranger.id, vacancy.id, 'pending', 'I did PR', secondsAgo(1))
    await createMembership(stranger.id, localGroup.id, 'pending', 'I live nearby')

    expect(await listWaiting(admin)).toMatchObject([
      { user: { name: 'Applicant', state: 'IA' }, group: { kind: 'project', slug: 'town-halls' } },
      { user: { name: 'Stranger' }, group: { kind: 'vacancy', name: 'Media', slug: 'media' } },
      { user: { name: 'Stranger' }, group: { kind: 'local_group', slug: 'iowa-city' } },
    ])
    // Not a lead, whose own applications are on their group's Manage; not a member or a stranger.
    for (const person of [lead, otherLead, member, applicant, stranger]) {
      expect(await listWaiting(person)).toBeNull()
    }
  })

  it('shows an admin every profile', async () => {
    expect(await getProfile(admin, stranger.id)).toMatchObject({ about: 'About the stranger' })
  })
})

describe('rule 6: who reads a profile', () => {
  it('shows everyone in the hub to everyone in the hub: in a list of people, the reader among them, and by their profile', async () => {
    const outside = await createPerson({ name: 'Outside', standing: 'invited' })
    const people = await listPeople(stranger)
    expect(people?.map((person) => person.name)).toEqual(
      ['Admin', 'Applicant', 'Lead', 'Member', 'Other L.', 'Rejected', 'Stranger'].sort(),
    )
    expect(people?.map((person) => person.id)).not.toContain(outside.id)
    for (const person of [member, applicant, rejected, lead]) {
      expect(await getProfile(stranger, person.id)).toMatchObject({ name: person.name })
    }
    expect(await getProfile(member, stranger.id)).toMatchObject({ about: 'About the stranger' })
  })

  it('gives a name whole to its owner, admins, and whoever manages what its person is in or applied to, and an admin’s to everyone; anybody else reads its first word and initial (since 2026-11-30), a lead’s too (since 2026-12-14)', async () => {
    const names = {
      member: 'Mia Member',
      applicant: 'Abe Applicant',
      rejected: 'Rex Rejected',
      stranger: 'Sue Stranger',
      lead: 'Lea Lead',
      otherLead: 'Ola Other',
      admin: 'Ada Admin',
    }
    const people = { member, applicant, rejected, stranger, lead, otherLead, admin }
    for (const [key, name] of Object.entries(names)) {
      await prisma.user.update({
        where: { id: people[key as keyof typeof people].id },
        data: { name },
      })
    }
    const nameOf = async (viewer: Person, person: Person) =>
      (await getProfile(viewer, person.id))?.name
    // An admin's, whole to everyone, the stranger who shares nothing with them too.
    expect(await nameOf(stranger, admin)).toBe('Ada Admin')
    expect(isNamedShort(admin)).toBe(false)
    // A lead's as anybody's, to the members of what they lead too, which the form of their
    // profile tells them; whole to whoever manages another group they are in.
    for (const reader of [stranger, member, applicant, otherLead]) {
      expect(await nameOf(reader, lead)).toBe('Lea L.')
    }
    for (const person of [lead, otherLead, member]) expect(isNamedShort(person)).toBe(true)
    expect(await nameOf(lead, lead)).toBe('Lea Lead')
    await createMembership(lead.id, localGroup.id, 'member')
    expect(await nameOf(otherLead, lead)).toBe('Lea Lead')
    await prisma.membership.deleteMany({ where: { userId: lead.id, groupId: localGroup.id } })
    // And so to whoever shares nothing with them, a member of the same stream too.
    expect(await nameOf(stranger, member)).toBe('Mia M.')
    expect(await nameOf(member, applicant)).toBe('Abe A.')
    expect(await nameOf(applicant, member)).toBe('Mia M.')
    // One's own, and to admins every name.
    expect(await nameOf(member, member)).toBe('Mia Member')
    for (const [key, person] of Object.entries(people)) {
      expect(await nameOf(admin, person)).toBe(names[key as keyof typeof names])
    }
    // The lead of the stream reads its member's, applicant's and rejected applicant's whole,
    // and the stranger's not; Iowa City's lead its member's alone.
    expect(await nameOf(lead, member)).toBe('Mia Member')
    expect(await nameOf(lead, applicant)).toBe('Abe Applicant')
    expect(await nameOf(lead, rejected)).toBe('Rex Rejected')
    expect(await nameOf(lead, stranger)).toBe('Sue S.')
    expect(await nameOf(otherLead, member)).toBe('Mia Member')
    expect(await nameOf(otherLead, applicant)).toBe('Abe A.')
    // Whoever manages a project reads its members' whole, without being shown whole for it:
    // its creator is no lead.
    const project = await createGroup({
      kind: 'project',
      byApplication: false,
      creatorId: stranger.id,
    })
    await createMembership(member.id, project.id, 'member')
    expect(await nameOf(stranger, member)).toBe('Mia Member')
    expect(await nameOf(member, stranger)).toBe('Sue S.')
    // The list of people, in the order of the names as they are read, holds no other last name.
    const listed = await listPeople(applicant)
    expect(listed?.map(({ name }) => name)).toEqual([
      'Abe Applicant',
      'Ada Admin',
      'Lea L.',
      'Mia M.',
      'Ola O.',
      'Rex R.',
      'Sue S.',
    ])
    for (const last of ['Lead', 'Member', 'Other', 'Rejected', 'Stranger']) {
      expect(JSON.stringify(listed)).not.toContain(last)
    }
    // A stream's list of members, which its members read, as its lead and a member read it.
    await createMembership(rejected.id, localGroup.id, 'member')
    expect((await listMembers(member, localGroup.id))?.map(({ name }) => name)).toEqual([
      'Mia Member',
      'Rex R.',
    ])
    expect((await listMembers(otherLead, localGroup.id))?.map(({ name }) => name)).toEqual([
      'Mia Member',
      'Rex Rejected',
    ])
  })

  it('gives nobody who manages nothing a lead’s last name, on a page that names them or in what it gives its scripts (since 2026-12-14)', async () => {
    const names = { [lead.id]: 'Lea Leadbetter', [otherLead.id]: 'Ola Otterson' }
    for (const [id, name] of Object.entries(names)) {
      await prisma.user.update({ where: { id }, data: { name, zip: '52240', state: 'IA' } })
    }
    const iowa = { place: 'Iowa City, IA', zip: '52240' }
    await prisma.group.update({ where: { id: localGroup.id }, data: iowa })
    await createMembership(otherLead.id, localGroup.id, 'member')
    const team = await createGroup({ ...NATIONAL_TEAM, slug: 'comms', leadId: lead.id })
    for (const person of [lead, otherLead, member]) {
      await createMembership(person.id, team.id, 'member')
    }
    const role = { name: 'Press', description: '', holders: [lead.id, otherLead.id], several: true }
    expect(await addRole(lead, team.id, role)).toBe(true)
    const press = await prisma.role.findFirstOrThrow()
    for (const reader of [stranger, member]) {
      const given = JSON.stringify(
        await Promise.all([
          listTeams(reader),
          getTeam(reader, 'comms'),
          getTeam(reader, 'iowa-city'),
          getRole(reader, 'comms', press.id),
          listProjects(reader),
          getProject(reader, 'town-halls'),
          listGroups(reader),
          getGroup(reader, 'town-halls'),
          listMembers(reader, team.id),
          listPeople(reader),
          getProfile(reader, lead.id),
          getMap(reader, { kind: 'us' }),
          getMap(reader, { kind: 'group', slug: 'iowa-city' }),
        ]),
      )
      for (const [first, last] of ['Lea Leadbetter', 'Ola Otterson'].map((one) => one.split(' '))) {
        expect(given, reader.name).toContain(`"${first} ${last[0]}."`)
        expect(given, reader.name).not.toContain(last)
      }
    }
  })

  it('shows whoever is not in the hub as before v2: a lead’s to anyone', async () => {
    await prisma.user.update({ where: { id: lead.id }, data: { standing: 'invited' } })
    expect(await getProfile(stranger, lead.id)).toMatchObject({ name: 'Lead' })
  })

  it('and a member’s to the members of the same group and to its lead, and to nobody else', async () => {
    await createMembership(stranger.id, localGroup.id, 'member')
    for (const person of [member, applicant]) {
      await prisma.user.update({ where: { id: person.id }, data: { standing: 'invited' } })
    }

    expect(await getProfile(stranger, member.id)).toMatchObject({ about: 'About the member' })
    expect(await getProfile(lead, member.id)).toMatchObject({ name: 'Member' })
    expect(await getProfile(lead, applicant.id)).toMatchObject({ name: 'Applicant' })
    expect(await getProfile(admin, applicant.id)).toMatchObject({ name: 'Applicant' })
    // Not to someone in the hub who shares nothing with them, not to the lead of another group.
    expect(await getProfile(rejected, member.id)).toBeNull()
    expect(await getProfile(otherLead, applicant.id)).toBeNull()
    expect(await getProfile(stranger, applicant.id)).toBeNull()
    expect(await getProfile(stranger, 'no-such-id')).toBeNull()
  })

  it('gives the email address to admins alone, and never in a list of people', async () => {
    expect((await getProfile(admin, member.id))?.email).toBe(member.email)
    for (const person of [stranger, lead, member]) {
      expect((await getProfile(person, member.id))?.email).toBeNull()
    }
    for (const person of [stranger, admin]) {
      expect(JSON.stringify(await listPeople(person))).not.toContain('@example.com')
    }
  })

  it('tells admins alone how somebody else heard about us, never in a list of people', async () => {
    await prisma.user.update({
      where: { id: member.id },
      data: {
        heardFrom: ['social_media', 'web_search', 'other'],
        heardFromOther: 'A forum',
        heardFromSearch: 'pause ai',
      },
    })
    expect(await getProfile(admin, member.id)).toMatchObject({
      heardFrom: ['social_media', 'web_search', 'other'],
      heardFromOther: 'A forum',
      heardFromSearch: 'pause ai',
    })
    for (const person of [stranger, lead, member]) {
      expect(await getProfile(person, member.id)).toMatchObject({
        heardFrom: [],
        heardFromOther: null,
        heardFromSearch: null,
      })
    }
    // Nor on an admin's own: their profile is no application they review.
    await prisma.user.update({ where: { id: admin.id }, data: { heardFrom: ['pauseai'] } })
    expect(await getProfile(admin, admin.id)).toMatchObject({ heardFrom: [] })
    for (const person of [stranger, admin]) {
      expect(JSON.stringify(await listPeople(person))).not.toContain('A forum')
      expect(JSON.stringify(await listPeople(person))).not.toContain('pause ai')
    }
  })

  it('tells admins alone where somebody outside the hub stands', async () => {
    for (const standing of ['invited', 'applied', 'signed_up'] as const) {
      await prisma.user.update({ where: { id: applicant.id }, data: { standing } })
      expect(await getProfile(admin, applicant.id)).toMatchObject({ outside: standing })
      // Not the lead of the stream they applied to, who reads their profile.
      expect(await getProfile(lead, applicant.id)).toMatchObject({ outside: null })
    }
    expect(await getProfile(admin, member.id)).toMatchObject({ outside: null })
  })

  it('lists the teams someone is in, with what they are there, of those the reader may see', async () => {
    const community = await createGroup({
      kind: 'local_community',
      byApplication: false,
      name: 'Ames',
      creatorId: member.id,
    })
    const national = await createGroup({ kind: 'national_team', name: 'Comms', leadId: lead.id })
    const hidden = await createGroup({ kind: 'national_team', name: 'Secret', hidden: true })
    const applied = await createGroup({ kind: 'national_team', name: 'Events' })
    await createMembership(member.id, community.id, 'member')
    await prisma.membership.create({
      data: { userId: member.id, groupId: national.id, status: 'member', trial: true },
    })
    await createMembership(member.id, hidden.id, 'member')
    await createMembership(member.id, applied.id, 'pending')
    await createMembership(otherLead.id, national.id, 'member')

    // Not the stream, a project; Iowa City led by another; the hidden team for admins alone.
    expect((await getProfile(stranger, member.id))?.teams).toEqual([
      { name: 'Ames', slug: community.slug, kind: 'local_community', access: 'member' },
      { name: 'Iowa City', slug: 'iowa-city', kind: 'local_group', access: 'member' },
      { name: 'Comms', slug: national.slug, kind: 'national_team', access: 'trial' },
    ])
    expect((await getProfile(admin, member.id))?.teams.map((team) => team.name)).toContain('Secret')
    expect((await getProfile(stranger, otherLead.id))?.teams).toMatchObject([
      { name: 'Iowa City', access: 'lead' },
      { name: 'Comms', access: 'member' },
    ])
    // One's own also has the applications that wait.
    expect((await getProfile(member, member.id))?.teams).toContainEqual({
      name: 'Events',
      slug: applied.slug,
      kind: 'national_team',
      access: 'applied',
    })
  })

  it('shows the Discord name to admins alone, and to the person themself (since 2026-11-30)', async () => {
    const withDiscord = (person: Person, n: number) =>
      prisma.user.update({
        where: { id: person.id },
        data: { discordUserId: `id-${n}`, discordName: `discord-${n}` },
      })
    const own = await withDiscord(member, 1)
    // Not whoever has connected Discord themselves, nor the lead of the stream it is in.
    const connected = await withDiscord(applicant, 2)

    expect((await getProfile(admin, member.id))?.discordName).toBe('discord-1')
    expect((await getProfile(own, member.id))?.discordName).toBe('discord-1')
    for (const viewer of [connected, lead, stranger]) {
      expect((await getProfile(viewer, member.id))?.discordName).toBeNull()
    }
    const named = async (viewer: Person) =>
      (await listPeople(viewer))?.find((person) => person.id === member.id)?.discordName
    expect(await named(admin)).toBe('discord-1')
    expect(await named(own)).toBe('discord-1')
    for (const viewer of [connected, lead, stranger]) expect(await named(viewer)).toBeNull()
  })

  it('says who is an admin, and what kind of team someone leads, of the teams the reader may see', async () => {
    await createGroup({ kind: 'national_team', name: 'Comms', leadId: member.id })
    await createGroup({ kind: 'national_team', name: 'Events', leadId: otherLead.id })
    await createGroup({ kind: 'national_team', name: 'Secret', leadId: stranger.id, hidden: true })
    const row = async (viewer: Person, person: Person) =>
      (await listPeople(viewer))?.find((one) => one.id === person.id)

    // A stream is a project: its lead leads no team. A local group before a national team.
    for (const [person, isAdmin, leads] of [
      [admin, true, null],
      [lead, false, null],
      [otherLead, false, 'local_group'],
      [member, false, 'national_team'],
    ] as const) {
      expect(await row(stranger, person)).toMatchObject({ isAdmin, leads })
      expect(await getProfile(stranger, person.id)).toMatchObject({ isAdmin, leads })
    }
    // A hidden team's lead leads nothing for whoever does not see it; for an admin, a team.
    expect(await row(member, stranger)).toMatchObject({ leads: null })
    expect(await getProfile(member, stranger.id)).toMatchObject({ leads: null })
    expect(await row(admin, stranger)).toMatchObject({ leads: 'national_team' })
    expect(await getProfile(admin, stranger.id)).toMatchObject({ leads: 'national_team' })
  })
})

describe('rule 7: everyone is in Getting started; anyone joins a stream without application at once', () => {
  it('has everyone in Getting started, without joining and without a membership', async () => {
    const group = await createGroup({
      ...GET_STARTED,
      slug: 'getting-started',
      resources: 'Resources for everyone',
    })
    await forEveryone.create({ data: { groupId: group.id, position: 1, title: 'RSVP' } })

    for (const person of [stranger, applicant, member, lead, admin]) {
      const page = await getGroup(person, 'getting-started')
      expect(page).toMatchObject({ membership: 'member', canJoin: false })
      expect(page?.memberContent).toMatchObject({ resources: 'Resources for everyone' })
      expect((await ownOf(person)).map(({ slug }) => slug)).toContain('getting-started')
      const forEveryone = (await listGroups(person)).filter((one) => one.enrolls === 'everyone')
      expect(forEveryone).toMatchObject([{ slug: 'getting-started', membership: 'member' }])
    }
    expect(await ownOf(stranger)).toMatchObject([{ slug: 'getting-started', task: 'RSVP' }])
    // Nobody joins it, and nobody applies to it.
    expect(await joinOpen(stranger, 'getting-started')).toBeNull()
    expect(await applyTo(stranger, group.id, 'Let me in')).toBeNull()
    expect(await prisma.membership.count({ where: { groupId: group.id } })).toBe(0)
  })

  it('lets everyone mark their own progress on its tasks, and only their own', async () => {
    const group = await createGroup({ ...GET_STARTED, slug: 'getting-started' })
    const step = await forEveryone.create({
      data: { groupId: group.id, position: 1, title: 'Watch the video' },
    })

    expect(await setOwnDone(stranger, step.id, true)).toEqual({
      kind: 'project',
      slug: 'getting-started',
      number: 1,
    })
    expect((await getProject(stranger, 'getting-started'))?.tasks[0].done).toBe(true)
    expect((await getProject(applicant, 'getting-started'))?.tasks[0].done).toBe(false)
    expect(await setOwnDone(stranger, step.id, false)).not.toBeNull()
    expect(await prisma.taskProgress.count()).toBe(0)
  })

  it('shows nobody who else is in it, not even to admins', async () => {
    const group = await createGroup({ ...GET_STARTED, slug: 'getting-started' })

    for (const person of [stranger, member, admin]) {
      expect(await listMembers(person, group.id)).toBeNull()
    }
    // Everyone in the hub sees everyone in it (rule 6); whoever is outside, Get started shows to nobody.
    await prisma.user.update({ where: { id: applicant.id }, data: { standing: 'invited' } })
    expect(await getProfile(stranger, applicant.id)).toBeNull()
  })

  it('makes them a member of a stream without application at once', async () => {
    const open = await createGroup({
      ...OPEN_PROJECT,
      slug: 'share-the-video',
      resources: 'Resources for members',
    })

    expect(await joinOpen(stranger, 'share-the-video')).toEqual({
      kind: 'project',
      slug: 'share-the-video',
    })
    expect(await joinOpen(stranger, 'share-the-video')).not.toBeNull()

    expect(await prisma.membership.findMany({ where: { groupId: open.id } })).toMatchObject([
      { userId: stranger.id, status: 'member' },
    ])
    expect((await getGroup(stranger, 'share-the-video'))?.memberContent).toMatchObject({
      resources: 'Resources for members',
    })
    // Whoever has not joined is no member of it.
    expect(await getGroup(applicant, 'share-the-video')).toMatchObject({ membership: null })
  })

  it('shows nobody who else joined one, and opens nobody’s profile to those who did', async () => {
    const open = await createGroup({ ...OPEN_PROJECT, slug: 'share-the-video' })
    await joinOpen(stranger, 'share-the-video')
    await joinOpen(applicant, 'share-the-video')

    expect(await listMembers(stranger, open.id)).toBeNull()
    // Whoever is outside the hub (since the switch: invited) stays unseen by those in it too.
    await prisma.user.update({ where: { id: applicant.id }, data: { standing: 'invited' } })
    expect(await getProfile(stranger, applicant.id)).toBeNull()
    // Whoever manages it still sees who is in it.
    expect(await listMembers(admin, open.id)).toHaveLength(2)
  })

  it('makes those accepted for one vacancy no members who see each other', async () => {
    const vacancy = await createGroup({ ...VACANCY, slug: 'media' })
    await createMembership(stranger.id, vacancy.id, 'member')
    await createMembership(applicant.id, vacancy.id, 'member')

    expect(await listMembers(stranger, vacancy.id)).toBeNull()
    await prisma.user.update({ where: { id: applicant.id }, data: { standing: 'invited' } })
    expect(await getProfile(stranger, applicant.id)).toBeNull()
  })

  it('makes nobody a member of one that has ended', async () => {
    await createGroup({ ...OPEN_PROJECT, slug: 'running' })
    await createGroup({ ...OPEN_PROJECT, slug: 'done', ended: 'done' })
    await createGroup({ ...OPEN_PROJECT, slug: 'cancelled', ended: 'cancelled' })

    expect(await joinOpen(stranger, 'running')).not.toBeNull()
    for (const slug of ['done', 'cancelled']) {
      expect(await joinOpen(stranger, slug)).toBeNull()
      expect(await getGroup(stranger, slug)).toMatchObject({ membership: null, ended: slug })
    }
    expect(await prisma.membership.count({ where: { userId: stranger.id } })).toBe(1)
  })

  it('makes them a member of a project or a local community that anybody joins, at once', async () => {
    const project = await createGroup({ ...OPEN_PROJECT, slug: 'movie-night' })
    const community = await createGroup({
      ...added('local_community', false),
      slug: 'asheville',
      resources: 'Meeting notes',
    })

    expect(await joinOpen(stranger, 'movie-night')).toEqual({
      kind: 'project',
      slug: 'movie-night',
    })
    expect(await joinOpen(stranger, 'asheville')).toEqual({
      kind: 'local_community',
      slug: 'asheville',
    })
    await joinOpen(applicant, 'asheville')
    await joinOpen(applicant, 'movie-night')

    expect(await prisma.membership.count({ where: { groupId: project.id } })).toBe(2)
    expect((await getGroup(stranger, 'asheville'))?.memberContent).toMatchObject({
      resources: 'Meeting notes',
    })
    // A team's members see each other (rule 3); a project's that anybody joins do not.
    expect(await listMembers(stranger, community.id)).toHaveLength(2)
    expect(await listMembers(stranger, project.id)).toBeNull()
  })

  it('makes them a team member of a local group at once too (since 2026-11-28)', async () => {
    expect(await joinOpen(stranger, 'iowa-city')).toEqual({
      kind: 'local_group',
      slug: 'iowa-city',
    })
    expect(await listOwnMemberships(stranger)).toMatchObject([
      { status: 'member', applicationText: null, group: { slug: 'iowa-city' } },
    ])
    // A team member, not a trial one (rule 41), with what the group keeps for its members.
    expect(await listMembers(stranger, localGroup.id)).toContainEqual(
      expect.objectContaining({ name: 'Stranger', trial: false }),
    )
    expect((await getGroup(stranger, 'iowa-city'))?.memberContent).toMatchObject({
      resources: 'Next meeting: Thursday 7 pm, the library',
    })
    // It takes no application, and nobody joins one that is hidden.
    expect(await applyTo(applicant, localGroup.id, 'I live nearby')).toBeNull()
    await prisma.group.update({ where: { id: localGroup.id }, data: { hidden: true } })
    expect(await joinOpen(applicant, 'iowa-city')).toBeNull()
  })

  it('lets nobody into a stream, a national team or a vacancy that way', async () => {
    await createGroup({ ...VACANCY, slug: 'media' })
    await createGroup({ ...NATIONAL_TEAM, slug: 'comms' })

    for (const slug of ['town-halls', 'comms', 'media', 'no-such-group']) {
      expect(await joinOpen(stranger, slug)).toBeNull()
    }
    // Not the applicant who waits, and not the one who was rejected, either.
    expect(await joinOpen(applicant, 'town-halls')).toBeNull()
    expect(await joinOpen(rejected, 'town-halls')).toBeNull()

    expect(await prisma.membership.count({ where: { userId: stranger.id } })).toBe(0)
    expect(await listOwnMemberships(applicant)).toMatchObject([{ status: 'pending' }])
    expect(await listOwnMemberships(rejected)).toMatchObject([{ status: 'rejected' }])
  })
})

describe('rule 8: a member marks their own progress on the tasks for everyone of their project', () => {
  it('marks a task for everyone done for the member, once, and not done again', async () => {
    const [first, second] = (await getProject(member, 'town-halls'))!.tasks

    expect(await setOwnDone(member, second.id, true)).toEqual({
      kind: 'project',
      slug: 'town-halls',
      number: 2,
    })
    await setOwnDone(member, second.id, true)
    expect(await prisma.taskProgress.findMany()).toMatchObject([
      { userId: member.id, taskId: second.id },
    ])

    expect(await setOwnDone(member, first.id, false)).toMatchObject({ number: 1 })
    expect(await prisma.taskProgress.count()).toBe(1)
    // A double click: both answer, one mark.
    await Promise.all([1, 2, 3, 4].map(() => setOwnDone(member, first.id, true)))
    expect(await prisma.taskProgress.count()).toBe(2)
    await setOwnDone(member, first.id, false)
    await setOwnDone(member, second.id, false)
    expect(await prisma.taskProgress.count()).toBe(0)
  })

  it('changes nothing for whoever is not a member: applicant, rejected, stranger, lead, admin', async () => {
    const [first] = (await getProject(member, 'town-halls'))!.tasks
    await setOwnDone(member, first.id, true)

    for (const person of [applicant, rejected, stranger, lead, otherLead, admin]) {
      expect(await setOwnDone(person, first.id, true)).toBeNull()
      expect(await setOwnDone(person, first.id, false)).toBeNull()
    }

    // The member's own mark is the only one, and still there.
    expect(await prisma.taskProgress.findMany()).toMatchObject([{ userId: member.id }])
  })

  it('has nothing for a task that does not exist, or one for people', async () => {
    expect(await setOwnDone(member, 'no-such-step', true)).toBeNull()
  })

  // Since 2026-12-10 (round 2 of the vault's item "consider revamping projects so it's not
  // project level quest vs collab but task level", Spec 9).
  it('ticks the steps of a task for everyone for the member alone, and marks nothing done', async () => {
    const [first] = (await getProject(member, 'town-halls'))!.tasks
    await updateTask(lead, first.id, { steps: 'Read\nCall' })
    const [read] = (await getProject(member, 'town-halls'))!.tasks[0].steps
    expect(await tickTaskStep(member, read.id, true)).toMatchObject({
      slug: 'town-halls',
      number: 1,
    })
    await tickTaskStep(member, read.id, true)
    expect(await prisma.taskStepTick.findMany()).toMatchObject([
      { userId: member.id, stepId: read.id },
    ])
    const ticked = async (person: Person) =>
      (await getProject(person, 'town-halls'))!.tasks[0].steps.map(({ done }) => done)
    expect(await ticked(member)).toEqual([true, false])
    expect(await ticked(lead)).toEqual([false, false])
    // Nobody else ticks it: not who leads it, not an admin, nobody outside it.
    for (const person of [applicant, rejected, stranger, lead, otherLead, admin]) {
      expect(await tickTaskStep(person, read.id, true)).toBeNull()
    }
    expect(await prisma.taskStepTick.count()).toBe(1)
    expect(await prisma.taskProgress.count()).toBe(0)
    expect(await prisma.taskStep.count({ where: { done: true } })).toBe(0)
    expect(await tickTaskStep(member, read.id, false)).not.toBeNull()
    expect(await prisma.taskStepTick.count()).toBe(0)
  })
})

describe('rule 9: a person changes their own profile, and of it only what is theirs to change', () => {
  it('saves their name, ZIP code with its state, answers and hours', async () => {
    await updateOwnProfile(stranger, {
      name: 'No Stranger',
      zip: '48104',
      about: 'New text',
      whyAiRisk: 'Why',
      wantedWork: 'Social media',
      hours: 'over_10',
    })

    expect(await getProfile(stranger, stranger.id)).toMatchObject({
      name: 'No Stranger',
      zip: '48104',
      state: 'MI',
      about: 'New text',
      whyAiRisk: 'Why',
      wantedWork: 'Social media',
      hours: 'over_10',
    })

    await updateOwnProfile(stranger, { whyAiRisk: null, wantedWork: null })
    expect(await getProfile(stranger, stranger.id)).toMatchObject({
      about: 'New text',
      whyAiRisk: null,
      wantedWork: null,
    })
  })

  it('leaves alone what it is not given, and everybody else', async () => {
    await updateOwnProfile(applicant, { about: 'Only this' })

    expect(await getProfile(applicant, applicant.id)).toMatchObject({
      name: 'Applicant',
      zip: '52240',
      state: 'IA',
      about: 'Only this',
      whyAiRisk: 'Why the applicant cares',
    })
    expect(await getProfile(admin, member.id)).toMatchObject({ about: 'About the member' })
  })

  it('makes nobody an admin, and gives nobody another address', async () => {
    const sneaky = {
      name: 'Sneaky',
      isAdmin: true,
      email: 'other@example.com',
      emailVerified: true,
    }

    await updateOwnProfile(stranger, sneaky)

    expect(await prisma.user.findUnique({ where: { id: stranger.id } })).toMatchObject({
      name: 'Sneaky',
      isAdmin: false,
      email: stranger.email,
      emailVerified: false,
    })
  })
})

const aStep = { title: 'A new step', everyone: true, body: 'How to' }
const taskTitles = async (slug: string) =>
  (await getProject(admin, slug))!.tasks.map((step) => step.title)

describe('rule 10: the lead of a group and admins change what its pages show', () => {
  it('shows the lead what Manage edits', async () => {
    expect(await getManaged(lead, { slug: 'town-halls' })).toMatchObject({
      id: stream.id,
      kind: 'project',
      name: 'Town halls',
      instructions: 'Instructions for members',
      tasks: [{ title: 'First step', body: 'How to' }, { title: 'Second step' }],
    })
    expect(await getManaged(admin, { id: stream.id })).toMatchObject({
      slug: 'town-halls',
      leadId: lead.id,
    })
    expect(await getManaged(admin, { slug: 'no-such-group' })).toBeNull()
  })

  it('lets the lead change the content of their group, and an admin that of any', async () => {
    expect(
      await updateContent(lead, stream.id, {
        name: 'Town halls and forums',
        commitment: 'About 4 hours a month',
        description: 'A new description',
        questions: 'Which town hall?\nA link (optional)',
        instructions: 'New instructions',
      }),
    ).toBe(true)
    expect(
      await updateContent(admin, localGroup.id, { name: 'Iowa City area', zip: '52240' }),
    ).toBe(true)

    expect(await getGroup(stranger, 'town-halls')).toMatchObject({
      name: 'Town halls and forums',
      commitment: 'About 4 hours a month',
      description: 'A new description',
      questions: 'Which town hall?\nA link (optional)',
      // What the form did not hold stays.
      expectations: 'Public expectations',
    })
    expect((await getGroup(member, 'town-halls'))?.memberContent).toMatchObject({
      instructions: 'New instructions',
      resources: 'Resources for members',
    })
    expect(await getGroup(stranger, 'iowa-city')).toMatchObject({
      name: 'Iowa City area',
      zip: '52240',
    })
  })

  it('lets them give a task for everyone its due date and steps, and keeps who did it', async () => {
    const [first] = (await getProject(member, 'town-halls'))!.tasks
    await setOwnDone(member, first.id, true)
    await updateTask(lead, first.id, { due: dayOf(7), steps: 'Read\nCall' })
    expect((await getProject(member, 'town-halls'))!.tasks[0]).toMatchObject({
      title: 'First step',
      due: dayOf(7),
      done: true,
      steps: [
        { title: 'Read', done: false },
        { title: 'Call', done: false },
      ],
    })
    // A form that sends neither leaves both.
    await updateTask(lead, first.id, { title: 'The first step' })
    expect((await getManaged(lead, { id: stream.id }))!.tasks[0]).toMatchObject({
      title: 'The first step',
      due: dayOf(7),
      steps: 'Read\nCall',
    })
    expect(await updateTask(stranger, first.id, { due: null })).toBeNull()
  })

  it('lets them add, change, move and remove the tasks for everyone, and keeps the members’ progress', async () => {
    const [first, second] = (await getProject(member, 'town-halls'))!.tasks
    await setOwnDone(member, second.id, true)

    expect(await addTask(lead, stream.id, aStep)).toBe(true)
    expect(await taskTitles('town-halls')).toEqual(['First step', 'Second step', 'A new step'])

    expect(await updateTask(admin, second.id, { title: 'The second step', body: '' })).toEqual({
      kind: 'project',
      slug: 'town-halls',
      template: false,
      number: 2,
    })
    expect((await getProject(member, 'town-halls'))!.tasks[1]).toMatchObject({
      title: 'The second step',
      body: '',
      done: true,
    })

    expect(await moveTask(lead, second.id, -1)).toEqual({
      kind: 'project',
      slug: 'town-halls',
      template: false,
    })
    expect(await taskTitles('town-halls')).toEqual(['The second step', 'First step', 'A new step'])
    // At the end of the list a task stays where it is.
    await moveTask(lead, second.id, -1)
    await moveTask(lead, first.id, 1)
    await moveTask(lead, first.id, 1)
    expect(await taskTitles('town-halls')).toEqual(['The second step', 'A new step', 'First step'])
    // A drag moves it any number of places, as far as the list goes.
    await moveTask(lead, first.id, -2)
    expect(await taskTitles('town-halls')).toEqual(['First step', 'The second step', 'A new step'])
    await moveTask(lead, first.id, 7)
    expect(await taskTitles('town-halls')).toEqual(['The second step', 'A new step', 'First step'])
    expect((await getProject(member, 'town-halls'))!.tasks.map((step) => step.done)).toEqual([
      true,
      false,
      false,
    ])

    expect(await removeTask(lead, second.id)).toEqual({
      kind: 'project',
      slug: 'town-halls',
      template: false,
    })
    expect(await taskTitles('town-halls')).toEqual(['A new step', 'First step'])
    expect(await prisma.taskProgress.count()).toBe(0)
  })

  it('changes nothing for anybody else: a member, an applicant, a stranger, another group’s lead', async () => {
    const [first] = (await getProject(member, 'town-halls'))!.tasks

    for (const person of [member, applicant, rejected, stranger, otherLead]) {
      expect(await getManaged(person, { slug: 'town-halls' })).toBeNull()
      expect(await getManaged(person, { id: stream.id })).toBeNull()
      expect(await updateContent(person, stream.id, { name: 'Taken over' })).toBe(false)
      expect(await addTask(person, stream.id, aStep)).toBe(false)
      expect(await updateTask(person, first.id, aStep)).toBeNull()
      expect(await moveTask(person, first.id, 1)).toBeNull()
      expect(await removeTask(person, first.id)).toBeNull()
    }
    // A lead manages their own group and no other.
    expect(await getManaged(lead, { slug: 'iowa-city' })).toBeNull()
    expect(await updateContent(lead, localGroup.id, { name: 'Taken over' })).toBe(false)

    expect(await getGroup(stranger, 'town-halls')).toMatchObject({ name: 'Town halls' })
    expect(await getGroup(stranger, 'iowa-city')).toMatchObject({ name: 'Iowa City' })
    expect(await taskTitles('town-halls')).toEqual(['First step', 'Second step'])
  })

  it('changes the content and nothing else: not the lead, the address or the kind', async () => {
    const sneaky = {
      name: 'Sneaky',
      slug: 'taken-over',
      kind: 'vacancy',
      leadId: stranger.id,
      discordChannelId: '999',
    }

    await updateContent(lead, stream.id, sneaky)
    const [first] = (await getProject(lead, 'town-halls'))!.tasks
    await updateTask(lead, first.id, { ...aStep, groupId: localGroup.id, position: 9 } as never)

    expect(await prisma.group.findUnique({ where: { id: stream.id } })).toMatchObject({
      name: 'Sneaky',
      slug: 'town-halls',
      kind: 'project',
      leadId: lead.id,
      discordChannelId: '123',
    })
    expect(await prisma.task.findUnique({ where: { id: first.id } })).toMatchObject({
      title: 'A new step',
      groupId: stream.id,
      position: 1,
    })
  })

  it('writes of a form the fields it is given, and nothing when it is given none', async () => {
    const before = await prisma.group.findUnique({ where: { id: stream.id } })

    expect(await updateContent(lead, stream.id, {})).toBe(true)
    expect(await updateContent(lead, stream.id, { resources: 'New resources' })).toBe(true)

    expect(await prisma.group.findUnique({ where: { id: stream.id } })).toMatchObject({
      ...before,
      resources: 'New resources',
      updatedAt: expect.any(Date),
    })
    const [first] = (await getProject(lead, 'town-halls'))!.tasks
    await updateTask(lead, first.id, { due: dayOf(5) })
    expect((await getProject(lead, 'town-halls'))!.tasks[0]).toMatchObject({
      title: 'First step',
      due: dayOf(5),
      body: 'How to',
    })
  })

  it('lets two move the tasks of one list at the same moment', async () => {
    for (const title of ['Third', 'Fourth', 'Fifth']) {
      await addTask(lead, stream.id, { ...aStep, title })
    }
    const steps = (await getProject(lead, 'town-halls'))!.tasks

    // Each numbers the whole list: without one order of rows they would wait for each other
    // for good, and Postgres would end one of them.
    await Promise.all(
      Array.from({ length: 40 }, (_, n) =>
        moveTask(n % 2 ? lead : admin, steps[n % steps.length].id, n % 3 ? 1 : -1),
      ),
    )

    const positions = await prisma.task.findMany({ orderBy: { position: 'asc' } })
    expect(positions.map((step) => step.position)).toEqual([1, 2, 3, 4, 5])
  })

  it('adds a task once when its Save is sent twice', async () => {
    await addTask(lead, stream.id, aStep)
    expect(await addTask(lead, stream.id, aStep)).toBe(true)
    expect(await taskTitles('town-halls')).toEqual(['First step', 'Second step', 'A new step'])

    // Another task, and the same one again after it, are added.
    await addTask(lead, stream.id, { ...aStep, title: 'Another step' })
    await addTask(lead, stream.id, aStep)
    expect(await taskTitles('town-halls')).toHaveLength(5)
  })

  it('gives tasks to a project, joined by application or not, and Getting started, and nothing else', async () => {
    const open = await addGroup(admin, OPEN_PROJECT, { name: 'Share the video' })
    const start = await createGroup({ ...GET_STARTED, slug: 'getting-started' })
    const vacancy = await addGroup(admin, VACANCY, { name: 'Media outreach' })

    expect(await addTask(admin, open!.id, aStep)).toBe(true)
    expect(await addTask(admin, start.id, aStep)).toBe(true)
    expect((await getProject(stranger, 'getting-started'))!.tasks).toMatchObject([
      { title: 'A new step', everyone: true },
    ])
    expect(await addTask(admin, localGroup.id, aStep)).toBe(false)
    expect(await addTask(admin, vacancy!.id, aStep)).toBe(false)
    expect(await addTask(admin, 'no-such-group', aStep)).toBe(false)
    expect(await updateTask(admin, 'no-such-step', aStep)).toBeNull()
    expect(await prisma.task.count()).toBe(4)
  })
})

describe('rule 11: admins alone add a group, name its lead, change its address and remove it', () => {
  const named = (leadEmail: string | null) => ({ leadEmail, hidden: false })

  it('lets an admin add each kind with what its form held, at an address from the name', async () => {
    expect(
      await addGroup(
        admin,
        VACANCY,
        { name: 'Start a local group', description: 'A lot of work' },
        { leadEmail: null, hidden: true },
      ),
    ).toEqual({
      id: expect.any(String),
      kind: 'vacancy',
      slug: 'start-a-local-group',
      template: false,
      leadUnknown: false,
    })
    expect(await getGroup(admin, 'start-a-local-group')).toMatchObject({
      kind: 'vacancy',
      name: 'Start a local group',
      description: 'A lot of work',
      expectations: '',
      hidden: true,
      lead: null,
      memberCount: 0,
    })
    // An address that is taken, by whatever kind, gets a number; a name without letters a word.
    expect(await addGroup(admin, LOCAL_GROUP, { name: 'Town halls', zip: '52240' })).toMatchObject({
      kind: 'local_community',
      slug: 'town-halls-2',
    })
    expect(await addGroup(admin, PROJECT, { name: 'Town halls!' })).toMatchObject({
      slug: 'town-halls-3',
    })
    expect(await addGroup(admin, OPEN_PROJECT, { name: '…' })).toMatchObject({
      kind: 'project',
      slug: 'project',
    })
    // A project an admin adds is listed for everyone, as every stream was; how it is joined is
    // what its form said. A project nobody joins is never added: `added` gives none.
    expect(await prisma.group.findUnique({ where: { slug: 'project' } })).toMatchObject({
      byApplication: false,
      listed: true,
      enrolls: null,
      leadId: null,
    })
    expect(await prisma.group.findUnique({ where: { slug: 'town-halls-3' } })).toMatchObject({
      byApplication: true,
      listed: true,
      leadId: admin.id,
    })
    // A local group is joined with one click (since 2026-11-28); without a lead it is a local
    // circle, with nobody in it (since 2026-11-30).
    expect(await prisma.group.findUnique({ where: { slug: 'town-halls-2' } })).toMatchObject({
      byApplication: false,
      listed: false,
      leadId: null,
    })
    // The content and nothing else: not an address or a channel of the caller's choosing.
    const sneaky = { name: 'Sneaky', slug: 'taken-over', discordChannelId: '999', leadId: lead.id }
    expect(await addGroup(admin, VACANCY, sneaky)).toMatchObject({ slug: 'sneaky' })
    expect(await prisma.group.findUnique({ where: { slug: 'sneaky' } })).toMatchObject({
      discordChannelId: null,
      leadId: null,
    })
  })

  it('adds a stream with its lead, a member with that: the admin, unless they name another', async () => {
    expect(
      await addGroup(admin, PROJECT, { name: 'Op-eds & letters', commitment: 'A few hours' }),
    ).toMatchObject({ kind: 'project', slug: 'op-eds-letters', leadUnknown: false })
    expect(await getGroup(admin, 'op-eds-letters')).toMatchObject({
      name: 'Op-eds & letters',
      commitment: 'A few hours',
      lead: { id: admin.id },
      membership: 'member',
      memberCount: 1,
    })

    await addGroup(admin, PROJECT, { name: 'Phone banking' }, named(member.email))
    expect(await getGroup(member, 'phone-banking')).toMatchObject({
      lead: { id: member.id },
      membership: 'member',
      canManage: true,
    })
    expect(
      await prisma.membership.findFirst({ where: { group: { slug: 'phone-banking' } } }),
    ).toMatchObject({ userId: member.id, status: 'member', decidedById: admin.id })
    expect((await getGroup(admin, 'phone-banking'))?.membership).toBeNull()

    // An address nobody has signed up with: the admin leads it, and is told so.
    expect(
      await addGroup(admin, PROJECT, { name: 'Letters' }, named('nobody@example.com')),
    ).toMatchObject({ slug: 'letters', leadUnknown: true })
    expect(await getGroup(stranger, 'letters')).toMatchObject({ lead: { id: admin.id } })
  })

  it('adds a local group with the lead who was named, else a local circle; the other kinds have none', async () => {
    // No lead: a local circle, anywhere, which nobody is in, the admin neither (since
    // 2026-11-30), and which anyone joins with one click.
    const where = { name: 'Ann Arbor for a Pause', place: 'Ann Arbor, MI', zip: '48104' }
    expect(await addGroup(admin, LOCAL_GROUP, where)).toEqual({
      id: expect.any(String),
      kind: 'local_community',
      slug: 'ann-arbor-for-a-pause',
      template: false,
      leadUnknown: false,
    })
    expect(
      await prisma.group.findUnique({ where: { slug: 'ann-arbor-for-a-pause' } }),
    ).toMatchObject({ ...where, byApplication: false, leadId: null, creatorId: null })
    expect(await getGroup(stranger, 'ann-arbor-for-a-pause')).toMatchObject({
      kind: 'local_community',
      lead: null,
      memberCount: 0,
    })
    expect(await joinOpen(stranger, 'ann-arbor-for-a-pause')).toMatchObject({
      kind: 'local_community',
    })
    expect(await getGroup(stranger, 'ann-arbor-for-a-pause')).toMatchObject({
      membership: 'member',
      memberCount: 1,
    })

    // A lead who has signed up: a local group, with them as its member.
    expect(
      await addGroup(admin, LOCAL_GROUP, { name: 'Detroit', zip: '48201' }, named(member.email)),
    ).toMatchObject({ kind: 'local_group', leadUnknown: false })
    expect(await getGroup(member, 'detroit')).toMatchObject({
      kind: 'local_group',
      lead: { id: member.id },
      membership: 'member',
      memberCount: 1,
    })

    // An address nobody has signed up with: a local circle all the same, and the admin is told so.
    expect(
      await addGroup(
        admin,
        LOCAL_GROUP,
        { name: 'Austin', zip: '78701' },
        named('nobody@example.com'),
      ),
    ).toMatchObject({ kind: 'local_community', leadUnknown: true })
    expect(await getGroup(stranger, 'austin')).toMatchObject({ lead: null, memberCount: 0 })

    // A national team without a lead who has signed up is still led by the admin.
    expect(
      await addGroup(admin, NATIONAL_TEAM, { name: 'Press' }, named('nobody@example.com')),
    ).toMatchObject({ kind: 'national_team', leadUnknown: true })
    expect(await getGroup(stranger, 'press')).toMatchObject({ lead: { id: admin.id } })

    expect(
      await addGroup(admin, VACANCY, { name: 'Media outreach' }, named(member.email)),
    ).toMatchObject({ leadUnknown: false })
    expect(await getGroup(stranger, 'media-outreach')).toMatchObject({
      lead: null,
      memberCount: 0,
    })
  })

  it('adds a group once when its form is sent twice', async () => {
    const added = await addGroup(admin, PROJECT, { name: 'Phone banking' })

    expect(await addGroup(admin, PROJECT, { name: 'Phone banking' })).toEqual(added)
    expect(await prisma.group.count({ where: { name: 'Phone banking' } })).toBe(1)

    // A minute later it is a second one of that name.
    await prisma.group.updateMany({
      where: { name: 'Phone banking' },
      data: { createdAt: new Date(Date.now() - 61_000) },
    })
    expect(await addGroup(admin, PROJECT, { name: 'Phone banking' })).toMatchObject({
      kind: 'project',
      slug: 'phone-banking-2',
    })
  })

  it('sets of the address the one it is given, and leaves the lead', async () => {
    expect(await updateSettings(admin, stream.id, { slug: 'questions' })).toEqual({
      kind: 'project',
      slug: 'questions',
      template: false,
    })
    expect(await getGroup(stranger, 'questions')).toMatchObject({ lead: { id: lead.id } })

    expect(await updateSettings(admin, stream.id, {})).toEqual({
      kind: 'project',
      slug: 'questions',
      template: false,
    })
    expect(await getGroup(stranger, 'questions')).toMatchObject({ lead: { id: lead.id } })
  })

  it('lets an admin make a member its lead, who keeps their membership; the lead before stays a member (since 2026-11-29)', async () => {
    await createMembership(lead.id, stream.id, 'member')
    const before = await prisma.membership.findFirst({ where: { userId: member.id } })
    expect(await setLead(admin, stream.id, member.id)).toBe(true)
    expect(await getGroup(member, 'town-halls')).toMatchObject({
      lead: { id: member.id },
      canManage: true,
      membership: 'member',
    })
    expect(await prisma.membership.findUnique({ where: { id: before!.id } })).toEqual(before)
    // The lead who was replaced is a member still, and manages it no longer.
    expect(await getGroup(lead, 'town-halls')).toMatchObject({
      canManage: false,
      membership: 'member',
    })
    expect(await updateContent(lead, stream.id, { name: 'Still mine' })).toBe(false)
    expect(await prisma.membership.count({ where: { groupId: stream.id } })).toBe(4)
  })

  it('makes no lead of whoever is no member, takes no lead away, and gives a vacancy none', async () => {
    // Nothing in it, an applicant, rejected.
    for (const person of [stranger, applicant, rejected]) {
      expect(await setLead(admin, stream.id, person.id)).toBe(false)
    }
    expect(await getGroup(stranger, 'town-halls')).toMatchObject({ lead: { id: lead.id } })
    // Nobody became a member, and nobody stopped being one.
    expect(await prisma.membership.count({ where: { status: 'member' } })).toBe(2)

    const vacancy = await addGroup(admin, VACANCY, { name: 'Media outreach' })
    await createMembership(stranger.id, vacancy!.id, 'member')
    expect(await setLead(admin, vacancy!.id, stranger.id)).toBe(false)
    expect(await getGroup(stranger, 'media-outreach')).toMatchObject({ lead: null })
  })

  it('lets an admin change a page’s address, but not to one that is taken', async () => {
    expect(await updateSettings(admin, stream.id, { slug: 'town-hall-questions' })).toEqual({
      kind: 'project',
      slug: 'town-hall-questions',
      template: false,
    })
    expect(await getGroup(stranger, 'town-halls')).toBeNull()
    expect(await getGroup(stranger, 'town-hall-questions')).toMatchObject({
      name: 'Town halls',
      lead: { id: lead.id },
    })

    expect(await updateSettings(admin, stream.id, { slug: 'iowa-city', hidden: true })).toBe(
      'address-taken',
    )
    // Nothing of it happened: not the address, not the rest.
    expect(await getGroup(stranger, 'town-hall-questions')).toMatchObject({ lead: { id: lead.id } })
    expect(await prisma.group.findUnique({ where: { id: stream.id } })).toMatchObject({
      hidden: false,
    })
    expect(await updateSettings(admin, 'no-such-group', { slug: 'x' })).toBeNull()
  })

  it('lets an admin take a group out of the hub, with all that hangs on it', async () => {
    const [first] = (await getProject(member, 'town-halls'))!.tasks
    await setOwnDone(member, first.id, true)

    expect(await removeGroup(admin, stream.id)).toBe('project')

    expect(await getGroup(admin, 'town-halls')).toBeNull()
    expect(await prisma.task.count()).toBe(0)
    expect(await prisma.taskProgress.count()).toBe(0)
    // The other group and its people are as they were.
    expect(await listOwnMemberships(member)).toMatchObject([{ group: { slug: 'iowa-city' } }])
    expect(await prisma.user.count()).toBe(7)
    expect(await removeGroup(admin, stream.id)).toBeNull()
  })

  it('tells an admin what goes with a group before they remove it, and nobody else', async () => {
    // Its tasks, its member and the application that waits; not the rejected one, nor its lead.
    expect((await getManaged(admin, { slug: 'town-halls' }))?.removal).toEqual({
      members: 1,
      applications: 1,
      tasks: 2,
      roles: 0,
      projects: [],
    })
    // A team's projects go with it, by name, ended and hidden ones too, and its roles (rule 53).
    await createGroup({ kind: 'project', name: 'Flyering', teamId: localGroup.id, hidden: true })
    await createGroup({
      kind: 'project',
      name: 'Door knocking',
      teamId: localGroup.id,
      ended: 'done',
    })
    await prisma.role.create({ data: { groupId: localGroup.id, name: 'Host' } })
    expect((await getManaged(admin, { slug: 'iowa-city' }))?.removal).toEqual({
      members: 1,
      applications: 0,
      tasks: 0,
      roles: 1,
      projects: ['Door knocking', 'Flyering'],
    })
    // Its own lead manages it, and is told nothing: only admins remove.
    expect(await getManaged(otherLead, { slug: 'iowa-city' })).toMatchObject({ removal: null })
    expect(await getManaged(lead, { slug: 'town-halls' })).toMatchObject({ removal: null })
    // A project nobody joins stays.
    const start = await createGroup({ ...GET_STARTED, slug: 'getting-started' })
    expect(await getManaged(admin, { id: start.id })).toMatchObject({ removal: null })
  })

  it('keeps Getting started in the hub, and shown: it is everyone’s', async () => {
    const start = await createGroup({ ...GET_STARTED, slug: 'getting-started' })

    expect(await removeGroup(admin, start.id)).toBeNull()
    expect(await updateSettings(admin, start.id, { hidden: true, slug: 'start' })).toEqual({
      kind: 'project',
      slug: 'start',
      template: false,
    })
    expect(await getGroup(stranger, 'start')).toMatchObject({ hidden: false })
  })

  it('lets nobody else do any of it, a group’s own lead included', async () => {
    for (const person of [lead, otherLead, member, applicant, stranger]) {
      expect(await addGroup(person, PROJECT, { name: 'Mine' })).toBeNull()
      expect(await addGroup(person, LOCAL_GROUP, { name: 'Mine', zip: '52240' })).toBeNull()
      expect(await updateSettings(person, stream.id, { slug: 'mine', hidden: true })).toBeNull()
      // A member of it, themselves too: none of them makes a lead.
      expect(await setLead(person, stream.id, member.id)).toBe(false)
      expect(await removeGroup(person, stream.id)).toBeNull()
      expect(await removeGroup(person, localGroup.id)).toBeNull()
    }

    expect(await prisma.group.findMany({ orderBy: { slug: 'asc' } })).toMatchObject([
      { slug: 'iowa-city', leadId: otherLead.id },
      { slug: 'town-halls', leadId: lead.id },
    ])
    expect(await prisma.membership.count()).toBe(4)
  })
})

describe('rule 12: anyone signed in applies to a stream, a national team or a vacancy', () => {
  // A national team of the other lead's; a local group takes no application (rule 7).
  const nationalTeam = () =>
    createGroup({ ...NATIONAL_TEAM, name: 'Comms', slug: 'comms', leadId: otherLead.id })

  it('makes an application that waits, which its lead reads, with the lead to tell', async () => {
    const team = await nationalTeam()
    expect(await applyTo(stranger, team.id, 'I write')).toEqual({
      group: { id: team.id, kind: 'national_team', name: 'Comms', slug: 'comms' },
      reviewers: [otherLead.email],
    })

    expect(await listOwnMemberships(stranger)).toMatchObject([
      { status: 'pending', applicationText: 'I write', group: { slug: 'comms' } },
    ])
    expect(await listApplications(otherLead, team.id)).toContainEqual(
      expect.objectContaining({ status: 'pending', applicationText: 'I write' }),
    )
    // The applicant sees their own application only; another group's lead none of it.
    expect(await listApplications(stranger, team.id)).toBeNull()
    expect(await listApplications(lead, team.id)).toBeNull()
  })

  it('tells the admins where the group has no lead, as a vacancy has none', async () => {
    const vacancy = await createGroup({ ...VACANCY, slug: 'media' })

    expect(await applyTo(stranger, vacancy.id, 'I did PR')).toMatchObject({
      reviewers: [admin.email],
    })
    expect(await listApplications(admin, vacancy.id)).toMatchObject([{ status: 'pending' }])
  })

  it('lets one who was rejected apply again, in the same row, which waits anew', async () => {
    expect(await applyTo(rejected, stream.id, 'Second try')).not.toBeNull()

    expect(await listOwnMemberships(rejected)).toMatchObject([
      { status: 'pending', applicationText: 'Second try', decidedAt: null },
    ])
    expect(await prisma.membership.count({ where: { userId: rejected.id } })).toBe(1)
  })

  it('keeps the answers to a group’s questions, each with its question, for whoever reviews', async () => {
    const team = await nationalTeam()
    const answers = [
      { question: 'What would you write?', answer: 'Op-eds' },
      { question: 'A public profile (optional)', answer: '' },
    ]
    expect(await applyTo(stranger, team.id, null, answers)).not.toBeNull()

    expect(await listApplications(otherLead, team.id)).toContainEqual(
      expect.objectContaining({ status: 'pending', applicationText: null, answers }),
    )
    expect(await listOwnMemberships(stranger)).toMatchObject([{ applicationAnswers: answers }])
    // An application of one text has no answers; nor has a row that holds something else.
    expect(await listApplications(lead, stream.id)).toContainEqual(
      expect.objectContaining({ applicationText: 'Please let me in', answers: [] }),
    )
    await prisma.membership.updateMany({
      where: { userId: stranger.id },
      data: { applicationAnswers: [{ question: 'Half an answer' }, 'no answer', null] },
    })
    expect(await listApplications(otherLead, team.id)).toContainEqual(
      expect.objectContaining({ status: 'pending', answers: [] }),
    )
  })

  it('replaces what was written when one who was rejected applies again', async () => {
    const first = [{ question: 'Why?', answer: 'Because' }]
    await prisma.membership.updateMany({
      where: { userId: rejected.id },
      data: { applicationAnswers: first },
    })
    expect(await applyTo(rejected, stream.id, 'Second try')).not.toBeNull()

    expect(await listApplications(lead, stream.id)).toContainEqual(
      expect.objectContaining({ status: 'pending', applicationText: 'Second try', answers: [] }),
    )
  })

  it('takes none for a project that has ended; decides those that wait', async () => {
    await prisma.group.update({ where: { id: stream.id }, data: { ended: 'cancelled' } })
    expect(await applyTo(stranger, stream.id, 'Let me in')).toBeNull()
    expect(await listOwnMemberships(stranger)).toEqual([])
    // One who was rejected, too.
    expect(await applyTo(rejected, stream.id, 'Second try')).toBeNull()

    // The applications that wait are still decided.
    const waiting = await prisma.membership.findFirstOrThrow({
      where: { userId: applicant.id, groupId: stream.id },
    })
    expect(await decide(lead, waiting.id, 'member')).not.toBeNull()
  })

  it('changes nothing for whoever is in, waits or leads, for a stream without application and for nothing', async () => {
    const open = await createGroup({ ...OPEN_PROJECT, slug: 'share-the-video' })
    expect(await applyTo(member, stream.id, 'Again')).toBeNull()
    expect(await applyTo(applicant, stream.id, 'Again')).toBeNull()
    expect(await applyTo(lead, stream.id, 'Mine')).toBeNull()
    expect(await applyTo(stranger, open.id, 'Let me in')).toBeNull()
    expect(await applyTo(stranger, 'no-such-group', 'Let me in')).toBeNull()

    expect(await listApplications(lead, stream.id)).toMatchObject([
      { status: 'member', applicationText: 'I would like to help' },
      { status: 'pending', applicationText: 'Please let me in' },
      { status: 'rejected' },
    ])
    expect(await listOwnMemberships(stranger)).toEqual([])
  })
})

describe('rule 13: the lead of a group and admins decide its applications', () => {
  const idOf = async (person: Person) =>
    (await prisma.membership.findFirstOrThrow({ where: { userId: person.id, groupId: stream.id } }))
      .id

  it('lets the lead accept one that waits, who is a member from then on', async () => {
    const decision = await decide(lead, await idOf(applicant), 'member')

    expect(decision).toEqual({
      status: 'member',
      group: { kind: 'project', name: 'Town halls', slug: 'town-halls' },
      applicant: { id: applicant.id, email: applicant.email },
      decider: { email: lead.email, name: 'Lead' },
    })
    expect(await getGroup(applicant, 'town-halls')).toMatchObject({
      membership: 'member',
      memberContent: { instructions: 'Instructions for members' },
    })
    expect(await listApplications(lead, stream.id)).toContainEqual(
      expect.objectContaining({ status: 'member', decidedBy: { id: lead.id, name: 'Lead' } }),
    )
  })

  it('lets an admin reject, once: a decided one is not decided again', async () => {
    const id = await idOf(applicant)
    expect(await decide(admin, id, 'rejected')).toMatchObject({ status: 'rejected' })
    expect(await decide(lead, id, 'member')).toBeNull()
    expect((await getGroup(applicant, 'town-halls'))?.membership).toBe('rejected')
  })

  it('undoes a decision: the application waits again, and a member is one no more', async () => {
    const id = await idOf(member)
    expect(await undoDecision(lead, id)).toEqual({
      kind: 'project',
      slug: 'town-halls',
      userId: member.id,
    })

    expect(await getGroup(member, 'town-halls')).toMatchObject({
      membership: 'pending',
      memberContent: null,
    })
    expect(await undoDecision(lead, id)).toBeNull() // it waits: nothing to undo
    expect(await undoDecision(admin, await idOf(rejected))).not.toBeNull()
  })

  it('undoes nobody’s being lead', async () => {
    const own = await prisma.membership.create({
      data: { userId: lead.id, groupId: stream.id, status: 'member' },
    })
    expect(await undoDecision(lead, own.id)).toBeNull()
    expect(await undoDecision(admin, own.id)).toBeNull()
  })

  it('lets nobody else decide: a member, the applicant, a stranger, another group’s lead', async () => {
    const id = await idOf(applicant)
    for (const person of [member, applicant, stranger, otherLead]) {
      expect(await decide(person, id, 'member')).toBeNull()
      expect(await undoDecision(person, await idOf(member))).toBeNull()
    }
    expect(await listApplications(lead, stream.id)).toMatchObject([
      { status: 'member' },
      { status: 'pending' },
      { status: 'rejected' },
    ])
  })

  it('undoes nothing in what is joined with one click, which keeps its applications to read', async () => {
    // The quests that took applications, since 2026-11-30: what was decided there stands.
    await prisma.group.update({ where: { id: stream.id }, data: { byApplication: false } })
    for (const person of [lead, admin]) {
      expect(await undoDecision(person, await idOf(member))).toBeNull()
      expect(await undoDecision(person, await idOf(rejected))).toBeNull()
    }
    expect(await listApplications(lead, stream.id)).toMatchObject([
      { status: 'member', applicationText: 'I would like to help' },
      { status: 'pending', applicationText: 'Please let me in' },
      { status: 'rejected' },
    ])
  })
})

describe('rule 14: a hidden group is for those who manage it only', () => {
  beforeEach(async () => {
    await updateSettings(admin, stream.id, { hidden: true })
  })

  it('leaves it out of every list and page for everybody else, its members included', async () => {
    for (const person of [member, applicant, stranger, otherLead]) {
      expect(await getGroup(person, 'town-halls')).toBeNull()
      expect((await listGroups(person)).map(({ slug }) => slug)).toEqual(['iowa-city'])
      expect((await ownOf(person)).map(({ slug }) => slug)).not.toContain('town-halls')
    }
    expect(await applyTo(stranger, stream.id, 'Let me in')).toBeNull()
  })

  it('lets nobody join a stream without application that is hidden', async () => {
    const open = await createGroup({ ...OPEN_PROJECT, slug: 'share-the-video', hidden: true })

    // Nobody: an admin, who sees it, neither.
    for (const person of [stranger, admin]) {
      expect(await joinOpen(person, 'share-the-video')).toBeNull()
    }
    expect(await prisma.membership.count({ where: { groupId: open.id } })).toBe(0)
  })

  it('shows it to its lead and to admins, marked hidden, with the applications waiting', async () => {
    for (const person of [lead, admin]) {
      expect(await getGroup(person, 'town-halls')).toMatchObject({ hidden: true, waiting: 1 })
      expect((await listGroups(person)).map(({ slug }) => slug)).toContain('town-halls')
    }
    expect(await ownOf(lead)).toMatchObject([{ slug: 'town-halls', waiting: 1 }])
    expect((await getGroup(member, 'iowa-city'))?.waiting).toBeNull()
  })

  it('is hidden and shown again by admins alone', async () => {
    expect(await updateSettings(lead, stream.id, { hidden: false })).toBeNull()
    expect(await getGroup(stranger, 'town-halls')).toBeNull()
    await updateSettings(admin, stream.id, { hidden: false })
    expect(await getGroup(stranger, 'town-halls')).not.toBeNull()
  })
})

describe('rule 15: everyone in the hub connects their own Discord, and nobody else', () => {
  it('lets a trial member, a member and an admin connect, in a group or in none', async () => {
    const trial = await createPerson({ standing: 'trial' })
    for (const person of [member, admin, stranger, applicant, trial]) {
      expect(canConnectDiscord(person)).toBe(true)
    }
  })

  it('lets nobody connect who is not in the hub, whatever they are a member of', async () => {
    for (const standing of ['signed_up', 'invited', 'applied'] as const) {
      const outside = await createPerson({ standing })
      await createMembership(outside.id, localGroup.id, 'member')
      expect(canConnectDiscord(outside), standing).toBe(false)
      expect(await linkDiscord(outside, '222222222222222222', 'outside')).toBe('taken')
    }
    expect(await prisma.user.count({ where: { discordUserId: { not: null } } })).toBe(0)
  })

  it('gives Discord roles on the server to whom a human let in alone, whatever else they are in', async () => {
    // A stream without application of before v2 is a listed project: it carries a Discord role
    // from its first Save (Spec 17), and kept the members who joined it, whom nobody vetted.
    const open = await createGroup({ ...OPEN_PROJECT, discordRoleId: 'role-open' })
    await prisma.group.update({ where: { id: localGroup.id }, data: { discordRoleId: 'role-g' } })
    const roles = async (standing: Person['standing'], n: number) => {
      const person = await createPerson({ standing, discordUserId: `55555555555555555${n}` })
      await createMembership(person.id, open.id, 'member')
      await createMembership(person.id, localGroup.id, 'member')
      return (await discordRolesOf(person.id))?.wanted.sort()
    }
    expect(await roles('signed_up', 1)).toEqual([])
    expect(await roles('applied', 2)).toEqual([])
    // Whom a lead let in before the switch keeps what they had; whoever is in the hub too.
    expect(await roles('invited', 3)).toEqual(['role-g', 'role-open'])
    expect(await roles('trial', 4)).toEqual(['role-g', 'role-open'])
  })

  it('links an account to one person only', async () => {
    expect(await linkDiscord(member, '111111111111111111', 'member_on_discord')).toBe('linked')
    expect(await linkDiscord(lead, '111111111111111111', 'someone')).toBe('taken')
    const rows = await prisma.user.findMany({ where: { discordUserId: { not: null } } })
    expect(rows).toMatchObject([{ id: member.id, discordName: 'member_on_discord' }])
  })
})

describe('rule 16: the announcements, which admins post, and the Resources page', () => {
  const march: AnnouncementContent = {
    title: 'March Saturday',
    body: 'Sign up: https://luma.com/pfp',
    isTask: false,
    bar: true,
    showUntil: '2026-11-14',
  }
  const share: AnnouncementContent = {
    title: 'Share our post',
    body: 'The post: https://x.com/pfp',
    isTask: true,
    bar: false,
    showUntil: null,
  }

  it('is posted, changed and taken down by admins alone', async () => {
    for (const person of [lead, member, stranger]) {
      expect(await postAnnouncement(person, march)).toBeNull()
    }
    expect(await currentAnnouncements(stranger, '2026-11-11')).toEqual([])
    const id = (await postAnnouncement(admin, march))!
    expect(await currentAnnouncements(stranger, '2026-11-11')).toMatchObject([
      {
        id,
        title: 'March Saturday',
        opens: true,
        bar: true,
        showUntil: '2026-11-14',
        current: true,
        draft: false,
        ended: null,
        edit: false,
        doneCount: null,
      },
    ])
    for (const person of [lead, member, stranger]) {
      expect(await changeAnnouncement(person, id, { title: 'Mine' })).toBe(false)
      expect(await takeDownAnnouncement(person, id, '2026-11-11')).toBe(false)
    }
    expect(await changeAnnouncement(admin, id, { title: 'Changed', bar: false })).toBe(true)
    expect(await currentAnnouncements(stranger, '2026-11-11')).toMatchObject([
      { title: 'Changed', body: march.body, bar: false },
    ])
    // Saved with nothing changed, it is saved all the same; of none there is, nothing is.
    expect(await changeAnnouncement(admin, id, {})).toBe(true)
    expect(await changeAnnouncement(admin, id + 1, {})).toBe(false)
    expect(await currentAnnouncements(admin, '2026-11-11')).toMatchObject([{ edit: true }])
    expect(await takeDownAnnouncement(admin, id, '2026-11-11')).toBe(true)
    expect(await currentAnnouncements(stranger, '2026-11-11')).toEqual([])
    expect(await takeDownAnnouncement(admin, id, '2026-11-11')).toBe(false)
    expect(await getAnnouncement(stranger, id, '2026-11-11')).toMatchObject({
      title: 'Changed',
      current: false,
      ended: hubToday(),
    })
  })

  it('is current, where its admin put it, through its last day or until taken down, several at once', async () => {
    const first = (await postAnnouncement(admin, march))!
    expect(await currentAnnouncements(stranger, '2026-11-14')).toMatchObject([
      { id: first, bar: true, current: true },
    ])
    // Past the day after its last day, by the day alone: nothing is written.
    expect(await currentAnnouncements(stranger, '2026-11-15')).toEqual([])
    expect(await getAnnouncement(stranger, first, '2026-11-15')).toMatchObject({
      current: false,
      ended: '2026-11-14',
    })
    expect(await takeDownAnnouncement(admin, first, '2026-11-15')).toBe(false)
    // Posted, the next takes none down: the current ones stand beside each other, the newest
    // first, until each is taken down or its last day has passed.
    const second = (await postAnnouncement(admin, share))!
    const third = (await postAnnouncement(admin, { ...share, title: 'Third' }))!
    expect(await currentAnnouncements(stranger, '2026-11-14')).toMatchObject([
      { id: third, bar: false },
      { id: second, bar: false },
      { id: first, bar: true },
    ])
    expect(await currentAnnouncements(stranger, '2026-11-15')).toMatchObject([
      { id: third },
      { id: second },
    ])
    expect(await takeDownAnnouncement(admin, second, '2026-11-14')).toBe(true)
    expect(await currentAnnouncements(stranger, '2026-11-14')).toMatchObject([
      { id: third },
      { id: first },
    ])
    // The list is the admins': the current ones, then the past ones, each the newest first.
    for (const person of [lead, member, stranger]) {
      expect(await listAnnouncements(person, '2026-11-15')).toBeNull()
    }
    expect(await listAnnouncements(admin, '2026-11-15')).toMatchObject([
      { id: third, current: true, ended: null },
      { id: second, current: false, ended: hubToday() },
      { id: first, current: false, ended: '2026-11-14' },
    ])
  })

  it('is marked done, of a task, by whoever is in the hub for themselves; admins count the marks', async () => {
    const plain = (await postAnnouncement(admin, march))!
    const task = (await postAnnouncement(admin, share))!
    expect(await setAnnouncementDone(member, plain, true)).toBe(false)
    expect(await setAnnouncementDone(member, task, true)).toBe(true)
    expect(await setAnnouncementDone(member, task, true)).toBe(true)
    expect(await setAnnouncementDone(lead, task, true)).toBe(true)
    expect(await currentAnnouncements(member, '2026-11-11')).toMatchObject([
      { id: task, done: true, doneCount: null },
      { id: plain, done: false },
    ])
    expect(await currentAnnouncements(stranger, '2026-11-11')).toMatchObject([
      { done: false },
      { done: false },
    ])
    expect(await getAnnouncement(admin, task)).toMatchObject({ done: false, doneCount: 2 })
    expect(await getAnnouncement(admin, plain)).toMatchObject({ doneCount: null })
    expect(await setAnnouncementDone(member, task, false)).toBe(true)
    expect(await getAnnouncement(member, task)).toMatchObject({ done: false })
    expect(await getAnnouncement(admin, task)).toMatchObject({ doneCount: 1 })
    // A typo fixed keeps who marked it; the next one is marked anew, and a past one still.
    expect(await changeAnnouncement(admin, task, { title: 'Share our posts' })).toBe(true)
    expect(await getAnnouncement(lead, task)).toMatchObject({ done: true })
    expect(await takeDownAnnouncement(admin, task)).toBe(true)
    const next = (await postAnnouncement(admin, share))!
    expect(await getAnnouncement(lead, next)).toMatchObject({ done: false })
    expect(await setAnnouncementDone(member, task, true)).toBe(true)
    expect(await getAnnouncement(member, task)).toMatchObject({ done: true, current: false })
  })

  it('keeps a draft the admins’ alone until one posts it; a draft is deleted, a posted one never', async () => {
    for (const person of [lead, member, stranger]) {
      expect(await draftAnnouncement(person, share)).toBeNull()
    }
    const current = (await postAnnouncement(admin, march))!
    const draft = (await draftAnnouncement(admin, share))!
    // Nobody but the admins learns of it: not on Projects, not by its address, not to mark done.
    expect(await currentAnnouncements(stranger, '2026-11-11')).toMatchObject([{ id: current }])
    expect(await getAnnouncement(stranger, draft)).toBeNull()
    expect(await setAnnouncementDone(stranger, draft, true)).toBe(false)
    expect(await getAnnouncement(admin, draft)).toMatchObject({
      draft: true,
      current: false,
      ended: null,
      opens: true,
      doneCount: null,
    })
    expect(await listAnnouncements(admin, '2026-11-11')).toMatchObject([
      { id: draft, draft: true },
      { id: current, draft: false, current: true },
    ])
    // Saved as a draft, it changes only while it is one; it is never taken down.
    expect(await changeAnnouncement(admin, draft, { title: 'Share our posts' }, true)).toBe(true)
    expect(await takeDownAnnouncement(admin, draft)).toBe(false)
    for (const person of [lead, member, stranger]) {
      expect(await changeAnnouncement(person, draft, { title: 'Mine' })).toBe(false)
      expect(await postDraft(person, draft)).toBe(false)
      expect(await removeDraft(person, draft)).toBe(false)
    }
    // Posted, it is current beside the current ones, posted that moment, the newest.
    expect(await postDraft(admin, draft)).toBe(true)
    expect(await postDraft(admin, draft)).toBe(false)
    expect(await currentAnnouncements(stranger, '2026-11-11')).toMatchObject([
      { id: draft, title: 'Share our posts', draft: false, day: hubToday() },
      { id: current },
    ])
    expect(await setAnnouncementDone(stranger, draft, true)).toBe(true)
    // A posted one is changed no longer as a draft, nor deleted; a draft is.
    expect(await changeAnnouncement(admin, draft, { title: 'Mine' }, true)).toBe(false)
    expect(await removeDraft(admin, draft)).toBe(false)
    const dropped = (await draftAnnouncement(admin, share))!
    expect(await removeDraft(admin, dropped)).toBe(true)
    expect(await getAnnouncement(admin, dropped)).toBeNull()
    expect(await removeDraft(admin, dropped)).toBe(false)
  })

  it('has the Resources page for everyone, which admins alone change', async () => {
    expect(await getResources(stranger)).toEqual([])
    const guide = { title: 'A guide', url: 'https://example.com/guide', description: 'How' }
    const lobbying = (await addSection(admin, 'Lobbying'))!
    const comms = (await addSection(admin, 'Comms'))!
    expect(await addResource(admin, { sectionId: lobbying, ...guide })).toBe(lobbying)
    const agenda = { title: 'The agenda', url: '/projects/meet-with-congress', description: '' }
    expect(await addResource(admin, { sectionId: lobbying, ...agenda })).toBe(lobbying)
    const [first, second] = await prisma.resource.findMany({ orderBy: { position: 'asc' } })

    for (const person of [lead, member, stranger]) {
      expect(await addSection(person, 'Mine')).toBeNull()
      expect(await renameSection(person, lobbying, 'Mine')).toBeNull()
      expect(await moveSection(person, comms, -1)).toBe(false)
      expect(await removeSection(person, lobbying)).toBe(false)
      expect(await addResource(person, { sectionId: comms, ...guide })).toBeNull()
      expect(await updateResource(person, first.id, { title: 'Mine' })).toBeNull()
      expect(await moveResource(person, second.id, -1)).toBeNull()
      expect(await removeResource(person, first.id)).toBeNull()
    }
    const page = [
      {
        id: lobbying,
        name: 'Lobbying',
        resources: [
          { id: first.id, ...guide },
          { id: second.id, ...agenda },
        ],
      },
      { id: comms, name: 'Comms', resources: [] },
    ]
    expect(await getResources(stranger)).toEqual(page)

    // Moved, a resource within its section and a section on the page; at the end, nothing.
    expect(await moveResource(admin, second.id, -1)).toBe(lobbying)
    expect(await moveResource(admin, second.id, -1)).toBe(lobbying)
    expect(await moveSection(admin, comms, -1)).toBe(true)
    expect(await getResources(stranger)).toEqual([
      { ...page[1] },
      { ...page[0], resources: [page[0].resources[1], page[0].resources[0]] },
    ])

    // Saved with nothing changed, it stays as it was, and its section is said, not "no longer
    // there"; one that is gone is none, also then.
    expect(await updateResource(admin, first.id, {})).toBe(lobbying)

    // Into another section a resource goes at its end; a section goes with its resources.
    expect(await renameSection(admin, comms, 'Comms and press')).toBe(comms)
    expect(await updateResource(admin, first.id, { sectionId: comms, title: 'The guide' })).toBe(
      comms,
    )
    expect(await removeResource(admin, second.id)).toBe(lobbying)
    expect(await removeSection(admin, lobbying)).toBe(true)
    expect(await getResources(stranger)).toEqual([
      {
        id: comms,
        name: 'Comms and press',
        resources: [{ id: first.id, ...guide, title: 'The guide' }],
      },
    ])
    expect(await addResource(admin, { sectionId: lobbying, ...guide })).toBeNull()
    expect(await updateResource(admin, second.id, { title: 'Gone' })).toBeNull()
    expect(await updateResource(admin, second.id, {})).toBeNull()
  })
})

describe('rule 17: an admin joins a stream or a national team at once, without an application', () => {
  const own = (person: Person) =>
    prisma.membership.findFirst({ where: { userId: person.id, groupId: stream.id } })

  it('makes the admin a member, whatever they were in it before', async () => {
    expect((await getGroup(admin, 'town-halls'))?.canJoin).toBe(true)

    expect(await admitAdmin(admin, 'town-halls')).toEqual({ kind: 'project', slug: 'town-halls' })

    expect(await getGroup(admin, 'town-halls')).toMatchObject({
      membership: 'member',
      canJoin: false,
      memberCount: 2,
    })
    const joined = await own(admin)
    expect(joined).toMatchObject({ status: 'member', decidedById: admin.id })
    // Joining again changes nothing.
    await admitAdmin(admin, 'town-halls')
    expect(await own(admin)).toEqual(joined)

    // An admin who had applied, or had been rejected: what they wrote stays.
    const another = await createPerson({ isAdmin: true })
    await createMembership(another.id, stream.id, 'rejected', 'Let me in')
    await admitAdmin(another, 'town-halls')
    expect(await own(another)).toMatchObject({ status: 'member', applicationText: 'Let me in' })
  })

  it('makes the admin a member of a national team too; a local group they join as anyone does', async () => {
    await createGroup({ ...NATIONAL_TEAM, slug: 'comms', leadId: otherLead.id })
    expect((await getGroup(admin, 'comms'))?.canJoin).toBe(true)
    expect(await admitAdmin(admin, 'comms')).toEqual({ kind: 'national_team', slug: 'comms' })
    expect((await getGroup(admin, 'comms'))?.membership).toBe('member')
    // A local group is joined with one click (rule 7), by an admin too.
    expect((await getGroup(admin, 'iowa-city'))?.canJoin).toBe(false)
    expect(await admitAdmin(admin, 'iowa-city')).toBeNull()
    expect(await joinOpen(admin, 'iowa-city')).toEqual({ kind: 'local_group', slug: 'iowa-city' })
  })

  it('lets nobody else join that way, and an admin nothing but a stream or a group', async () => {
    for (const person of [lead, otherLead, applicant, rejected, stranger]) {
      expect(await admitAdmin(person, 'town-halls')).toBeNull()
      expect((await getGroup(person, 'town-halls'))?.canJoin).toBe(false)
    }
    await createGroup({ ...VACANCY, slug: 'media' })
    await createGroup({ ...OPEN_PROJECT, slug: 'share-the-video' })
    await createGroup({ ...GET_STARTED, slug: 'getting-started' })
    // Nor a template, which nobody is in, also where it was joined by application (rule 30).
    await createGroup({ kind: 'project', byApplication: true, template: true, slug: 'rally' })
    for (const slug of ['media', 'share-the-video', 'getting-started', 'rally', 'no-such-group']) {
      expect(await admitAdmin(admin, slug)).toBeNull()
    }
    expect((await getGroup(admin, 'share-the-video'))?.canJoin).toBe(false)
    expect((await getGroup(admin, 'getting-started'))?.canJoin).toBe(false)

    expect(await prisma.membership.count()).toBe(4)
    expect((await own(applicant))?.status).toBe('pending')
  })
})

describe('rule 19: the lead of a group and admins remove a member', () => {
  it('lets the lead remove a member, who may apply again', async () => {
    expect(await removeMember(lead, stream.id, member.id)).toBe(true)

    expect(await getGroup(member, 'town-halls')).toMatchObject({
      membership: null,
      memberContent: null,
    })
    expect(await listMembers(lead, stream.id)).toEqual([])
    expect((await getGroup(member, 'iowa-city'))?.membership).toBe('member') // only that group
    expect(await removeMember(lead, stream.id, member.id)).toBe(false) // gone already
    expect(await applyTo(member, stream.id, 'Let me in again')).not.toBeNull()
  })

  it('lets an admin remove anyone, themselves included', async () => {
    expect(await removeMember(admin, localGroup.id, member.id)).toBe(true)
    await admitAdmin(admin, 'town-halls')
    expect(await removeMember(admin, stream.id, admin.id)).toBe(true)
    expect((await getGroup(admin, 'town-halls'))?.membership).toBeNull()
  })

  it('removes a member of a stream without application, who may join again', async () => {
    const open = await createGroup({ ...OPEN_PROJECT, slug: 'share-the-video' })
    await joinOpen(stranger, 'share-the-video')

    expect(await removeMember(stranger, open.id, stranger.id)).toBe(false) // that is Leave (21)
    expect(await removeMember(admin, open.id, stranger.id)).toBe(true)
    expect((await getGroup(stranger, 'share-the-video'))?.membership).toBeNull()
    expect(await joinOpen(stranger, 'share-the-video')).not.toBeNull()
  })

  it('removes nobody’s being lead: not the lead themselves, not an admin', async () => {
    await createMembership(lead.id, stream.id, 'member')
    expect(await removeMember(lead, stream.id, lead.id)).toBe(false)
    expect(await removeMember(admin, stream.id, lead.id)).toBe(false)
    expect((await getGroup(lead, 'town-halls'))?.membership).toBe('member')
  })

  it('lets nobody else remove anyone, and removes nobody who is no member, or of a vacancy', async () => {
    for (const person of [member, applicant, stranger, otherLead]) {
      expect(await removeMember(person, stream.id, member.id)).toBe(false)
    }
    expect(await removeMember(lead, localGroup.id, member.id)).toBe(false) // not their group
    expect(await removeMember(lead, stream.id, applicant.id)).toBe(false) // waits
    expect(await removeMember(lead, stream.id, rejected.id)).toBe(false)
    const vacancy = await createGroup({ ...VACANCY, slug: 'media' })
    await createMembership(stranger.id, vacancy.id, 'member')
    expect(await removeMember(admin, vacancy.id, stranger.id)).toBe(false)

    expect(await prisma.membership.count()).toBe(5)
  })
})

describe('rule 20: a person deletes their own account, unless they are an admin or lead', () => {
  it('deletes the person with everything that hangs on them, and nobody else', async () => {
    expect(await ownAccount(member)).toMatchObject({ isAdmin: false, leads: [] })
    expect(await deleteOwnAccount(member)).toBe(true)

    expect(await prisma.user.count({ where: { id: member.id } })).toBe(0)
    expect(await prisma.membership.count({ where: { userId: member.id } })).toBe(0)
    expect(await listMembers(lead, stream.id)).toEqual([])
    expect(await prisma.user.count()).toBe(6) // the others stay
    expect(await deleteOwnAccount(member)).toBe(false) // gone already
  })

  it('keeps an admin and a lead, until someone else leads', async () => {
    expect(await ownAccount(admin)).toMatchObject({ isAdmin: true })
    expect(await ownAccount(lead)).toMatchObject({ leads: ['Town halls'] })
    expect(await deleteOwnAccount(admin)).toBe(false)
    expect(await deleteOwnAccount(lead)).toBe(false)
    expect(await prisma.user.count({ where: { id: { in: [admin.id, lead.id] } } })).toBe(2)

    expect(await setLead(admin, stream.id, member.id)).toBe(true)
    expect(await deleteOwnAccount(lead)).toBe(true)
  })
})

describe('rule 21: a person withdraws their application that waits, and leaves what they are in', () => {
  it('lets a member leave a stream, with what they wrote, and apply again', async () => {
    expect(await leave(member, 'town-halls', 'member')).toEqual({
      kind: 'project',
      slug: 'town-halls',
    })

    expect(await getGroup(member, 'town-halls')).toMatchObject({
      membership: null,
      memberContent: null,
    })
    const left = await listApplications(lead, stream.id)
    expect(left?.map(({ user }) => user.name)).toEqual(['Applicant', 'Rejected'])
    expect((await getGroup(member, 'iowa-city'))?.membership).toBe('member') // only that group
    expect(await leave(member, 'town-halls', 'member')).toBeNull() // gone already
    expect(await applyTo(member, stream.id, 'Let me in again')).not.toBeNull()
  })

  it('lets a member leave a local group, and a stream without application, which they may join again', async () => {
    expect(await leave(member, 'iowa-city', 'member')).toEqual({
      kind: 'local_group',
      slug: 'iowa-city',
    })
    expect(await listMembers(otherLead, localGroup.id)).toEqual([])

    await createGroup({ ...OPEN_PROJECT, slug: 'share-the-video' })
    await joinOpen(stranger, 'share-the-video')
    expect(await leave(stranger, 'share-the-video', 'member')).not.toBeNull()
    expect((await getGroup(stranger, 'share-the-video'))?.membership).toBeNull()
    expect(await joinOpen(stranger, 'share-the-video')).not.toBeNull()
  })

  it('lets an applicant withdraw an application that waits, to a stream or a vacancy, and apply again', async () => {
    expect(await leave(applicant, 'town-halls', 'member')).toBeNull() // waits: that is Withdraw
    expect(await leave(applicant, 'town-halls', 'pending')).toEqual({
      kind: 'project',
      slug: 'town-halls',
    })

    expect((await getGroup(applicant, 'town-halls'))?.membership).toBeNull()
    expect(await listWaiting(admin)).toEqual([])
    expect(await applyTo(applicant, stream.id, 'Let me in after all')).not.toBeNull()

    const vacancy = await createGroup({ ...VACANCY, slug: 'media' })
    await applyTo(stranger, vacancy.id, 'I wrote for a paper')
    expect(await leave(stranger, 'media', 'pending')).toEqual({ kind: 'vacancy', slug: 'media' })
    expect(await listOwnMemberships(stranger)).toEqual([])
  })

  it('keeps the lead in the group they lead, until someone else leads it', async () => {
    await createMembership(lead.id, stream.id, 'member')
    expect(await leave(lead, 'town-halls', 'member')).toBeNull()
    expect((await getGroup(lead, 'town-halls'))?.membership).toBe('member')

    expect(await setLead(admin, stream.id, member.id)).toBe(true)
    expect(await leave(lead, 'town-halls', 'member')).not.toBeNull()
    expect((await getGroup(lead, 'town-halls'))?.membership).toBeNull()
  })

  it('ends nothing else: no decision, nobody else’s membership, no accepted vacancy', async () => {
    expect(await leave(rejected, 'town-halls', 'pending')).toBeNull() // decided
    expect(await leave(rejected, 'town-halls', 'member')).toBeNull()
    for (const person of [lead, admin, stranger]) {
      expect(await leave(person, 'town-halls', 'pending')).toBeNull() // the applicant's is theirs
      expect(await leave(person, 'town-halls', 'member')).toBeNull()
    }
    const vacancy = await createGroup({ ...VACANCY, slug: 'media' })
    await createMembership(stranger.id, vacancy.id, 'member') // accepted: a call follows
    expect(await leave(stranger, 'media', 'member')).toBeNull()
    expect(await leave(member, 'no-such-group', 'member')).toBeNull()

    expect(await prisma.membership.count()).toBe(5)
  })
})
