import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createGroup, createMembership, createPerson, given, peopleOf } from '@/test/factories'
import { dayOfDate, hubToday } from '@/lib/days'
import { added } from '@/lib/manage'
import { listGroups } from './groups'
import { takeOut } from './hub'
import { addGroup, copyTemplateToTeams, getManaged, updateContent, updateSettings } from './manage'
import {
  applyTo,
  decide,
  joinOpen,
  leave,
  listApplications,
  listMembers,
  removeMember,
  setManager,
  undoDecision,
} from './memberships'
import type { Person } from './people'
import { prisma } from './prisma'
import { setOwnDone } from './progress'
import {
  claimTeamEmails,
  createProject,
  endProject,
  getProject,
  giveTaskBack,
  listStarterTemplates,
  listOwnTeams,
  listProjects,
  listTeamProjects,
  listTemplates,
  ownProjectEmails,
  pickStarterTemplates,
  projectEmailsOf,
  requestListing,
  setProjectEmails,
  setTaskDone,
  takeTask,
  tickTaskStep,
  type NewProject,
} from './projects'
import { createCommunity } from './teams'

// One test per rule of projects (data/rules.ts, 29 to 38; the project ",create hub v2", Spec
// 12 and 14, P 14 to 16), on a small world: a collab its creator made, which is not listed; a
// national team with a project of its own; a quest that is listed for everyone; an admin; and
// a stranger who is in nothing.

let admin: Person, creator: Person, teamLead: Person, inTeam: Person, stranger: Person
let talk: { id: string; slug: string }, team: { id: string; slug: string }
let newsletter: { id: string; slug: string }, quest: { id: string; slug: string }
let open: { id: string }, mine: { id: string }, done: { id: string }

const dayFrom = (offset: number) => new Date(Date.parse(hubToday()) + offset * 86_400_000)
const slugs = (cards: { slug: string }[]) => cards.map(({ slug }) => slug)
const task = async (id: string) => ({
  ...(await prisma.task.findUniqueOrThrow({ where: { id } })),
  people: await peopleOf(id),
})
const ticks = (taskId: string) =>
  prisma.taskStep
    .findMany({ where: { taskId }, orderBy: { position: 'asc' }, select: { done: true } })
    .then((steps) => steps.map(({ done }) => done))
const NEW: NewProject = {
  name: 'Flyers at the fair',
  description: 'One page.',
  list: false,
  byApplication: false,
  template: null,
  team: null,
}

beforeEach(async () => {
  admin = await createPerson({ name: 'Admin', isAdmin: true })
  creator = await createPerson({ name: 'Creator' })
  teamLead = await createPerson({ name: 'Team Lead' })
  inTeam = await createPerson({ name: 'In Team' })
  stranger = await createPerson({ name: 'Stranger' })
  talk = await createGroup({
    kind: 'project',
    byApplication: false,
    listed: false,
    name: 'A talk',
    slug: 'a-talk',
    creatorId: creator.id,
    description: 'Twenty minutes.',
    resources: 'For everyone who opens it',
    instructions: 'For members',
  })
  await createMembership(creator.id, talk.id, 'member')
  open = await prisma.task.create({ data: { groupId: talk.id, position: 2, title: 'Handout' } })
  mine = await prisma.task.create({
    data: { groupId: talk.id, position: 1, title: 'Draft', people: given(creator.id) },
  })
  done = await prisma.task.create({
    data: {
      groupId: talk.id,
      position: 3,
      title: 'Ask',
      people: given(creator.id),
      done: true,
      result: 'In [the notes](https://example.org/notes)',
    },
  })
  team = await createGroup({
    kind: 'national_team',
    name: 'Comms',
    slug: 'comms',
    leadId: teamLead.id,
    // Its Discord role and channel from before 2026-12-01 (lib/kinds.ts, `carriesDiscord`).
    discordRoleId: '1111',
    discordChannelId: '111',
  })
  await createMembership(teamLead.id, team.id, 'member')
  await createMembership(inTeam.id, team.id, 'member')
  newsletter = await createGroup({
    kind: 'project',
    byApplication: false,
    listed: false,
    name: 'Newsletter',
    slug: 'newsletter',
    teamId: team.id,
  })
  quest = await createGroup({
    kind: 'project',
    byApplication: false,
    name: 'Meet your representative',
    slug: 'meet',
    recommended: 1,
    discordRoleId: '2222',
    discordChannelId: '222',
  })
})

describe('rule 29: a project is managed by its creator and by its team’s lead', () => {
  it('lets its creator change it, and its team’s lead a project of the team', async () => {
    expect(await getManaged(creator, { slug: 'a-talk' })).toMatchObject({ name: 'A talk' })
    expect(await updateContent(creator, talk.id, { name: 'The talk' })).toBe(true)
    expect(await getManaged(teamLead, { slug: 'newsletter' })).not.toBeNull()
    expect(await updateContent(teamLead, newsletter.id, { commitment: 'Monthly' })).toBe(true)
    expect((await getProject(creator, 'a-talk'))?.canManage).toBe(true)
    expect((await getProject(teamLead, 'newsletter'))?.canManage).toBe(true)
  })

  it('lets nobody else: a member, a member of the team, the lead of another team', async () => {
    await createMembership(stranger.id, talk.id, 'member')
    for (const person of [stranger, inTeam, teamLead]) {
      expect(await getManaged(person, { slug: 'a-talk' })).toBeNull()
      expect(await updateContent(person, talk.id, { name: 'Mine' })).toBe(false)
    }
    expect(await getManaged(inTeam, { slug: 'newsletter' })).toBeNull()
    // Nor does a member get what only whoever manages it, or its creator, gets (34, 35).
    expect(await getProject(stranger, 'a-talk')).toMatchObject({
      canManage: false,
      canEnd: false,
      invites: false,
    })
  })

  it('has its creator decide its applications, and tells them of a new one', async () => {
    await prisma.group.update({ where: { id: talk.id }, data: { byApplication: true } })
    expect((await applyTo(stranger, talk.id, 'Please'))?.reviewers).toEqual([creator.email])
    const [waiting] = (await listApplications(creator, talk.id))!.filter(
      (one) => one.status === 'pending',
    )
    expect(await decide(inTeam, waiting.id, 'member')).toBeNull()
    expect(await decide(creator, waiting.id, 'member')).toMatchObject({ status: 'member' })
  })

  it('tells its team’s lead where it has no creator, and the admins where it has nobody', async () => {
    await prisma.group.update({ where: { id: newsletter.id }, data: { byApplication: true } })
    expect((await applyTo(inTeam, newsletter.id, 'Please'))?.reviewers).toEqual([teamLead.email])
    await prisma.group.update({ where: { id: quest.id }, data: { byApplication: true } })
    expect((await applyTo(stranger, quest.id, 'Please'))?.reviewers).toEqual([admin.email])
    // Of several admins, those marked as reviewers alone (Spec 19).
    const reviewer = await createPerson({ name: 'Reviewer', isAdmin: true, reviewer: true })
    await prisma.membership.deleteMany({ where: { userId: stranger.id, groupId: quest.id } })
    expect((await applyTo(stranger, quest.id, 'Please'))?.reviewers).toEqual([reviewer.email])
  })

  it('tells no creator who was taken out of the hub: the next who manages it, else the admins', async () => {
    await prisma.group.updateMany({ data: { byApplication: true } })
    await prisma.group.update({ where: { id: newsletter.id }, data: { creatorId: creator.id } })
    expect(await takeOut(admin, creator.id)).toBe(true)
    expect((await applyTo(stranger, talk.id, 'Please'))?.reviewers).toEqual([admin.email])
    expect((await applyTo(inTeam, newsletter.id, 'Please'))?.reviewers).toEqual([teamLead.email])
  })
})

