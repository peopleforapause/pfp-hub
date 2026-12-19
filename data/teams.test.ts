import { beforeEach, describe, expect, it } from 'vitest'
import { createGroup, createMembership, createPerson } from '@/test/factories'
import { deleteOwnAccount } from './deletion'
import { takeOut } from './hub'
import {
  addRole,
  getManaged,
  removeGroup,
  removeRole,
  setLead,
  updateContent,
  updateRole,
  updateSettings,
} from './manage'
import {
  admitAdmin,
  applyTo,
  decide,
  joinOpen,
  leave,
  listApplications,
  removeMember,
  undoDecision,
} from './memberships'
import type { Person } from './people'
import { prisma } from './prisma'
import { createProject, getProject } from './projects'
import { editsAsMember } from './rules'
import {
  createCommunity,
  getRole,
  getTeam,
  invitedTo,
  listNearby,
  listOwnCommunities,
  listTeams,
  requestLocalGroup,
} from './teams'

// One test per rule of teams (data/rules.ts, 39 to 43, 52 and 53; the project ",create hub v2",
// Spec 12, 14 and 15, P 17 to 19), on a small world: a local community in Asheville that its creator
// made and one other is in; a local group in Greenville, which anyone joins with one click as
// a community (since 2026-11-28), and a national team, which one applies to, each with its
// lead; an admin; a neighbor 4 miles from the community who is in nothing; and somebody far
// from every local team.

let admin: Person, creator: Person, member: Person, groupLead: Person, teamLead: Person
let neighbor: Person, far: Person
let community: { id: string; slug: string }, group: { id: string; slug: string }
let comms: { id: string; slug: string }

const slugs = (cards: { slug: string }[]) => cards.map(({ slug }) => slug)
const membership = (person: Person, team: { id: string }) =>
  prisma.membership.findUnique({
    where: { userId_groupId: { userId: person.id, groupId: team.id } },
  })
/** The person's application to a team, accepted by `decider`. */
async function accepted(person: Person, team: { id: string }, decider: Person) {
  await applyTo(person, team.id, 'Please')
  const application = await membership(person, team)
  return decide(decider, application!.id, 'member')
}

beforeEach(async () => {
  admin = await createPerson({ name: 'Admin', isAdmin: true })
  creator = await createPerson({ name: 'Creator', zip: '28804', state: 'NC' })
  member = await createPerson({ name: 'Member', zip: '28787', state: 'NC' })
  groupLead = await createPerson({ name: 'Group Lead', zip: '29609', state: 'SC' })
  teamLead = await createPerson({ name: 'Team Lead', zip: '43215', state: 'OH' })
  neighbor = await createPerson({ name: 'Neighbor', zip: '28806', state: 'NC' })
  far = await createPerson({ name: 'Far', zip: '87102', state: 'NM' })
  community = await createGroup({
    kind: 'local_community',
    byApplication: false,
    name: 'Asheville circle',
    slug: 'asheville',
    place: 'Asheville, NC',
    zip: '28801',
    creatorId: creator.id,
    description: 'For anyone near Asheville.',
    resources: 'Meeting notes',
  })
  await createMembership(creator.id, community.id, 'member')
  await createMembership(member.id, community.id, 'member')
  group = await createGroup({
    kind: 'local_group',
    byApplication: false,
    name: 'Greenville for a Pause',
    slug: 'greenville',
    place: 'Greenville, SC',
    zip: '29609',
    leadId: groupLead.id,
    // Its Discord role and channel from before 2026-11-24 (Spec 17.3).
    discordRoleId: '2222',
    discordChannelId: '222',
  })
  await createMembership(groupLead.id, group.id, 'member')
  comms = await createGroup({
    kind: 'national_team',
    name: 'Comms team',
    slug: 'comms',
    leadId: teamLead.id,
    description: 'What we say in public.',
    resources: 'Style guide',
  })
  await createMembership(teamLead.id, comms.id, 'member')
})

