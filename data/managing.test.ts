import { beforeEach, describe, expect, it } from 'vitest'
import {
  createGroup,
  createMembership,
  createPerson,
  given,
  peopleOf,
  secondsAgo,
} from '@/test/factories'
import { START_A_GROUP_SLUG } from '@/lib/links'
import {
  addTask,
  getManaged,
  moveTask,
  removeTask,
  setJoining,
  setLead,
  updateSettings,
  updateTask,
} from './manage'
import {
  addMember,
  addsTo,
  applyTo,
  decide,
  joinOpen,
  leave,
  listAddable,
  listLeadApplications,
  listMembers,
  makeTeamMember,
  setManager,
} from './memberships'
import type { Person } from './people'
import { prisma } from './prisma'
import { setOwnDone } from './progress'
import {
  createTemplate,
  createProject,
  endProject,
  getProject,
  listEnrolling,
  listProjects,
  listTemplates,
  reopenProject,
  requestListing,
  setTaskDone,
  takeTask,
  type Template,
} from './projects'
import { countAllWaiting, decideGroupRequest, listGroupRequests } from './requests'
import { getTeam, requestLocalGroup } from './teams'

// One test per rule of Manage and the admins' one list (data/rules.ts, 44 to 48, 51 and 63, and
// what 13 and 35 got with them; the project ",create hub v2", Spec 14.1, 14.3, 15, 18, 19), on a small
// world: an admin; a national team with its lead, a team member and a trial team member, and a
// project of the team; a collab of its creator's with one member; a project anybody joins whose lead an
// admin named, with two tasks for everyone; a local community of its creator's with two
// members; and somebody who is in the hub and in nothing.

let admin: Person, lead: Person, teamMember: Person, trial: Person
let creator: Person, helper: Person, meetLead: Person, reporter: Person
let founder: Person, neighbor: Person, third: Person, stranger: Person
let comms: { id: string; slug: string }, teamProject: { id: string; slug: string }
let merch: { id: string; slug: string }, meet: { id: string; slug: string }
let community: { id: string; slug: string }

const row = (group: { id: string }) => prisma.group.findUniqueOrThrow({ where: { id: group.id } })
const membership = (person: Person, group: { id: string }) =>
  prisma.membership.findUnique({
    where: { userId_groupId: { userId: person.id, groupId: group.id } },
  })
const tasksOf = async (group: { id: string }) => {
  const tasks = await prisma.task.findMany({
    where: { groupId: group.id },
    orderBy: { position: 'asc' },
  })
  return Promise.all(tasks.map(async (task) => ({ ...task, people: await peopleOf(task.id) })))
}
const stepsOf = (task: { id: string }) =>
  prisma.taskStep.findMany({
    where: { taskId: task.id },
    orderBy: { position: 'asc' },
    select: { id: true, title: true, done: true },
  })
const requestOf = (kind: 'listing' | 'local_group', group: { id: string }) =>
  prisma.request.findUniqueOrThrow({ where: { kind_groupId: { kind, groupId: group.id } } })

beforeEach(async () => {
  admin = await createPerson({ name: 'Admin', isAdmin: true })
  lead = await createPerson({ name: 'Lead' })
  teamMember = await createPerson({ name: 'Team Member' })
  trial = await createPerson({ name: 'Trial' })
  creator = await createPerson({ name: 'Creator' })
  helper = await createPerson({ name: 'Helper' })
  meetLead = await createPerson({ name: 'Meet Lead' })
  reporter = await createPerson({ name: 'Reporter' })
  founder = await createPerson({ name: 'Founder', zip: '28804', state: 'NC' })
  neighbor = await createPerson({ name: 'Neighbor', zip: '28806', state: 'NC' })
  third = await createPerson({ name: 'Third', zip: '28787', state: 'NC' })
  stranger = await createPerson({ name: 'Stranger' })

  comms = await createGroup({ kind: 'national_team', slug: 'comms', leadId: lead.id })
  await createMembership(lead.id, comms.id, 'member')
  await createMembership(teamMember.id, comms.id, 'member')
  // Accepted from an application: a trial team member (rule 41).
  await applyTo(trial, comms.id, 'Please')
  await decide(lead, (await membership(trial, comms))!.id, 'member')
  teamProject = await createGroup({
    kind: 'project',
    byApplication: false,
    listed: false,
    slug: 'newsletter',
    teamId: comms.id,
    creatorId: teamMember.id,
  })
  await createMembership(teamMember.id, teamProject.id, 'member')

  merch = await createGroup({
    kind: 'project',
    byApplication: false,
    listed: false,
    slug: 'merch',
    name: 'Merch',
    creatorId: creator.id,
  })
  await createMembership(creator.id, merch.id, 'member')
  await createMembership(helper.id, merch.id, 'member')

  meet = await createGroup({
    kind: 'project',
    byApplication: false,
    slug: 'meet',
    leadId: meetLead.id,
  })
  await createMembership(reporter.id, meet.id, 'member')
  await prisma.task.createMany({
    data: [
      { groupId: meet.id, position: 1, title: 'Read', everyone: true },
      { groupId: meet.id, position: 2, title: 'Report back', everyone: true },
    ],
  })

  community = await createGroup({
    kind: 'local_community',
    byApplication: false,
    slug: 'asheville',
    name: 'Asheville circle',
    place: 'Asheville, NC',
    zip: '28801',
    creatorId: founder.id,
  })
  for (const person of [founder, neighbor, third]) {
    await createMembership(person.id, community.id, 'member')
  }
})

describe('rule 44: whoever manages a team makes a trial team member a team member', () => {
  it('lets its lead, and an admin: the same rights, and the word changes', async () => {
    expect((await getTeam(trial, 'comms'))?.access).toBe('trial')
    const listed = await listMembers(lead, comms.id)
    expect(listed?.find(({ id }) => id === trial.id)?.trial).toBe(true)
    expect(listed?.find(({ id }) => id === teamMember.id)?.trial).toBe(false)
    expect(await makeTeamMember(lead, comms.id, trial.id)).toBe(true)
    expect((await getTeam(trial, 'comms'))?.access).toBe('member')
    expect((await membership(trial, comms))?.status).toBe('member')
    // Once more: there is no trial team member to make one of.
    expect(await makeTeamMember(lead, comms.id, trial.id)).toBe(false)
    expect(await makeTeamMember(admin, comms.id, teamMember.id)).toBe(false)

    await prisma.membership.updateMany({ where: { userId: trial.id }, data: { trial: true } })
    expect(await makeTeamMember(admin, comms.id, trial.id)).toBe(true)
  })

  it('lets nobody else: the trial team member, a team member, another team’s lead', async () => {
    const other = await createGroup({ kind: 'national_team', leadId: meetLead.id })
    for (const person of [trial, teamMember, meetLead, stranger]) {
      expect(await makeTeamMember(person, comms.id, trial.id)).toBe(false)
    }
    expect(await makeTeamMember(lead, other.id, trial.id)).toBe(false)
    expect((await membership(trial, comms))?.trial).toBe(true)
  })
})