describe('rule 29: whoever manages a project makes a member of it a manager (since 2026-11-28)', () => {
  const managers = () => prisma.manager.findMany({ select: { userId: true, groupId: true } })

  it('makes a member a manager, who manages it as its creator does, and takes that back', async () => {
    await createMembership(stranger.id, talk.id, 'member')
    expect(await setManager(creator, talk.id, stranger.id, true)).toBe(true)
    expect(await listMembers(creator, talk.id)).toContainEqual(
      expect.objectContaining({ id: stranger.id, manager: true }),
    )
    expect(await getManaged(stranger, { slug: 'a-talk' })).toMatchObject({ manages: true })
    expect(await updateContent(stranger, talk.id, { name: 'The talk' })).toBe(true)
    expect(await getProject(stranger, 'a-talk')).toMatchObject({
      canManage: true,
      canEnd: true,
      instructions: 'For members',
    })
    // What admins alone set stays theirs (rules 11, 47).
    expect(await updateSettings(stranger, talk.id, { hidden: true })).toBeNull()
    // A manager makes another, and takes it back from anybody, also from the one who made them.
    await createMembership(inTeam.id, talk.id, 'member')
    expect(await setManager(stranger, talk.id, inTeam.id, true)).toBe(true)
    expect(await setManager(inTeam, talk.id, stranger.id, false)).toBe(true)
    expect(await getManaged(stranger, { slug: 'a-talk' })).toBeNull()
    expect(await updateContent(stranger, talk.id, { name: 'Mine' })).toBe(false)
    expect((await getProject(stranger, 'a-talk'))?.canManage).toBe(false)
    expect(await managers()).toEqual([{ userId: inTeam.id, groupId: talk.id }])
    // An admin does both too, a team's lead in a project of the team.
    expect(await setManager(admin, talk.id, inTeam.id, false)).toBe(true)
    await createMembership(inTeam.id, newsletter.id, 'member')
    expect(await setManager(teamLead, newsletter.id, inTeam.id, true)).toBe(true)
    expect((await getProject(inTeam, 'newsletter'))?.canManage).toBe(true)
  })

  it('names among its members who manages it, first: its lead, then its creator, its team’s lead and its managers (since 2026-12-04)', async () => {
    const marks = async (slug: string) =>
      (await getProject(admin, slug))?.members?.map(({ name, manages }) => [name, manages])
    // Its creator and a member made a manager; an admin who is only a member manages it as
    // admins do every project, and is named no manager.
    await createMembership(stranger.id, talk.id, 'member')
    await createMembership(inTeam.id, talk.id, 'member')
    await createMembership(admin.id, talk.id, 'member')
    expect(await setManager(creator, talk.id, inTeam.id, true)).toBe(true)
    expect(await marks('a-talk')).toEqual([
      ['Creator', 'manager'],
      ['In Team', 'manager'],
      ['Admin', null],
      ['Stranger', null],
    ])
    // A lead an admin named, before them.
    await prisma.group.update({ where: { id: talk.id }, data: { leadId: stranger.id } })
    expect((await marks('a-talk'))?.[0]).toEqual(['Stranger', 'lead'])
    // A team's project: its team's lead, who is in it.
    await createMembership(inTeam.id, newsletter.id, 'member')
    await createMembership(teamLead.id, newsletter.id, 'member')
    expect(await marks('newsletter')).toEqual([
      ['Team Lead', 'manager'],
      ['In Team', null],
    ])
  })

  it('makes none for anybody else, of whoever is no member, in a team or in a template', async () => {
    await createMembership(stranger.id, talk.id, 'member')
    await createMembership(inTeam.id, talk.id, 'member')
    await createMembership(teamLead.id, talk.id, 'pending')
    expect(await setManager(inTeam, talk.id, stranger.id, true)).toBe(false)
    expect(await setManager(creator, talk.id, teamLead.id, true)).toBe(false)
    expect(await setManager(creator, talk.id, admin.id, true)).toBe(false)
    expect(await setManager(admin, team.id, inTeam.id, true)).toBe(false)
    await prisma.group.update({ where: { id: talk.id }, data: { template: true } })
    expect(await setManager(creator, talk.id, stranger.id, true)).toBe(false)
    expect(await managers()).toEqual([])
    // Nor takes it back for anybody else.
    await prisma.manager.create({ data: { userId: stranger.id, groupId: talk.id } })
    expect(await setManager(inTeam, talk.id, stranger.id, false)).toBe(false)
    expect(await managers()).toHaveLength(1)
  })

  it('ends with the membership: left, removed, or an acceptance undone', async () => {
    await joinOpen(stranger, 'a-talk')
    await setManager(creator, talk.id, stranger.id, true)
    expect(await leave(stranger, 'a-talk', 'member')).not.toBeNull()
    await joinOpen(stranger, 'a-talk')
    expect((await getProject(stranger, 'a-talk'))?.canManage).toBe(false)
    await setManager(creator, talk.id, stranger.id, true)
    expect(await removeMember(creator, talk.id, stranger.id)).toBe(true)
    expect(await managers()).toEqual([])
    // An acceptance undone: a manager no more, also once accepted again.
    await prisma.group.update({ where: { id: talk.id }, data: { byApplication: true } })
    expect(await applyTo(stranger, talk.id, 'Please')).not.toBeNull()
    const [waiting] = (await listApplications(creator, talk.id))!.filter(
      (one) => one.status === 'pending',
    )
    expect(await decide(creator, waiting.id, 'member')).not.toBeNull()
    expect(await setManager(creator, talk.id, stranger.id, true)).toBe(true)
    expect(await undoDecision(creator, waiting.id)).not.toBeNull()
    expect(await getManaged(stranger, { slug: 'a-talk' })).toBeNull()
    expect(await decide(creator, waiting.id, 'member')).not.toBeNull()
    expect((await getProject(stranger, 'a-talk'))?.canManage).toBe(false)
  })
})