describe('rule 39: a team is managed by its lead; a local community, which has none, by admins alone', () => {
  it('lets each member of a community, its creator too, edit its description and resources alone', async () => {
    for (const person of [creator, member]) {
      // Its Manage opens for them, without its ZIP code, which is where its creator lives.
      expect(await getManaged(person, { slug: 'asheville' })).toMatchObject({
        slug: 'asheville',
        manages: false,
        zip: null,
      })
      expect(await getTeam(person, 'asheville')).toMatchObject({ canEdit: true, canManage: false })
      expect(await updateContent(person, community.id, { description: 'Ours' })).toBe(true)
      expect(await updateContent(person, community.id, { resources: 'Our notes' })).toBe(true)
      // Nothing else of it: its name, its town and ZIP code; no member removed, no setting.
      expect(await updateContent(person, community.id, { name: 'Mine', description: 'x' })).toBe(
        false,
      )
      expect(await updateContent(person, community.id, { place: 'Weaverville, NC' })).toBe(false)
      expect(await updateContent(person, community.id, { zip: '28787' })).toBe(false)
      const other = person === creator ? member : creator
      expect(await removeMember(person, community.id, other.id)).toBe(false)
      expect(await updateSettings(person, community.id, { hidden: true })).toBeNull()
    }
    expect(await prisma.group.findUniqueOrThrow({ where: { id: community.id } })).toMatchObject({
      name: 'Asheville circle',
      place: 'Asheville, NC',
      zip: '28801',
      description: 'Ours',
      resources: 'Our notes',
      hidden: false,
    })
    expect(await membership(member, community)).not.toBeNull()
  })

  it('has admins manage it, and a lead their team', async () => {
    expect(await getManaged(admin, { slug: 'asheville' })).toMatchObject({
      manages: true,
      zip: '28801',
    })
    expect(await getTeam(admin, 'asheville')).toMatchObject({ canEdit: true, canManage: true })
    expect(await updateContent(admin, community.id, { name: 'Asheville area' })).toBe(true)
    expect(await removeMember(admin, community.id, member.id)).toBe(true)
    expect(await getManaged(groupLead, { slug: 'greenville' })).toMatchObject({ manages: true })
    expect((await getTeam(groupLead, 'greenville'))?.canManage).toBe(true)
    expect(await removeMember(groupLead, group.id, groupLead.id)).toBe(false)
  })

  it('lets nobody else edit it: who is no member, who left it, nor its members once it is hidden', async () => {
    for (const person of [groupLead, neighbor]) {
      expect(await getManaged(person, { slug: 'asheville' })).toBeNull()
      expect(await updateContent(person, community.id, { description: 'Mine' })).toBe(false)
      expect((await getTeam(person, 'asheville'))?.canEdit).toBe(false)
    }
    expect(await leave(creator, 'asheville', 'member')).toMatchObject({ slug: 'asheville' })
    expect(await getManaged(creator, { slug: 'asheville' })).toBeNull()
    expect(await updateContent(creator, community.id, { description: 'Mine' })).toBe(false)
    await updateSettings(admin, community.id, { hidden: true })
    expect(await getManaged(member, { slug: 'asheville' })).toBeNull()
    expect(await updateContent(member, community.id, { description: 'Mine' })).toBe(false)
    // Who created a local group or a national team manages nothing by that.
    await prisma.group.updateMany({
      where: { id: { in: [group.id, comms.id] } },
      data: { creatorId: creator.id },
    })
    for (const slug of ['greenville', 'comms']) {
      expect(await getManaged(creator, { slug })).toBeNull()
      expect((await getTeam(creator, slug))?.canEdit).toBe(false)
    }
  })

  it('counts as one who edits a community only its member in the hub, while it shows: of no other team, and not while a row of theirs is no membership', async () => {
    // The rule as a team's page asks it, for its Manage button (`canEdit`).
    const shown = { kind: 'local_community', hidden: false } as const
    expect(editsAsMember(member, shown, 'member')).toBe(true)
    expect(editsAsMember(member, shown, null)).toBe(false)
    expect(editsAsMember(member, shown, 'pending')).toBe(false)
    expect(editsAsMember(member, { ...shown, hidden: true }, 'member')).toBe(false)
    expect(editsAsMember({ ...member, standing: 'invited' }, shown, 'member')).toBe(false)
    for (const kind of ['local_group', 'national_team', 'project'] as const) {
      expect(editsAsMember(member, { kind, hidden: false }, 'member')).toBe(false)
    }
    // A member of a local group or a national team who does not manage it has no Manage.
    await createMembership(member.id, group.id, 'member')
    await createMembership(member.id, comms.id, 'member')
    for (const slug of ['greenville', 'comms']) {
      expect((await getTeam(member, slug))?.canEdit).toBe(false)
      expect(await getManaged(member, { slug })).toBeNull()
    }
    // Nobody applies to a community: were there a row of somebody's that is no membership, it
    // would edit nothing.
    for (const status of ['pending', 'rejected'] as const) {
      const person = await createPerson({ name: status })
      await createMembership(person.id, community.id, status)
      expect(await getManaged(person, { slug: 'asheville' })).toBeNull()
      expect(await updateContent(person, community.id, { description: 'Mine' })).toBe(false)
    }
  })

  it('has a community that became a local group managed by its lead alone', async () => {
    await prisma.group.update({
      where: { id: community.id },
      data: { kind: 'local_group', leadId: member.id },
    })
    expect(await getManaged(creator, { slug: 'asheville' })).toBeNull()
    expect(await getManaged(member, { slug: 'asheville' })).not.toBeNull()
    expect((await getTeam(member, 'asheville'))?.access).toBe('lead')
  })

  it('makes a community’s creator no lead: they leave like any member, and no project of it is theirs', async () => {
    expect(await getTeam(creator, 'asheville')).toMatchObject({ access: 'member', leave: 'member' })
    const project = await createGroup({ kind: 'project', listed: false, teamId: community.id })
    await prisma.group.update({ where: { id: project.id }, data: { creatorId: member.id } })
    expect((await getProject(creator, project.slug))?.canManage).toBe(false)
    expect(await leave(creator, 'asheville', 'member')).toMatchObject({ slug: 'asheville' })
    expect((await getTeam(creator, 'asheville'))?.access).toBeNull()
    // A group's lead hands it over first (rule 21).
    expect(await getTeam(groupLead, 'greenville')).toMatchObject({ access: 'lead', leave: 'lead' })
    expect(await leave(groupLead, 'greenville', 'member')).toBeNull()
  })
})

