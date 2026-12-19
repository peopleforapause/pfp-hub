import { beforeEach, describe, expect, it } from 'vitest'
import { createGroup, createMembership, createPerson } from '@/test/factories'
import {
  getManaged,
  moveProject,
  removeGroup,
  setLead,
  updateContent,
  updateSettings,
} from './manage'
import {
  addMember,
  applyTo,
  decide,
  joinOpen,
  leave,
  listMembers,
  removeMember,
  undoDecision,
} from './memberships'
import { getChannel } from './messages'
import type { Person } from './people'
import { prisma } from './prisma'
import { getProject, listOwnTeams } from './projects'
import { asMember } from './rules'
import { createSubTeam, getTeam, listTeams } from './teams'

// Rule 76 (data/rules.ts; the vault's item "let hub teams have sub-teams, one level deep"), on a
// small world: the Comms team, a national team that its lead and one more member are in; the
// Greenville group, a local group, with its lead; an admin in neither; and somebody in the hub
// who is in nothing.

let admin: Person, teamLead: Person, member: Person, groupLead: Person, outsider: Person
let comms: { id: string; slug: string }, greenville: { id: string; slug: string }

const NEW = { name: 'Social media', description: 'Our accounts.' }

/** The person's status in a team, or null. */
async function statusIn(person: Person, team: { id: string }) {
  const row = await prisma.membership.findUnique({
    where: { userId_groupId: { userId: person.id, groupId: team.id } },
  })
  return row && { status: row.status, trial: row.trial }
}

/** The Comms team's sub-team "Social media", made by its lead. */
async function socialMedia() {
  const made = await createSubTeam(teamLead, comms.slug, NEW)
  return prisma.group.findUniqueOrThrow({ where: { id: made!.id } })
}

beforeEach(async () => {
  admin = await createPerson({ name: 'Admin', isAdmin: true })
  teamLead = await createPerson({ name: 'Team Lead' })
  member = await createPerson({ name: 'Member' })
  groupLead = await createPerson({ name: 'Group Lead' })
  outsider = await createPerson({ name: 'Outsider' })
  comms = await createGroup({ kind: 'national_team', name: 'Comms team', leadId: teamLead.id })
  await createMembership(teamLead.id, comms.id, 'member')
  await createMembership(member.id, comms.id, 'member')
  greenville = await createGroup({
    kind: 'local_group',
    byApplication: false,
    name: 'Greenville for a Pause',
    leadId: groupLead.id,
  })
  await createMembership(groupLead.id, greenville.id, 'member')
})