describe('rule 30: what stands in a list, and what opens by its address', () => {
  it('lists a person’s own, the recommended ones they are not in, and every listed one', async () => {
    const other = await createGroup({ kind: 'project', byApplication: false, slug: 'merch' })
    await createGroup({ kind: 'project', enrolls: 'everyone', slug: 'get-started', name: 'Start' })
    const theirs = await listProjects(creator)
    expect(slugs(theirs.yours)).toEqual(['get-started', 'a-talk'])
    expect(slugs(theirs.recommended)).toEqual(['meet'])
    expect(slugs(theirs.national)).toEqual(['meet', other.slug])
    expect(theirs.yoursPast).toEqual([])

    await joinOpen(creator, 'meet')
    const joined = await listProjects(creator)
    expect(slugs(joined.yours)).toEqual(['get-started', 'a-talk', 'meet'])
    expect(joined.recommended).toEqual([])
    expect(joined.national[0]).toMatchObject({ slug: 'meet', membership: 'member', mine: true })
  })

  it('keeps an unlisted project and a team’s out of every list but their own people’s', async () => {
    await createMembership(inTeam.id, newsletter.id, 'member')
    await prisma.task.create({
      data: { groupId: newsletter.id, position: 1, title: 'Proofread', people: given(teamLead.id) },
    })
    for (const person of [stranger, admin]) {
      const lists = await listProjects(person)
      const { yours, yoursPast, recommended, national, past } = lists
      const all = [...yours, ...yoursPast, ...recommended, ...national, ...(past ?? [])]
      expect([...new Set(slugs(all))]).toEqual(['meet'])
    }
    expect(slugs((await listProjects(inTeam)).yours)).toEqual(['newsletter'])
    // Whoever has a task in it has it among theirs, without being in it.
    expect((await listProjects(teamLead)).yours).toMatchObject([
      { slug: 'newsletter', task: 'Proofread', membership: null, team: { slug: 'comms' } },
    ])
  })

  it('lists a team’s projects on its page, to anyone in the hub: also those they have no part in', async () => {
    await createGroup({
      kind: 'project',
      listed: false,
      teamId: team.id,
      name: 'Blog',
      slug: 'blog',
      ended: 'done',
    })
    await createGroup({
      kind: 'project',
      listed: false,
      teamId: team.id,
      name: 'Secret',
      slug: 'secret',
      hidden: true,
    })
    // Those that have ended stand last.
    for (const person of [stranger, inTeam]) {
      expect(slugs(await listTeamProjects(person, 'comms'))).toEqual(['newsletter', 'blog'])
    }
    expect(slugs(await listTeamProjects(teamLead, 'comms'))).toEqual([
      'newsletter',
      'secret',
      'blog',
    ])
    expect(await listTeamProjects(stranger, 'no-such-team')).toEqual([])
    await prisma.group.update({ where: { id: team.id }, data: { hidden: true } })
    expect(await listTeamProjects(stranger, 'comms')).toEqual([])
  })

  it('hides a hidden team’s projects with it, for whoever does not manage them (rule 14)', async () => {
    await prisma.group.update({ where: { id: team.id }, data: { hidden: true } })
    await createMembership(inTeam.id, newsletter.id, 'member')
    for (const person of [stranger, inTeam]) {
      expect(await getProject(person, 'newsletter')).toBeNull()
      expect(slugs((await listProjects(person)).yours)).not.toContain('newsletter')
    }
    expect(await joinOpen(inTeam, 'newsletter')).toBeNull()
    await prisma.group.update({ where: { id: newsletter.id }, data: { byApplication: true } })
    await leave(inTeam, 'newsletter', 'member')
    expect(await applyTo(inTeam, newsletter.id, 'Please')).toBeNull()
    // Whoever manages it, its team's lead and admins, still has it.
    for (const person of [teamLead, admin]) {
      expect(await getProject(person, 'newsletter')).toMatchObject({ team: { slug: 'comms' } })
    }
  })

  it('opens an unlisted project to anyone in the hub who has its address', async () => {
    expect(await getProject(stranger, 'a-talk')).toMatchObject({ name: 'A talk', mine: false })
    expect(await getProject(stranger, 'no-such-project')).toBeNull()
    // A team is no project.
    expect(await getProject(stranger, 'comms')).toBeNull()
  })

  it('lists what has ended: one’s own below one’s projects, and every listed one for admins alone', async () => {
    await prisma.group.updateMany({ data: { ended: 'done' } })
    await createMembership(inTeam.id, newsletter.id, 'member')
    // Of one's own, a team's project too (Spec 21.2).
    expect(slugs((await listProjects(creator)).yoursPast)).toEqual(['a-talk'])
    expect(slugs((await listProjects(inTeam)).yoursPast)).toEqual(['newsletter'])
    expect((await listProjects(stranger)).yoursPast).toEqual([])
    for (const person of [stranger, creator, inTeam, teamLead]) {
      expect((await listProjects(person)).past).toBeNull()
    }
    expect(slugs((await listProjects(admin)).past ?? [])).toEqual(['meet'])
    expect((await listProjects(creator)).yours).toEqual([])
    expect((await listProjects(stranger)).national).toEqual([])
  })

  it('shows a template to everyone in the hub, and gives whoever it shows to what it copies (since 2026-11-28)', async () => {
    const template = await createGroup({
      kind: 'project',
      byApplication: false,
      listed: false,
      template: true,
      name: 'Flyering',
      slug: 'template-flyering',
      description: 'An hour with flyers.',
      resources: 'The guide',
      instructions: 'For members',
      templateLine: 'Template for an hour of flyering',
    })
    await prisma.task.create({ data: { groupId: template.id, position: 1, title: 'Print 50' } })
    // Its page is read, with "Use this template" (the vault's project ",get protest project
    // template live on the hub", Spec 14.4, 14.5); what is its members' nobody reads there.
    expect(await getProject(stranger, 'template-flyering')).toMatchObject({
      template: true,
      way: null,
      canManage: false,
      canEnd: false,
      instructions: null,
    })
    expect(await getProject(admin, 'template-flyering')).toMatchObject({ way: null, canEnd: false })
    expect(await joinOpen(stranger, 'template-flyering')).toBeNull()
    expect(slugs(await listGroups(stranger))).toContain('template-flyering')
    expect(slugs((await listProjects(admin)).national)).toEqual(['meet'])
    expect(await listTemplates(stranger)).toEqual([
      {
        slug: 'template-flyering',
        name: 'Flyering',
        kind: 'project',
        template: true,
        description: 'An hour with flyers.',
        resources: 'The guide',
        tasks: ['Print 50'],
        templateLine: 'Template for an hour of flyering',
        hidden: false,
        manages: false,
      },
    ])
    // It takes nobody, also where it is joined by application, and stands in no list, also
    // where an admin listed it.
    await prisma.group.update({
      where: { id: template.id },
      data: { byApplication: true, listed: true },
    })
    expect(await applyTo(stranger, template.id, 'Please')).toBeNull()
    expect(slugs((await listProjects(admin)).national)).toEqual(['meet'])
    // A hidden one shows to whoever manages it alone (14), who is offered it, marked so, and
    // creates a project from it (Spec 14.6 there); nobody else opens it, is offered it or
    // copies it.
    await prisma.group.update({ where: { id: template.id }, data: { hidden: true } })
    expect(await getProject(stranger, 'template-flyering')).toBeNull()
    expect(await listTemplates(stranger)).toEqual([])
    expect(await createProject(stranger, { ...NEW, template: 'template-flyering' })).toBeNull()
    expect(await listTemplates(admin)).toMatchObject([
      { slug: 'template-flyering', hidden: true, manages: true },
    ])
    const made = await createProject(admin, { ...NEW, template: 'template-flyering' })
    expect(made).toMatchObject({ kind: 'project' })
    expect(await getProject(admin, made!.slug)).toMatchObject({
      template: false,
      tasks: [{ title: 'Print 50' }],
      resources: 'The guide',
    })
    // Nor one of a hidden team, which its team's lead manages.
    await prisma.group.update({
      where: { id: template.id },
      data: { hidden: false, teamId: team.id },
    })
    await prisma.group.update({ where: { id: team.id }, data: { hidden: true } })
    expect(await listTemplates(stranger)).toEqual([])
    expect(await createProject(stranger, { ...NEW, template: 'template-flyering' })).toBeNull()
    expect(await listTemplates(teamLead)).toMatchObject([
      { slug: 'template-flyering', hidden: true, manages: true },
    ])
  })

  it('has nobody in a template, its creator included: no list, no member, no task to take (since 2026-11-28)', async () => {
    // A project its creator is in, with a task of theirs, made a template (rule 47).
    await prisma.group.update({ where: { id: talk.id }, data: { template: true } })
    for (const person of [creator, admin]) {
      const { yours, yoursPast, recommended, national, past } = await listProjects(person)
      const all = [...yours, ...yoursPast, ...recommended, ...national, ...(past ?? [])]
      expect(slugs(all)).not.toContain('a-talk')
    }
    // Its page is read: whoever manages it has it all but what is kept for members, which a
    // template keeps nothing of (rule 31; since 2026-11-29), and no part in it. Its Manage makes
    // none of a project that somebody is in (managing.test.ts); a membership that stands in
    // the data all the same counts for nothing here.
    const page = await getProject(creator, 'a-talk')
    expect(page).toMatchObject({
      membership: null,
      members: null,
      leave: null,
      way: null,
      discord: null,
      task: null,
      canManage: true,
      instructions: null,
    })
    expect(await getProject(admin, 'a-talk')).toMatchObject({ instructions: null })
    expect(page?.tasks.map(({ mine }) => mine)).toEqual([false, false, false])
    // Nobody applies to a template: one that was joined by application expects and asks nothing
    // on its page, and keeps both stored, for when it is no template (since 2026-11-29).
    await prisma.group.update({
      where: { id: talk.id },
      data: { byApplication: true, expectations: 'Two evenings', questions: 'Why?' },
    })
    expect(await getProject(stranger, 'a-talk')).toMatchObject({
      expectations: '',
      questions: '',
      way: null,
    })
    await prisma.group.update({ where: { id: talk.id }, data: { template: false } })
    expect(await getProject(stranger, 'a-talk')).toMatchObject({
      expectations: 'Two evenings',
      questions: 'Why?',
      way: 'apply',
    })
    await prisma.group.update({ where: { id: talk.id }, data: { template: true } })
    // Nor does anybody take, give back or mark one of its tasks.
    expect(await takeTask(creator, open.id)).toBeNull()
    expect(await giveTaskBack(creator, mine.id)).toBeNull()
    expect(await setTaskDone(creator, mine.id, true, 'Here')).toBeNull()
    expect(await task(open.id)).toMatchObject({ people: [] })
    expect(await task(mine.id)).toMatchObject({ people: [creator.id], done: false })
    // A team's template stands on the team's page no more either.
    await prisma.group.update({ where: { id: newsletter.id }, data: { template: true } })
    expect(await listTeamProjects(teamLead, 'comms')).toEqual([])
    // Of a project made a template, nobody marks a task for everyone.
    const forEveryone = await prisma.task.create({
      data: { groupId: quest.id, position: 1, title: 'Call', everyone: true },
    })
    await joinOpen(creator, 'meet')
    await prisma.group.update({ where: { id: quest.id }, data: { template: true } })
    expect(await setOwnDone(creator, forEveryone.id, true)).toBeNull()
    expect(await getProject(admin, 'meet')).toMatchObject({ membership: null })
  })
})