describe('rule 40: anyone in the hub reads a team’s page, and its members what is theirs', () => {
  it('shows its description, lead and size, and who is in it by what they are there', async () => {
    await joinOpen(neighbor, 'greenville')
    await createMembership(member.id, group.id, 'member')
    expect(await getTeam(far, 'greenville')).toMatchObject({
      kind: 'local_group',
      name: 'Greenville for a Pause',
      place: 'Greenville, SC',
      lead: { id: groupLead.id, name: 'Group L.' },
      size: 3,
      access: null,
      way: 'join',
      leave: null,
      canManage: false,
      waiting: null,
      members: [
        { id: groupLead.id, name: 'Group L.', access: 'lead' },
        { id: member.id, name: 'Member', access: 'member' },
        { id: neighbor.id, name: 'Neighbor', access: 'member' },
      ],
    })
    // The lead's name, as anybody's (rule 6; since 2026-12-14): whole to themselves and to
    // admins, and not to the group's own members.
    for (const [reader, name] of [
      [member, 'Group L.'],
      [groupLead, 'Group Lead'],
      [admin, 'Group Lead'],
    ] as const) {
      expect(await getTeam(reader, 'greenville'), reader.name).toMatchObject({
        lead: { name },
        members: [{ name }, {}, {}],
      })
    }
    // A national team is applied to; whoever it accepts stands among its trial team members.
    await accepted(member, comms, teamLead)
    expect(await getTeam(far, 'comms')).toMatchObject({
      kind: 'national_team',
      way: 'apply',
      members: [
        { id: teamLead.id, name: 'Team L.', access: 'lead' },
        { id: member.id, name: 'Member', access: 'trial' },
      ],
    })
    expect(await getTeam(far, 'asheville')).toMatchObject({
      lead: null,
      size: 2,
      way: 'join',
      description: 'For anyone near Asheville.',
    })
    expect(await getTeam(far, 'no-such-team')).toBeNull()
    // A project and the vacancy are no teams.
    const project = await createGroup({ kind: 'project', slug: 'a-project' })
    expect(await getTeam(far, project.slug)).toBeNull()
  })

  it('keeps its resources and its Discord channel for whoever is in it', async () => {
    for (const person of [neighbor, far, groupLead]) {
      expect(await getTeam(person, 'asheville')).toMatchObject({ resources: null, discord: null })
    }
    // Spec 17.3: a local group made since 2026-11-24 has no channel; one from before keeps its.
    for (const person of [creator, member]) {
      expect(await getTeam(person, 'asheville')).toMatchObject({
        resources: 'Meeting notes',
        discord: null,
      })
    }
    expect(await getTeam(groupLead, 'greenville')).toMatchObject({ discord: { channelId: '222' } })
    // An application that waits opens nothing; an admin reads the resources, as in Manage.
    await applyTo(neighbor, comms.id, 'Please')
    expect(await getTeam(neighbor, 'comms')).toMatchObject({
      access: 'applied',
      resources: null,
      discord: null,
      leave: null,
      way: null,
    })
    expect(await getTeam(admin, 'asheville')).toMatchObject({
      resources: 'Meeting notes',
      discord: null,
    })
  })

  it('shows who of its members is outside the hub to the team’s own people alone', async () => {
    const invited = await createPerson({ name: 'Invited', standing: 'invited' })
    await createMembership(invited.id, group.id, 'member')
    const names = async (person: Person) =>
      (await getTeam(person, 'greenville'))!.members.map(({ name }) => name)
    expect(await names(far)).toEqual(['Group L.'])
    expect(await names(groupLead)).toEqual(['Group Lead', 'Invited'])
    expect(await names(admin)).toEqual(['Group Lead', 'Invited'])
    expect((await getTeam(far, 'greenville'))?.size).toBe(2)
  })

  it('lists your teams, the local teams near you, all of them, and the national ones', async () => {
    await applyTo(creator, comms.id, 'Please')
    expect(await listTeams(creator)).toMatchObject({
      yours: [
        { slug: 'asheville', access: 'member' },
        { slug: 'comms', access: 'applied' },
      ],
      // Greenville is 51 miles from North Asheville.
      nearby: [],
      local: [{ slug: 'asheville' }, { slug: 'greenville' }],
      national: [],
      inLocal: true,
    })
    const near = await listTeams(neighbor)
    // Asheville is near West Asheville; Greenville, 47 miles off, is not (since 2026-12-08: 30
    // miles, 50 before).
    expect(near).toMatchObject({
      yours: [],
      nearby: [{ slug: 'asheville', kind: 'local_community', way: 'join', size: 2 }],
      national: [{ slug: 'comms', way: 'apply', lead: { name: 'Team L.' } }],
      inLocal: false,
    })
    expect(Math.round(near.nearby[0].miles!)).toBe(4)
    expect(slugs(near.local)).toEqual(['asheville', 'greenville'])
    expect(Math.round(near.local[1].miles!)).toBe(47)
    expect(near.national[0].miles).toBeNull()
    // Both are within 30 miles of Hendersonville, between them: the nearest first.
    const between = await createPerson({ name: 'Between', zip: '28739', state: 'NC' })
    const both = (await listTeams(between)).nearby
    expect(both).toMatchObject([
      { slug: 'asheville', kind: 'local_community', way: 'join' },
      { slug: 'greenville', kind: 'local_group', way: 'join' },
    ])
    expect(both.map(({ miles }) => Math.round(miles!))).toEqual([22, 26])
    expect(await listTeams(far)).toMatchObject({ nearby: [], inLocal: false })
    expect(slugs((await listTeams(groupLead)).local)).toEqual(['greenville', 'asheville'])
    expect(await listTeams(groupLead)).toMatchObject({
      yours: [{ slug: 'greenville', access: 'lead', waiting: 0 }],
      inLocal: true,
    })
  })

  it('names no team twice: one a person waits on is theirs, and no longer one to join', async () => {
    await applyTo(groupLead, comms.id, 'Please')
    await applyTo(far, comms.id, 'Please')
    const lists = await listTeams(far)
    expect(slugs(lists.yours)).toEqual(['comms'])
    expect(slugs(lists.national)).toEqual([])
    expect(lists.inLocal).toBe(false)
    expect(slugs((await listTeams(groupLead)).national)).toEqual([])
    // A rejected applicant has no part in it: it is one to join again.
    const application = await membership(far, comms)
    await decide(teamLead, application!.id, 'rejected')
    expect(slugs((await listTeams(far)).yours)).toEqual([])
    expect(slugs((await listTeams(far)).national)).toEqual(['comms'])
    expect((await getTeam(far, 'comms'))?.way).toBe('apply')
  })

  it('leaves a hidden team out for whoever does not manage it, and it takes nobody', async () => {
    await updateSettings(admin, community.id, { hidden: true })
    // Its members too, its creator among them, who manages it no more than they (rule 39).
    for (const person of [creator, member, neighbor]) {
      expect(await getTeam(person, 'asheville')).toBeNull()
      expect(slugs((await listTeams(person)).local)).toEqual(['greenville'])
    }
    expect(await getTeam(admin, 'asheville')).toMatchObject({ hidden: true, way: null })
    // Whoever manages it finds it among all local teams, and nobody among those to join.
    const lists = await listTeams({ ...admin, zip: '28739' })
    expect(slugs(lists.local)).toEqual(['asheville', 'greenville'])
    expect(slugs(lists.nearby)).toEqual(['greenville'])
    expect(await joinOpen(neighbor, 'asheville')).toBeNull()
  })
})

describe('rule 41: whoever is accepted into a team from an application is a trial team member', () => {
  it('makes a trial team member of an accepted applicant, with a member’s rights', async () => {
    expect(await accepted(neighbor, comms, teamLead)).toMatchObject({ status: 'member' })
    expect(await membership(neighbor, comms)).toMatchObject({ status: 'member', trial: true })
    expect(await getTeam(neighbor, 'comms')).toMatchObject({
      access: 'trial',
      leave: 'member',
      resources: 'Style guide',
    })
    // A team's project is theirs to create and to join (rules 32 and 33).
    const project = await createProject(neighbor, {
      name: 'Op-eds',
      description: '',
      list: false,
      byApplication: false,
      template: null,
      team: 'comms',
    })
    expect(project).not.toBeNull()
    expect(await leave(neighbor, 'comms', 'member')).toMatchObject({ slug: 'comms' })
  })

  it('makes a team member at once of whoever joins a local group, is named lead, or joins as an admin', async () => {
    expect(await joinOpen(neighbor, 'asheville')).toMatchObject({ slug: 'asheville' })
    expect(await getTeam(neighbor, 'asheville')).toMatchObject({ access: 'member' })
    // A local group too, since 2026-11-28: with what is its members', and nobody applies.
    expect(await applyTo(far, group.id, 'Please')).toBeNull()
    expect(await joinOpen(far, 'greenville')).toMatchObject({ slug: 'greenville' })
    expect(await membership(far, group)).toMatchObject({ status: 'member', trial: false })
    expect(await getTeam(far, 'greenville')).toMatchObject({
      access: 'member',
      leave: 'member',
      discord: { channelId: '222' },
    })
    expect((await listTeams(far)).inLocal).toBe(true)
    // An admin joins it as anyone does; a national team at once, without an application.
    expect(await admitAdmin(admin, 'greenville')).toBeNull()
    expect(await admitAdmin(admin, 'comms')).toMatchObject({ slug: 'comms' })
    expect(await getTeam(admin, 'comms')).toMatchObject({ access: 'member' })
    // A trial team member who is made lead is one no more.
    await accepted(far, comms, teamLead)
    expect(await setLead(admin, comms.id, far.id)).toBe(true)
    expect(await membership(far, comms)).toMatchObject({ status: 'member', trial: false })
    expect((await getTeam(far, 'comms'))?.access).toBe('lead')
    expect((await getTeam(teamLead, 'comms'))?.access).toBe('member')
  })

  it('ends the trial with the membership: an Undo makes the application wait again', async () => {
    await accepted(neighbor, comms, teamLead)
    const application = await membership(neighbor, comms)
    expect(await undoDecision(teamLead, application!.id)).toMatchObject({ slug: 'comms' })
    expect(await membership(neighbor, comms)).toMatchObject({ status: 'pending', trial: false })
    expect((await getTeam(neighbor, 'comms'))?.access).toBe('applied')
  })

  it('has no trial in a project: whoever is accepted into one is a member', async () => {
    const project = await createGroup({ kind: 'project', byApplication: true, leadId: teamLead.id })
    await applyTo(neighbor, project.id, 'Please')
    const [application] = (await listApplications(teamLead, project.id))!
    await decide(teamLead, application.id, 'member')
    expect(await membership(neighbor, project)).toMatchObject({ status: 'member', trial: false })
  })
})