describe('rule 76: a national team or a local group has sub-teams, one level deep', () => {
  it('lets whoever leads the team, and admins, add one, led by whoever added it', async () => {
    const made = await createSubTeam(teamLead, comms.slug, NEW)
    expect(made).toMatchObject({ kind: 'sub_team', slug: 'social-media' })
    const row = await prisma.group.findUniqueOrThrow({ where: { id: made!.id } })
    // Joined as its parent is: a national team's by application.
    expect(row).toMatchObject({
      kind: 'sub_team',
      parentId: comms.id,
      leadId: teamLead.id,
      byApplication: true,
      description: 'Our accounts.',
    })
    expect(await statusIn(teamLead, row)).toEqual({ status: 'member', trial: false })
    // The same form sent twice is the one sub-team.
    expect(await createSubTeam(teamLead, comms.slug, NEW)).toEqual(made)
    // A local group's is joined with one click.
    const outreach = await createSubTeam(groupLead, greenville.slug, { ...NEW, name: 'Outreach' })
    expect(await prisma.group.findUniqueOrThrow({ where: { id: outreach!.id } })).toMatchObject({
      parentId: greenville.id,
      byApplication: false,
    })
    // An admin who is in neither is in the sub-team they add, and so in its parent.
    const press = await createSubTeam(admin, comms.slug, { ...NEW, name: 'Press' })
    expect(await statusIn(admin, press!)).toEqual({ status: 'member', trial: false })
    expect(await statusIn(admin, comms)).toEqual({ status: 'member', trial: false })
  })

  it('adds none for anybody else, none to a local circle, and none to a sub-team', async () => {
    expect(await createSubTeam(member, comms.slug, NEW)).toBeNull()
    expect(await createSubTeam(groupLead, comms.slug, NEW)).toBeNull()
    const circle = await createGroup({ kind: 'local_community', byApplication: false })
    expect(await createSubTeam(admin, circle.slug, NEW)).toBeNull()
    const made = await socialMedia()
    expect(await createSubTeam(teamLead, made.slug, { ...NEW, name: 'Deeper' })).toBeNull()
    expect(await createSubTeam(admin, made.slug, { ...NEW, name: 'Deeper' })).toBeNull()
    expect(await prisma.group.count({ where: { kind: 'sub_team' } })).toBe(1)
    // Nor does the database take one there (the trigger `sub_team_parent_kind`).
    const under = (parentId: string) =>
      prisma.group.create({ data: { kind: 'sub_team', name: 'Deeper', slug: 'deeper', parentId } })
    await expect(under(circle.id)).rejects.toThrow()
    await expect(under(made.id)).rejects.toThrow()
    await expect(
      prisma.group.update({ where: { id: comms.id }, data: { kind: 'project' } }),
    ).rejects.toThrow()
    // Its page offers it to whoever adds one, and to nobody else.
    expect(await getTeam(teamLead, comms.slug)).toMatchObject({ addsSubTeams: true })
    expect(await getTeam(admin, comms.slug)).toMatchObject({ addsSubTeams: true })
    expect(await getTeam(member, comms.slug)).toMatchObject({ addsSubTeams: false })
    expect(await getTeam(admin, made.slug)).toMatchObject({ addsSubTeams: false })
  })

  it('lets a member of the parent join with one click, and whoever else gets in as the parent is got into', async () => {
    const made = await socialMedia()
    expect(await getTeam(member, made.slug)).toMatchObject({ way: 'join' })
    expect(await getTeam(outsider, made.slug)).toMatchObject({ way: 'apply' })
    expect(await joinOpen(outsider, made.slug)).toBeNull()
    expect(await joinOpen(member, made.slug)).toMatchObject({ slug: made.slug })
    expect(await statusIn(member, made)).toEqual({ status: 'member', trial: false })
    // Its lead, or the parent's, accepts an application: a trial team member of both.
    expect(await applyTo(outsider, made.id, 'Please')).not.toBeNull()
    expect(await statusIn(outsider, comms)).toBeNull()
    const waiting = await prisma.membership.findFirstOrThrow({
      where: { userId: outsider.id, groupId: made.id },
    })
    expect(await decide(member, waiting.id, 'member')).toBeNull()
    expect(await decide(teamLead, waiting.id, 'member')).toMatchObject({ status: 'member' })
    expect(await statusIn(outsider, made)).toEqual({ status: 'member', trial: true })
    expect(await statusIn(outsider, comms)).toEqual({ status: 'member', trial: true })
    // Under a local group, one click puts anybody into both.
    const outreach = await createSubTeam(groupLead, greenville.slug, { ...NEW, name: 'Outreach' })
    expect(await getTeam(outsider, outreach!.slug)).toMatchObject({ way: 'join' })
    expect(await joinOpen(outsider, outreach!.slug)).not.toBeNull()
    expect(await statusIn(outsider, greenville)).toEqual({ status: 'member', trial: false })
  })

  it('settles an application to the parent with the sub-team’s acceptance', async () => {
    const made = await socialMedia()
    await applyTo(outsider, comms.id, 'To Comms')
    await applyTo(outsider, made.id, 'To social media')
    const waiting = await prisma.membership.findFirstOrThrow({
      where: { userId: outsider.id, groupId: made.id },
    })
    await decide(teamLead, waiting.id, 'member')
    expect(await statusIn(outsider, comms)).toEqual({ status: 'member', trial: true })
  })

  it('lets the parent’s lead manage it and name its lead, and nobody else but admins', async () => {
    const made = await socialMedia()
    await joinOpen(member, made.slug)
    expect(await setLead(member, made.id, member.id)).toBe(false)
    expect(await setLead(teamLead, made.id, member.id)).toBe(true)
    expect(await prisma.group.findUniqueOrThrow({ where: { id: made.id } })).toMatchObject({
      leadId: member.id,
    })
    // Its lead now, the parent's lead still manages it; the sub-team's lead manages no parent.
    expect(await getTeam(teamLead, made.slug)).toMatchObject({ canManage: true, access: 'member' })
    expect(await updateContent(teamLead, made.id, { description: 'Ours' })).toBe(true)
    expect(await getTeam(member, comms.slug)).toMatchObject({ canManage: false })
    expect(await updateContent(member, comms.id, { description: 'Mine' })).toBe(false)
    // The parent's lead names no lead of the parent itself.
    expect(await setLead(teamLead, comms.id, member.id)).toBe(false)
  })

  it('ends a member’s sub-teams with their membership of the parent, and keeps the parent when they leave a sub-team', async () => {
    const made = await socialMedia()
    await joinOpen(member, made.slug)
    expect(await getTeam(member, comms.slug)).toMatchObject({
      leave: 'member',
      alsoLeaves: ['Social media'],
    })
    expect(await leave(member, made.slug, 'member')).not.toBeNull()
    expect(await statusIn(member, comms)).toEqual({ status: 'member', trial: false })
    await joinOpen(member, made.slug)
    expect(await leave(member, comms.slug, 'member')).not.toBeNull()
    expect(await statusIn(member, made)).toBeNull()
    // Removed from the parent, too; and an application to a sub-team goes with it.
    await createMembership(member.id, comms.id, 'member')
    await joinOpen(member, made.slug)
    expect(await removeMember(teamLead, comms.id, member.id)).toBe(true)
    expect(await statusIn(member, made)).toBeNull()
    await createMembership(member.id, comms.id, 'member')
    await createMembership(member.id, made.id, 'pending')
    expect(await removeMember(teamLead, comms.id, member.id)).toBe(true)
    expect(await statusIn(member, made)).toBeNull()
  })

  it('keeps the lead of a sub-team in the parent until someone else leads it', async () => {
    const made = await socialMedia()
    await joinOpen(member, made.slug)
    await setLead(teamLead, made.id, member.id)
    expect(await getTeam(member, comms.slug)).toMatchObject({
      leave: 'lead',
      leads: 'Social media',
    })
    expect(await leave(member, comms.slug, 'member')).toBeNull()
    expect(await removeMember(teamLead, comms.id, member.id)).toBe(false)
    // Manage offers no Remove beside them.
    expect(
      (await listMembers(teamLead, comms.id))?.find(({ id }) => id === member.id),
    ).toMatchObject({ leadsSubTeam: true })
    expect(await statusIn(member, comms)).toEqual({ status: 'member', trial: false })
  })

  it('lists it after its parent among the person’s own teams alone, names it on the parent’s card and page, and hides it with its parent', async () => {
    const made = await socialMedia()
    await joinOpen(member, made.slug)
    const lists = await listTeams(outsider)
    expect(lists.national.map(({ slug }) => slug)).toEqual([comms.slug])
    expect(lists.national[0]).toMatchObject({ subTeams: ['Social media'] })
    expect((await listTeams(member)).yours.map(({ slug }) => slug)).toEqual([comms.slug, made.slug])
    const page = await getTeam(outsider, comms.slug)
    expect(page?.subTeamCards?.map(({ slug }) => slug)).toEqual([made.slug])
    // Its people below its name, apart from the team's own (since 2026-12-19).
    expect(page?.members.map(({ id }) => id)).toEqual([teamLead.id])
    expect(page?.subTeamMembers).toMatchObject([
      {
        name: 'Social media',
        slug: made.slug,
        members: [
          { id: teamLead.id, access: 'lead' },
          { id: member.id, access: 'member' },
        ],
      },
    ])
    expect(await getTeam(outsider, made.slug)).toMatchObject({
      parent: { slug: comms.slug, name: 'Comms team' },
    })
    // Where it stands alone, it says whose it is.
    expect(await listOwnTeams(member)).toContainEqual({
      slug: made.slug,
      name: 'Comms team › Social media',
    })
    // Hidden with its parent, but to whoever manages it.
    await updateSettings(admin, comms.id, { hidden: true })
    expect(await getTeam(outsider, made.slug)).toBeNull()
    expect(await getTeam(teamLead, made.slug)).not.toBeNull()
  })

  it('lists on the parent’s page its own people, then each sub-team’s below its name, each by its own lead and roles (since 2026-12-19)', async () => {
    const made = await socialMedia()
    const press = await createSubTeam(teamLead, comms.slug, { name: 'Press', description: '' })
    const [holder, quiet, solo, writer] = await Promise.all(
      ['Holder', 'Quiet', 'Solo', 'Writer'].map((name) => createPerson({ name })),
    )
    for (const one of [holder, quiet, solo, writer]) {
      await createMembership(one.id, comms.id, 'member')
    }
    await joinOpen(member, made.slug)
    await joinOpen(writer, made.slug)
    for (const one of [holder, quiet, writer]) await joinOpen(one, press!.slug)
    expect(await setLead(teamLead, made.id, member.id)).toBe(true)
    const role = (groupId: string, name: string, ...people: Person[]) =>
      prisma.role.create({
        data: { groupId, name, holders: { create: people.map(({ id }) => ({ userId: id })) } },
      })
    await role(comms.id, 'Editor', holder)
    await role(made.id, 'Poster', writer)
    const listed = async (person: Person) => {
      const page = await getTeam(person, comms.slug)
      return [
        page?.members.map(({ id, roles }) => [id, roles.map(({ name }) => name)]),
        page?.subTeamMembers.map(({ name, members }) => [
          name,
          members.map(({ id, access, roles }) => [id, access, roles.map(({ name }) => name)]),
        ]),
      ]
    }
    // The team's own: its lead, whoever holds one of its roles, whoever is in no sub-team. Someone
    // in two stands below each, with what they are there; the size counts each person once.
    expect(await listed(outsider)).toEqual([
      [
        [teamLead.id, []],
        [holder.id, ['Editor']],
        [solo.id, []],
      ],
      [
        [
          'Press',
          [
            [teamLead.id, 'lead', []],
            [holder.id, 'member', []],
            [quiet.id, 'member', []],
            [writer.id, 'member', []],
          ],
        ],
        [
          'Social media',
          [
            [member.id, 'lead', []],
            [writer.id, 'member', ['Poster']],
            [teamLead.id, 'member', []],
          ],
        ],
      ],
    ])
    expect((await getTeam(outsider, comms.slug))?.size).toBe(6)
    // Whoever may not see a sub-team finds its people among the team's own, but in another one.
    await prisma.group.update({ where: { id: press!.id }, data: { hidden: true } })
    const [own, below] = await listed(outsider)
    expect(own).toEqual([
      [teamLead.id, []],
      [holder.id, ['Editor']],
      [quiet.id, []],
      [solo.id, []],
    ])
    expect(below?.map(([name]) => name)).toEqual(['Social media'])
    expect((await listed(teamLead))[1]?.map(([name]) => name)).toEqual(['Press', 'Social media'])
    // A sub-team's own page lists its people alone, by its lead and roles.
    expect((await getTeam(outsider, made.slug))?.members.map(({ id }) => id)).toEqual([
      member.id,
      writer.id,
      teamLead.id,
    ])
    expect((await getTeam(outsider, made.slug))?.subTeamMembers).toEqual([])
  })

  it('shows below a sub-team’s name the roles of whoever is outside the hub to its own people alone (rule 53)', async () => {
    const made = await socialMedia()
    const invited = await createPerson({ name: 'Invited', standing: 'invited' })
    // Into the sub-team, and with that into Comms.
    await createMembership(invited.id, made.id, 'member')
    await prisma.role.create({
      data: { groupId: made.id, name: 'Poster', holders: { create: [{ userId: invited.id }] } },
    })
    const rolesOf = async (person: Person) =>
      (await getTeam(person, comms.slug))?.subTeamMembers[0].members
        .filter(({ id }) => id === invited.id)
        .map(({ roles }) => roles.map(({ name }) => name))
    // Comms' own people read them in the list, but for the sub-team's role nobody else outside it.
    expect(await rolesOf(member)).toEqual([[]])
    expect(await rolesOf(outsider)).toEqual([])
    expect(await rolesOf(teamLead)).toEqual([['Poster']])
    expect(await rolesOf(admin)).toEqual([['Poster']])
    await joinOpen(member, made.slug)
    expect(await rolesOf(member)).toEqual([['Poster']])
  })

  it('shows Sub-teams on every national team and local group, none yet too, and on no local circle or sub-team', async () => {
    expect(await getTeam(outsider, comms.slug)).toMatchObject({ subTeamCards: [] })
    expect(await getTeam(outsider, greenville.slug)).toMatchObject({ subTeamCards: [] })
    const circle = await createGroup({ kind: 'local_community', byApplication: false })
    expect(await getTeam(admin, circle.slug)).toMatchObject({
      subTeamCards: null,
      addsSubTeams: false,
    })
    const made = await socialMedia()
    expect(await getTeam(teamLead, made.slug)).toMatchObject({ subTeamCards: null })
  })

  it('lets the parent’s lead manage the sub-team’s projects, as its own lead does', async () => {
    const made = await socialMedia()
    await joinOpen(member, made.slug)
    await setLead(teamLead, made.id, member.id)
    const project = await createGroup({ teamId: made.id, byApplication: false, listed: false })
    expect(await getManaged(teamLead, { id: project.id })).toMatchObject({ manages: true })
    expect(await updateContent(teamLead, project.id, { description: 'Ours' })).toBe(true)
    expect(await getManaged(member, { id: project.id })).toMatchObject({ manages: true })
    // A member of the parent who leads neither manages nothing of it.
    const other = await createPerson({ name: 'Other' })
    await createMembership(other.id, comms.id, 'member')
    expect(await getManaged(other, { id: project.id })).toBeNull()
    expect(await updateContent(other, project.id, { description: 'Mine' })).toBe(false)
  })

  it('moves a project within its family, its members into the team it moves to, and nowhere else', async () => {
    const made = await socialMedia()
    const other = await createPerson({ name: 'Other' })
    await createMembership(other.id, comms.id, 'member')
    // A project of Comms that the member created, the other member is in too.
    const project = await createGroup({
      teamId: comms.id,
      creatorId: member.id,
      byApplication: false,
      listed: false,
    })
    await createMembership(member.id, project.id, 'member')
    await createMembership(other.id, project.id, 'member')
    expect(await getManaged(member, { id: project.id })).toMatchObject({
      family: [
        { slug: comms.slug, name: 'Comms team' },
        { slug: made.slug, name: 'Comms team › Social media' },
      ],
    })
    // Whoever does not manage it, out of the family, and the team it is in: nothing.
    expect(await moveProject(other, project.id, made.slug)).toBe(false)
    expect(await moveProject(member, project.id, greenville.slug)).toBe(false)
    expect(await moveProject(member, project.id, comms.slug)).toBe(false)
    // Into the sub-team: its members are in that with it.
    expect(await moveProject(member, project.id, made.slug)).toBe(true)
    expect(await prisma.group.findUniqueOrThrow({ where: { id: project.id } })).toMatchObject({
      teamId: made.id,
    })
    expect(await statusIn(member, made)).toEqual({ status: 'member', trial: false })
    expect(await statusIn(other, made)).toEqual({ status: 'member', trial: false })
    expect(await statusIn(teamLead, made)).toEqual({ status: 'member', trial: false })
    // And back up to the parent, which they are all in.
    expect(await moveProject(teamLead, project.id, comms.slug)).toBe(true)
    expect(await prisma.group.findUniqueOrThrow({ where: { id: project.id } })).toMatchObject({
      teamId: comms.id,
    })
    // A team without sub-teams has no family to move among; a starter project never moves.
    const ours = await createGroup({ teamId: greenville.id, byApplication: false, listed: false })
    expect(await getManaged(groupLead, { id: ours.id })).toMatchObject({ family: null })
    const starter = await createGroup({
      teamId: comms.id,
      starter: true,
      byApplication: false,
      listed: false,
    })
    expect(await getManaged(admin, { id: starter.id })).toMatchObject({ family: null })
    expect(await moveProject(admin, starter.id, made.slug)).toBe(false)
    // A hidden sub-team is no place for whoever may not see it.
    const hidden = await createSubTeam(admin, comms.slug, { ...NEW, name: 'Hidden' })
    await updateSettings(admin, hidden!.id, { hidden: true })
    expect(await moveProject(member, project.id, hidden!.slug)).toBe(false)
  })

  it('keeps a sub-team’s lead in the parent through Undo there, and takes back with Undo in a sub-team what its acceptance did in the parent', async () => {
    const made = await socialMedia()
    await joinOpen(member, made.slug)
    await setLead(teamLead, made.id, member.id)
    const own = await prisma.membership.findFirstOrThrow({
      where: { userId: member.id, groupId: comms.id },
    })
    expect(await undoDecision(teamLead, own.id)).toBeNull()
    expect(await undoDecision(admin, own.id)).toBeNull()
    expect(await statusIn(member, comms)).toEqual({ status: 'member', trial: false })
    // Accepted from outside, then Undo: the parent's membership it made goes; Reject then
    // leaves them outside both, and one click lets them into neither.
    await applyTo(outsider, made.id, 'Please')
    const waiting = await prisma.membership.findFirstOrThrow({
      where: { userId: outsider.id, groupId: made.id },
    })
    await decide(teamLead, waiting.id, 'member')
    expect(await statusIn(outsider, comms)).toEqual({ status: 'member', trial: true })
    expect(await undoDecision(teamLead, waiting.id)).not.toBeNull()
    expect(await statusIn(outsider, made)).toEqual({ status: 'pending', trial: false })
    expect(await statusIn(outsider, comms)).toBeNull()
    await decide(teamLead, waiting.id, 'rejected')
    expect(await getTeam(outsider, made.slug)).toMatchObject({ way: 'apply' })
    expect(await joinOpen(outsider, made.slug)).toBeNull()
    // Who was in the parent before stays in it.
    const other = await createPerson({ name: 'Other' })
    await createMembership(other.id, comms.id, 'member')
    const theirs = await createMembership(other.id, made.id, 'pending')
    await decide(teamLead, theirs.id, 'member')
    expect(await undoDecision(teamLead, theirs.id)).not.toBeNull()
    expect(await statusIn(other, comms)).toEqual({ status: 'member', trial: false })
    // An application to the parent that the acceptance settled waits again.
    const third = await createPerson({ name: 'Third' })
    await applyTo(third, comms.id, 'To Comms')
    const third2 = await applyTo(third, made.id, 'To social media')
    expect(third2).not.toBeNull()
    const toMade = await prisma.membership.findFirstOrThrow({
      where: { userId: third.id, groupId: made.id },
    })
    await decide(teamLead, toMade.id, 'member')
    expect(await statusIn(third, comms)).toEqual({ status: 'member', trial: true })
    await undoDecision(teamLead, toMade.id)
    expect(await statusIn(third, comms)).toEqual({ status: 'pending', trial: false })
  })

  it('keeps a trial in a sub-team through a Join, and writes the parent on a rejected application and on Add a member', async () => {
    const made = await socialMedia()
    await applyTo(outsider, made.id, 'Please')
    const waiting = await prisma.membership.findFirstOrThrow({
      where: { userId: outsider.id, groupId: made.id },
    })
    await decide(teamLead, waiting.id, 'member')
    expect(await joinOpen(outsider, made.slug)).not.toBeNull()
    expect(await statusIn(outsider, made)).toEqual({ status: 'member', trial: true })
    // Rejected by the parent, then accepted into its sub-team: in both.
    const other = await createPerson({ name: 'Other' })
    await applyTo(other, comms.id, 'To Comms')
    const toComms = await prisma.membership.findFirstOrThrow({
      where: { userId: other.id, groupId: comms.id },
    })
    await decide(teamLead, toComms.id, 'rejected')
    await applyTo(other, made.id, 'To social media')
    const toMade = await prisma.membership.findFirstOrThrow({
      where: { userId: other.id, groupId: made.id },
    })
    await decide(teamLead, toMade.id, 'member')
    expect(await statusIn(other, comms)).toEqual({ status: 'member', trial: true })
    // Added by an admin: in the parent with it.
    const third = await createPerson({ name: 'Third' })
    expect(await addMember(admin, made.id, third.id)).not.toBeNull()
    expect(await statusIn(third, comms)).toMatchObject({ status: 'member' })
  })

  it('lets an admin who sees the hub as a member add no sub-team and name no lead', async () => {
    const made = await socialMedia()
    await joinOpen(member, made.slug)
    expect(await createSubTeam(asMember(admin), comms.slug, { ...NEW, name: 'Press' })).toBeNull()
    expect(await setLead(asMember(admin), made.id, member.id)).toBe(false)
  })

  it('names as lead of a sub-team, for the parent’s lead, only someone in the hub', async () => {
    const made = await socialMedia()
    const away = await createPerson({ name: 'Away', standing: 'signed_up' })
    await createMembership(away.id, comms.id, 'member')
    await createMembership(away.id, made.id, 'member')
    expect(await setLead(teamLead, made.id, away.id)).toBe(false)
    expect(await setLead(admin, made.id, away.id)).toBe(true)
  })

  it('hides a sub-team’s project with a hidden parent, and takes nobody into its sub-teams', async () => {
    const made = await socialMedia()
    const project = await createGroup({ teamId: made.id, byApplication: false, listed: false })
    await updateSettings(admin, comms.id, { hidden: true })
    expect(await getProject(member, project.slug)).toBeNull()
    expect(await joinOpen(member, made.slug)).toBeNull()
    expect(await applyTo(outsider, made.id, 'Please')).toBeNull()
    expect(await getProject(teamLead, project.slug)).not.toBeNull()
  })

  it('ends a sub-team’s project, task and role with the membership of the parent', async () => {
    const made = await socialMedia()
    await joinOpen(member, made.slug)
    const project = await createGroup({ teamId: made.id, byApplication: false, listed: false })
    await createMembership(member.id, project.id, 'member')
    const task = await prisma.task.create({
      data: {
        groupId: project.id,
        position: 0,
        title: 'Post',
        people: { create: { userId: member.id } },
      },
    })
    const role = await prisma.role.create({ data: { groupId: made.id, name: 'Editor' } })
    await prisma.roleHolder.create({
      data: { roleId: role.id, userId: member.id, groupId: made.id },
    })
    expect(await removeMember(teamLead, comms.id, member.id)).toBe(true)
    expect(await statusIn(member, project)).toBeNull()
    expect(await prisma.taskPerson.count({ where: { taskId: task.id } })).toBe(0)
    expect(await prisma.roleHolder.count({ where: { roleId: role.id } })).toBe(0)
  })

  it('goes with its parent, with its projects', async () => {
    const made = await socialMedia()
    const project = await createGroup({ teamId: made.id, byApplication: false, listed: false })
    expect(await removeGroup(admin, comms.id)).not.toBeNull()
    expect(await prisma.group.count({ where: { id: { in: [made.id, project.id] } } })).toBe(0)
  })

  it('lets the parent’s lead read the sub-team’s channel, and nobody else outside it', async () => {
    const made = await socialMedia()
    await joinOpen(member, made.slug)
    await setLead(teamLead, made.id, member.id)
    await prisma.membership.deleteMany({ where: { userId: teamLead.id, groupId: made.id } })
    expect(await getChannel(teamLead, made.id)).not.toBeNull()
    const other = await createPerson({ name: 'Other' })
    await createMembership(other.id, comms.id, 'member')
    expect(await getChannel(other, made.id)).toBeNull()
  })

  it('takes a waiting application out of a project that moves to a team its applicant is not in', async () => {
    const made = await socialMedia()
    const other = await createPerson({ name: 'Other' })
    await createMembership(other.id, comms.id, 'member')
    const project = await createGroup({ teamId: comms.id, byApplication: false, listed: false })
    await createMembership(other.id, project.id, 'pending')
    expect(await moveProject(teamLead, project.id, made.slug)).toBe(true)
    expect(await statusIn(other, project)).toBeNull()
    expect(await statusIn(other, made)).toBeNull()
  })
})