describe('rule 31: whoever opens a project reads all of it but what is its members’', () => {
  it('shows a project’s tasks with their how-tos and whose each is, its members and its resources', async () => {
    await prisma.task.update({
      where: { id: open.id },
      data: { body: 'One page, to leave behind.' },
    })
    const page = await getProject(stranger, 'a-talk')
    expect(page).toMatchObject({
      resources: 'For everyone who opens it',
      instructions: null,
      discord: null,
      members: [{ id: creator.id, name: 'Creator' }],
      way: 'join',
      invites: false,
    })
    expect(page?.tasks).toMatchObject([
      {
        id: mine.id,
        title: 'Draft',
        body: '',
        everyone: false,
        done: false,
        result: null,
        due: null,
        steps: [],
        people: [{ id: creator.id, name: 'Creator', you: false }],
        several: false,
        mine: false,
        claims: false,
      },
      {
        id: open.id,
        title: 'Handout',
        body: 'One page, to leave behind.',
        everyone: false,
        done: false,
        result: null,
        due: null,
        steps: [],
        people: [],
        several: false,
        mine: false,
        claims: false,
      },
      {
        id: done.id,
        title: 'Ask',
        body: '',
        everyone: false,
        done: true,
        result: null,
        due: null,
        steps: [],
        people: [{ id: creator.id, name: 'Creator', you: false }],
        several: false,
        mine: false,
        claims: false,
      },
    ])
    expect(await getProject(creator, 'a-talk')).toMatchObject({
      instructions: 'For members',
      task: 'Draft',
      mine: true,
      invites: true,
      way: null,
    })
  })

  it('shows a task’s steps, ticked or not, and the day it is due (since 2026-11-28)', async () => {
    // The vault's project ",get protest project template live on the hub", Spec 17 and 18.
    await prisma.task.update({
      where: { id: open.id },
      data: {
        due: new Date('2026-12-03'),
        steps: {
          create: [
            { position: 2, title: 'Print them' },
            { position: 1, title: 'Write it', done: true },
          ],
        },
      },
    })
    expect((await getProject(stranger, 'a-talk'))?.tasks[1]).toMatchObject({
      title: 'Handout',
      due: '2026-12-03',
      steps: [
        { title: 'Write it', done: true },
        { title: 'Print them', done: false },
      ],
    })
  })

  it('shows where each task’s result is to its members and to whoever manages it alone', async () => {
    const results = async (person: Person, slug = 'a-talk') =>
      (await getProject(person, slug))?.tasks.map(({ result }) => result)
    const all = ['', '', 'In [the notes](https://example.org/notes)']
    // Its creator, a member who manages it; a member; an admin, who manages it from outside.
    expect(await results(creator)).toEqual(all)
    await joinOpen(stranger, 'a-talk')
    expect(await results(stranger)).toEqual(all)
    expect(await results(admin)).toEqual(all)
    // Whoever only opens it, or has left it, reads none.
    expect(await results(inTeam)).toEqual([null, null, null])
    await leave(stranger, 'a-talk', 'member')
    expect(await results(stranger)).toEqual([null, null, null])
    // A team's project: its team's lead manages it, and a member of the team who is not in it
    // reads none.
    await prisma.task.create({
      data: { groupId: newsletter.id, position: 1, title: 'Send', done: true, result: 'Sent' },
    })
    expect(await results(teamLead, 'newsletter')).toEqual(['Sent'])
    expect(await results(inTeam, 'newsletter')).toEqual([null])
  })

  it('shows a task for everyone with its how-to, which nobody claims, and the members, also without messaging', async () => {
    await prisma.task.create({
      data: {
        groupId: quest.id,
        position: 1,
        title: 'Read',
        everyone: true,
        body: 'How to: [a doc](https://example.org)',
      },
    })
    expect(await getProject(stranger, 'meet')).toMatchObject({
      members: [],
      tasks: [
        {
          title: 'Read',
          everyone: true,
          body: 'How to: [a doc](https://example.org)',
          done: false,
          people: [],
        },
      ],
    })
    // Nobody claims it, gives it back or marks it done for all (rule 36): each member marks it
    // done for themselves (rule 8; the vault's item "consider revamping projects so it's not
    // project level quest vs collab but task level", Spec 3).
    await joinOpen(stranger, 'meet')
    const [read] = (await getProject(stranger, 'meet'))!.tasks
    expect(read).toMatchObject({ claims: false, mine: false })
    expect(await takeTask(stranger, read.id)).toBeNull()
    expect(await setTaskDone(stranger, read.id, true, 'Here')).toBeNull()
    expect(await task(read.id)).toMatchObject({ people: [], done: false })
    // Without messaging the same (since 2026-12-10; before, a quest listed nobody then: the
    // vault's project ",implement messaging in the hub", Spec 2.3 and 34; data/messages.test.ts,
    // rule 62, says who stands there).
    vi.stubEnv('MESSAGING', 'off')
    expect((await getProject(creator, 'meet'))?.members).toMatchObject([{ id: stranger.id }])
    vi.unstubAllEnvs()
  })

  it('gives a member the Discord channel: its own where it is listed, else its team’s', async () => {
    expect((await getProject(stranger, 'meet'))?.discord).toBeNull()
    await joinOpen(stranger, 'meet')
    expect((await getProject(stranger, 'meet'))?.discord).toEqual({
      name: 'Meet your representative',
      channelId: '222',
    })
    await joinOpen(inTeam, 'newsletter')
    expect((await getProject(inTeam, 'newsletter'))?.discord).toEqual({
      name: 'Comms',
      channelId: '111',
    })
    // An unlisted project of no team has none, nor one listed since 2026-12-01, which has no
    // Discord role from before.
    expect((await getProject(creator, 'a-talk'))?.discord).toBeNull()
    const listed = await createGroup({ kind: 'project', byApplication: false, slug: 'tabling' })
    expect(await joinOpen(stranger, listed.slug)).not.toBeNull()
    expect((await getProject(stranger, listed.slug))?.discord).toBeNull()
    // Nor has a local group's project where the group has none (Spec 17.3).
    const local = await createGroup({
      kind: 'local_community',
      byApplication: false,
      slug: 'asheville',
      zip: '28801',
    })
    await createMembership(inTeam.id, local.id, 'member')
    await createGroup({
      kind: 'project',
      byApplication: false,
      listed: false,
      slug: 'flyers',
      teamId: local.id,
    })
    expect(await joinOpen(inTeam, 'flyers')).not.toBeNull()
    expect((await getProject(inTeam, 'flyers'))?.discord).toBeNull()
  })
})

describe('rule 32: a team’s project is joined from within the team', () => {
  it('lets a member of the team join it with one click, and nobody else', async () => {
    // Nobody applies to a team's project: its team is the way in (rule 63; since 2026-11-30).
    expect((await getProject(stranger, 'newsletter'))?.way).toBe('team')
    expect(await joinOpen(stranger, 'newsletter')).toBeNull()
    expect(await applyTo(stranger, newsletter.id, 'Please')).toBeNull()
    expect((await getProject(inTeam, 'newsletter'))?.way).toBe('join')
    expect(await applyTo(inTeam, newsletter.id, 'Please')).toBeNull()
    expect(await joinOpen(inTeam, 'newsletter')).toMatchObject({ slug: 'newsletter' })
    expect(await prisma.membership.count({ where: { groupId: newsletter.id } })).toBe(1)
  })
})

describe('rule 33: anyone in the hub creates a project', () => {
  it('makes them its creator and a member, of a project that is not listed', async () => {
    const made = await createProject(stranger, NEW)
    expect(made).toEqual({
      id: expect.any(String),
      kind: 'project',
      slug: 'flyers-at-the-fair',
      template: false,
    })
    expect(await getProject(stranger, 'flyers-at-the-fair')).toMatchObject({
      name: 'Flyers at the fair',
      description: 'One page.',
      // Unlisted, it is joined with one click, a collab too, and asks nothing (rule 63; since
      // 2026-11-30).
      byApplication: false,
      questions: '',
      listed: false,
      listing: false,
      membership: 'member',
      creator: { id: stranger.id },
      canManage: true,
      invites: true,
      canEnd: true,
    })
    // The same form sent twice makes one project.
    expect(await createProject(stranger, NEW)).toEqual(made)
    expect(await prisma.group.count({ where: { creatorId: stranger.id } })).toBe(1)
  })

  it('takes from a template its time, resources and tasks, with their how-tos', async () => {
    const template = await createGroup({
      kind: 'project',
      byApplication: false,
      listed: false,
      template: true,
      slug: 'template-quest',
      commitment: 'A morning',
      resources: 'The guide',
    })
    await prisma.task.create({
      data: {
        groupId: template.id,
        position: 1,
        title: 'Ask',
        body: 'How',
        everyone: true,
        steps: { create: { position: 1, title: 'Look' } },
      },
    })
    // A copy is no template: admins alone make one (rule 47).
    const made = await createProject(stranger, { ...NEW, template: 'template-quest' })
    expect(made).toMatchObject({ kind: 'project', template: false })
    expect(await getProject(stranger, made!.slug)).toMatchObject({
      kind: 'project',
      commitment: 'A morning',
      resources: 'The guide',
      tasks: [
        {
          title: 'Ask',
          body: 'How',
          everyone: true,
          done: false,
          steps: [{ title: 'Look', done: false }],
        },
      ],
    })
    expect(await createProject(creator, { ...NEW, template: 'a-talk' })).toBeNull()
    // Tasks for people come with their how-tos, and are nobody's, not done and without a result;
    // with their steps, none ticked, and without a due date (since 2026-11-28); with whether
    // several people can claim each (since 2026-12-04).
    await prisma.group.update({ where: { id: talk.id }, data: { template: true } })
    await prisma.task.update({
      where: { id: mine.id },
      data: {
        body: 'Twenty minutes.',
        several: true,
        due: new Date('2026-12-03'),
        steps: {
          create: [
            { position: 1, title: 'Outline', done: true },
            { position: 2, title: 'Slides' },
          ],
        },
      },
    })
    const copy = await createProject(stranger, { ...NEW, name: 'Our talk', template: 'a-talk' })
    expect((await getProject(stranger, copy!.slug))?.tasks).toMatchObject([
      {
        title: 'Draft',
        body: 'Twenty minutes.',
        people: [],
        done: false,
        result: '',
        due: null,
        steps: [
          { title: 'Outline', done: false },
          { title: 'Slides', done: false },
        ],
      },
      { title: 'Handout', body: '', people: [], done: false, result: '', steps: [] },
      { title: 'Ask', body: '', people: [], done: false, result: '', steps: [] },
    ])
    const several = await prisma.task.findMany({
      where: { group: { slug: copy!.slug } },
      orderBy: { position: 'asc' },
      select: { several: true },
    })
    expect(several.map((one) => one.several)).toEqual([true, false, false])
    // The template keeps its own.
    expect(await ticks(mine.id)).toEqual([true, false])
  })

  it('creates a team’s project for a member of the team alone, and never asks to list it', async () => {
    expect(await createProject(stranger, { ...NEW, team: 'comms' })).toBeNull()
    const made = await createProject(inTeam, { ...NEW, team: 'comms', list: true })
    expect(await getProject(inTeam, made!.slug)).toMatchObject({
      team: { slug: 'comms' },
      listing: false,
      invites: false,
      template: false,
    })
    expect(await prisma.request.count()).toBe(0)
  })

  it('offers whoever creates one the teams they are in, which they see (since 2026-11-28)', async () => {
    // The vault's project ",get protest project template live on the hub", Spec 14.7: not a
    // team they wait on, and not one hidden from them (14).
    const local = await createGroup({ kind: 'local_group', name: 'Asheville', slug: 'asheville' })
    await createMembership(inTeam.id, local.id, 'member')
    await createMembership(stranger.id, local.id, 'pending')
    expect(await listOwnTeams(inTeam)).toEqual([
      { slug: 'asheville', name: 'Asheville' },
      { slug: 'comms', name: 'Comms' },
    ])
    expect(await listOwnTeams(stranger)).toEqual([])
    expect(await listOwnTeams(admin)).toEqual([])
    await prisma.group.update({ where: { id: local.id }, data: { hidden: true } })
    expect(await listOwnTeams(inTeam)).toEqual([{ slug: 'comms', name: 'Comms' }])
    expect(await createProject(inTeam, { ...NEW, team: 'asheville' })).toBeNull()
  })

  it('gives no project an address the hub keeps for its own pages', async () => {
    expect(await createProject(stranger, { ...NEW, name: 'New' })).toMatchObject({ slug: 'new-2' })
    expect(await createProject(creator, { ...NEW, name: 'Browse!' })).toMatchObject({
      slug: 'browse-2',
    })
  })
})