describe('rule 42: anyone in the hub creates a local community, also while in a local team', () => {
  it('makes it at its town’s address, at its town’s ZIP code, with them as its creator and a member', async () => {
    const made = await createCommunity(far, { town: 'Albuquerque', description: 'Hello' })
    expect(made).toMatchObject({ kind: 'local_community', slug: 'albuquerque' })
    expect(await prisma.group.findUnique({ where: { id: made!.id } })).toMatchObject({
      name: 'Albuquerque circle',
      byApplication: false,
      place: 'Albuquerque, NM',
      // The ZIP code nearest the town's point (lib/places.ts; since 2026-11-29), not theirs.
      zip: '87101',
      creatorId: far.id,
      leadId: null,
      description: 'Hello',
      hidden: false,
    })
    expect(await getTeam(far, 'albuquerque')).toMatchObject({
      access: 'member',
      canManage: false,
      canEdit: true,
      size: 1,
      becoming: 'open',
    })
    expect((await listTeams(far)).inLocal).toBe(true)
    // Anybody joins it with one click (rule 7).
    expect((await getTeam(teamLead, 'albuquerque'))?.way).toBe('join')
    expect(await joinOpen(teamLead, 'albuquerque')).toMatchObject({ slug: 'albuquerque' })
  })

  it('gives a second one of a town the next address, and makes one of a form sent twice', async () => {
    const first = await createCommunity(neighbor, { town: 'Asheville', description: '' })
    expect(first).toMatchObject({ slug: 'asheville-2', created: true })
    // The second is not new: the action tells the admins of the first alone (Spec 19).
    expect(await createCommunity(neighbor, { town: 'Asheville', description: '' })).toEqual({
      ...first,
      created: false,
    })
    // No community takes an address the hub keeps for its own pages.
    expect((await createCommunity(far, { town: 'New', description: '' }))?.slug).toBe('new-2')
    expect(await prisma.group.count({ where: { kind: 'local_community' } })).toBe(3)
  })

  it('lets a member or the lead of a local team create another, on trial or not (since 2026-12-08)', async () => {
    await joinOpen(neighbor, 'greenville')
    // A trial team member of a local group, accepted before it was joined with one click.
    await prisma.membership.create({
      data: { userId: far.id, groupId: group.id, status: 'member', trial: true },
    })
    const towns = ['Weaverville', 'Black Mountain', 'Spartanburg', 'Candler', 'Santa Fe']
    for (const [index, person] of [creator, member, groupLead, neighbor, far].entries()) {
      expect((await listTeams(person)).inLocal).toBe(true)
      expect(await createCommunity(person, { town: towns[index], description: '' })).toMatchObject({
        kind: 'local_community',
        created: true,
      })
    }
    expect(await prisma.group.count({ where: { kind: 'local_community' } })).toBe(6)
  })

  it('places it in the state they pick, at their own ZIP code where the Census has no such town (since 2026-11-29)', async () => {
    // Someone in Hoboken, NJ, who starts a group across the river.
    const across = await createPerson({ name: 'Across', zip: '07030', state: 'NJ' })
    const city = await createCommunity(across, {
      town: 'New York City',
      state: 'NY',
      description: '',
    })
    expect(await prisma.group.findUnique({ where: { id: city!.id } })).toMatchObject({
      place: 'New York City, NY',
      zip: '11213',
    })
    // No Census place: a borough. Their own ZIP code, in the state they picked.
    const borough = await createPerson({ name: 'Borough', zip: '07030', state: 'NJ' })
    const brooklyn = await createCommunity(borough, {
      town: 'Brooklyn',
      state: 'NY',
      description: '',
    })
    expect(await prisma.group.findUnique({ where: { id: brooklyn!.id } })).toMatchObject({
      place: 'Brooklyn, NY',
      zip: '07030',
    })
    // Without a ZIP code of their own, the town's alone.
    const nowhere = await createPerson({ name: 'Nowhere', zip: null, state: null })
    const boise = await createCommunity(nowhere, { town: 'Boise', state: 'ID', description: '' })
    expect(await prisma.group.findUnique({ where: { id: boise!.id } })).toMatchObject({
      place: 'Boise, ID',
      zip: expect.stringMatching(/^837/),
    })
  })

  it('lets nobody create one who is not in the hub', async () => {
    const outside = await createPerson({ standing: 'applied', zip: '87102', state: 'NM' })
    expect(await createCommunity(outside, { town: 'Albuquerque', description: '' })).toBeNull()
    expect(await prisma.group.count({ where: { kind: 'local_community' } })).toBe(1)
  })
})

describe('rule 43: a member of a local community asks that it become a local group', () => {
  const request = () =>
    prisma.request.findUnique({
      where: { kind_groupId: { kind: 'local_group', groupId: community.id } },
    })

  it('makes a request that waits, naming one of its members to lead and what it has done', async () => {
    expect((await getTeam(member, 'asheville'))?.becoming).toBe('open')
    expect(await requestLocalGroup(member, 'asheville', creator.id, 'A movie night')).toBe(true)
    expect(await request()).toMatchObject({
      status: 'pending',
      senderId: member.id,
      leadId: creator.id,
      text: 'A movie night',
      userId: null,
    })
    for (const person of [member, creator]) {
      expect((await getTeam(person, 'asheville'))?.becoming).toBe('waiting')
    }
    // One at a time; and to whoever is not in it, the page says nothing of it.
    expect(await requestLocalGroup(creator, 'asheville', creator.id, 'Again')).toBe(false)
    expect((await request())?.text).toBe('A movie night')
    expect((await getTeam(neighbor, 'asheville'))?.becoming).toBeNull()
  })

  it('is sent again after a refusal, in the same row', async () => {
    await requestLocalGroup(member, 'asheville', creator.id, 'A movie night')
    const first = await request()
    await prisma.request.update({
      where: { id: first!.id },
      data: { status: 'rejected', decidedAt: new Date(), decidedById: admin.id },
    })
    expect((await getTeam(member, 'asheville'))?.becoming).toBe('open')
    expect(await requestLocalGroup(creator, 'asheville', member.id, 'Two tables')).toBe(true)
    expect(await request()).toMatchObject({
      id: first!.id,
      status: 'pending',
      senderId: creator.id,
      leadId: member.id,
      text: 'Two tables',
      decidedAt: null,
      decidedById: null,
    })
    expect(await prisma.request.count()).toBe(1)
  })

  it('takes none from whoever is no member, nor one that names a lead who is none', async () => {
    const invited = await createPerson({ name: 'Invited', standing: 'invited' })
    await createMembership(invited.id, community.id, 'member')
    expect(await requestLocalGroup(neighbor, 'asheville', creator.id, 'Mine')).toBe(false)
    expect(await requestLocalGroup(admin, 'asheville', creator.id, 'Mine')).toBe(false)
    expect(await requestLocalGroup(member, 'asheville', neighbor.id, 'Mine')).toBe(false)
    // Whoever would lead is in the hub.
    expect(await requestLocalGroup(member, 'asheville', invited.id, 'Mine')).toBe(false)
    expect(await requestLocalGroup(member, 'no-such-team', member.id, 'Mine')).toBe(false)
    // A local group is one already.
    expect(await requestLocalGroup(groupLead, 'greenville', groupLead.id, 'Mine')).toBe(false)
    expect((await getTeam(groupLead, 'greenville'))?.becoming).toBeNull()
    // A hidden community takes no application (rule 14), this one neither.
    await prisma.group.update({ where: { id: community.id }, data: { hidden: true } })
    expect(await requestLocalGroup(member, 'asheville', creator.id, 'Mine')).toBe(false)
    expect(await prisma.request.count()).toBe(0)
  })
})

