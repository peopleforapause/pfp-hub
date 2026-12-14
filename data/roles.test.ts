import { beforeEach, describe, expect, it } from 'vitest'
import { roleCardLabel } from '@/lib/format'
import { historyNaming } from '@/test/history'
import { createGroup, createMembership, createPerson, secondsAgo } from '@/test/factories'
import { deletePersonRow, personToDelete } from './deletion'
import { addRole, getManaged, removeRole, updateRole, updateSettings } from './manage'
import { leave, listWaiting, removeMember, undoDecision } from './memberships'
import { getChannel } from './messages'
import type { Person } from './people'
import { prisma } from './prisma'
import { countAllWaiting } from './requests'
import {
  applyForRole,
  claimRole,
  decideOnRole,
  giveRoleBack,
  listRoleApplications,
  withdrawFromRole,
} from './roles'
import { getRole, getTeam } from './teams'

// Rule 73 (data/rules.ts; since 2026-12-14): what a team's members do with its roles, on a small
// world: a national team with its lead, two members, one on trial, and somebody who waits to get
// in; a local circle, which has no lead; an admin who is in neither; and somebody in no team.

let admin: Person, teamLead: Person, member: Person, trial: Person
let waiting: Person, outsider: Person
let comms: { id: string; slug: string }, circle: { id: string; slug: string }

/** A role of a team, which nobody holds and members claim, unless the test says otherwise. */
const role = (
  name: string,
  data: { several?: boolean; byApplication?: boolean; team?: { id: string } } = {},
  ...holders: Person[]
) => {
  const { team = comms, ...set } = data
  return prisma.role.create({
    data: {
      ...{ groupId: team.id, name, ...set },
      holders: { create: holders.map(({ id }) => ({ userId: id })) },
    },
  })
}

/** Who holds a role, by name. */
const holders = async ({ id }: { id: string }) =>
  (
    await prisma.roleHolder.findMany({
      where: { roleId: id },
      select: { membership: { select: { user: { select: { name: true } } } } },
    })
  )
    .map(({ membership }) => membership.user.name)
    .sort()

/** Who waits for a role, by name. */
const applicants = async ({ id }: { id: string }) =>
  (
    await prisma.roleApplication.findMany({
      where: { roleId: id },
      select: { membership: { select: { user: { select: { name: true } } } } },
    })
  )
    .map(({ membership }) => membership.user.name)
    .sort()

/**
 * What the role's page has for each of these people to do; its card on the team's page, which
 * stands there while it is open, says the same.
 */
const ways = async (one: { id: string }, people: Person[], slug = 'comms') =>
  Promise.all(
    people.map(async (person) => {
      const page = await getRole(person, slug, one.id)
      const card = (await getTeam(person, slug))?.openRoles.find(({ id }) => id === one.id)
      expect(card?.way).toBe(page?.open ? page.way : undefined)
      return page?.way
    }),
  )

/** What the button on the role's card says to each of these people (`roleCardLabel`). */
const buttons = async (one: { id: string }, people: Person[], slug = 'comms') =>
  Promise.all(
    people.map(async (person) => {
      const team = (await getTeam(person, slug))!
      return roleCardLabel(team.openRoles.find(({ id }) => id === one.id)!.way, team.way)
    }),
  )

beforeEach(async () => {
  admin = await createPerson({ name: 'Ada Admin', isAdmin: true, email: 'ada@example.com' })
  teamLead = await createPerson({ name: 'Lea Lead', email: 'lea@example.com' })
  member = await createPerson({ name: 'Mia Member', email: 'mia@example.com' })
  trial = await createPerson({ name: 'Tom Trial' })
  waiting = await createPerson({ name: 'Wes Waiting' })
  outsider = await createPerson({ name: 'Ola Outsider' })
  comms = await createGroup({
    kind: 'national_team',
    name: 'Comms team',
    slug: 'comms',
    leadId: teamLead.id,
  })
  for (const { id } of [teamLead, member, trial]) await createMembership(id, comms.id, 'member')
  await prisma.membership.updateMany({ where: { userId: trial.id }, data: { trial: true } })
  await createMembership(waiting.id, comms.id, 'pending', 'Please')
  circle = await createGroup({
    kind: 'local_community',
    byApplication: false,
    name: 'Boise circle',
    slug: 'boise',
  })
  await createMembership(member.id, circle.id, 'member')
})