describe('rule 45: whoever manages a project changes its tasks while it runs', () => {
  const quotesTask = { title: 'Get quotes', body: 'From two shops.' }

  it('lets its creator add a task with its how-to, give it to a member, change it, mark it done and reopen it', async () => {
    expect(await addTask(creator, merch.id, quotesTask)).toBe(true)
    expect(
      await addTask(creator, merch.id, { title: 'Draw designs', body: '', people: [helper.id] }),
    ).toBe(true)
    const [quotes, designs] = await tasksOf(merch)
    expect(quotes).toMatchObject({
      title: 'Get quotes',
      body: 'From two shops.',
      people: [],
      several: false,
      done: false,
      position: 1,
    })
    expect(designs).toMatchObject({ title: 'Draw designs', people: [helper.id], position: 2 })
    expect((await getManaged(creator, { slug: 'merch' }))?.tasks).toMatchObject([
      { title: 'Get quotes', body: 'From two shops.' },
      { title: 'Draw designs', body: '' },
    ])

    // Each change says where the task's page is: its project, and its number there.
    const place = { kind: 'project', slug: 'merch', template: false, number: 1 }
    expect(await updateTask(creator, quotes.id, { people: [helper.id] })).toEqual(place)
    expect(
      await updateTask(creator, quotes.id, {
        title: 'Get three quotes',
        body: 'From three shops.',
        done: true,
      }),
    ).toEqual(place)
    expect((await tasksOf(merch))[0]).toMatchObject({
      title: 'Get three quotes',
      body: 'From three shops.',
      people: [helper.id],
      done: true,
    })
    // Its page shows the how-to to whoever opens the project (rule 31).
    expect((await getProject(stranger, 'merch'))?.tasks[0]).toMatchObject({
      body: 'From three shops.',
    })
    // Reopened, and unclaimed again for a member to claim (rule 36), who marks it done with where
    // its result is; whoever manages it changes that, and ticks Done without one.
    expect(await updateTask(creator, quotes.id, { done: false, people: [] })).toEqual(place)
    expect(await takeTask(helper, quotes.id)).toEqual(place)
    expect(await setTaskDone(helper, quotes.id, true, 'In the sheet')).toEqual(place)
    expect(
      await updateTask(creator, quotes.id, { result: 'In the [sheet](https://example.org)' }),
    ).toEqual(place)
    expect((await getManaged(creator, { slug: 'merch' }))?.tasks[0]).toMatchObject({
      done: true,
      result: 'In the [sheet](https://example.org)',
    })
    expect(await updateTask(creator, designs.id, { done: true })).toEqual({ ...place, number: 2 })
    expect((await tasksOf(merch))[1]).toMatchObject({ done: true, result: '' })

    expect(await removeTask(creator, designs.id)).toEqual({
      kind: 'project',
      slug: 'merch',
      template: false,
    })
    expect(await tasksOf(merch)).toHaveLength(1)
  })

  // Since 2026-12-10 (the vault's item "consider revamping projects so it's not project level
  // quest vs collab but task level", Spec 2 to 4; its due date stays since round 2, Spec 9).
  it('makes a task one for everyone: nobody has it or did it for all, each member marks it for themselves, and it stays due', async () => {
    await addTask(creator, merch.id, { ...quotesTask, people: [helper.id], due: '2026-12-20' })
    const [quotes] = await tasksOf(merch)
    await updateTask(creator, quotes.id, { done: true, several: true })
    const place = { kind: 'project', slug: 'merch', template: false, number: 1 }
    expect(await updateTask(creator, quotes.id, { everyone: true })).toEqual(place)
    expect((await tasksOf(merch))[0]).toMatchObject({
      everyone: true,
      people: [],
      several: false,
      done: false,
      due: new Date('2026-12-20'),
    })
    // Whoever had it hears that it was taken off them (messaging's `noteTask`); it can't be
    // claimed, and each member marks it done for themselves alone.
    expect(await takeTask(helper, quotes.id)).toBeNull()
    expect(await setOwnDone(helper, quotes.id, true)).toMatchObject({ number: 1 })
    expect((await getProject(helper, 'merch'))?.tasks[0]).toMatchObject({ done: true })
    expect((await getProject(creator, 'merch'))?.tasks[0]).toMatchObject({ done: false })
    // Made a task for people again, it is one person's, unclaimed, not done; a member's mark
    // stays stored, and counts for nothing.
    expect(await updateTask(creator, quotes.id, { everyone: false, several: false })).toEqual(place)
    expect((await tasksOf(merch))[0]).toMatchObject({ everyone: false, people: [], done: false })
    expect(await setOwnDone(helper, quotes.id, false)).toBeNull()
    expect(await prisma.taskProgress.count({ where: { taskId: quotes.id } })).toBe(1)
  })

  it('lets it give a task steps and a due date, and keeps a tick where a step’s line stays (since 2026-11-28)', async () => {
    // The vault's project ",get protest project template live on the hub", Spec 17 and 18.
    expect(
      await addTask(creator, merch.id, {
        ...quotesTask,
        steps: 'Ask the first shop\nAsk the second shop',
        due: '2026-12-03',
      }),
    ).toBe(true)
    const [quotes] = await tasksOf(merch)
    expect(quotes.due).toEqual(new Date('2026-12-03'))
    const [first, second] = await stepsOf(quotes)
    expect([first, second]).toMatchObject([
      { title: 'Ask the first shop', done: false },
      { title: 'Ask the second shop', done: false },
    ])
    // Manage's form shows them as it writes them, and the day.
    expect((await getManaged(creator, { slug: 'merch' }))?.tasks[0]).toMatchObject({
      steps: 'Ask the first shop\nAsk the second shop',
      due: '2026-12-03',
    })
    // A step whose line stays keeps its tick and its id, wherever it moved to; a new line is a
    // step that is not ticked; a line that went takes its step with it.
    await prisma.taskStep.update({ where: { id: second.id }, data: { done: true } })
    const place = { kind: 'project', slug: 'merch', template: false, number: 1 }
    expect(
      await updateTask(creator, quotes.id, {
        steps: 'Ask the second shop\nAsk a third shop',
        due: null,
      }),
    ).toEqual(place)
    expect(await stepsOf(quotes)).toEqual([
      { id: second.id, title: 'Ask the second shop', done: true },
      { id: expect.any(String), title: 'Ask a third shop', done: false },
    ])
    expect((await tasksOf(merch))[0].due).toBeNull()
    // Without the steps it leaves them as they are; emptied, there are none.
    expect(await updateTask(creator, quotes.id, { title: 'Get quotes now' })).toEqual(place)
    expect(await stepsOf(quotes)).toHaveLength(2)
    expect(await updateTask(admin, quotes.id, { steps: '' })).toEqual(place)
    expect(await stepsOf(quotes)).toEqual([])
    // Nobody else writes them.
    expect(await updateTask(helper, quotes.id, { steps: 'Mine' })).toBeNull()
    expect(await stepsOf(quotes)).toEqual([])
  })

  it('lets it move a task up and down among the tasks (since 2026-11-28)', async () => {
    // The vault's project ",get protest project template live on the hub", Spec 22.
    for (const title of ['One', 'Two', 'Three']) {
      await addTask(creator, merch.id, { ...quotesTask, title })
    }
    const [one, two, three] = await tasksOf(merch)
    const titles = async () => (await tasksOf(merch)).map(({ title }) => title)
    expect(await moveTask(creator, three.id, -1)).toEqual({
      kind: 'project',
      slug: 'merch',
      template: false,
    })
    expect(await titles()).toEqual(['One', 'Three', 'Two'])
    expect(await moveTask(admin, one.id, 1)).not.toBeNull()
    expect(await titles()).toEqual(['Three', 'One', 'Two'])
    // At the end of the list it stays.
    expect(await moveTask(creator, two.id, 1)).not.toBeNull()
    expect(await titles()).toEqual(['Three', 'One', 'Two'])
    // A drag moves it any number of places.
    expect(await moveTask(creator, two.id, -2)).not.toBeNull()
    expect(await titles()).toEqual(['Two', 'Three', 'One'])
    expect(await moveTask(creator, two.id, 2)).not.toBeNull()
    expect(await titles()).toEqual(['Three', 'One', 'Two'])
    // Its page's number is its place.
    expect(await updateTask(creator, three.id, { title: 'Three' })).toMatchObject({ number: 1 })
    // Nobody else moves one, and nobody in a project that has ended.
    for (const person of [helper, lead, stranger]) {
      expect(await moveTask(person, two.id, -1)).toBeNull()
    }
    await endProject(creator, 'merch', 'done')
    expect(await moveTask(creator, two.id, -1)).toBeNull()
    expect(await titles()).toEqual(['Three', 'One', 'Two'])
  })

  it('lets its team’s lead and an admin, of a team’s project too', async () => {
    expect(await addTask(lead, teamProject.id, { ...quotesTask, title: 'Send it' })).toBe(true)
    const [task] = await tasksOf(teamProject)
    expect(await updateTask(admin, task.id, { people: [teamMember.id] })).not.toBeNull()
    expect(await removeTask(lead, task.id)).not.toBeNull()
  })

  it('lets it give a task to several members, and tick that several people can claim it, which more than one ticks (since 2026-12-04)', async () => {
    const sorted = (ids: string[]) => [...ids].sort()
    expect(
      await addTask(creator, merch.id, {
        ...quotesTask,
        people: [creator.id, helper.id],
        several: false,
      }),
    ).toBe(true)
    const [quotes] = await tasksOf(merch)
    // Given to two: several people can claim it, whatever the box said.
    expect(sorted(quotes.people)).toEqual(sorted([creator.id, helper.id]))
    expect(quotes.several).toBe(true)
    expect(await updateTask(creator, quotes.id, { several: false })).not.toBeNull()
    expect((await tasksOf(merch))[0].several).toBe(true)
    // Whom it keeps keeps their place; down to one, the box says it.
    expect(await updateTask(creator, quotes.id, { people: [helper.id] })).not.toBeNull()
    expect((await tasksOf(merch))[0]).toMatchObject({ people: [helper.id], several: true })
    expect(
      await updateTask(creator, quotes.id, { people: [helper.id], several: false }),
    ).not.toBeNull()
    expect((await tasksOf(merch))[0]).toMatchObject({ people: [helper.id], several: false })
    expect((await getProject(stranger, 'merch'))?.tasks[0]).toMatchObject({ claims: false })
    expect(await updateTask(creator, quotes.id, { several: true })).not.toBeNull()
    expect((await tasksOf(merch))[0]).toMatchObject({ people: [helper.id], several: true })
  })

  it('keeps a task with who did it and has left the project since, through its form (rule 38)', async () => {
    await addTask(creator, merch.id, { ...quotesTask, people: [helper.id] })
    const [quotes] = await tasksOf(merch)
    await setTaskDone(helper, quotes.id, true, 'In the sheet')
    await leave(helper, 'merch', 'member')
    // Its form has their box, ticked: Save keeps them, and gives it to a member besides.
    expect((await getManaged(creator, { slug: 'merch' }))?.tasks[0].people).toEqual([
      { id: helper.id, name: 'Helper' },
    ])
    expect(await updateTask(creator, quotes.id, { people: [creator.id, helper.id] })).not.toBeNull()
    expect([...(await tasksOf(merch))[0].people].sort()).toEqual([creator.id, helper.id].sort())
    // Nobody who is not in the project is given it anew.
    expect(await updateTask(creator, quotes.id, { people: [creator.id] })).not.toBeNull()
    expect(await updateTask(creator, quotes.id, { people: [creator.id, helper.id] })).toBeNull()
  })

  it('adds a task once when its Save is sent twice', async () => {
    expect(await addTask(creator, merch.id, quotesTask)).toBe(true)
    expect(await addTask(creator, merch.id, quotesTask)).toBe(true)
    expect(await tasksOf(merch)).toHaveLength(1)
  })

  it('lets nobody else, gives a task to no one outside the project, and changes none of a past project', async () => {
    await addTask(creator, merch.id, quotesTask)
    const [task] = await tasksOf(merch)
    for (const person of [helper, lead, stranger]) {
      expect(await addTask(person, merch.id, { ...quotesTask, title: 'Mine' })).toBe(false)
      expect(
        await updateTask(person, task.id, { title: 'Mine', body: 'Mine', result: 'Mine' }),
      ).toBeNull()
      expect(await removeTask(person, task.id)).toBeNull()
    }
    // Whose it is: members of the project.
    expect(await updateTask(creator, task.id, { people: [helper.id, stranger.id] })).toBeNull()
    expect(
      await addTask(creator, merch.id, { ...quotesTask, title: 'Theirs', people: [stranger.id] }),
    ).toBe(false)
    expect(await tasksOf(merch)).toMatchObject([
      { title: 'Get quotes', body: 'From two shops.', people: [], result: '' },
    ])

    await endProject(creator, 'merch', 'done')
    expect(await updateTask(creator, task.id, { title: 'Later' })).toBeNull()
    expect(await addTask(creator, merch.id, { ...quotesTask, title: 'Later' })).toBe(false)
    expect(await removeTask(admin, task.id)).toBeNull()
  })
})