describe('rule 12: an application to lead a local group may name a local community of the person’s', () => {
  it('offers the communities the person is a member of, and none that is hidden or another’s', async () => {
    const boise = await createGroup({
      kind: 'local_community',
      byApplication: false,
      name: 'Boise for a Pause',
      slug: 'boise',
    })
    await createMembership(member.id, boise.id, 'member')
    expect(await listOwnCommunities(member)).toEqual([
      { id: community.id, name: 'Asheville circle' },
      { id: boise.id, name: 'Boise for a Pause' },
    ])
    expect(await listOwnCommunities(creator)).toEqual([
      { id: community.id, name: 'Asheville circle' },
    ])
    // A local group, a national team and a community one is not in are none of them.
    for (const person of [groupLead, teamLead, neighbor]) {
      expect(await listOwnCommunities(person)).toEqual([])
    }
    await prisma.group.update({ where: { id: boise.id }, data: { hidden: true } })
    expect(await listOwnCommunities(member)).toHaveLength(1)
    const outside = await createPerson({ name: 'Outside', standing: 'invited' })
    await createMembership(outside.id, community.id, 'member')
    expect(await listOwnCommunities(outside)).toEqual([])
  })
})

describe('rule 52: a team’s invite link offers it once in the hub, as its page does, and lets nobody in (since 2026-11-29)', () => {
  it('offers the team, with the way in its page offers, to whoever is in the hub and has no part in it', async () => {
    expect(await invitedTo(neighbor, 'asheville')).toEqual({
      kind: 'local_community',
      name: 'Asheville circle',
      slug: 'asheville',
      way: 'join',
    })
    expect(await invitedTo(far, 'greenville')).toMatchObject({ kind: 'local_group', way: 'join' })
    expect(await invitedTo(admin, 'greenville')).toMatchObject({ way: 'join' })
    // A national team with its application, and to an admin with their Join (17).
    expect(await invitedTo(neighbor, 'comms')).toEqual({
      kind: 'national_team',
      name: 'Comms team',
      slug: 'comms',
      way: 'apply',
    })
    expect(await invitedTo(admin, 'comms')).toMatchObject({ way: 'admin' })
    // Joined, it is offered no more, nor to its members and its lead, nor while an application waits.
    expect(await joinOpen(neighbor, 'asheville')).not.toBeNull()
    expect(await invitedTo(neighbor, 'asheville')).toBeNull()
    expect(await invitedTo(member, 'asheville')).toBeNull()
    expect(await invitedTo(groupLead, 'greenville')).toBeNull()
    await prisma.membership.deleteMany({ where: { userId: groupLead.id } })
    expect(await invitedTo(groupLead, 'greenville')).toBeNull()
    expect(await invitedTo(teamLead, 'comms')).toBeNull()
    await applyTo(neighbor, comms.id, 'Please')
    expect(await invitedTo(neighbor, 'comms')).toBeNull()
    // Rejected, they may apply again on its page, and so from the link.
    const application = await membership(neighbor, comms)
    expect(await decide(teamLead, application!.id, 'rejected')).not.toBeNull()
    expect(await invitedTo(neighbor, 'comms')).toMatchObject({ way: 'apply' })
  })

  it('offers nothing hidden, no project, and nothing to whoever is outside the hub', async () => {
    expect(await invitedTo(neighbor, 'no-such-group')).toBeNull()
    // A project's "Invite people" is its page's address (Spec 14.3).
    await createGroup({ kind: 'project', byApplication: false, slug: 'flyers' })
    expect(await invitedTo(neighbor, 'flyers')).toBeNull()
    for (const standing of ['signed_up', 'invited', 'applied'] as const) {
      expect(await invitedTo(await createPerson({ standing }), 'asheville')).toBeNull()
      expect(await invitedTo(await createPerson({ standing }), 'comms')).toBeNull()
    }
    await prisma.group.update({ where: { id: group.id }, data: { hidden: true } })
    expect(await invitedTo(neighbor, 'greenville')).toBeNull()
    expect(await invitedTo(admin, 'greenville')).toBeNull()
  })
})