describe('rule 73: a team’s members claim its open roles', () => {
  it('lets a member of the team, one on trial too, claim an open role with one click, and nobody else', async () => {
    const press = await role('Press officer')
    expect(await ways(press, [member, trial, teamLead])).toEqual(['claim', 'claim', 'claim'])
    // Whoever is not in the team, an admin, or somebody whose application to it waits: into it first.
    expect(await ways(press, [admin, waiting, outsider])).toEqual(['team', 'team', 'team'])
    for (const person of [admin, waiting, outsider]) {
      expect(await claimRole(person, press.id)).toBeNull()
    }
    expect(await holders(press)).toEqual([])

    expect(await claimRole(trial, press.id)).toEqual({ slug: 'comms' })
    expect(await holders(press)).toEqual(['Tom Trial'])
    // It was for one person, and is open no more.
    expect(await ways(press, [trial, member, outsider])).toEqual(['held', null, null])
    expect(await claimRole(member, press.id)).toBeNull()
    expect(await claimRole(trial, press.id)).toBeNull()
    expect(await holders(press)).toEqual(['Tom Trial'])
  })

  it('says on the role’s card on the team’s page what its page has one do (since 2026-12-14)', async () => {
    const writer = await role('Writer', { several: true })
    const press = await role('Press officer', { byApplication: true })
    const note = await role('Note taker', { team: circle })
    const people = [member, trial, teamLead]
    expect(await buttons(writer, people)).toEqual(['View & claim', 'View & claim', 'View & claim'])
    // Whoever manages the team claims one by application too.
    expect(await buttons(press, people)).toEqual(['View & apply', 'View & apply', 'View & claim'])
    // Outside the team, its way in, whatever the role's; none while an application to it waits.
    for (const one of [writer, press]) {
      expect(await buttons(one, [outsider, admin, waiting])).toEqual([
        'View & apply',
        'View & join',
        null,
      ])
    }
    expect(await buttons(note, [outsider, member], 'boise')).toEqual([
      'View & join',
      'View & claim',
    ])
    // Theirs, or an application of theirs for it waits: nothing to press.
    await claimRole(member, writer.id)
    await applyForRole(member, press.id, 'I wrote for our paper.')
    expect(await ways(writer, [member])).toEqual(['held'])
    expect(await ways(press, [member])).toEqual(['waiting'])
    expect(await buttons(writer, [member, trial])).toEqual([null, 'View & claim'])
    expect(await buttons(press, [member, trial])).toEqual([null, 'View & apply'])
  })

  it('takes one that is open to more people for as many as claim it', async () => {
    const writer = await role('Writer', { several: true }, teamLead)
    expect(await ways(writer, [teamLead, member])).toEqual(['held', 'claim'])
    expect(await claimRole(member, writer.id)).not.toBeNull()
    expect(await claimRole(trial, writer.id)).not.toBeNull()
    expect(await holders(writer)).toEqual(['Lea Lead', 'Mia Member', 'Tom Trial'])
    expect(await ways(writer, [member, outsider])).toEqual(['held', 'team'])
  })

  it('gives a role for one person to one of two who claim it at once', async () => {
    const press = await role('Press officer')
    const claims = await Promise.all([member, trial].map((one) => claimRole(one, press.id)))
    expect(claims.filter(Boolean)).toHaveLength(1)
    expect(await holders(press)).toHaveLength(1)
  })

  it('lets whoever holds one give it back, also one they were given, and nobody else', async () => {
    const press = await role('Press officer', { byApplication: true }, member)
    for (const person of [trial, teamLead, admin, outsider]) {
      expect(await giveRoleBack(person, press.id)).toBeNull()
    }
    expect(await holders(press)).toEqual(['Mia Member'])
    expect(await giveRoleBack(member, press.id)).toEqual({ slug: 'comms' })
    expect(await holders(press)).toEqual([])
    expect(await giveRoleBack(member, press.id)).toBeNull()
  })

  it('says so in the team’s channel, for its lead, who is emailed nothing else', async () => {
    const press = await role('Press officer')
    await claimRole(member, press.id)
    // As it was named then.
    await updateRole(teamLead, press.id, { name: 'Press lead' })
    await giveRoleBack(member, press.id)
    const lines = async (person: Person) =>
      (await getChannel(person, comms.id))!.messages.flatMap(({ line, task }) =>
        line && 'role' in line
          ? [[line.kind, line.about.name, line.role, line.forMe, task] as const]
          : [],
      )
    expect(await lines(teamLead)).toEqual([
      ['role_claimed', 'Mia Member', 'Press officer', true, null],
      ['role_given_back', 'Mia Member', 'Press lead', true, null],
    ])
    expect(await lines(trial)).toEqual([
      ['role_claimed', 'Mia M.', 'Press officer', false, null],
      ['role_given_back', 'Mia M.', 'Press lead', false, null],
    ])
    // What nobody did is no line.
    await claimRole(outsider, press.id)
    await giveRoleBack(trial, press.id)
    expect(await lines(trial)).toHaveLength(2)
  })

  it('has none of it for a role of a hidden team, but for whoever manages it', async () => {
    const press = await role('Press officer')
    const apply = await role('Video editor', { byApplication: true })
    await updateSettings(admin, comms.id, { hidden: true })
    expect(await claimRole(member, press.id)).toBeNull()
    expect(await applyForRole(member, apply.id, 'Me')).toBeNull()
    expect(await claimRole(teamLead, press.id)).not.toBeNull()
  })
})