describe('rule 35: whoever manages a project that has ended reopens it', () => {
  it('lets its creator and an admin: it runs again, with all it had', async () => {
    await addTask(creator, merch.id, { title: 'Get quotes', body: '', people: [helper.id] })
    await endProject(creator, 'merch', 'cancelled')
    expect((await listProjects(helper)).yoursPast.map(({ slug }) => slug)).toEqual(['merch'])
    expect(await reopenProject(creator, 'merch')).toMatchObject({ slug: 'merch' })
    expect(await getProject(helper, 'merch')).toMatchObject({ ended: null, membership: 'member' })
    expect((await listProjects(helper)).yours.map(({ slug }) => slug)).toContain('merch')
    expect(await tasksOf(merch)).toHaveLength(1)

    await endProject(creator, 'merch', 'done')
    expect(await reopenProject(admin, 'merch')).not.toBeNull()
  })

  it('lets nobody else, and changes nothing of a project that runs', async () => {
    expect(await reopenProject(creator, 'merch')).toBeNull()
    await endProject(creator, 'merch', 'done')
    for (const person of [helper, lead, stranger]) {
      expect(await reopenProject(person, 'merch')).toBeNull()
    }
    expect((await row(merch)).ended).toBe('done')
  })
})

describe('rule 47: admins alone list a project, recommend it and make it a template', () => {
  it('lets an admin set them in Manage, and nobody else', async () => {
    expect(
      await updateSettings(admin, merch.id, { listed: true, recommended: 2, template: false }),
    ).toEqual({ kind: 'project', slug: 'merch', template: false })
    expect(await row(merch)).toMatchObject({ listed: true, recommended: 2, template: false })
    expect(await prisma.membership.count({ where: { groupId: merch.id } })).toBe(2)
    expect((await listProjects(stranger)).recommended.map(({ slug }) => slug)).toEqual(['merch'])
    expect(await getManaged(admin, { slug: 'merch' })).toMatchObject({
      listed: true,
      recommended: 2,
    })

    // Where its page now is, which Save leads to: a template's is below /templates/ (since
    // 2026-11-28), also where its Template was not changed. Nobody is in a template (rule 30):
    // its creator and its helper have left it first (since 2026-11-29).
    for (const person of [creator, helper])
      expect(await leave(person, 'merch', 'member')).not.toBeNull()
    const made = await updateSettings(admin, merch.id, {
      listed: false,
      recommended: null,
      template: true,
      templateLine: 'Template for a merch table',
    })
    expect(made).toEqual({ kind: 'project', slug: 'merch', template: true })
    expect(await row(merch)).toMatchObject({
      listed: false,
      recommended: null,
      template: true,
      templateLine: 'Template for a merch table',
    })
    expect(await updateSettings(admin, merch.id, { hidden: false })).toEqual({
      kind: 'project',
      slug: 'merch',
      template: true,
    })
    // A template stands in no list, and its page opens for everyone in the hub, who joins it
    // not (rule 30; since 2026-11-28, before for whoever managed it alone).
    expect(await getProject(stranger, 'merch')).toMatchObject({ template: true, way: null })

    for (const person of [creator, lead, stranger]) {
      expect(
        await updateSettings(person, merch.id, { listed: true, template: false, templateLine: '' }),
      ).toBeNull()
    }
    expect(await row(merch)).toMatchObject({
      listed: false,
      template: true,
      templateLine: 'Template for a merch table',
    })
  })

  it('never lists a team’s project, and sets none of them for a project nobody joins', async () => {
    await leave(teamMember, 'newsletter', 'member')
    await updateSettings(admin, teamProject.id, {
      listed: true,
      recommended: 1,
      template: true,
      templateLine: 'Template for a newsletter',
    })
    expect(await row(teamProject)).toMatchObject({
      listed: false,
      recommended: null,
      template: true,
      templateLine: 'Template for a newsletter',
    })
    const start = await createGroup({ kind: 'project', byApplication: false, enrolls: 'everyone' })
    await updateSettings(admin, start.id, {
      listed: false,
      recommended: 1,
      template: true,
      templateLine: 'Template for nothing',
    })
    expect(await row(start)).toMatchObject({
      listed: true,
      recommended: null,
      template: false,
      templateLine: '',
    })
  })

  it('has the admins decide a request to list a project: Accept lists it', async () => {
    expect(await requestListing(creator, 'merch')).toBe(true)
    expect(await countAllWaiting(admin)).toBe(1)
    const waiting = (await listGroupRequests(admin))!
    expect(waiting).toMatchObject([
      {
        kind: 'listing',
        group: { slug: 'merch', name: 'Merch', size: 2 },
        sender: { id: creator.id, name: 'Creator' },
      },
    ])
    const decision = await decideGroupRequest(admin, waiting[0].id, 'accepted')
    expect(decision).toMatchObject({
      kind: 'listing',
      status: 'accepted',
      group: { slug: 'merch' },
      sender: { email: creator.email },
      lead: null,
    })
    expect(await row(merch)).toMatchObject({ listed: true })
    expect((await listProjects(stranger)).national.map(({ slug }) => slug)).toContain('merch')
    expect(await getProject(creator, 'merch')).toMatchObject({ listing: false, listed: true })
    expect(await listGroupRequests(admin)).toEqual([])
    expect(await countAllWaiting(admin)).toBe(0)
    // Decided once: a second click decides nothing.
    expect(await decideGroupRequest(admin, waiting[0].id, 'rejected')).toBeNull()
  })

  it('leaves a project that was declined as it is, to be asked for again', async () => {
    await requestListing(creator, 'merch')
    const { id } = await requestOf('listing', merch)
    expect(await decideGroupRequest(admin, id, 'rejected')).toMatchObject({ status: 'rejected' })
    expect(await row(merch)).toMatchObject({ listed: false })
    expect(await getProject(creator, 'merch')).toMatchObject({ listing: false, listed: false })
    // Decided, it leaves the admins' list, and nothing undoes it there.
    expect(await listGroupRequests(admin)).toEqual([])
    expect(await requestListing(creator, 'merch')).toBe(true)
    expect(await listGroupRequests(admin)).toMatchObject([{ id }])
  })

  it('lets nobody but an admin read or decide the requests', async () => {
    await requestListing(creator, 'merch')
    const { id } = await requestOf('listing', merch)
    for (const person of [creator, lead, stranger]) {
      expect(await listGroupRequests(person)).toBeNull()
      expect(await countAllWaiting(person)).toBeNull()
      expect(await decideGroupRequest(person, id, 'accepted')).toBeNull()
    }
    expect(await requestOf('listing', merch)).toMatchObject({ status: 'pending' })
    expect((await row(merch)).listed).toBe(false)
  })

  it('lists no template and recommends none, and keeps what it had for when it is none again', async () => {
    await updateSettings(admin, merch.id, { listed: true, recommended: 2 })
    await prisma.membership.deleteMany({ where: { groupId: merch.id } })
    await updateSettings(admin, merch.id, { template: true })
    // Since 2026-11-29: whatever a template's Manage sends of them is not written.
    await updateSettings(admin, merch.id, { listed: false, recommended: null })
    expect(await row(merch)).toMatchObject({ listed: true, recommended: 2, template: true })
    const lists = await listProjects(stranger)
    expect([...lists.recommended, ...lists.national].map(({ slug }) => slug)).not.toContain('merch')
    await updateSettings(admin, merch.id, { template: false })
    expect((await listProjects(stranger)).recommended.map(({ slug }) => slug)).toEqual(['merch'])
  })

  it('takes a request that waits away when an admin makes the project a template', async () => {
    // As ending it does (rule 35): a template is listed nowhere (since 2026-11-29).
    await requestListing(creator, 'merch')
    await prisma.membership.deleteMany({ where: { groupId: merch.id } })
    await updateSettings(admin, merch.id, { template: true })
    expect(await prisma.request.count({ where: { groupId: merch.id } })).toBe(0)
    expect(await listGroupRequests(admin)).toEqual([])
    expect(await countAllWaiting(admin)).toBe(0)
    expect(await getProject(creator, 'merch')).toMatchObject({ template: true, listing: false })
  })

  it('makes no template of a project that somebody has a part in, and ends nothing (since 2026-11-29)', async () => {
    // Nobody is in a template (rule 30). Merch has its creator and a helper, who is a manager
    // and has an open task and a done one, and, joined by application, one who waits and one
    // it rejected.
    await prisma.group.update({ where: { id: merch.id }, data: { byApplication: true } })
    expect(await applyTo(stranger, merch.id, 'Please')).not.toBeNull()
    const rejected = await createMembership(third.id, merch.id, 'rejected', 'Me too')
    await prisma.manager.create({ data: { userId: helper.id, groupId: merch.id } })
    const open = await prisma.task.create({
      data: { groupId: merch.id, position: 1, title: 'Print', people: given(helper.id) },
    })
    const done = await prisma.task.create({
      data: { groupId: merch.id, position: 2, title: 'Sell', people: given(helper.id), done: true },
    })
    const memberships = () =>
      prisma.membership.findMany({
        where: { groupId: merch.id },
        orderBy: { userId: 'asc' },
        select: { userId: true, status: true },
      })
    const before = await memberships()
    const inIt = async () => (await getManaged(admin, { slug: 'merch' }))?.inIt

    // Refused whole: Admin's other values are not taken either, and everybody keeps their part.
    expect(await inIt()).toEqual({ members: 2, applications: 1, tasks: 2 })
    expect(
      await updateSettings(admin, merch.id, {
        slug: 'merch-template',
        hidden: true,
        template: true,
        templateLine: 'Template for a merch table',
      }),
    ).toBe('has-people')
    expect(await row(merch)).toMatchObject({
      slug: 'merch',
      hidden: false,
      template: false,
      templateLine: '',
    })
    expect(await memberships()).toEqual(before)
    expect(await prisma.manager.count({ where: { groupId: merch.id } })).toBe(1)
    expect(await tasksOf(merch)).toMatchObject([
      { id: open.id, people: [helper.id], done: false },
      { id: done.id, people: [helper.id], done: true },
    ])
    expect(await countAllWaiting(admin)).toBe(1)

    // Each counts alone: once its members have left, the application that waits; once it is
    // decided, the task the helper did, which stays theirs (rule 38).
    for (const person of [creator, helper]) await leave(person, 'merch', 'member')
    expect(await inIt()).toEqual({ members: 0, applications: 1, tasks: 1 })
    expect(await updateSettings(admin, merch.id, { template: true })).toBe('has-people')
    const waiting = await membership(stranger, merch)
    expect(await decide(admin, waiting!.id, 'rejected')).not.toBeNull()
    expect(await inIt()).toEqual({ members: 0, applications: 0, tasks: 1 })
    expect(await updateSettings(admin, merch.id, { template: true })).toBe('has-people')

    // Nobody's: it is made a template, and the applications it rejected go with it, so that a
    // template has no memberships (since 2026-11-29). Its creator manages it still.
    await prisma.task.update({
      where: { id: done.id },
      data: { done: false, people: { deleteMany: {} } },
    })
    expect(await updateSettings(admin, merch.id, { template: true })).toEqual({
      kind: 'project',
      slug: 'merch',
      template: true,
    })
    expect(await prisma.membership.findUnique({ where: { id: rejected.id } })).toBeNull()
    expect(await prisma.membership.count({ where: { groupId: merch.id } })).toBe(0)
    expect(await getProject(creator, 'merch')).toMatchObject({
      template: true,
      membership: null,
      canManage: true,
    })
    expect(await applyTo(stranger, merch.id, 'Again')).toBeNull()
  })

  it('lets an admin alone create a template, hidden, with nobody in it (since 2026-11-29)', async () => {
    const PHONE_BANK = {
      name: 'Phone bank',
      kind: 'project',
      description: 'Call your senators.',
      templateLine: 'Template for an evening of calls',
      resources: 'The script',
    } as const
    const made = await createTemplate(admin, PHONE_BANK)
    expect(made).toEqual({
      id: expect.any(String),
      kind: 'project',
      slug: 'phone-bank',
      template: true,
    })
    expect(
      await row({
        id: (await prisma.group.findUniqueOrThrow({ where: { slug: 'phone-bank' } })).id,
      }),
    ).toMatchObject({
      name: 'Phone bank',
      description: 'Call your senators.',
      templateLine: 'Template for an evening of calls',
      resources: 'The script',
      template: true,
      hidden: true,
      listed: false,
      byApplication: false,
      creatorId: admin.id,
    })
    // The same form sent twice makes one; a project of the same name is another.
    expect(await createTemplate(admin, PHONE_BANK)).toEqual(made)
    expect(await prisma.group.count({ where: { name: 'Phone bank' } })).toBe(1)
    // Nobody is in it, its creator no member; its Manage is the admins', where its steps are
    // added, and it shows to them alone until they show it (rule 14).
    expect(await prisma.membership.count({ where: { group: { slug: 'phone-bank' } } })).toBe(0)
    expect(await getManaged(admin, { slug: 'phone-bank' })).toMatchObject({
      template: true,
      hidden: true,
      inIt: { members: 0, applications: 0, tasks: 0 },
    })
    expect((await listTemplates(admin)).find(({ slug }) => slug === 'phone-bank')).toMatchObject({
      hidden: true,
      manages: true,
    })
    expect(await getProject(admin, 'phone-bank')).toMatchObject({ template: true, way: null })
    expect((await listTemplates(stranger)).map(({ slug }) => slug)).not.toContain('phone-bank')
    expect(await getProject(stranger, 'phone-bank')).toBeNull()

    // Nobody else creates one: a project's creator, a team's lead, a member of the hub.
    for (const person of [creator, lead, stranger]) {
      expect(await createTemplate(person, { ...PHONE_BANK, name: 'Mine' })).toBeNull()
    }
    expect(await prisma.group.count({ where: { name: 'Mine' } })).toBe(0)
  })

  it('settles a request that waits when an admin lists the project in Manage', async () => {
    await requestListing(creator, 'merch')
    await updateSettings(admin, merch.id, { listed: true })
    expect(await requestOf('listing', merch)).toMatchObject({
      status: 'accepted',
      decidedById: admin.id,
    })
    expect(await getProject(creator, 'merch')).toMatchObject({ listed: true, listing: false })
  })
})