describe('rule 34: the creator of a project outside a team asks to list it', () => {
  it('makes a request that waits, when creating it or later, and again after a refusal', async () => {
    const made = await createProject(stranger, { ...NEW, list: true })
    expect(await getProject(stranger, made!.slug)).toMatchObject({ listing: true })
    expect(await requestListing(stranger, made!.slug)).toBe(false)

    expect(await requestListing(creator, 'a-talk')).toBe(true)
    expect(await prisma.request.findFirstOrThrow({ where: { groupId: talk.id } })).toMatchObject({
      kind: 'listing',
      status: 'pending',
      senderId: creator.id,
    })
    await prisma.request.updateMany({ where: { groupId: talk.id }, data: { status: 'rejected' } })
    expect((await getProject(creator, 'a-talk'))?.listing).toBe(false)
    expect(await requestListing(creator, 'a-talk')).toBe(true)
    expect(await prisma.request.count({ where: { status: 'pending' } })).toBe(2)
  })

  it('takes none from anybody else, nor for a team’s project or one that is listed', async () => {
    await createMembership(stranger.id, talk.id, 'member')
    for (const person of [stranger, admin]) {
      expect(await requestListing(person, 'a-talk')).toBe(false)
    }
    await prisma.group.update({ where: { id: newsletter.id }, data: { creatorId: inTeam.id } })
    expect(await requestListing(inTeam, 'newsletter')).toBe(false)
    await prisma.group.update({ where: { id: quest.id }, data: { creatorId: creator.id } })
    expect(await requestListing(creator, 'meet')).toBe(false)
    // Nor for a template, nor for one that has ended (35).
    await prisma.group.update({ where: { id: talk.id }, data: { template: true } })
    expect(await requestListing(creator, 'a-talk')).toBe(false)
    await prisma.group.update({ where: { id: talk.id }, data: { template: false, ended: 'done' } })
    expect(await requestListing(creator, 'a-talk')).toBe(false)
    expect(await prisma.request.count()).toBe(0)
  })
})

describe('rule 35: whoever manages a project ends it', () => {
  it('makes it a past project that takes nobody and keeps all it has', async () => {
    await requestListing(creator, 'a-talk')
    expect(await endProject(stranger, 'a-talk', 'done')).toBeNull()
    expect(await endProject(creator, 'a-talk', 'cancelled')).toEqual({
      kind: 'project',
      slug: 'a-talk',
      template: false,
    })
    expect(await getProject(stranger, 'a-talk')).toMatchObject({
      ended: 'cancelled',
      way: null,
      listing: false,
      members: [{ id: creator.id }],
    })
    expect(await getProject(creator, 'a-talk')).toMatchObject({ canEnd: false, invites: false })
    expect(await joinOpen(stranger, 'a-talk')).toBeNull()
    // No task changes in it (rule 36).
    expect(await takeTask(creator, open.id)).toBeNull()
    expect(await setTaskDone(creator, mine.id, true, 'Here')).toBeNull()
    expect(await giveTaskBack(creator, mine.id)).toBeNull()
    expect(await task(open.id)).toMatchObject({ people: [], done: false })
    expect(await task(mine.id)).toMatchObject({ people: [creator.id], done: false })
    expect(await endProject(creator, 'a-talk', 'done')).toBeNull()
    expect(await prisma.task.count({ where: { groupId: talk.id } })).toBe(3)
    expect(await prisma.request.count()).toBe(0)
    // Nor is a task for everyone marked done in it (rule 8; since 2026-12-10).
    const forEveryone = await prisma.task.create({
      data: { groupId: talk.id, position: 4, title: 'Say hi', everyone: true },
    })
    expect(await setOwnDone(creator, forEveryone.id, true)).toBeNull()
    expect(await prisma.taskProgress.count()).toBe(0)
  })

  it('ends no project nobody joins, no template and no team', async () => {
    await createGroup({ kind: 'project', enrolls: 'everyone', slug: 'get-started' })
    await createGroup({ kind: 'project', template: true, slug: 'template' })
    for (const slug of ['get-started', 'template', 'comms']) {
      expect(await endProject(admin, slug, 'done')).toBeNull()
    }
    expect(await endProject(teamLead, 'newsletter', 'done')).not.toBeNull()
  })
})

describe('rule 36: a member claims a task, and whoever has one marks it done', () => {
  it('gives an unclaimed task to the member who claims it, once', async () => {
    expect(await takeTask(stranger, open.id)).toBeNull()
    await joinOpen(stranger, 'a-talk')
    // Where its page is: the project, and the task's number there.
    expect(await takeTask(stranger, open.id)).toEqual({
      kind: 'project',
      slug: 'a-talk',
      template: false,
      number: 2,
    })
    expect((await task(open.id)).people).toEqual([stranger.id])
    // Nobody takes what another has, or what is done.
    expect(await takeTask(creator, open.id)).toBeNull()
    expect(await takeTask(stranger, mine.id)).toBeNull()
    expect((await task(open.id)).people).toEqual([stranger.id])
  })

  it('lets whoever has a task mark it done and not done again, and nobody else', async () => {
    await joinOpen(stranger, 'a-talk')
    for (const person of [stranger, admin]) {
      expect(await setTaskDone(person, mine.id, true, 'Here')).toBeNull()
    }
    expect(await setTaskDone(creator, mine.id, true, 'In the plan')).toEqual({
      kind: 'project',
      slug: 'a-talk',
      template: false,
      number: 1,
    })
    expect(await task(mine.id)).toMatchObject({ done: true, result: 'In the plan' })
    expect(await setTaskDone(creator, mine.id, false)).not.toBeNull()
    expect((await task(mine.id)).done).toBe(false)
    expect(await setTaskDone(creator, open.id, true, 'Here')).toBeNull()
  })

  it('lets whoever has a task give it back while it is not done: it is unclaimed again (since 2026-11-28)', async () => {
    await joinOpen(stranger, 'a-talk')
    // Nobody gives back what is not theirs.
    for (const person of [stranger, admin]) {
      expect(await giveTaskBack(person, mine.id)).toBeNull()
    }
    expect(await giveTaskBack(creator, mine.id)).toEqual({
      kind: 'project',
      slug: 'a-talk',
      template: false,
      number: 1,
    })
    expect(await task(mine.id)).toMatchObject({ people: [], done: false })
    // Unclaimed again, for a member to claim.
    expect(await takeTask(stranger, mine.id)).not.toBeNull()
    // What is done is not given back: whoever manages the project reopens it.
    expect(await giveTaskBack(creator, done.id)).toBeNull()
    expect((await task(done.id)).people).toEqual([creator.id])
    // What was written of its result stays, as after Undo.
    await setTaskDone(stranger, mine.id, true, 'In the plan')
    await setTaskDone(stranger, mine.id, false)
    expect(await giveTaskBack(stranger, mine.id)).not.toBeNull()
    expect(await task(mine.id)).toMatchObject({ people: [], result: 'In the plan' })
  })

  it('lets any number of members claim a task that several people can claim, equals, in the order they got it (since 2026-12-04)', async () => {
    await joinOpen(stranger, 'a-talk')
    await joinOpen(inTeam, 'a-talk')
    expect(await takeTask(stranger, open.id)).toMatchObject({ number: 2 })
    // A task for one person: nobody else claims it once it has one.
    const handout = async (person: Person) => (await getProject(person, 'a-talk'))?.tasks[1]
    expect(await handout(inTeam)).toMatchObject({ mine: false, claims: false })
    expect(await takeTask(inTeam, open.id)).toBeNull()
    await prisma.task.update({ where: { id: open.id }, data: { several: true } })
    // Once each.
    expect(await takeTask(stranger, open.id)).toBeNull()
    // Who has it, and who may still claim it, as its project's page says.
    expect(await handout(stranger)).toMatchObject({
      people: [{ id: stranger.id, you: true }],
      several: true,
      mine: true,
      claims: false,
    })
    expect(await handout(inTeam)).toMatchObject({ mine: false, claims: true })
    expect(await takeTask(creator, open.id)).not.toBeNull()
    expect(await takeTask(inTeam, open.id)).not.toBeNull()
    expect(await peopleOf(open.id)).toEqual([stranger.id, creator.id, inTeam.id])
    // Each gives back their own place alone, and claims it again, last.
    expect(await giveTaskBack(stranger, open.id)).not.toBeNull()
    expect(await peopleOf(open.id)).toEqual([creator.id, inTeam.id])
    expect(await handout(stranger)).toMatchObject({ mine: false, claims: true })
    // Any of them marks it done, for all of them, and not done again.
    expect(await setTaskDone(inTeam, open.id, true, 'Handed out')).not.toBeNull()
    expect(await task(open.id)).toMatchObject({ done: true, people: [creator.id, inTeam.id] })
    expect(await setTaskDone(creator, open.id, false)).not.toBeNull()
    expect((await task(open.id)).done).toBe(false)
  })

  it('gives a task for one person to one of two who claim it at once', async () => {
    await joinOpen(stranger, 'a-talk')
    await joinOpen(inTeam, 'a-talk')
    const taken = await Promise.all([takeTask(stranger, open.id), takeTask(inTeam, open.id)])
    expect(taken.filter(Boolean)).toHaveLength(1)
    expect(await peopleOf(open.id)).toHaveLength(1)
  })

  it('marks a task done only with where its result is, and keeps that when it is not done again', async () => {
    expect(await setTaskDone(creator, mine.id, true)).toBeNull()
    expect(await setTaskDone(creator, mine.id, true, '')).toBeNull()
    expect(await task(mine.id)).toMatchObject({ done: false, result: '' })
    await setTaskDone(creator, mine.id, true, 'https://example.org/draft')
    // Not done again: what was written stays, for the field when it is marked done again.
    await setTaskDone(creator, mine.id, false, 'Not read')
    expect(await task(mine.id)).toMatchObject({ done: false, result: 'https://example.org/draft' })
    await setTaskDone(creator, mine.id, true, 'In the plan, under Basics')
    expect(await task(mine.id)).toMatchObject({ done: true, result: 'In the plan, under Basics' })
  })
})