describe('rule 73: or apply for them, where whoever manages the team set it so', () => {
  it('starts a new role with claiming, and lets whoever manages the team change it', async () => {
    const NEW = { name: 'Press officer', description: '', holders: [], several: false }
    expect(await addRole(teamLead, comms.id, NEW)).toBe(true)
    const press = await prisma.role.findFirstOrThrow()
    expect(press.byApplication).toBe(false)
    expect(await updateRole(member, press.id, { byApplication: true })).toBeNull()
    expect(await updateRole(teamLead, press.id, { byApplication: true })).not.toBeNull()
    expect(await ways(press, [member])).toEqual(['apply'])
    expect((await getManaged(teamLead, { slug: 'comms' }))?.roles).toMatchObject([
      { name: 'Press officer', byApplication: true },
    ])
    // A form that did not ask it leaves it as it is.
    expect(await updateRole(teamLead, press.id, { name: 'Press' })).not.toBeNull()
    expect(await ways(press, [member])).toEqual(['apply'])
  })

  it('takes a member’s application, once, for the team’s lead to decide, and nobody claims it', async () => {
    const press = await role('Press officer', { byApplication: true })
    // Whoever manages the team may give it to themselves: they claim it.
    expect(await ways(press, [member, trial, teamLead, outsider])).toEqual([
      'apply',
      'apply',
      'claim',
      'team',
    ])
    expect(await claimRole(member, press.id)).toBeNull()
    expect(await applyForRole(member, press.id, 'I was a reporter.')).toEqual({
      role: 'Press officer',
      group: { kind: 'national_team', name: 'Comms team', slug: 'comms' },
      reviewers: ['lea@example.com'],
    })
    expect(await ways(press, [member, trial])).toEqual(['waiting', 'apply'])
    expect(await applyForRole(member, press.id, 'Again')).toBeNull()
    for (const person of [teamLead, admin, waiting, outsider]) {
      expect(await applyForRole(person, press.id, 'Me')).toBeNull()
    }
    expect(await prisma.roleApplication.findMany()).toMatchObject([
      { roleId: press.id, userId: member.id, groupId: comms.id, text: 'I was a reporter.' },
    ])
    expect(await holders(press)).toEqual([])
  })

  it('takes one without a text, which is decided like any other', async () => {
    const press = await role('Press officer', { byApplication: true, several: true })
    for (const person of [member, trial]) {
      expect(await applyForRole(person, press.id, '')).not.toBeNull()
    }
    const asked = (await listRoleApplications(teamLead, comms.id))!
    expect(asked.map(({ text }) => text)).toEqual(['', ''])
    const of = (person: Person) => asked.find(({ user }) => user.id === person.id)!.id
    expect(await decideOnRole(teamLead, of(member), true)).toMatchObject({ accepted: true })
    expect(await decideOnRole(teamLead, of(trial), false)).toMatchObject({ accepted: false })
    expect(await holders(press)).toEqual(['Mia Member'])
    expect(await ways(press, [trial])).toEqual(['apply'])
  })

  it('takes none for a role that members claim, one that somebody holds, or one that is theirs', async () => {
    const open = await role('Designer')
    const held = await role('Press officer', { byApplication: true }, trial)
    const shared = await role('Writer', { byApplication: true, several: true }, trial)
    expect(await applyForRole(member, open.id, 'Me')).toBeNull()
    expect(await applyForRole(member, held.id, 'Me')).toBeNull()
    expect(await applyForRole(trial, shared.id, 'Me')).toBeNull()
    expect(await prisma.roleApplication.count()).toBe(0)
    // Open to more people, it takes another's.
    expect(await ways(shared, [member])).toEqual(['apply'])
    expect(await applyForRole(member, shared.id, 'Me')).not.toBeNull()
  })

  it('tells whoever reviews for the core team where the team has no lead', async () => {
    const host = await role('Host', { byApplication: true, team: circle })
    expect((await applyForRole(member, host.id, 'Me'))?.reviewers).toEqual(['ada@example.com'])
    const [application] = (await listRoleApplications(admin, circle.id))!
    expect(await decideOnRole(member, application.id, true)).toBeNull()
    expect(await decideOnRole(admin, application.id, true)).not.toBeNull()
    expect(await holders(host)).toEqual(['Mia Member'])
  })

  it('lets its applicant withdraw it, and nobody else', async () => {
    const press = await role('Press officer', { byApplication: true })
    await applyForRole(member, press.id, 'Me')
    for (const person of [trial, teamLead, admin, outsider]) {
      expect(await withdrawFromRole(person, press.id)).toBeNull()
    }
    expect(await withdrawFromRole(member, press.id)).toEqual({ slug: 'comms' })
    expect(await applicants(press)).toEqual([])
    expect(await ways(press, [member])).toEqual(['apply'])
  })

  it('shows the applications to whoever manages the team, each with its role and its applicant, and counts them where applications count', async () => {
    const press = await role('Press officer', { byApplication: true })
    const video = await role('Video editor', { byApplication: true })
    await applyForRole(member, press.id, 'I was a reporter.')
    await applyForRole(trial, video.id, 'I cut films.')
    await prisma.roleApplication.updateMany({
      where: { userId: member.id },
      data: { createdAt: secondsAgo(60) },
    })
    for (const person of [teamLead, admin]) {
      expect(await listRoleApplications(person, comms.id)).toMatchObject([
        {
          role: { name: 'Press officer' },
          text: 'I was a reporter.',
          user: { name: 'Mia Member' },
        },
        { role: { name: 'Video editor' }, text: 'I cut films.', user: { name: 'Tom Trial' } },
      ])
      // With Wes's, to get into the team.
      expect((await getTeam(person, 'comms'))?.waiting).toBe(3)
    }
    for (const person of [member, trial, outsider]) {
      expect(await listRoleApplications(person, comms.id)).toBeNull()
      expect((await getTeam(person, 'comms'))?.waiting).toBeNull()
    }
    expect(await countAllWaiting(admin)).toBe(3)
    const inAll = await listWaiting(admin)
    expect(inAll?.map(({ user, role, group }) => [user.name, role, group.slug])).toEqual(
      expect.arrayContaining([
        ['Wes Waiting', null, 'comms'],
        ['Mia Member', 'Press officer', 'comms'],
        ['Tom Trial', 'Video editor', 'comms'],
      ]),
    )
    expect(inAll).toHaveLength(3)
    expect(await listWaiting(teamLead)).toBeNull()
    // What an admin's Remove would take with the team.
    expect((await getManaged(admin, { slug: 'comms' }))?.removal).toMatchObject({ applications: 3 })
  })

  it('lets whoever manages the team accept one, whose applicant then holds the role, or reject it, after which they may apply again', async () => {
    const press = await role('Press officer', { byApplication: true, several: true }, teamLead)
    await applyForRole(member, press.id, 'Me')
    await applyForRole(trial, press.id, 'Me too')
    const [mias, toms] = (await listRoleApplications(teamLead, comms.id))!.sort((a, b) =>
      a.user.name.localeCompare(b.user.name),
    )
    const another = await createPerson({ name: 'Another Lead' })
    await createGroup({ kind: 'national_team', slug: 'policy', leadId: another.id })
    for (const person of [member, trial, outsider, another]) {
      expect(await decideOnRole(person, mias.id, true)).toBeNull()
    }
    expect(await applicants(press)).toEqual(['Mia Member', 'Tom Trial'])

    expect(await decideOnRole(teamLead, mias.id, true)).toEqual({
      accepted: true,
      role: { id: press.id, name: 'Press officer' },
      group: { kind: 'national_team', name: 'Comms team', slug: 'comms' },
      applicant: { email: 'mia@example.com', name: 'Mia Member' },
    })
    expect(await holders(press)).toEqual(['Lea Lead', 'Mia Member'])
    // Decided once: of two who decide at once, the first one's stands.
    expect(await decideOnRole(admin, mias.id, false)).toBeNull()
    expect(await holders(press)).toEqual(['Lea Lead', 'Mia Member'])

    expect(await decideOnRole(admin, toms.id, false)).toMatchObject({ accepted: false })
    expect(await applicants(press)).toEqual([])
    expect(await holders(press)).toEqual(['Lea Lead', 'Mia Member'])
    expect(await ways(press, [member, trial])).toEqual(['held', 'apply'])
    expect(await applyForRole(trial, press.id, 'Once more')).not.toBeNull()
  })

  it('is done with an application once its applicant claims the role or is given it; one that waits keeps waiting where others take it', async () => {
    const press = await role('Press officer', { byApplication: true, several: true })
    await applyForRole(member, press.id, 'Me')
    await applyForRole(trial, press.id, 'Me too')
    // Claimed, once whoever manages the team lets members claim it.
    await updateRole(teamLead, press.id, { byApplication: false })
    expect(await applicants(press)).toEqual(['Mia Member', 'Tom Trial'])
    expect(await ways(press, [member])).toEqual(['claim'])
    expect(await claimRole(member, press.id)).not.toBeNull()
    expect(await applicants(press)).toEqual(['Tom Trial'])
    // Given, in the role's form.
    await updateRole(teamLead, press.id, { holders: [member.id, trial.id].sort() })
    expect(await applicants(press)).toEqual([])

    const video = await role('Video editor', { byApplication: true })
    await applyForRole(member, video.id, 'Me')
    await updateRole(teamLead, video.id, { holders: [trial.id] })
    // Open no more: it still waits, to be decided or withdrawn.
    expect(await ways(video, [member])).toEqual(['waiting'])
    expect(await applicants(video)).toEqual(['Mia Member'])
  })

  it('ends with the membership, with the role, and with the person', async () => {
    const press = await role('Press officer', { byApplication: true })
    const ended: [string, () => Promise<unknown>][] = [
      ['leave', () => leave(member, 'comms', 'member')],
      ['remove', () => removeMember(teamLead, comms.id, member.id)],
      [
        'undo',
        async () => {
          const { id } = await prisma.membership.findFirstOrThrow({
            where: { userId: member.id, groupId: comms.id },
          })
          return undoDecision(teamLead, id)
        },
      ],
    ]
    for (const [how, end] of ended) {
      await prisma.membership.upsert({
        where: { userId_groupId: { userId: member.id, groupId: comms.id } },
        create: { userId: member.id, groupId: comms.id, status: 'member' },
        update: { status: 'member' },
      })
      expect(await applyForRole(member, press.id, 'Me'), how).not.toBeNull()
      expect(await end(), how).toBeTruthy()
      expect(await applicants(press), how).toEqual([])
    }
    await applyForRole(trial, press.id, 'Me too')
    expect(await removeRole(teamLead, press.id)).not.toBeNull()
    expect(await prisma.roleApplication.count()).toBe(0)

    const video = await role('Video editor', { byApplication: true })
    await applyForRole(trial, video.id, 'What Tom wrote')
    expect((await personToDelete(trial.email))?.rows).toMatchObject({ roleApplications: 1 })
    expect(await historyNaming(trial.id)).toBeGreaterThan(0)
    expect(await deletePersonRow(trial.id)).toBe(true)
    expect(await prisma.roleApplication.count()).toBe(0)
    expect(await historyNaming(trial.id)).toBe(0)
  })
})