describe('rule 48: admins alone make a local community a local group', () => {
  const asked = () => requestLocalGroup(founder, 'asheville', neighbor.id, 'We ran two tables.')

  it('shows the admins its application: the lead it names, and what it has done', async () => {
    expect(await asked()).toBe(true)
    expect(await listGroupRequests(admin)).toMatchObject([
      {
        kind: 'local_group',
        text: 'We ran two tables.',
        group: { slug: 'asheville', place: 'Asheville, NC', size: 3 },
        sender: { id: founder.id },
        lead: { id: neighbor.id, name: 'Neighbor' },
        leadStands: true,
      },
    ])
  })

  it('makes it a local group with the lead it names, on Accept: the same members, joined with one click', async () => {
    await asked()
    // Rule 67: a template picked for new local groups, hidden from volunteers (since 2026-12-15).
    await createGroup({
      kind: 'project',
      byApplication: false,
      listed: false,
      template: true,
      hidden: true,
      forNewGroups: true,
      name: 'First steps in your group',
      slug: 'group-start',
    })
    const { id } = await requestOf('local_group', community)
    const decision = await decideGroupRequest(admin, id, 'accepted')
    expect(decision).toMatchObject({
      kind: 'local_group',
      status: 'accepted',
      group: { kind: 'local_group', slug: 'asheville', name: 'Asheville for a Pause' },
      sender: { email: founder.email },
      lead: { name: 'Neighbor', email: neighbor.email },
    })
    expect(await row(community)).toMatchObject({
      kind: 'local_group',
      // Named as a local group is, where it kept its circle's name (since 2026-12-01).
      name: 'Asheville for a Pause',
      byApplication: false,
      leadId: neighbor.id,
    })
    expect(await getTeam(neighbor, 'asheville')).toMatchObject({ access: 'lead', canManage: true })
    // It gets its own project of the template, with every member in it, which its lead manages.
    const own = await prisma.group.findFirstOrThrow({
      where: { teamId: community.id, starter: true },
      include: { memberships: true },
    })
    expect(own).toMatchObject({ name: 'First steps in your group', followsId: null, ended: null })
    expect(own.memberships).toHaveLength(3)
    expect(await getProject(neighbor, own.slug)).toMatchObject({ canManage: true })
    // Its members stay team members, and its creator manages it no more (rule 39).
    expect(await getTeam(founder, 'asheville')).toMatchObject({
      access: 'member',
      canManage: false,
    })
    expect(await getManaged(founder, { slug: 'asheville' })).toBeNull()
    expect((await getTeam(stranger, 'asheville'))?.members).toHaveLength(3)
    // Anyone still joins it with one click, a team member at once (since 2026-11-28), and
    // nobody applies.
    expect((await getTeam(stranger, 'asheville'))?.way).toBe('join')
    expect(await applyTo(stranger, community.id, 'Please')).toBeNull()
    expect(await joinOpen(stranger, 'asheville')).toEqual({
      kind: 'local_group',
      slug: 'asheville',
    })
    expect((await getTeam(stranger, 'asheville'))?.access).toBe('member')
  })

  it('does not accept one whose lead has left the community, or the hub', async () => {
    await asked()
    const { id } = await requestOf('local_group', community)
    await leave(neighbor, 'asheville', 'member')
    expect(await listGroupRequests(admin)).toMatchObject([{ leadStands: false }])
    expect(await decideGroupRequest(admin, id, 'accepted')).toBeNull()
    await createMembership(neighbor.id, community.id, 'member')
    await prisma.user.update({ where: { id: neighbor.id }, data: { standing: 'signed_up' } })
    expect(await listGroupRequests(admin)).toMatchObject([{ leadStands: false }])
    expect(await decideGroupRequest(admin, id, 'accepted')).toBeNull()
    expect(await row(community)).toMatchObject({ kind: 'local_community', leadId: null })
    expect(await requestOf('local_group', community)).toMatchObject({ status: 'pending' })
    // It can still be declined.
    expect(await decideGroupRequest(admin, id, 'rejected')).toMatchObject({ status: 'rejected' })
  })

  it('leaves a community that was declined as it is, to apply again; and lets nobody else decide', async () => {
    await asked()
    const { id } = await requestOf('local_group', community)
    for (const person of [founder, neighbor, lead]) {
      expect(await decideGroupRequest(person, id, 'accepted')).toBeNull()
    }
    expect(await decideGroupRequest(admin, id, 'rejected')).toMatchObject({ lead: null })
    expect(await row(community)).toMatchObject({ kind: 'local_community', byApplication: false })
    expect((await getTeam(founder, 'asheville'))?.becoming).toBe('open')
    expect(await requestLocalGroup(third, 'asheville', third.id, 'Three tables now.')).toBe(true)
    expect(await listGroupRequests(admin)).toMatchObject([
      { text: 'Three tables now.', lead: { id: third.id }, sender: { id: third.id } },
    ])
  })

  it('makes it one when an admin makes one of its members its lead in Manage, whatever application waits (since 2026-11-29)', async () => {
    await asked()
    // Nobody but an admin, and nobody who is not in it.
    expect(await setLead(founder, community.id, third.id)).toBe(false)
    expect(await setLead(admin, community.id, stranger.id)).toBe(false)
    expect(await row(community)).toMatchObject({ kind: 'local_community', leadId: null })
    // Saving its Admin names no lead: there is none to take away, and none is named there.
    await updateSettings(admin, community.id, { slug: 'asheville', hidden: false })
    expect(await row(community)).toMatchObject({ kind: 'local_community', leadId: null })

    expect(await setLead(admin, community.id, third.id)).toBe(true)
    expect(await row(community)).toMatchObject({
      kind: 'local_group',
      byApplication: false,
      leadId: third.id,
    })
    expect(await requestOf('local_group', community)).toMatchObject({ status: 'accepted' })
    expect((await getTeam(founder, 'asheville'))?.becoming).toBeNull()
    expect(await getTeam(third, 'asheville')).toMatchObject({ access: 'lead', canManage: true })
    expect(await getTeam(founder, 'asheville')).toMatchObject({
      access: 'member',
      canManage: false,
    })
    expect(await listMembers(admin, community.id)).toHaveLength(3)
  })

  it('invites a member who is outside the hub, whom an admin makes its lead', async () => {
    const outside = await createPerson({ name: 'Outside', standing: 'signed_up' })
    await createMembership(outside.id, community.id, 'member')
    expect(await setLead(admin, community.id, outside.id)).toBe(true)
    expect(await row(community)).toMatchObject({ kind: 'local_group', leadId: outside.id })
    expect(await membership(outside, community)).toMatchObject({ status: 'member', trial: false })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: outside.id } })).standing).toBe(
      'invited',
    )
  })
})