describe('rule 36: whoever has a task ticks its steps, and whoever manages the project', () => {
  // Since 2026-11-28: the vault's project ",get protest project template live on the hub",
  // Spec 17.
  let first: { id: string }, second: { id: string }
  beforeEach(async () => {
    first = await prisma.taskStep.create({ data: { taskId: open.id, position: 1, title: 'One' } })
    second = await prisma.taskStep.create({ data: { taskId: open.id, position: 2, title: 'Two' } })
    await joinOpen(stranger, 'a-talk')
    await joinOpen(inTeam, 'a-talk')
  })

  it('lets whoever has it tick and untick them, which marks nothing done', async () => {
    // Open, it is nobody's: a member ticks none of it.
    expect(await tickTaskStep(stranger, first.id, true)).toBeNull()
    await takeTask(stranger, open.id)
    // Where its page is: the project, and the task's number there.
    const place = { kind: 'project', slug: 'a-talk', template: false, number: 2 }
    expect(await tickTaskStep(stranger, first.id, true)).toEqual(place)
    expect(await tickTaskStep(stranger, second.id, true)).toEqual(place)
    expect(await ticks(open.id)).toEqual([true, true])
    expect((await task(open.id)).done).toBe(false)
    expect(await tickTaskStep(stranger, first.id, false)).toEqual(place)
    expect(await ticks(open.id)).toEqual([false, true])
    // Another member does not.
    expect(await tickTaskStep(inTeam, first.id, true)).toBeNull()
    expect(await ticks(open.id)).toEqual([false, true])
  })

  it('lets whoever manages the project tick them, its creator and an admin', async () => {
    await takeTask(stranger, open.id)
    expect(await tickTaskStep(creator, first.id, true)).not.toBeNull()
    expect(await tickTaskStep(admin, second.id, true)).not.toBeNull()
    expect(await ticks(open.id)).toEqual([true, true])
    // Also of a task that is open.
    await prisma.taskPerson.deleteMany({ where: { taskId: open.id } })
    expect(await tickTaskStep(creator, first.id, false)).not.toBeNull()
    expect(await ticks(open.id)).toEqual([false, true])
  })

  it('lets nobody tick them who has left, in a project that has ended, or in a template', async () => {
    await takeTask(stranger, open.id)
    await setTaskDone(stranger, open.id, true, 'Handed out')
    await leave(stranger, 'a-talk', 'member')
    // The task stays theirs, done, and they change it no more (38).
    expect((await task(open.id)).people).toEqual([stranger.id])
    expect(await tickTaskStep(stranger, first.id, true)).toBeNull()
    await endProject(creator, 'a-talk', 'done')
    expect(await tickTaskStep(creator, first.id, true)).toBeNull()
    await prisma.group.update({ where: { id: talk.id }, data: { ended: null, template: true } })
    for (const person of [creator, admin]) {
      expect(await tickTaskStep(person, first.id, true)).toBeNull()
    }
    expect(await ticks(open.id)).toEqual([false, false])
  })
})

// Since 2026-12-10 (round 2 of the vault's item "consider revamping projects so it's not
// project level quest vs collab but task level", Spec 7 to 9): a task for everyone as a task for
// people is, but that each member does it for themselves.
describe('rule 8: each member does a task for everyone, its steps too, for themselves', () => {
  it('has its due date, and each member’s own done mark and ticks', async () => {
    const forEveryone = await prisma.task.create({
      data: {
        groupId: quest.id,
        position: 1,
        title: 'Report back',
        everyone: true,
        due: dayFrom(3),
        steps: {
          create: [
            { position: 1, title: 'Write' },
            { position: 2, title: 'Send' },
          ],
        },
      },
      select: { id: true, steps: { orderBy: { position: 'asc' }, select: { id: true } } },
    })
    const [write] = forEveryone.steps
    expect(await setOwnDone(stranger, forEveryone.id, true)).toBeNull()
    expect(await tickTaskStep(stranger, write.id, true)).toBeNull()
    await joinOpen(stranger, 'meet')
    await joinOpen(creator, 'meet')
    expect(await tickTaskStep(stranger, write.id, true)).toMatchObject({ number: 1 })
    expect(await setOwnDone(stranger, forEveryone.id, true)).toMatchObject({ number: 1 })
    const due = dayOfDate(dayFrom(3))
    expect((await getProject(stranger, 'meet'))?.tasks).toMatchObject([
      {
        due,
        done: true,
        toDo: false,
        steps: [{ done: true }, { done: false }],
      },
    ])
    // Theirs alone: another member's is still to do.
    expect((await getProject(creator, 'meet'))?.tasks).toMatchObject([
      { due, done: false, toDo: true, steps: [{ done: false }, { done: false }] },
    ])
    const card = (await listProjects(creator)).yours.find(({ slug }) => slug === 'meet')
    expect(card).toMatchObject({ task: 'Report back' })
    expect((await task(forEveryone.id)).done).toBe(false)
    expect(await ticks(forEveryone.id)).toEqual([false, false])
    await setOwnDone(stranger, forEveryone.id, false)
    expect((await getProject(stranger, 'meet'))?.tasks[0]).toMatchObject({ done: false })
    // A task for people is no task for everyone: nobody marks it so.
    const forPeople = await prisma.task.create({
      data: { groupId: quest.id, position: 3, title: 'Book a room' },
    })
    expect(await setOwnDone(stranger, forPeople.id, true)).toBeNull()
  })
})

// Simon, 2026-12-10 (the vault's item "consider revamping projects so it's not project level
// quest vs collab but task level"): on its day a task is due today, by the hub's day, which the
// data layer tells the pages (`CLAUDE.md`, Layout, 5; lib/format.ts, `dueLabel`).
describe('a task due on the hub’s day', () => {
  it('is due today, for a task for people and for everyone alike', async () => {
    await prisma.task.createMany({
      data: [
        { groupId: quest.id, position: 1, title: 'Today', due: dayFrom(0) },
        { groupId: quest.id, position: 2, title: 'Tomorrow', due: dayFrom(1) },
        {
          groupId: quest.id,
          position: 3,
          title: 'Everyone, today',
          everyone: true,
          due: dayFrom(0),
        },
        { groupId: quest.id, position: 4, title: 'No day' },
      ],
    })
    await joinOpen(stranger, 'meet')
    expect((await getProject(stranger, 'meet'))?.tasks).toMatchObject([
      { title: 'Today', due: hubToday(), dueToday: true },
      { title: 'Tomorrow', dueToday: false },
      { title: 'Everyone, today', dueToday: true },
      { title: 'No day', due: null, dueToday: false },
    ])
  })
})

