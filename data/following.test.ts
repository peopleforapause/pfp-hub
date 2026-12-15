import { beforeEach, describe, expect, it } from 'vitest'
import { createGroup, createMembership, createPerson } from '@/test/factories'
import {
  addTask,
  copyTemplateToTeams,
  getManaged,
  moveTask,
  removeGroup,
  removeTask,
  setLead,
  updateContent,
  updateTask,
} from './manage'
import { joinOpen, leave, setManager } from './memberships'
import { groupMessaging, noteSwitch } from './messages'
import { setPagePhoto } from './page-photos'
import type { Person } from './people'
import { prisma } from './prisma'
import { setOwnDone } from './progress'
import { getProject, takeTask, tickTaskStep } from './projects'
import { createCommunity } from './teams'

// Rule 67 since 2026-12-15 (Simon's ask in the vault's item "add message your hub members nearby
// to the first steps project"): the project a local team gets of a template follows it.

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])

let admin: Person, founder: Person, joiner: Person, other: Person
let starter: { id: string; slug: string }

/** The project of a team that follows the starter, with its tasks in order. */
const followerOf = (teamId: string) =>
  prisma.group.findFirstOrThrow({
    where: { teamId, followsId: starter.id },
    include: {
      tasks: {
        orderBy: { position: 'asc' },
        include: {
          steps: { orderBy: { position: 'asc' } },
          people: true,
          progress: true,
        },
      },
      memberships: { orderBy: { createdAt: 'asc' } },
    },
  })

const templateTasks = () =>
  prisma.task.findMany({ where: { groupId: starter.id }, orderBy: { position: 'asc' } })

const titles = (tasks: { title: string }[]) => tasks.map(({ title }) => title)

beforeEach(async () => {
  admin = await createPerson({ name: 'Admin', isAdmin: true })
  founder = await createPerson({ name: 'Founder', zip: '28801', state: 'NC' })
  joiner = await createPerson({ name: 'Joiner', zip: '28801', state: 'NC' })
  other = await createPerson({ name: 'Other' })
  starter = await createGroup({
    kind: 'project',
    byApplication: false,
    listed: false,
    template: true,
    forNewCircles: true,
    name: 'First steps in your circle',
    slug: 'starter',
    description: 'What to do first.',
    commitment: 'About 15 minutes',
    resources: 'The guide',
    tasks: {
      create: [
        { position: 1, title: 'Introduce yourself', everyone: true },
        {
          position: 2,
          title: 'Message people nearby',
          body: 'Write to them.',
          several: true,
          steps: {
            create: [
              { position: 1, title: 'Check the list' },
              { position: 2, title: 'Write' },
            ],
          },
        },
        { position: 3, title: 'Invite friends', everyone: true },
      ],
    },
  })
})