describe('rule 53: a team has roles, which whoever manages it gives to its members, and whoever reads its page reads (since 2026-11-29)', () => {
  const ROLE = {
    name: 'Press officer',
    description: '## About the role',
    holders: [],
    several: false,
  }
  /** A role of a team, held by these, as the database has it. */
  const give = (team: { id: string }, name: string, ...people: Person[]) =>
    prisma.role.create({
      data: {
        groupId: team.id,
        name,
        description: `What the ${name} does.`,
        holders: { create: people.map(({ id }) => ({ userId: id })) },
      },
    })
  /** Who holds a role, by their ids, sorted. */
  const holders = async (roleId: string) =>
    (await prisma.roleHolder.findMany({ where: { roleId }, orderBy: { userId: 'asc' } })).map(
      ({ userId }) => userId,
    )
  const sorted = (...people: Person[]) => people.map(({ id }) => id).sort()
  const names = (roles: { name: string }[]) => roles.map(({ name }) => name)

  it('lets whoever manages a team add a role, change it and who holds it, and remove it', async () => {
    // A trial team member of the national team, beside its lead.
    await accepted(member, comms, teamLead)
    expect(await addRole(teamLead, comms.id, { ...ROLE, holders: [teamLead.id] })).toBe(true)
    const press = await prisma.role.findFirstOrThrow({ where: { groupId: comms.id } })
    expect(press).toMatchObject({ name: 'Press officer', description: '## About the role' })
    expect(await holders(press.id)).toEqual([teamLead.id])
    // Any number of its members, its lead and a trial team member among them.
    const both = sorted(teamLead, member)
    expect(await updateRole(teamLead, press.id, { name: 'Press', holders: both })).toMatchObject({
      kind: 'national_team',
      slug: 'comms',
    })
    expect(await holders(press.id)).toEqual(both)
    // Only what it is given: its text alone leaves its name and its holders. An admin too.
    expect(await updateRole(admin, press.id, { description: 'Answers reporters.' })).not.toBeNull()
    // Saved with nothing changed: it is still there.
    expect(await updateRole(admin, press.id, {})).not.toBeNull()
    expect(await prisma.role.findUniqueOrThrow({ where: { id: press.id } })).toMatchObject({
      name: 'Press',
      description: 'Answers reporters.',
    })
    expect(await holders(press.id)).toEqual(both)
    // Given to nobody, it is open.
    expect(await updateRole(teamLead, press.id, { holders: [] })).not.toBeNull()
    expect(await holders(press.id)).toEqual([])
    expect(await removeRole(teamLead, press.id)).toMatchObject({ slug: 'comms' })
    expect(await prisma.role.count()).toBe(0)
    // A local group's lead in theirs; a local circle has no lead, and admins alone manage it.
    expect(await addRole(groupLead, group.id, ROLE)).toBe(true)
    expect(await addRole(admin, community.id, { ...ROLE, holders: [creator.id] })).toBe(true)
    expect(await prisma.role.count()).toBe(2)
  })

  it('lets nobody else: no member, no member or creator of a local circle, no lead of another team', async () => {
    await accepted(member, comms, teamLead)
    const press = await give(comms, 'Press officer', teamLead)
    const host = await give(community, 'Host', creator)
    const tries: [Person, { id: string }, { id: string }][] = [
      [member, comms, press],
      [groupLead, comms, press],
      [neighbor, comms, press],
      // Who edit a local circle's description and resources (rule 39), and none of its roles.
      [creator, community, host],
      [member, community, host],
    ]
    for (const [person, team, role] of tries) {
      expect(await addRole(person, team.id, { ...ROLE, holders: [person.id] })).toBe(false)
      expect(await updateRole(person, role.id, { name: 'Mine', holders: [person.id] })).toBeNull()
      expect(await removeRole(person, role.id)).toBeNull()
    }
    expect(names(await prisma.role.findMany({ orderBy: { name: 'asc' } }))).toEqual([
      'Host',
      'Press officer',
    ])
    expect(await holders(press.id)).toEqual([teamLead.id])
    expect(await holders(host.id)).toEqual([creator.id])
    // A local circle's member has its Manage, without its roles.
    expect((await getManaged(creator, { slug: 'asheville' }))?.roles).toEqual([])
    expect((await getManaged(admin, { slug: 'asheville' }))?.roles).toMatchObject([
      { id: host.id, name: 'Host', holders: [creator.id] },
    ])
  })

  it('gives a role to members of the team alone', async () => {
    const press = await give(comms, 'Press officer', teamLead)
    await applyTo(neighbor, comms.id, 'Please')
    // Whoever is in another team, in none, or waits on an application to this one.
    for (const other of [creator, far, neighbor]) {
      expect(await addRole(teamLead, comms.id, { ...ROLE, name: 'New', holders: [other.id] })).toBe(
        false,
      )
      expect(await updateRole(teamLead, press.id, { holders: sorted(teamLead, other) })).toBeNull()
      expect(await updateRole(admin, press.id, { name: 'Theirs', holders: [other.id] })).toBeNull()
    }
    expect(names(await prisma.role.findMany())).toEqual(['Press officer'])
    expect(await holders(press.id)).toEqual([teamLead.id])
  })

  it('has none in a project, a team’s neither', async () => {
    const project = await createGroup({
      kind: 'project',
      byApplication: false,
      listed: false,
      teamId: comms.id,
      creatorId: teamLead.id,
    })
    await createMembership(teamLead.id, project.id, 'member')
    for (const person of [teamLead, admin]) {
      expect(await addRole(person, project.id, { ...ROLE, holders: [teamLead.id] })).toBe(false)
    }
    expect(await prisma.role.count()).toBe(0)
  })

  it('adds one of a form that is sent twice', async () => {
    expect(await addRole(teamLead, comms.id, ROLE)).toBe(true)
    expect(await addRole(teamLead, comms.id, ROLE)).toBe(true)
    expect(await prisma.role.count()).toBe(1)
  })

  it('shows on a team’s page each member’s roles and those nobody holds, by name, to anyone in the hub', async () => {
    await accepted(member, comms, teamLead)
    await give(comms, 'Video editor')
    await give(comms, 'Press officer', teamLead)
    await give(comms, 'Designer', member, teamLead)
    await give(comms, 'Social media')
    for (const person of [far, member, teamLead, admin]) {
      const team = await getTeam(person, 'comms')
      // The lead's name is whole to themselves and to admins (rule 6).
      const lead = person === teamLead || person === admin ? 'Team Lead' : 'Team L.'
      expect(team?.members).toMatchObject([
        { name: lead, access: 'lead' },
        { name: 'Member', access: 'trial' },
      ])
      // One who holds several, one that several hold.
      expect(team?.members.map(({ roles }) => names(roles))).toEqual([
        ['Designer', 'Press officer'],
        ['Designer'],
      ])
      expect(names(team!.openRoles)).toEqual(['Social media', 'Video editor'])
    }
    // A team without roles.
    expect(await getTeam(far, 'greenville')).toMatchObject({
      members: [{ name: 'Group L.', roles: [] }],
      openRoles: [],
    })
  })

  it('lists a team’s people by role: its lead, then each role’s holders together, then its team members, then its trial team members (since 2026-12-19)', async () => {
    const [amy, bob, cat, dan, eve, zed] = await Promise.all(
      ['Amy', 'Bob', 'Cat', 'Dan', 'Eve', 'Zed'].map((name) => createPerson({ name })),
    )
    for (const one of [amy, cat, eve, zed]) await createMembership(one.id, comms.id, 'member')
    for (const one of [bob, dan]) {
      await prisma.membership.create({
        data: { userId: one.id, groupId: comms.id, status: 'member', trial: true },
      })
    }
    await give(comms, 'Press officer', amy, bob, eve)
    await give(comms, 'Designer', zed, eve, teamLead)
    // Whoever holds several stands with the first; the lead stands first, whatever they hold; a
    // trial team member who holds one stands with its other holders.
    expect(
      (await getTeam(far, 'comms'))?.members.map(({ name, access, roles }) => [
        name,
        access,
        names(roles),
      ]),
    ).toEqual([
      ['Team L.', 'lead', ['Designer']],
      ['Eve', 'member', ['Designer', 'Press officer']],
      ['Zed', 'member', ['Designer']],
      ['Amy', 'member', ['Press officer']],
      ['Bob', 'trial', ['Press officer']],
      ['Cat', 'member', []],
      ['Dan', 'trial', []],
    ])
  })

  it('keeps a role that is open to more people among the open ones while others hold it, naming them (since 2026-12-09)', async () => {
    await accepted(member, comms, teamLead)
    expect(await addRole(teamLead, comms.id, { ...ROLE, holders: [teamLead.id] })).toBe(true)
    const press = await prisma.role.findFirstOrThrow({ where: { groupId: comms.id } })
    await give(comms, 'Video editor')
    const open = async (person: Person) =>
      (await getTeam(person, 'comms'))!.openRoles.map(({ name, holders }) => [name, holders])
    // Held, and not open to more people: not open, as before.
    expect(await open(far)).toEqual([['Video editor', []]])
    expect(await getRole(far, 'comms', press.id)).toMatchObject({ open: false })
    // Ticked by whoever manages the team: open, with who holds it, also when two do.
    expect(await updateRole(teamLead, press.id, { several: true })).not.toBeNull()
    expect(await open(far)).toEqual([
      ['Press officer', ['Team L.']],
      ['Video editor', []],
    ])
    await updateRole(admin, press.id, { holders: sorted(teamLead, member) })
    expect(await open(far)).toEqual([
      ['Press officer', ['Team L.', 'Member']],
      ['Video editor', []],
    ])
    expect(await getRole(far, 'comms', press.id)).toMatchObject({
      holders: [
        { id: member.id, name: 'Member' },
        { id: teamLead.id, name: 'Team L.' },
      ],
      open: true,
    })
    // Its holders stand beside it among the members too.
    expect((await getTeam(far, 'comms'))?.members.map(({ roles }) => names(roles))).toEqual([
      ['Press officer'],
      ['Press officer'],
    ])
    // Nobody else ticks it; unticked, it is no longer open.
    expect(await updateRole(member, press.id, { several: false })).toBeNull()
    expect(await updateRole(teamLead, press.id, { several: false })).not.toBeNull()
    expect(await open(far)).toEqual([['Video editor', []]])
  })

  it('opens a role’s page for whoever reads its team’s page, and for nobody else', async () => {
    const press = await give(comms, 'Press officer', teamLead)
    const video = await give(comms, 'Video editor')
    expect(await getRole(far, 'comms', press.id)).toEqual({
      id: press.id,
      name: 'Press officer',
      description: 'What the Press officer does.',
      team: expect.objectContaining({
        kind: 'national_team',
        name: 'Comms team',
        slug: 'comms',
        lead: { id: teamLead.id, name: 'Team L.' },
      }),
      holders: [{ id: teamLead.id, name: 'Team L.' }],
      open: false,
      byApplication: false,
      // Nobody else takes it (rule 73: roles.test.ts).
      way: null,
      canManage: false,
    })
    expect(await getRole(far, 'comms', video.id)).toMatchObject({ holders: [], open: true })
    // Whoever manages the team changes it from there.
    expect((await getRole(teamLead, 'comms', press.id))?.canManage).toBe(true)
    expect((await getRole(admin, 'comms', press.id))?.canManage).toBe(true)
    // Not at another team's address, nor one that is not there.
    expect(await getRole(far, 'greenville', press.id)).toBeNull()
    expect(await getRole(far, 'comms', 'none')).toBeNull()
    // Nobody outside the hub.
    const outside = await createPerson({ standing: 'signed_up', isAdmin: true })
    expect(await getRole(outside, 'comms', press.id)).toBeNull()
    // A hidden team's: whoever manages it (rule 14).
    await accepted(member, comms, teamLead)
    await updateSettings(admin, comms.id, { hidden: true })
    expect(await getRole(far, 'comms', press.id)).toBeNull()
    expect(await getRole(member, 'comms', press.id)).toBeNull()
    expect(await getRole(teamLead, 'comms', press.id)).not.toBeNull()
  })

  it('shows a holder who is outside the hub to the team’s own people alone, as among its members', async () => {
    const outside = await createPerson({ name: 'Outside', standing: 'invited' })
    await createMembership(outside.id, group.id, 'member')
    await joinOpen(neighbor, 'greenville')
    const treasurer = await give(group, 'Treasurer', outside)
    const host = await give(group, 'Host', outside, groupLead)
    // To whoever is not of the team, a role that only they hold stands nowhere: it is not open.
    const page = await getTeam(far, 'greenville')
    expect(page?.members.map(({ name, roles }) => [name, names(roles)])).toEqual([
      ['Group L.', ['Host']],
      ['Neighbor', []],
    ])
    expect(page?.openRoles).toEqual([])
    expect(await getRole(far, 'greenville', treasurer.id)).toMatchObject({
      holders: [],
      open: false,
    })
    expect((await getRole(far, 'greenville', host.id))?.holders).toEqual([
      { id: groupLead.id, name: 'Group L.' },
    ])
    for (const own of [groupLead, neighbor, admin]) {
      const lead = own === neighbor ? 'Group L.' : 'Group Lead'
      expect((await getTeam(own, 'greenville'))?.members).toMatchObject([
        { name: lead, roles: [{ name: 'Host' }] },
        { name: 'Outside', roles: [{ name: 'Host' }, { name: 'Treasurer' }] },
        { name: 'Neighbor', roles: [] },
      ])
      expect((await getRole(own, 'greenville', treasurer.id))?.holders).toEqual([
        { id: outside.id, name: 'Outside' },
      ])
      expect(names((await getRole(own, 'greenville', host.id))!.holders)).toEqual([lead, 'Outside'])
    }
  })

  it('ends a person’s roles with their membership, and the role stays, open if nobody else holds it', async () => {
    // Leave.
    await joinOpen(neighbor, 'greenville')
    const host = await give(group, 'Host', neighbor, groupLead)
    await leave(neighbor, 'greenville', 'member')
    expect(await holders(host.id)).toEqual([groupLead.id])
    // Remove.
    await accepted(member, comms, teamLead)
    const press = await give(comms, 'Press officer', member)
    expect(await removeMember(teamLead, comms.id, member.id)).toBe(true)
    expect(await holders(press.id)).toEqual([])
    expect(names((await getTeam(far, 'comms'))!.openRoles)).toEqual(['Press officer'])
    // An Undo of an acceptance, whose row stays, waiting: accepted again, they hold nothing.
    await accepted(far, comms, teamLead)
    await updateRole(teamLead, press.id, { holders: [far.id] })
    expect(await holders(press.id)).toEqual([far.id])
    const application = await membership(far, comms)
    expect(await undoDecision(teamLead, application!.id)).not.toBeNull()
    expect(await holders(press.id)).toEqual([])
    await decide(teamLead, application!.id, 'member')
    expect(await holders(press.id)).toEqual([])
    expect(names((await getTeam(far, 'comms'))!.openRoles)).toEqual(['Press officer'])
    // Taken out of the hub, and an account deleted.
    const notes = await give(community, 'Note taker', creator, member)
    expect(await takeOut(admin, creator.id)).toBe(true)
    expect(await holders(notes.id)).toEqual([member.id])
    expect(await deleteOwnAccount(member)).toBe(true)
    expect(await holders(notes.id)).toEqual([])
    expect(names(await prisma.role.findMany({ orderBy: { name: 'asc' } }))).toEqual([
      'Host',
      'Note taker',
      'Press officer',
    ])
  })

  it('keeps a lead’s roles when another leads the team: they stay a member', async () => {
    await accepted(member, comms, teamLead)
    const press = await give(comms, 'Press officer', teamLead)
    expect(await setLead(admin, comms.id, member.id)).toBe(true)
    expect(await holders(press.id)).toEqual([teamLead.id])
  })

  it('gives no rights: whoever holds one manages nothing with it', async () => {
    await accepted(member, comms, teamLead)
    await give(comms, 'Co-lead', member)
    expect(await getTeam(member, 'comms')).toMatchObject({ access: 'trial', canManage: false })
    expect(await getManaged(member, { slug: 'comms' })).toBeNull()
    expect(await updateContent(member, comms.id, { description: 'Mine' })).toBe(false)
    expect(await addRole(member, comms.id, ROLE)).toBe(false)
  })

  it('removes a team’s roles with it, which the line beside an admin’s Remove counts', async () => {
    await give(comms, 'Press officer', teamLead)
    await give(comms, 'Video editor')
    await give(group, 'Host', groupLead)
    expect((await getManaged(admin, { slug: 'comms' }))?.removal).toMatchObject({ roles: 2 })
    expect(await removeGroup(admin, comms.id)).toBe('national_team')
    expect(names(await prisma.role.findMany())).toEqual(['Host'])
    expect(await prisma.roleHolder.count()).toBe(1)
  })
})