describe('rules 11 and 48: admins make a member a group’s lead in its Manage (since 2026-11-29)', () => {
  it('makes a team’s member its lead: a trial team member a team member, the lead before a member still', async () => {
    expect(await setLead(admin, comms.id, trial.id)).toBe(true)
    expect(await row(comms)).toMatchObject({ leadId: trial.id })
    expect(await membership(trial, comms)).toMatchObject({ status: 'member', trial: false })
    expect(await getTeam(lead, 'comms')).toMatchObject({ access: 'member', canManage: false })
    expect(await getTeam(trial, 'comms')).toMatchObject({ access: 'lead', canManage: true })
    // Whoever leads it already is its lead still.
    expect(await setLead(admin, comms.id, trial.id)).toBe(false)
    expect(await setLead(admin, comms.id, lead.id)).toBe(true)
    expect(await row(comms)).toMatchObject({ leadId: lead.id })
  })

  it('makes a member of a project joined by application its lead, who then hears of its applications', async () => {
    const asked = await createGroup({
      kind: 'project',
      byApplication: true,
      listed: false,
      slug: 'canvassing',
      creatorId: creator.id,
    })
    await createMembership(creator.id, asked.id, 'member')
    await createMembership(helper.id, asked.id, 'member')
    expect(await setLead(admin, asked.id, helper.id)).toBe(true)
    expect(await row(asked)).toMatchObject({ leadId: helper.id, creatorId: creator.id })
    expect(await applyTo(stranger, asked.id, 'Please')).toMatchObject({
      reviewers: [helper.email],
    })
  })

  it('makes a member the lead of a project that kept its lead when it came to be joined with one click', async () => {
    // The quests that took applications, since 2026-11-30.
    const kept = await createGroup({ byApplication: false, slug: 'newspapers', leadId: lead.id })
    await createMembership(lead.id, kept.id, 'member')
    await createMembership(helper.id, kept.id, 'member')
    expect(await setLead(admin, kept.id, helper.id)).toBe(true)
    expect(await row(kept)).toMatchObject({ leadId: helper.id })
  })

  it('makes nobody the lead of what has none, of a template, nor whoever is no member; and lets nobody else', async () => {
    // A project anybody joins, a meet nobody joins: no lead.
    expect(await setLead(admin, merch.id, helper.id)).toBe(false)
    const template = await createGroup({
      kind: 'project',
      byApplication: true,
      listed: false,
      template: true,
      slug: 'template-canvassing',
    })
    await createMembership(helper.id, template.id, 'member')
    expect(await setLead(admin, template.id, helper.id)).toBe(false)
    // Whoever only applied, or is in nothing.
    await applyTo(stranger, comms.id, 'Please')
    expect(await setLead(admin, comms.id, stranger.id)).toBe(false)
    expect(await setLead(admin, comms.id, creator.id)).toBe(false)
    for (const person of [lead, teamMember, trial, creator, stranger]) {
      expect(await setLead(person, comms.id, teamMember.id)).toBe(false)
    }
    expect(await row(comms)).toMatchObject({ leadId: lead.id })
    expect(await row(merch)).toMatchObject({ leadId: null })
    expect(await row(template)).toMatchObject({ leadId: null })
  })
})