describe('rule 67: a local team’s project of a template follows it (since 2026-12-15)', () => {
  it('has no creator, and every member of its team in it: whoever joins the team, until they leave', async () => {
    const circle = (await createCommunity(founder, { town: 'Asheville', description: '' }))!
    const copy = await followerOf(circle.id)
    expect(copy).toMatchObject({
      name: 'First steps in your circle',
      description: 'What to do first.',
      commitment: 'About 15 minutes',
      resources: 'The guide',
      creatorId: null,
      template: false,
      listed: false,
      byApplication: false,
    })
    expect(copy.tasks.map(({ followsId }) => followsId)).toEqual(
      (await templateTasks()).map(({ id }) => id),
    )
    expect(copy.memberships.map(({ userId, status }) => [userId, status])).toEqual([
      [founder.id, 'member'],
    ])
    // Whoever joins the circle is in it at once, without a click, and out again as they leave.
    expect(await joinOpen(joiner, circle.slug)).not.toBeNull()
    expect(await getProject(joiner, copy.slug)).toMatchObject({
      membership: 'member',
      follows: true,
      canManage: false,
    })
    expect(await leave(joiner, circle.slug, 'member')).not.toBeNull()
    expect(await getProject(joiner, copy.slug)).toMatchObject({ membership: null, way: 'team' })
    // A membership that becomes one, as an application accepted does, counts the same.
    const waiting = await createMembership(other.id, circle.id, 'pending')
    expect(await getProject(other, copy.slug)).toMatchObject({ membership: null })
    await prisma.membership.update({ where: { id: waiting.id }, data: { status: 'member' } })
    expect(await getProject(other, copy.slug)).toMatchObject({ membership: 'member' })
  })

  it('is managed by admins alone, and lists nobody as managing it', async () => {
    const circle = (await createCommunity(founder, { town: 'Asheville', description: '' }))!
    const copy = await followerOf(circle.id)
    expect(copy.starter).toBe(true)
    expect(await getProject(founder, copy.slug)).toMatchObject({ canManage: false })
    expect(await getManaged(founder, { slug: copy.slug })).toBeNull()
    expect(await getProject(admin, copy.slug)).toMatchObject({ canManage: true })
    const page = await getProject(admin, copy.slug)
    expect(page?.members?.map(({ manages }) => manages)).toEqual([null])
    // Nobody is made its manager.
    expect(await setManager(admin, copy.id, founder.id, true)).toBe(false)
    // Nor does messaging treat anybody as its lead: whoever is outside it has nobody to ask.
    await noteSwitch()
    expect(await groupMessaging(other, copy.id)).toMatchObject({ opens: false, asks: null })
  })

  it('ends as done and follows nothing once its circle becomes a local group, which gets its own (since 2026-12-15)', async () => {
    await createGroup({
      kind: 'project',
      byApplication: false,
      listed: false,
      template: true,
      hidden: true,
      forNewGroups: true,
      name: 'First steps in your group',
      slug: 'group-starter',
      tasks: { create: [{ position: 1, title: 'Plan an event', everyone: true }] },
    })
    const circle = (await createCommunity(founder, { town: 'Asheville', description: '' }))!
    const copy = await followerOf(circle.id)
    expect(await setLead(admin, circle.id, founder.id)).toBe(true)
    const ended = await prisma.group.findUniqueOrThrow({
      where: { id: copy.id },
      include: { tasks: true },
    })
    expect(ended).toMatchObject({ ended: 'done', followsId: null, starter: false })
    expect(ended.tasks.map(({ followsId }) => followsId)).toEqual([null, null, null])
    // The group's own: made from the template for new groups, which its lead changes, and which
    // the template's changes reach no more than they reach the circle's that ended.
    const own = await prisma.group.findFirstOrThrow({
      where: { teamId: circle.id, starter: true },
      include: { tasks: true, memberships: true },
    })
    expect(own).toMatchObject({
      name: 'First steps in your group',
      followsId: null,
      creatorId: null,
      template: false,
      hidden: false,
      ended: null,
    })
    expect(own.tasks.map(({ title, followsId }) => [title, followsId])).toEqual([
      ['Plan an event', null],
    ])
    expect(own.memberships.map(({ userId }) => userId)).toEqual([founder.id])
    expect(await getProject(founder, own.slug)).toMatchObject({ canManage: true, follows: false })
    expect(await addTask(founder, own.id, { title: 'Our own step', body: '' })).toBe(true)
    expect(await addTask(admin, starter.id, { title: 'New for circles', body: '' })).toBe(true)
    expect(titles(await prisma.task.findMany({ where: { groupId: copy.id } }))).not.toContain(
      'New for circles',
    )
    // Whoever joins the group is in its own, and not in the circle's that ended.
    expect(await joinOpen(joiner, circle.slug)).not.toBeNull()
    expect(await getProject(joiner, own.slug)).toMatchObject({ membership: 'member' })
    expect(await getProject(joiner, copy.slug)).toMatchObject({ membership: null })
  })

  it('changes nothing of its texts, tasks or photo in it, by admins neither: its members do their tasks', async () => {
    const circle = (await createCommunity(founder, { town: 'Asheville', description: '' }))!
    const copy = await followerOf(circle.id)
    const [, nearby] = copy.tasks
    expect(await updateContent(admin, copy.id, { description: 'Mine' })).toBe(false)
    expect(await addTask(admin, copy.id, { title: 'More', body: '' })).toBe(false)
    expect(await updateTask(admin, nearby.id, { title: 'Other' })).toBeNull()
    expect(await moveTask(admin, nearby.id, -1)).toBeNull()
    expect(await removeTask(admin, nearby.id)).toBeNull()
    expect(await setPagePhoto(admin, copy.id, JPEG)).toBe(false)
    expect(await followerOf(circle.id)).toMatchObject({ description: 'What to do first.' })
    expect(titles((await followerOf(circle.id)).tasks)).toEqual(titles(copy.tasks))
    // Its Manage offers none of it, and says where it is changed.
    expect(await getManaged(admin, { slug: copy.slug })).toMatchObject({
      follows: { slug: 'starter', name: 'First steps in your circle' },
      takesPhoto: false,
      followers: 0,
    })
    expect(await getManaged(admin, { slug: 'starter' })).toMatchObject({
      follows: null,
      followers: 1,
    })
    // Its members claim a task, several of them, and mark theirs done.
    expect(await joinOpen(joiner, circle.slug)).not.toBeNull()
    expect(await takeTask(joiner, nearby.id)).not.toBeNull()
    expect(await takeTask(founder, nearby.id)).not.toBeNull()
    expect((await followerOf(circle.id)).tasks[1].people).toHaveLength(2)
  })

  it('changes in every copy as the template changes, which keeps what its own people did', async () => {
    const asheville = (await createCommunity(founder, { town: 'Asheville', description: '' }))!
    const boise = (await createCommunity(other, { town: 'Boise', description: '' }))!
    await joinOpen(joiner, asheville.slug)
    const before = await followerOf(asheville.id)
    const [intro, nearby] = before.tasks
    // What its people did: a task for everyone done, a task claimed, one of its steps ticked.
    expect(await setOwnDone(founder, intro.id, true)).not.toBeNull()
    expect(await takeTask(joiner, nearby.id)).not.toBeNull()
    expect(await tickTaskStep(joiner, nearby.steps[0].id, true)).not.toBeNull()

    const [first, second, third] = await templateTasks()
    expect(
      await updateContent(admin, starter.id, { description: 'New', commitment: '1 hour' }),
    ).toBe(true)
    expect(
      await updateTask(admin, second.id, {
        title: 'Message hub members nearby',
        body: 'Warmly.',
        steps: 'Check the list\nWrite\nAdd the names',
      }),
    ).not.toBeNull()
    expect(
      await addTask(admin, starter.id, { title: 'Hold a call', body: '', everyone: true }),
    ).toBe(true)
    const added = (await templateTasks()).at(-1)!
    expect(await moveTask(admin, added.id, -1)).not.toBeNull()
    expect(await removeTask(admin, third.id)).not.toBeNull()

    for (const team of [asheville, boise]) {
      const copy = await followerOf(team.id)
      expect(copy).toMatchObject({ description: 'New', commitment: '1 hour' })
      expect(copy.tasks.map(({ title, followsId }) => [title, followsId])).toEqual([
        ['Introduce yourself', first.id],
        ['Message hub members nearby', second.id],
        ['Hold a call', added.id],
      ])
      expect(copy.tasks[1]).toMatchObject({ body: 'Warmly.', several: true, everyone: false })
      expect(titles(copy.tasks[1].steps)).toEqual(['Check the list', 'Write', 'Add the names'])
    }
    const after = await followerOf(asheville.id)
    // The same rows: who did what of them stays.
    expect(after.tasks[0]).toMatchObject({ id: intro.id })
    expect(after.tasks[0].progress.map(({ userId }) => userId)).toEqual([founder.id])
    expect(after.tasks[1]).toMatchObject({ id: nearby.id })
    expect(after.tasks[1].people.map(({ userId }) => userId)).toEqual([joiner.id])
    expect(after.tasks[1].steps.map(({ done }) => done)).toEqual([true, false, false])

    // Made one for everyone there, it is nobody's here and not done.
    expect(await updateTask(admin, second.id, { everyone: true })).not.toBeNull()
    expect((await followerOf(asheville.id)).tasks[1]).toMatchObject({
      everyone: true,
      several: false,
      done: false,
      people: [],
    })
  })

  it('takes the template’s photo as it changes, and leaves the copies their own projects when the template goes', async () => {
    const circle = (await createCommunity(founder, { town: 'Asheville', description: '' }))!
    expect(await setPagePhoto(admin, starter.id, PNG)).toBe(true)
    const photo = await prisma.pagePhoto.findUniqueOrThrow({
      where: { groupId: (await followerOf(circle.id)).id },
    })
    expect(Buffer.from(photo.bytes).equals(Buffer.from(PNG))).toBe(true)
    expect(photo.type).toBe('image/png')
    expect(await setPagePhoto(admin, starter.id, null)).toBe(true)
    expect(await prisma.pagePhoto.count()).toBe(0)

    const copy = await followerOf(circle.id)
    expect(await removeGroup(admin, starter.id)).toBe('project')
    const left = await prisma.group.findUniqueOrThrow({
      where: { id: copy.id },
      include: { tasks: { orderBy: { position: 'asc' } } },
    })
    expect(left.followsId).toBeNull()
    expect(left.tasks.map(({ title, followsId }) => [title, followsId])).toEqual([
      ['Introduce yourself', null],
      ['Message people nearby', null],
      ['Invite friends', null],
    ])
    // Its own again, it stays the circle's starter project: whoever joins the circle is in it.
    await joinOpen(joiner, circle.slug)
    expect(await getProject(joiner, copy.slug)).toMatchObject({
      membership: 'member',
      follows: false,
    })
  })

  it('is what `npm run copy-template` gives the teams that were there before, with their members in it', async () => {
    const team = await createGroup({
      kind: 'local_group',
      byApplication: false,
      listed: false,
      name: 'Ithaca for a Pause',
      leadId: founder.id,
    })
    await createMembership(founder.id, team.id, 'member')
    await createMembership(joiner.id, team.id, 'member')
    await createMembership(other.id, team.id, 'pending')
    expect(await copyTemplateToTeams('starter', 'local_group', true)).toEqual({
      template: 'First steps in your circle',
      teams: ['Ithaca for a Pause'],
    })
    // A local group's is its own (since 2026-12-15): it follows nothing, and its lead manages it.
    const copy = await prisma.group.findFirstOrThrow({
      where: { teamId: team.id, starter: true },
      include: { memberships: true, tasks: true },
    })
    expect(copy).toMatchObject({ creatorId: null, followsId: null })
    expect(copy.tasks.every(({ followsId }) => followsId === null)).toBe(true)
    expect(copy.memberships.map(({ userId }) => userId).sort()).toEqual(
      [founder.id, joiner.id].sort(),
    )
    expect(await getProject(founder, copy.slug)).toMatchObject({ canManage: true })
  })
})