describe('rule 69: a local circle’s or a local group’s page lists, for its own people, who else in the hub lives near it (since 2026-12-09)', () => {
  const rows = (people: Awaited<ReturnType<typeof listNearby>>) =>
    people?.map(({ name, town, miles }) => `${name} · ${town} · ${miles}`)

  it('lists whoever is in the hub within 30 miles of its town area and not in it, nearest first, as the map does', async () => {
    await createPerson({ name: 'Tess Trial', zip: '28803', state: 'NC', standing: 'trial' })
    await createPerson({ name: 'Sam Signed', zip: '28803', state: 'NC', standing: 'signed_up' })
    // 29.6 miles from Asheville's centre, inside the 30; Marion, 30.5 miles off, outside.
    await createPerson({ name: 'Eve Edge', zip: '28718', state: 'NC' })
    await createPerson({ name: 'Mo Marion', zip: '28752', state: 'NC' })
    // Not its creator and its member, who are in it, nor Greenville's lead, 47 miles off, nor
    // whoever is far, outside the hub or without a ZIP code (the admin); names as rule 6 gives
    // them, miles in steps of 5 from the circle's centre.
    const listed = await listNearby(member, community.slug)
    expect(rows(listed)).toEqual([
      'Neighbor · Asheville, NC · 5',
      'Tess T. · Asheville, NC · 5',
      'Eve E. · North Carolina · 30',
    ])
    expect(listed?.every(({ messaging }) => messaging)).toBe(true)
    // An admin, who manages it, reads it too, names whole, and never themself.
    const nearAdmin = await createPerson({ name: 'Nora Near', isAdmin: true, zip: '28806' })
    expect(rows(await listNearby(nearAdmin, community.slug))).toEqual([
      'Neighbor · Asheville, NC · 5',
      'Tess Trial · Asheville, NC · 5',
      'Eve Edge · North Carolina · 30',
    ])
  })

  it('lists them to whoever is in it or manages it alone, of a local group as of a circle', async () => {
    // Whoever is not in it reads nothing there, living near it or having applied or not.
    expect(await listNearby(neighbor, community.slug)).toBeNull()
    expect(await listNearby(far, community.slug)).toBeNull()
    expect(await listNearby(groupLead, community.slug)).toBeNull()
    // A local group: its lead and its members, and nobody else.
    expect(await setLead(admin, community.id, member.id)).toBe(true)
    expect(rows(await listNearby(member, community.slug))).toEqual(['Neighbor · Asheville, NC · 5'])
    expect(rows(await listNearby(creator, community.slug))).toEqual([
      'Neighbor · Asheville, NC · 5',
    ])
    expect(await listNearby(neighbor, community.slug)).toBeNull()
    // A lead who is no member of it manages it all the same.
    await prisma.membership.deleteMany({ where: { userId: member.id, groupId: community.id } })
    expect(rows(await listNearby(member, community.slug))).toEqual(['Neighbor · Asheville, NC · 5'])
    // Once in it, the neighbor reads the others near it, and is listed no more.
    await createMembership(neighbor.id, community.id, 'member')
    await createPerson({ name: 'Tess Trial', zip: '28803', state: 'NC', standing: 'trial' })
    expect(rows(await listNearby(neighbor, community.slug))).toEqual([
      'Tess T. · Asheville, NC · 5',
      'Member · Weaverville, NC · 10',
    ])
    expect(rows(await listNearby(creator, community.slug))).not.toContain(
      'Neighbor · Asheville, NC · 5',
    )
  })

  it('says to its own people that nobody is near it, as an empty list', async () => {
    await createMembership(neighbor.id, community.id, 'member')
    expect(await listNearby(member, community.slug)).toEqual([])
    expect(await listNearby(admin, community.slug)).toEqual([])
  })

  it('lists nobody of a national team, a hidden team or one without a place, nor to whoever is not in the hub', async () => {
    expect(await listNearby(teamLead, comms.slug)).toBeNull()
    const outside = await createPerson({ standing: 'signed_up', zip: '28806', state: 'NC' })
    await createMembership(outside.id, community.id, 'member')
    expect(await listNearby(outside, community.slug)).toBeNull()
    await prisma.group.update({ where: { id: community.id }, data: { hidden: true } })
    expect(await listNearby(member, community.slug)).toBeNull()
    // Without a ZIP code it stands at its town's point (rule 54); with neither, nowhere.
    await prisma.group.update({ where: { id: community.id }, data: { hidden: false, zip: null } })
    expect(rows(await listNearby(member, community.slug))).toEqual(['Neighbor · Asheville, NC · 5'])
    await prisma.group.update({ where: { id: community.id }, data: { place: '' } })
    expect(await listNearby(member, community.slug)).toBeNull()
  })
})