describe('rule 13: the admins decide the applications to lead a local group in their one list', () => {
  it('gives an admin those that wait, with what was written and the address, and nobody else', async () => {
    const leading = await createGroup({ kind: 'vacancy', slug: START_A_GROUP_SLUG, listed: false })
    const other = await createGroup({ kind: 'vacancy', slug: 'media-lead', listed: false })
    await prisma.group.update({ where: { id: leading.id }, data: { questions: 'Where?' } })
    await applyTo(stranger, leading.id, null, [{ question: 'Where?', answer: 'Charlotte' }])
    await applyTo(helper, other.id, 'I know reporters.')
    expect(await listLeadApplications(admin)).toMatchObject([
      {
        answers: [{ question: 'Where?', answer: 'Charlotte' }],
        user: { id: stranger.id, name: 'Stranger', email: stranger.email },
      },
    ])
    for (const person of [stranger, lead, creator]) {
      expect(await listLeadApplications(person)).toBeNull()
    }
    // Both wait for the admins, and count.
    expect(await countAllWaiting(admin)).toBe(2)
    // Accept is a call: it makes nobody a member of anything, and the list is empty again.
    const [{ id }] = (await listLeadApplications(admin))!
    expect(await decide(admin, id, 'member')).toMatchObject({ group: { kind: 'vacancy' } })
    expect(await listLeadApplications(admin)).toEqual([])
    expect((await prisma.user.findUniqueOrThrow({ where: { id: stranger.id } })).standing).toBe(
      'member',
    )
  })
})

describe('rule 5: admins find what no list has', () => {
  it('gives an admin the meet nobody joins, Get started, and nobody else', async () => {
    await createGroup({ kind: 'project', byApplication: false, enrolls: 'everyone', slug: 'start' })
    expect((await listEnrolling(admin))?.map(({ slug, enrolls }) => [slug, enrolls])).toEqual([
      ['start', 'everyone'],
    ])
    for (const person of [lead, creator, founder]) {
      expect(await listEnrolling(person)).toBeNull()
    }
  })

  it('gives an admin every template, a hidden one marked so, with its line; anybody else those they see', async () => {
    await createGroup({
      kind: 'project',
      template: true,
      slug: 'rally',
      name: 'Rally',
      templateLine: 'Template for a rally',
    })
    await createGroup({ kind: 'project', template: true, slug: 'calls', name: 'Calls' })
    await createGroup({
      kind: 'project',
      template: true,
      hidden: true,
      slug: 'flyering',
      name: 'Flyering',
    })
    // A team's project made a template is hidden with its team (rule 14).
    await prisma.group.update({
      where: { id: teamProject.id },
      data: { template: true, name: 'Newsletter' },
    })
    await prisma.group.update({ where: { id: comms.id }, data: { hidden: true } })
    // Resources lists them, and "Create from template" offers them (the vault's project ",get
    // protest project template live on the hub", Spec 14, 14.6): an admin all of them, with
    // Manage beside each.
    const card = ({ slug, kind, templateLine, hidden, manages }: Template) => ({
      slug,
      kind,
      templateLine,
      hidden,
      manages,
    })
    const line = { templateLine: '' }
    expect((await listTemplates(admin)).map(card)).toEqual([
      { slug: 'calls', kind: 'project', ...line, hidden: false, manages: true },
      { slug: 'flyering', kind: 'project', ...line, hidden: true, manages: true },
      { slug: 'newsletter', kind: 'project', ...line, hidden: true, manages: true },
      {
        slug: 'rally',
        kind: 'project',
        templateLine: 'Template for a rally',
        hidden: false,
        manages: true,
      },
    ])
    // Anybody else the two that are not hidden, without Manage; the team's hidden one whoever
    // manages it (rule 14): its creator and its team's lead.
    for (const person of [creator, founder, stranger]) {
      expect((await listTemplates(person)).map(({ slug, manages }) => [slug, manages])).toEqual([
        ['calls', false],
        ['rally', false],
      ])
    }
    for (const person of [lead, teamMember]) {
      expect((await listTemplates(person)).map(({ slug, manages }) => [slug, manages])).toEqual([
        ['calls', false],
        ['newsletter', true],
        ['rally', false],
      ])
    }
  })
})