describe('rule 38: with a membership end the places of whoever left on tasks not done', () => {
  it('frees the places of whoever leaves a project, and keeps what they did', async () => {
    await joinOpen(stranger, 'a-talk')
    await takeTask(stranger, open.id)
    const finished = await prisma.task.create({
      data: {
        groupId: talk.id,
        position: 4,
        title: 'Print',
        people: given(stranger.id),
        done: true,
      },
    })
    expect(await leave(stranger, 'a-talk', 'member')).not.toBeNull()
    expect((await task(open.id)).people).toEqual([])
    expect((await task(finished.id)).people).toEqual([stranger.id])
    expect((await task(mine.id)).people).toEqual([creator.id])
    // What they did stays as it is: from outside the project they mark it neither not done,
    // which would leave a task not done with somebody who is not in it, nor done (rule 36).
    expect(await setTaskDone(stranger, finished.id, false)).toBeNull()
    expect(await task(finished.id)).toMatchObject({ people: [stranger.id], done: true })
    await prisma.task.update({ where: { id: finished.id }, data: { done: false } })
    expect(await setTaskDone(stranger, finished.id, true, 'Here')).toBeNull()
    expect((await task(finished.id)).done).toBe(false)
    // Back in the project, it is theirs to change again.
    await joinOpen(stranger, 'a-talk')
    expect(await setTaskDone(stranger, finished.id, true, 'Here')).not.toBeNull()
    expect((await task(finished.id)).done).toBe(true)
  })

  it('frees only the place of whoever leaves, of a task that several have (since 2026-12-04)', async () => {
    await prisma.task.update({ where: { id: open.id }, data: { several: true } })
    await joinOpen(stranger, 'a-talk')
    await takeTask(stranger, open.id)
    await takeTask(creator, open.id)
    expect(await leave(stranger, 'a-talk', 'member')).not.toBeNull()
    expect(await peopleOf(open.id)).toEqual([creator.id])
  })

  it('frees the places of whoever is removed', async () => {
    await joinOpen(stranger, 'a-talk')
    await takeTask(stranger, open.id)
    const finished = await prisma.task.create({
      data: {
        groupId: talk.id,
        position: 4,
        title: 'Print',
        people: given(stranger.id),
        done: true,
      },
    })
    expect(await removeMember(creator, talk.id, stranger.id)).toBe(true)
    expect((await task(open.id)).people).toEqual([])
    expect(await setTaskDone(stranger, finished.id, false)).toBeNull()
    expect(await task(finished.id)).toMatchObject({ people: [stranger.id], done: true })
  })

  it('ends with a team’s membership what the person is in of the team’s projects', async () => {
    await joinOpen(inTeam, 'newsletter')
    const theirs = await prisma.task.create({
      data: { groupId: newsletter.id, position: 1, title: 'Proofread', people: given(inTeam.id) },
    })
    await joinOpen(inTeam, 'a-talk')
    expect(await leave(inTeam, 'comms', 'member')).not.toBeNull()
    expect((await task(theirs.id)).people).toEqual([])
    expect(await prisma.membership.findMany({ where: { userId: inTeam.id } })).toMatchObject([
      { groupId: talk.id },
    ])
  })
})

describe('rule 65: a project created as a team’s is emailed once to the team’s other members (since 2026-12-01)', () => {
  const asComms = { ...NEW, team: 'comms' }
  const to = (claimed: Awaited<ReturnType<typeof claimTeamEmails>>) =>
    claimed!.to.map(({ email }) => email).sort()

  it('goes to whoever else is a member of the team and in the hub, but those who turned it off', async () => {
    const trial = await createPerson({ standing: 'trial' })
    await createMembership(trial.id, team.id, 'member')
    const off = await createPerson({ projectEmails: false })
    await createMembership(off.id, team.id, 'member')
    const applicant = await createPerson()
    await createMembership(applicant.id, team.id, 'pending')
    const outside = await createPerson({ standing: 'signed_up', emailVerified: true })
    await createMembership(outside.id, team.id, 'member')
    const made = (await createProject(inTeam, asComms))!
    // Whoever did not create it claims nothing, its team's lead and an admin neither.
    expect(await claimTeamEmails(teamLead, made.id)).toBeNull()
    expect(await claimTeamEmails(admin, made.id)).toBeNull()
    const claimed = await claimTeamEmails(inTeam, made.id)
    expect(claimed).toMatchObject({
      project: { id: made.id, name: 'Flyers at the fair', kind: 'project', slug: made.slug },
      team: 'Comms',
    })
    // Its lead and the trial member: not its creator, nor whoever turned it off, waits, is
    // outside the hub or in no team of its (the stranger, the admin).
    expect(to(claimed)).toEqual([teamLead.email, trial.email].sort())
    // Once, ever: the same form sent twice is the same project, which emails nobody again.
    expect(await createProject(inTeam, asComms)).toEqual(made)
    expect(await claimTeamEmails(inTeam, made.id)).toBeNull()
  })

  it('goes for no project of nobody’s team, none that is hidden, a template or ended, and none of a hidden team', async () => {
    const own = (await createProject(inTeam, NEW))!
    expect(await claimTeamEmails(inTeam, own.id)).toBeNull()
    for (const data of [{ hidden: true }, { template: true }, { ended: 'done' as const }]) {
      const made = (await createProject(inTeam, { ...asComms, name: JSON.stringify(data) }))!
      await prisma.group.update({ where: { id: made.id }, data })
      expect(await claimTeamEmails(inTeam, made.id)).toBeNull()
    }
    // A hidden team's lead creates its project, which its members do not see: nobody is emailed.
    await prisma.group.update({ where: { id: team.id }, data: { hidden: true } })
    const unseen = (await createProject(teamLead, asComms))!
    expect(await claimTeamEmails(teamLead, unseen.id)).toBeNull()
    expect(await prisma.group.count({ where: { teamEmailed: true } })).toBe(0)
  })

  it('is each one’s to turn off and on, in the hub alone', async () => {
    expect(projectEmailsOf(inTeam)).toBe(true)
    expect(await setProjectEmails(inTeam, false)).toBe(true)
    const off = await prisma.user.findUniqueOrThrow({ where: { id: inTeam.id } })
    expect(projectEmailsOf(off)).toBe(false)
    expect(await setProjectEmails(off, true)).toBe(true)
    const outside = await createPerson({ standing: 'signed_up', projectEmails: true })
    expect(projectEmailsOf(outside)).toBeNull()
    expect(await setProjectEmails(outside, false)).toBe(false)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: outside.id } })).projectEmails).toBe(
      true,
    )
  })

  it('stands on the profile of whoever is a member of a team that is shown, to turn off and on again', async () => {
    expect(await ownProjectEmails(inTeam)).toBe(true)
    expect(await setProjectEmails(inTeam, false)).toBe(true)
    const off = await prisma.user.findUniqueOrThrow({ where: { id: inTeam.id } })
    expect(await ownProjectEmails(off)).toBe(false)
    expect(await setProjectEmails(off, true)).toBe(true)
    const on = await prisma.user.findUniqueOrThrow({ where: { id: inTeam.id } })
    expect(await ownProjectEmails(on)).toBe(true)
    // Nobody else: in no team, an applicant who waits, in a project alone, outside the hub.
    const alone = await createPerson()
    expect(await ownProjectEmails(alone)).toBeNull()
    await createMembership(alone.id, team.id, 'pending')
    await createMembership(alone.id, talk.id, 'member')
    expect(await ownProjectEmails(alone)).toBeNull()
    const outside = await createPerson({ standing: 'signed_up' })
    await createMembership(outside.id, team.id, 'member')
    expect(await ownProjectEmails(outside)).toBeNull()
    // Nor of a hidden team alone, whose new projects are emailed to nobody.
    await prisma.group.update({ where: { id: team.id }, data: { hidden: true } })
    expect(await ownProjectEmails(inTeam)).toBeNull()
  })
})