describe('rule 51: admins add someone in the hub to a team or a project, and whoever manages a project to it (since 2026-11-29; to a project since 2026-12-04)', () => {
  const names = async (person: Person, group: { id: string }, name: string) =>
    (await listAddable(person, group.id, name))?.map((one) => one.name) ?? null

  it('finds by name whoever is in the hub and not in the team, and adds them: a team member at once', async () => {
    await createPerson({ name: 'Strangeway', standing: 'applied' })
    expect(await addsTo(admin, comms.id)).toBe(true)
    // Capitals aside, a part of the name; not whoever is outside the hub, in the team already
    // (a trial team member too) or its lead.
    expect(await names(admin, comms, 'STRANGE')).toEqual(['Stranger'])
    expect(await names(admin, comms, 'lead')).toEqual(['Meet Lead'])
    expect(await names(admin, comms, 'team')).toEqual([])
    expect(await names(admin, comms, 'trial')).toEqual([])
    expect(await names(admin, community, 'neigh')).toEqual([])
    expect(await names(admin, community, 'creat')).toEqual(['Creator'])

    // What the email to them needs (lib/hub.ts, `tellOfAdding`).
    expect(await addMember(admin, comms.id, stranger.id)).toEqual({
      email: stranger.email,
      name: 'Stranger',
      group: { kind: 'national_team', name: expect.any(String), slug: 'comms' },
    })
    expect(await membership(stranger, comms)).toMatchObject({
      status: 'member',
      trial: false,
      decidedById: admin.id,
    })
    expect((await getTeam(stranger, 'comms'))?.access).toBe('member')
    expect(await names(admin, comms, 'strange')).toEqual([])
    // Once more: they are in it.
    expect(await addMember(admin, comms.id, stranger.id)).toBeNull()
    // A local circle, and a local group, the same.
    expect(await addMember(admin, community.id, creator.id)).not.toBeNull()
    expect((await getTeam(creator, 'asheville'))?.access).toBe('member')
    const greenville = await createGroup({
      kind: 'local_group',
      byApplication: false,
      slug: 'greenville',
      leadId: lead.id,
    })
    expect(await addMember(admin, greenville.id, helper.id)).not.toBeNull()
    expect((await getTeam(helper, 'greenville'))?.access).toBe('member')
  })

  it('adds to a project the same, and to a team’s project only whoever is in its team', async () => {
    expect(await addsTo(admin, merch.id)).toBe(true)
    // Not its members, its creator among them, nor whom an admin named to lead it.
    expect(await names(admin, merch, 'STRANGE')).toEqual(['Stranger'])
    expect(await names(admin, merch, 'help')).toEqual([])
    expect(await names(admin, merch, 'creat')).toEqual([])
    expect(await names(admin, meet, 'meet')).toEqual([])
    expect(await addMember(admin, merch.id, stranger.id)).toEqual({
      email: stranger.email,
      name: 'Stranger',
      group: { kind: 'project', name: 'Merch', slug: 'merch' },
    })
    expect(await membership(stranger, merch)).toMatchObject({
      status: 'member',
      decidedById: admin.id,
    })
    expect((await getProject(stranger, 'merch'))?.membership).toBe('member')
    expect(await addMember(admin, merch.id, stranger.id)).toBeNull()

    // A team's project is joined from within its team alone (rule 32): its lead and its trial
    // team member, who are not in it; not its member, nor whoever is outside the team.
    expect(await names(admin, teamProject, 'l')).toEqual(['Lead', 'Trial'])
    expect(await names(admin, teamProject, 'strange')).toEqual([])
    expect(await addMember(admin, teamProject.id, stranger.id)).toBeNull()
    expect(await addMember(admin, teamProject.id, trial.id)).not.toBeNull()
    expect((await membership(trial, teamProject))?.status).toBe('member')

    // An application of theirs that waits is settled as accepted by the admin.
    const applied = await createGroup({
      kind: 'project',
      byApplication: true,
      slug: 'by-application',
    })
    expect(await applyTo(helper, applied.id, 'Please')).not.toBeNull()
    expect(await addMember(admin, applied.id, helper.id)).not.toBeNull()
    expect(await membership(helper, applied)).toMatchObject({
      status: 'member',
      applicationText: 'Please',
      decidedById: admin.id,
    })
  })

  it('lets whoever manages a project add to it as admins do, and nobody but admins to a team', async () => {
    // Its creator, who is told whom they added, with what the email to them needs.
    expect(await addsTo(creator, merch.id)).toBe(true)
    expect(await names(creator, merch, 'STRANGE')).toEqual(['Stranger'])
    expect(await addMember(creator, merch.id, stranger.id)).toEqual({
      email: stranger.email,
      name: 'Stranger',
      group: { kind: 'project', name: 'Merch', slug: 'merch' },
    })
    expect(await membership(stranger, merch)).toMatchObject({
      status: 'member',
      decidedById: creator.id,
    })
    // A member once they are its manager (rule 29), not before.
    expect(await addsTo(helper, merch.id)).toBe(false)
    expect(await addMember(helper, merch.id, reporter.id)).toBeNull()
    expect(await setManager(creator, merch.id, helper.id, true)).toBe(true)
    expect(await addsTo(helper, merch.id)).toBe(true)
    expect(await addMember(helper, merch.id, reporter.id)).not.toBeNull()
    // The lead of a team's project's team, of its team alone, as admins (rule 32).
    expect(await addsTo(lead, teamProject.id)).toBe(true)
    expect(await names(lead, teamProject, 'l')).toEqual(['Lead', 'Trial'])
    expect(await addMember(lead, teamProject.id, stranger.id)).toBeNull()
    expect(await addMember(lead, teamProject.id, trial.id)).not.toBeNull()
    // The lead an admin named for a project.
    expect(await addsTo(meetLead, meet.id)).toBe(true)
    expect(await addMember(meetLead, meet.id, stranger.id)).not.toBeNull()
    // Rule 6: a manager reads a name as anywhere else, "Team M." of whoever is in nothing they
    // manage, and finds it so; where they live as on a profile, the miles from them, never the
    // town, which an admin reads.
    expect(await names(creator, merch, 'team')).toEqual(['Team M.'])
    expect(await names(creator, merch, 'member')).toEqual([])
    expect(await names(admin, merch, 'member')).toEqual(['Team Member'])
    expect(await listAddable({ ...creator, zip: '28801' }, merch.id, 'found')).toEqual([
      { id: founder.id, name: 'Founder', place: null, miles: 5 },
    ])
    expect(await listAddable(admin, merch.id, 'found')).toEqual([
      { id: founder.id, name: 'Founder', place: 'Asheville, NC', miles: null },
    ])
    // To a team, a local circle too, admins alone: not its lead, nor its creator.
    expect(await addsTo(lead, comms.id)).toBe(false)
    expect(await addMember(lead, comms.id, stranger.id)).toBeNull()
    expect(await addsTo(founder, community.id)).toBe(false)
    expect(await addMember(founder, community.id, stranger.id)).toBeNull()
  })

  it('lets whoever is no admin let 50 people in within 24 hours, and admins as many as they like (since 2026-12-04)', async () => {
    // Whom somebody let into Merch, added or accepted, so many seconds ago.
    const letIn = async (by: Person, count: number, seconds: number) => {
      for (let i = 0; i < count; i += 1) {
        const one = await createPerson()
        await prisma.membership.create({
          data: {
            userId: one.id,
            groupId: merch.id,
            status: 'member',
            decidedById: by.id,
            decidedAt: secondsAgo(seconds),
          },
        })
      }
    }
    // 49 within the day count; one of a day and a half ago, a rejection and their own do not.
    await letIn(creator, 49, 3_600)
    await letIn(creator, 1, 36 * 3_600)
    await prisma.membership.updateMany({
      where: { userId: creator.id, groupId: merch.id },
      data: { decidedById: creator.id, decidedAt: new Date() },
    })
    const rejected = await createPerson()
    await prisma.membership.create({
      data: {
        userId: rejected.id,
        groupId: merch.id,
        status: 'rejected',
        decidedById: creator.id,
        decidedAt: new Date(),
      },
    })
    expect(await addMember(creator, merch.id, stranger.id)).not.toBeNull()
    // The 51st: refused, and nothing changes.
    expect(await addMember(creator, merch.id, reporter.id)).toBe('day')
    expect(await membership(reporter, merch)).toBeNull()
    // Whoever else manages it has their own 50.
    expect(await setManager(creator, merch.id, helper.id, true)).toBe(true)
    expect(await addMember(helper, merch.id, reporter.id)).not.toBeNull()
    // An admin, past 50 too.
    await letIn(admin, 50, 60)
    expect(await addMember(admin, merch.id, founder.id)).not.toBeNull()
  })

  it('settles an application of theirs, waiting or rejected, as accepted by the admin', async () => {
    expect(await applyTo(stranger, comms.id, 'Please')).not.toBeNull()
    expect(await addMember(admin, comms.id, stranger.id)).not.toBeNull()
    expect(await membership(stranger, comms)).toMatchObject({
      status: 'member',
      trial: false,
      applicationText: 'Please',
      decidedById: admin.id,
    })
    expect(await applyTo(helper, comms.id, 'Me too')).not.toBeNull()
    await decide(lead, (await membership(helper, comms))!.id, 'rejected')
    expect(await addMember(admin, comms.id, helper.id)).not.toBeNull()
    expect(await membership(helper, comms)).toMatchObject({ status: 'member', trial: false })
  })

  it('lets nobody else, and adds nobody outside the hub, nor to what is hidden or takes nobody', async () => {
    const before = await prisma.membership.count()
    // Whoever neither is an admin nor manages it: of the team its members and its lead, of the
    // project a member who is no manager, and whoever leads or created something else.
    const others = [
      ...[lead, teamMember, creator, founder, stranger].map((person) => [person, comms] as const),
      ...[lead, teamMember, helper, founder, stranger].map((person) => [person, merch] as const),
    ]
    for (const [person, group] of others) {
      expect(await addsTo(person, group.id)).toBe(false)
      expect(await addMember(person, group.id, reporter.id)).toBeNull()
      expect(await listAddable(person, group.id, 'Reporter')).toBeNull()
    }
    const outside = await createPerson({ name: 'Outside', standing: 'invited' })
    expect(await addMember(admin, comms.id, outside.id)).toBeNull()
    expect(await addMember(admin, merch.id, outside.id)).toBeNull()
    // Takes nobody: a meet nobody joins (rule 7), a template (30), a project that has ended
    // (35); and what is hidden, a hidden team's project too (14).
    const everyone = await createGroup({ kind: 'project', enrolls: 'everyone', slug: 'start' })
    const mine = { creatorId: creator.id }
    const template = await createGroup({
      kind: 'project',
      template: true,
      slug: 'a-template',
      ...mine,
    })
    const ended = await createGroup({ kind: 'project', slug: 'ended', ended: 'done', ...mine })
    const hidden = await createGroup({ kind: 'project', slug: 'hidden', hidden: true, ...mine })
    await prisma.group.update({ where: { id: comms.id }, data: { hidden: true } })
    for (const group of [everyone, template, ended, hidden, comms, teamProject]) {
      expect(await addsTo(admin, group.id)).toBe(false)
      expect(await addMember(admin, group.id, stranger.id)).toBeNull()
      expect(await listAddable(admin, group.id, 'Stranger')).toBeNull()
    }
    // Nor for whoever manages it: its creator, and the lead of the hidden team's project's team.
    for (const group of [template, ended, hidden]) {
      expect(await addsTo(creator, group.id)).toBe(false)
      expect(await addMember(creator, group.id, stranger.id)).toBeNull()
    }
    expect(await addsTo(lead, teamProject.id)).toBe(false)
    expect(await prisma.membership.count()).toBe(before)
  })
})

describe('rule 63: how a project is joined follows from whom it is shared with (since 2026-11-30)', () => {
  // Simon's word of the evening of 2026-11-30: a team's project through its team, one shared
  // with only the people its creator invites by whoever has its address, both with one click;
  // one listed for everyone as whoever manages it picks.
  const list = (group: { id: string }) =>
    prisma.group.update({ where: { id: group.id }, data: { listed: true } })

  it('lets whoever manages a project listed for everyone pick: its creator, manager, lead, an admin', async () => {
    await list(merch)
    expect(await setJoining(creator, merch.id, true)).toEqual([])
    expect((await row(merch)).byApplication).toBe(true)
    // By application, it takes applications, and nobody joins it at once (rules 7, 12).
    expect(await applyTo(stranger, merch.id, 'Please')).not.toBeNull()
    expect(await joinOpen(neighbor, 'merch')).toBeNull()
    expect(await setManager(creator, merch.id, helper.id, true)).toBe(true)
    expect(await setJoining(helper, merch.id, true)).toEqual([])
    expect(await setJoining(meetLead, meet.id, true)).toEqual([])
    expect(await setJoining(admin, meet.id, false)).toEqual([])
    expect((await row(meet)).byApplication).toBe(false)
  })

  it('accepts, joined with one click, whoever waits, as by hand, keeping what they wrote', async () => {
    await list(merch)
    await setJoining(creator, merch.id, true)
    const answers = [{ question: 'Why?', answer: 'Because' }]
    expect(await applyTo(stranger, merch.id, 'Please')).not.toBeNull()
    expect(await applyTo(third, merch.id, null, answers)).not.toBeNull()
    expect(await applyTo(neighbor, merch.id, 'Me too')).not.toBeNull()
    await decide(creator, (await membership(neighbor, merch))!.id, 'rejected')

    const decisions = await setJoining(creator, merch.id, false)
    // Oldest first, each for its email (`notifyApplicant`), from whoever changed it.
    expect(decisions?.map(({ applicant }) => applicant.id)).toEqual([stranger.id, third.id])
    expect(decisions?.[0]).toMatchObject({
      status: 'member',
      group: { kind: 'project', name: 'Merch', slug: 'merch' },
      decider: { email: creator.email },
    })
    expect(await membership(stranger, merch)).toMatchObject({
      status: 'member',
      applicationText: 'Please',
      decidedById: creator.id,
    })
    expect(await membership(third, merch)).toMatchObject({
      status: 'member',
      applicationAnswers: answers,
    })
    // A rejected application stays as it was; nothing waits, and whoever wishes joins at once.
    expect(await membership(neighbor, merch)).toMatchObject({ status: 'rejected' })
    expect(await prisma.membership.count({ where: { status: 'pending' } })).toBe(0)
    expect(await applyTo(founder, merch.id, 'Please')).toBeNull()
    expect(await joinOpen(founder, 'merch')).not.toBeNull()
    // Once more: nothing waits to accept.
    expect(await setJoining(creator, merch.id, false)).toEqual([])
  })

  it('lets nobody else pick, nor anybody of a project shared with fewer, a template or a team', async () => {
    await list(merch)
    await setJoining(creator, merch.id, true)
    expect(await applyTo(stranger, merch.id, 'Please')).not.toBeNull()
    for (const person of [helper, lead, meetLead, reporter, founder, stranger]) {
      expect(await setJoining(person, merch.id, false)).toBeNull()
    }
    expect((await row(merch)).byApplication).toBe(true)
    expect(await membership(stranger, merch)).toMatchObject({ status: 'pending' })

    // A team's project and an unlisted one are joined with one click, whoever asks.
    const unlisted = await createGroup({
      kind: 'project',
      byApplication: false,
      listed: false,
      creatorId: creator.id,
    })
    await createMembership(creator.id, unlisted.id, 'member')
    for (const person of [lead, teamMember, admin]) {
      expect(await setJoining(person, teamProject.id, true)).toBeNull()
    }
    for (const person of [creator, admin]) {
      expect(await setJoining(person, unlisted.id, true)).toBeNull()
    }
    const template = await createGroup({
      kind: 'project',
      byApplication: false,
      template: true,
      creatorId: creator.id,
    })
    const everyone = await createGroup({
      kind: 'project',
      byApplication: false,
      enrolls: 'everyone',
    })
    for (const group of [template, everyone]) {
      expect(await setJoining(admin, group.id, true)).toBeNull()
    }
    expect(await setJoining(creator, template.id, true)).toBeNull()
    for (const group of [teamProject, unlisted, template, everyone]) {
      expect((await row(group)).byApplication).toBe(false)
    }
    expect(await setJoining(admin, comms.id, false)).toBeNull()
    expect(await setJoining(admin, community.id, true)).toBeNull()
    expect((await row(comms)).byApplication).toBe(true)
    expect((await row(community)).byApplication).toBe(false)
  })

  it('makes one that an admin unlists joined with one click, where what waits still waits', async () => {
    await list(merch)
    await setJoining(creator, merch.id, true)
    expect(await applyTo(stranger, merch.id, 'Please')).not.toBeNull()
    expect(await updateSettings(admin, merch.id, { listed: false })).not.toBeNull()
    expect(await row(merch)).toMatchObject({ listed: false, byApplication: false })
    // Nobody is let in by it: the application waits for whoever manages it to decide, and
    // nobody applies any more.
    expect(await membership(stranger, merch)).toMatchObject({ status: 'pending' })
    expect(await applyTo(third, merch.id, 'Me too')).toBeNull()
    expect(await decide(creator, (await membership(stranger, merch))!.id, 'member')).toMatchObject({
      status: 'member',
    })
    // Listed again, it is joined as its Manage picks after that (`save`), and else as it was.
    expect(await updateSettings(admin, merch.id, { listed: true })).not.toBeNull()
    expect(await row(merch)).toMatchObject({ listed: true, byApplication: false })
  })

  // Since 2026-12-10 (the vault's item "consider revamping projects so it's not project level
  // quest vs collab but task level", Spec 5): before, a collab by application, a quest with one
  // click.
  it('lists, at a request, a project joined as its creator picked, and with one click where nobody did', async () => {
    const shared = { description: '', list: true, template: null, team: null }
    for (const [name, byApplication] of [
      ['Walk', false],
      ['Talk', true],
    ] as const) {
      const made = (await createProject(creator, { ...shared, name, byApplication }))!
      expect(await requestOf('listing', made)).toMatchObject({ byApplication })
      const request = await requestOf('listing', made)
      expect(await decideGroupRequest(admin, request.id, 'accepted')).not.toBeNull()
      expect(await row(made)).toMatchObject({ listed: true, byApplication })
    }
    // Asked for from its Manage: nobody picked.
    expect(await requestListing(creator, merch.slug)).toBe(true)
    const request = await requestOf('listing', merch)
    expect(request.byApplication).toBe(false)
    expect(await decideGroupRequest(admin, request.id, 'accepted')).not.toBeNull()
    expect(await row(merch)).toMatchObject({ listed: true, byApplication: false })
  })
})