describe('rule 67: every new local circle gets a project of each template that admins picked (since 2026-12-04)', () => {
  let starter: { id: string; slug: string }, table: { id: string; slug: string }
  const picked = async () =>
    (await prisma.group.findMany({ where: { forNewCircles: true }, orderBy: { slug: 'asc' } })).map(
      ({ slug }) => slug,
    )
  const pickedForGroups = async () =>
    (await prisma.group.findMany({ where: { forNewGroups: true }, orderBy: { slug: 'asc' } })).map(
      ({ slug }) => slug,
    )

  beforeEach(async () => {
    // A template with tasks for everyone and one with a task that has steps: what the copies take.
    starter = await createGroup({
      kind: 'project',
      byApplication: false,
      listed: false,
      template: true,
      name: 'Getting started with local organizing',
      slug: 'starter',
      description: 'What a new circle does first.',
      commitment: 'About an hour',
      resources: 'The guide',
      templateLine: 'For a new circle',
      tasks: {
        create: [
          { position: 1, title: 'Read the guide', body: 'How', everyone: true },
          { position: 2, title: 'Start a chat', everyone: true },
        ],
      },
    })
    table = await createGroup({
      kind: 'project',
      byApplication: false,
      listed: false,
      template: true,
      name: 'A table',
      slug: 'table',
      tasks: {
        create: {
          position: 1,
          title: 'Ask for a spot',
          several: true,
          steps: { create: [{ position: 1, title: 'Call the market' }] },
        },
      },
    })
  })

  it('lets admins alone pick any template, hidden or not, for new circles and for new groups, and unpicks one made none', async () => {
    await createGroup({
      kind: 'project',
      template: true,
      hidden: true,
      slug: 'hidden-template',
      name: 'Hidden one',
    })
    const none = { circles: false, groups: false }
    expect(await listStarterTemplates(admin)).toEqual([
      { slug: 'table', name: 'A table', kind: 'project', ...none },
      { slug: 'starter', name: 'Getting started with local organizing', kind: 'project', ...none },
      { slug: 'hidden-template', name: 'Hidden one', kind: 'project', ...none },
    ])
    for (const person of [creator, teamLead, stranger]) {
      expect(await listStarterTemplates(person)).toBeNull()
      expect(await pickStarterTemplates(person, 'circles', { starter: true })).toBe(false)
      expect(await pickStarterTemplates(person, 'groups', { starter: true })).toBe(false)
    }
    expect(await picked()).toEqual([])
    // A hidden template too (since 2026-12-15); a project and what does not exist by nobody.
    const picks = { starter: true, 'hidden-template': true, 'a-talk': true, gone: true }
    expect(await pickStarterTemplates(admin, 'circles', picks)).toBe(true)
    expect(await picked()).toEqual(['hidden-template', 'starter'])
    // The groups' picks are their own.
    expect(await pickStarterTemplates(admin, 'groups', { table: true })).toBe(true)
    expect(await pickedForGroups()).toEqual(['table'])
    expect(
      (await listStarterTemplates(admin))?.map(({ circles, groups }) => [circles, groups]),
    ).toEqual([
      [false, true],
      [true, false],
      [true, false],
    ])
    // Only what the form changed: unpicking one leaves the other.
    expect(await pickStarterTemplates(admin, 'circles', { 'hidden-template': false })).toBe(true)
    expect(await picked()).toEqual(['starter'])
    // Hidden, it stays picked; made no template, it is unpicked for both, and stays so.
    await updateSettings(admin, starter.id, { hidden: true })
    expect(await picked()).toEqual(['starter'])
    await pickStarterTemplates(admin, 'groups', { starter: true })
    await updateSettings(admin, starter.id, { template: false })
    expect(await picked()).toEqual([])
    expect(await pickedForGroups()).toEqual(['table'])
    // Changing anything else of it keeps it picked.
    await updateSettings(admin, table.id, { templateLine: 'Other' })
    expect(await pickedForGroups()).toEqual(['table'])
  })

  it('gives a circle created after it a project that follows each, its members in it, and the circles before nothing', async () => {
    const before = await createCommunity(creator, { town: 'Boise', description: '' })
    await pickStarterTemplates(admin, 'circles', { starter: true, table: true })
    // A hidden template that was picked is copied too (since 2026-12-15: the starter templates
    // are hidden from volunteers).
    const hidden = await createGroup({
      kind: 'project',
      template: true,
      slug: 'hidden-picked',
      name: 'Hidden picked',
    })
    await prisma.group.update({
      where: { id: hidden.id },
      data: { forNewCircles: true, hidden: true },
    })
    const circle = (await createCommunity(inTeam, { town: 'Tulsa', description: '' }))!
    expect(circle.created).toBe(true)
    expect(await listTeamProjects(inTeam, 'boise')).toEqual([])
    expect(before && (await listTeamProjects(creator, before.slug))).toEqual([])
    const made = await listTeamProjects(inTeam, circle.slug)
    expect(made.map(({ name, kind, membership }) => [name, kind, membership])).toEqual([
      ['A table', 'project', 'member'],
      ['Getting started with local organizing', 'project', 'member'],
      ['Hidden picked', 'project', 'member'],
    ])
    const copy = await prisma.group.findFirstOrThrow({
      where: { teamId: circle.id, name: 'Getting started with local organizing' },
      include: { tasks: { orderBy: { position: 'asc' } }, memberships: true },
    })
    expect(copy).toMatchObject({
      name: 'Getting started with local organizing',
      description: 'What a new circle does first.',
      commitment: 'About an hour',
      resources: 'The guide',
      templateLine: '',
      // It follows the template, which admins alone manage (since 2026-12-15).
      creatorId: null,
      followsId: starter.id,
      starter: true,
      template: false,
      forNewCircles: false,
      listed: false,
      byApplication: false,
      hidden: false,
      teamEmailed: false,
    })
    expect(copy.tasks.map(({ title, body, everyone }) => [title, body, everyone])).toEqual([
      ['Read the guide', 'How', true],
      ['Start a chat', '', true],
    ])
    expect(copy.memberships.map(({ userId, status }) => [userId, status])).toEqual([
      [inTeam.id, 'member'],
    ])
    const tasks = await prisma.task.findMany({
      where: { group: { teamId: circle.id, name: 'A table' } },
      include: { steps: true, people: true },
    })
    expect(tasks).toMatchObject([
      {
        title: 'Ask for a spot',
        several: true,
        done: false,
        people: [],
        steps: [{ title: 'Call the market', done: false }],
      },
    ])
    // Its creator has them among their projects, and whoever joins the circle is in them.
    expect(slugs((await listProjects(inTeam)).yours)).toEqual(expect.arrayContaining(slugs(made)))
    expect(await createMembership(stranger.id, circle.id, 'member')).toBeTruthy()
    expect(slugs((await listProjects(stranger)).yours)).toEqual(expect.arrayContaining(slugs(made)))
    expect(await getProject(stranger, copy.slug)).toMatchObject({ membership: 'member', way: null })
    // The same form sent twice makes nothing again.
    expect(await createCommunity(inTeam, { town: 'Tulsa', description: '' })).toMatchObject({
      created: false,
    })
    expect(await prisma.group.count({ where: { teamId: circle.id } })).toBe(3)
  })

  it('gives a circle an admin adds the same projects, with nobody in them, and a local group its own of the groups’ templates', async () => {
    await pickStarterTemplates(admin, 'circles', { starter: true })
    await pickStarterTemplates(admin, 'groups', { table: true })
    const content = { name: 'Asheville circle', description: '' }
    const circle = (await addGroup(admin, added('local_community'), content))!
    expect(circle.kind).toBe('local_community')
    const copies = await prisma.group.findMany({
      where: { teamId: circle.id },
      include: { memberships: true },
    })
    expect(copies).toMatchObject([
      { name: 'Getting started with local organizing', creatorId: null, memberships: [] },
    ])
    // A local group's is its own (since 2026-12-15): it follows nothing, and its lead, the admin
    // who added it until a member leads it, is in it.
    const group = (await addGroup(admin, added('local_group'), { ...content, name: 'Ithaca' }))!
    expect(group.kind).toBe('local_group')
    const own = await prisma.group.findMany({
      where: { teamId: group.id },
      include: { memberships: true, tasks: true },
    })
    expect(own).toMatchObject([
      {
        name: 'A table',
        creatorId: null,
        followsId: null,
        starter: true,
        template: false,
        hidden: false,
        memberships: [{ userId: admin.id, status: 'member' }],
      },
    ])
    expect(own[0].tasks.map(({ followsId }) => followsId)).toEqual([null])
  })

  it('gives the circles and groups that were there before a project of one template by hand, once (since 2026-12-07)', async () => {
    // A hidden template, picked for nothing.
    await prisma.group.update({ where: { id: starter.id }, data: { hidden: true } })
    const boise = (await createCommunity(creator, { town: 'Boise', description: '' }))!
    const local = { byApplication: false, listed: false } as const
    const tulsa = await createGroup({ ...local, kind: 'local_community', name: 'Tulsa circle' })
    await createGroup({ ...local, kind: 'local_community', name: 'Hidden circle', hidden: true })
    const had = await createGroup({ ...local, kind: 'local_community', name: 'Austin circle' })
    await createGroup({ ...local, name: 'Getting started with local organizing', teamId: had.id })
    const ithaca = await createGroup({ ...local, kind: 'local_group', name: 'Ithaca for a Pause' })
    const name = 'Getting started with local organizing'
    const copies = (teamId: string) =>
      prisma.group.findMany({ where: { teamId }, include: { tasks: true, memberships: true } })

    // A dry run names the circles that would get one and makes nothing.
    const would = await copyTemplateToTeams('starter', 'local_community', false)
    expect(would).toEqual({ template: name, teams: ['Boise circle', 'Tulsa circle'] })
    expect(await prisma.group.count({ where: { teamId: { in: [boise.id, tulsa.id] } } })).toBe(0)
    // Written, each of them has one that follows the template, with its members in it.
    expect(await copyTemplateToTeams('starter', 'local_community', true)).toEqual(would)
    for (const [team, members] of [
      [boise, [creator.id]],
      [tulsa, []],
    ] as const) {
      const [copy] = await copies(team.id)
      expect(copy.memberships.map(({ userId }) => userId)).toEqual(members)
      expect(await copies(team.id)).toMatchObject([
        {
          name,
          kind: 'project',
          description: 'What a new circle does first.',
          creatorId: null,
          followsId: starter.id,
          template: false,
          hidden: false,
          listed: false,
          byApplication: false,
          teamEmailed: false,
        },
      ])
    }
    expect((await copies(boise.id))[0].tasks.map(({ title }) => title).sort()).toEqual([
      'Read the guide',
      'Start a chat',
    ])
    // Its members are in it; asked again, nobody gets a second.
    const [copy] = await copies(boise.id)
    expect(await getProject(creator, copy.slug)).toMatchObject({ membership: 'member', way: null })
    expect(await copyTemplateToTeams('starter', 'local_community', true)).toEqual({
      template: name,
      teams: [],
    })
    expect(await prisma.group.count({ where: { teamId: had.id } })).toBe(1)
    // The local groups, by their own run, each its own (since 2026-12-15): it follows nothing;
    // nothing but a template is copied.
    expect(await copyTemplateToTeams('starter', 'local_group', true)).toEqual({
      template: name,
      teams: ['Ithaca for a Pause'],
    })
    expect(await copies(ithaca.id)).toMatchObject([{ name, followsId: null, starter: true }])
    expect(await copyTemplateToTeams(copy.slug, 'local_community', true)).toBeNull()
    expect(await copyTemplateToTeams('gone', 'local_group', true)).toBeNull()
  })
})
