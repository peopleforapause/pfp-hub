import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { decideRequest } from '@/data/hub'
import { setManager } from '@/data/memberships'
import { prisma } from '@/data/prisma'
import type { Person } from '@/data/people'
import { AGREEMENT_VERSION, UNSIGNED } from '@/lib/agreement'
import { answerField } from '@/lib/applications'
import { EmailError, setEmailTransport } from '@/lib/email'
import { keptFor, type Kept } from '@/lib/kept'
import { mark } from '@/lib/manage'
import { createGroup, createMembership, createPerson, peopleOf } from '@/test/factories'
import { outbox } from '@/test/outbox'

// Every form whose action refuses what it was sent, or saves nothing where the data-access
// module refuses it, gives back what was sent (lib/kept.ts): its action leads back to the form's
// page with what it kept, which holds every field as it was sent and says why, and nothing is
// stored; and so does a button beside a text that does not send it (since 2026-11-29). The
// actions run here as a request would run them: as `current.person`, sent from `current.page`,
// which proxy.ts names; Next's redirect is caught. Since 2026-11-29 also what Manage's Save does
// with "Share with", and since 2026-11-30 what "Accept and send" and "Send reply" send, which
// have no other test of an action.

const current = vi.hoisted(() => ({ person: null as unknown, page: '/' }))
vi.mock('@/lib/session', () => ({
  requireInHub: async () => current.person,
  requirePerson: async () => current.person,
}))
vi.mock('next/headers', () => ({
  headers: async () =>
    new Headers({ 'x-hub-asked-for': current.page, 'x-forwarded-for': '203.0.113.9' }),
  // No team's invite link was opened (lib/group-invite.ts), which an application reads.
  cookies: async () => ({ get: () => undefined, delete: () => {} }),
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`)
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
// What an action leaves for after its response, which no test here runs: a test holds that an
// action that saves nothing leaves nothing either.
const later = vi.hoisted(() => [] as (() => unknown)[])
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  after: (task: () => unknown) => {
    later.push(task)
  },
}))

// Resend as the emails that an admin writes need it (lib/admin-email.ts): one email per
// idempotency key, which it answers as before for the same body and refuses as sent before for
// another (`sent`), and what `resend.next` says it does to the next email it is handed: refuse
// it, or send it and lose the answer. What it sends lands in `outbox`.
const resend = { next: [] as ('refuse' | 'lose')[], keys: new Map<string, string>() }
const fakeResend = () =>
  setEmailTransport({
    async send(email) {
      const known = email.idempotencyKey && resend.keys.get(email.idempotencyKey)
      if (known === email.html) return
      if (known) throw new EmailError('sent', 'invalid_idempotent_request')
      const doing = resend.next.shift()
      if (doing === 'refuse') throw new EmailError('refused', 'validation_error')
      if (email.idempotencyKey) resend.keys.set(email.idempotencyKey, email.html)
      outbox.push(email)
      if (doing === 'lose') throw new EmailError('unknown', 'no answer came')
    },
  })
const plainOutbox = () =>
  setEmailTransport({
    async send(email) {
      outbox.push(email)
    },
  })

const manage = await import('@/app/manage/[slug]/actions')
const projects = await import('@/app/projects/actions')
const teams = await import('@/app/teams/actions')
const me = await import('@/app/me/actions')
const resources = await import('@/app/resources/edit/actions')
const announcement = await import('@/app/announcement/actions')
const links = await import('@/app/direct-links/actions')
const signIn = await import('@/app/sign-in/actions')
const join = await import('@/app/join/actions')
const feedback = await import('@/app/feedback/actions')
const applications = await import('@/app/applications/actions')
const applying = await import('@/app/apply/actions')
const replying = await import('@/app/feedback/reply/actions')
const agreement = await import('@/app/agreement/actions')

function form(fields: Record<string, string | string[]>): FormData {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) {
    for (const one of [value].flat()) data.append(name, one)
  }
  return data
}

/**
 * Sends `sent` to `action` as `person`, from the page `page`, and returns where it led and
 * what it kept there for whoever reads it (the person; for a signed-out form, nobody).
 */
async function refused(
  action: (formData: FormData) => Promise<void>,
  sent: FormData,
  person: Person | null,
  page: string,
): Promise<{ to: string; kept: Kept }> {
  current.person = person
  current.page = page
  const led = await action(sent).then(
    () => 'saved',
    (error: Error) => error.message,
  )
  expect(led).toMatch(/^redirect /)
  const to = led.replace(/^redirect /, '')
  const kept = keptFor(person, new URL(to, 'http://hub').searchParams.get('kept'))
  expect(kept).not.toBeNull()
  return { to, kept: kept! }
}

/** Every field as it was sent, a box that was ticked and the tags picked included. */
function expectGivenBack(kept: Kept, sent: FormData) {
  for (const name of new Set(sent.keys())) expect(kept.values(name)).toEqual(sent.getAll(name))
}

/** A step longer than any before 2026-11-29 could be (200 characters), which is saved whole. */
const LONG_STEP = `Check the ${'very '.repeat(196)}long steps`

let admin: Person, creator: Person, member: Person, volunteer: Person
let merch: { id: string; slug: string }
let task: { id: string; title: string; body: string }

beforeEach(async () => {
  later.length = 0
  admin = await createPerson({ name: 'Admin', isAdmin: true })
  creator = await createPerson({ name: 'Creator' })
  member = await createPerson({ name: 'Member' })
  volunteer = await createPerson({ name: 'Volunteer', zip: '28804' })
  merch = await createGroup({
    kind: 'project',
    byApplication: false,
    listed: false,
    slug: 'merch',
    creatorId: creator.id,
  })
  await createMembership(creator.id, merch.id, 'member')
  await createMembership(member.id, merch.id, 'member')
  task = await prisma.task.create({
    data: {
      groupId: merch.id,
      position: 1,
      title: 'Order stickers',
      body: 'The old how-to.',
      steps: { create: [{ title: 'Pick the design', position: 1 }] },
    },
  })
})

describe('the task form', () => {
  // What a task's form sends that was opened as the task stood: its marks with it.
  const taskForm = (fields: Record<string, string | string[]>) =>
    form({
      group: merch.id,
      task: task.id,
      'was.title': mark(task.title),
      'was.body': mark(task.body),
      'was.everyone': mark(false),
      'was.steps': mark('Pick the design'),
      'was.people': mark(''),
      'was.several': mark(false),
      'was.done': mark(false),
      'was.result': mark(''),
      'was.due': mark(null),
      title: task.title,
      who: 'one',
      due: '',
      result: '',
      body: 'A new how-to, seventeen minutes of it.',
      steps: `Pick the design\n${LONG_STEP}`,
      ...fields,
    })

  it('saves a step of 1,000 characters and a task of 50 steps, as they were written', async () => {
    // Since 2026-11-29 nothing is refused for its length (before: 200 characters, 20 steps).
    expect(LONG_STEP).toHaveLength(1_000)
    const steps = [
      'Pick the design',
      LONG_STEP,
      ...Array.from({ length: 48 }, (_, n) => `Call ${n}`),
    ]
    current.person = creator
    const led = await manage
      .saveTask(taskForm({ steps: steps.join('\n'), body: 'b'.repeat(100_000) }))
      .catch((error: Error) => error.message)
    expect(led).toBe('redirect /projects/merch/1')
    const stored = await prisma.task.findUniqueOrThrow({
      where: { id: task.id },
      include: { steps: { orderBy: { position: 'asc' } } },
    })
    expect(stored.body).toHaveLength(100_000)
    expect(stored.steps.map(({ title }) => title)).toEqual(steps)
  })

  it('gives back every field of a form it refuses, and stores nothing', async () => {
    // A title the browser asks for (`required`): only a request no form sent lacks one.
    const sent = taskForm({ title: ' ', done: 'on' })
    const page = `/manage/merch/task?id=${task.id}`
    const { to, kept } = await refused(manage.saveTask, sent, creator, page)
    expect(to).toMatch(new RegExp(`^/manage/merch/task\\?id=${task.id}&kept=`))
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['The title is empty.'])
    const stored = await prisma.task.findUniqueOrThrow({
      where: { id: task.id },
      include: { steps: true },
    })
    expect(stored).toMatchObject({ title: 'Order stickers', body: 'The old how-to.', done: false })
    expect(stored.steps.map(({ title }) => title)).toEqual(['Pick the design'])
  })

  it('says so where whoever it is given to has left the project, and keeps the text', async () => {
    const left = await createPerson({ name: 'Left' })
    const sent = taskForm({ person: left.id, steps: 'Pick the design' })
    const { kept } = await refused(manage.saveTask, sent, creator, '/manage/merch/task')
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual([expect.stringContaining('is no longer in the project')])
    expect(await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({
      body: 'The old how-to.',
    })
    expect(await peopleOf(task.id)).toEqual([])
  })

  it('says so once the project has ended, and keeps the text', async () => {
    await prisma.group.update({ where: { id: merch.id }, data: { ended: 'done' } })
    const sent = taskForm({ steps: 'Pick the design' })
    const { kept } = await refused(manage.saveTask, sent, creator, '/manage/merch/task')
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['The project has ended.'])
  })

  it('says so to whoever may no longer change it, and keeps the text', async () => {
    const sent = taskForm({ steps: 'Pick the design' })
    const { kept } = await refused(manage.saveTask, sent, member, '/manage/merch/task')
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['You can no longer change this.'])
  })

  it('takes a form that is sound as before, opened before this was built', async () => {
    current.person = creator
    const led = await manage
      .saveTask(taskForm({ steps: 'Pick the design\nOrder them' }))
      .catch((error: Error) => error.message)
    expect(led).toBe('redirect /projects/merch/1')
    expect(await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({
      body: 'A new how-to, seventeen minutes of it.',
    })
  })
})

describe('the forms of Manage', () => {
  it('Manage’s own: gives back a project without a name', async () => {
    const sent = form({
      group: merch.id,
      name: ' ',
      commitment: 'An afternoon',
      description: 'A long new description.',
      resources: '- [Shop](https://example.com)',
      instructions: 'Say hi.',
    })
    const { to, kept } = await refused(manage.saveManage, sent, creator, '/manage/merch?error=x')
    expect(to).toMatch(/^\/manage\/merch\?kept=/)
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['The name is empty.'])
    expect(await prisma.group.findUniqueOrThrow({ where: { id: merch.id } })).toMatchObject({
      description: '',
    })
  })

  it('a task for everyone’s: gives back one whose due date is no day', async () => {
    const project = await createGroup({
      kind: 'project',
      slug: 'town-halls',
      creatorId: creator.id,
    })
    const sent = form({
      group: project.id,
      title: 'Call your representative',
      who: 'everyone',
      due: '2026-13-05',
      body: 'What to say.',
      steps: 'Find the number\nCall',
    })
    const page = '/manage/town-halls/task?from=page'
    const { to, kept } = await refused(manage.saveTask, sent, creator, page)
    expect(to).toMatch(/^\/manage\/town-halls\/task\?from=page&kept=/)
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['The due date is no day.'])
    expect(await prisma.task.count({ where: { groupId: project.id } })).toBe(0)
  })

  // Rule 71; since 2026-12-10.
  it('an event’s: gives back one whose day has passed', async () => {
    const project = await createGroup({
      kind: 'project',
      slug: 'town-halls',
      creatorId: creator.id,
    })
    const sent = form({
      group: project.id,
      title: 'Town hall',
      day: '2026-01-05',
      time: '7 pm ET',
      link: 'https://lu.ma/town-hall',
    })
    const { to, kept } = await refused(manage.saveEvent, sent, creator, '/manage/town-halls/event')
    expect(to).toMatch(/^\/manage\/town-halls\/event\?kept=/)
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['The day has passed.'])
    expect(await prisma.event.count()).toBe(0)
  })

  describe('a role’s (rule 53; since 2026-11-29)', () => {
    let comms: { id: string; slug: string }
    let role: { id: string }
    // What a role's form sends that was opened as the role stood: its marks with it.
    const roleForm = (fields: Record<string, string | string[]>) =>
      form({
        group: comms.id,
        role: role.id,
        'was.name': mark('Press officer'),
        'was.description': mark('The old text.'),
        'was.holders': mark(admin.id),
        'was.several': mark(false),
        name: 'Press officer',
        description: 'A new text, written for a while.',
        holder: admin.id,
        ...fields,
      })
    const stored = () =>
      prisma.role.findUniqueOrThrow({ where: { id: role.id }, include: { holders: true } })

    beforeEach(async () => {
      comms = await createGroup({ kind: 'national_team', slug: 'comms', leadId: admin.id })
      await createMembership(admin.id, comms.id, 'member')
      await createMembership(member.id, comms.id, 'member')
      role = await prisma.role.create({
        data: {
          groupId: comms.id,
          name: 'Press officer',
          description: 'The old text.',
          holders: { create: { userId: admin.id } },
        },
      })
    })

    it('saves what was changed, and leads back to Manage’s roles, or to its page from there', async () => {
      current.person = admin
      const led = (sent: FormData) => manage.saveRole(sent).catch((error: Error) => error.message)
      expect(await led(roleForm({ holder: [admin.id, member.id] }))).toBe(
        'redirect /manage/comms#roles',
      )
      expect(await stored()).toMatchObject({ description: 'A new text, written for a while.' })
      expect((await stored()).holders.map(({ userId }) => userId).sort()).toEqual(
        [admin.id, member.id].sort(),
      )
      expect(await led(roleForm({ from: 'page', name: 'Press lead' }))).toBe(
        `redirect /teams/comms/roles/${role.id}`,
      )
      expect(await stored()).toMatchObject({ name: 'Press lead', several: false })
      // Shown as an open role while held: its box ticked, which leaves the rest as it is.
      expect(await led(roleForm({ several: 'on', name: 'Press lead' }))).toBe(
        'redirect /manage/comms#roles',
      )
      expect(await stored()).toMatchObject({ name: 'Press lead', several: true })
      // A new one: back to the list, where the next is added.
      const added = form({ group: comms.id, name: 'Video editor', description: '' })
      expect(await led(added)).toBe('redirect /manage/comms#roles')
      expect(await prisma.role.count({ where: { groupId: comms.id } })).toBe(2)
    })

    it('emails whom it gives the role anew, but its giver (Decided changes, 2 of the vault\'s item "map the hub\'s triggers and notifications as a flowchart")', async () => {
      current.person = admin
      const { name } = await prisma.group.findUniqueOrThrow({ where: { id: comms.id } })
      const told = async (sent: FormData) => {
        later.length = 0
        outbox.length = 0
        await manage.saveRole(sent).catch((error: Error) => error.message)
        for (const task of later) await task()
        return outbox.map(({ to, subject }) => [to, subject])
      }
      expect(await told(roleForm({ holder: [admin.id, member.id] }))).toEqual([
        [
          member.email,
          `P4P Hub: Admin gave you the role “Press officer” in the national team “${name}”`,
        ],
      ])
      expect(outbox[0].text).toContain(`https://hub.test/teams/comms/roles/${role.id}`)
      // Who held it already hears nothing of a change to it.
      expect(await told(roleForm({ name: 'Press lead', holder: [admin.id, member.id] }))).toEqual(
        [],
      )
      // A new role is told to its holders, with the way to it.
      const added = form({
        group: comms.id,
        name: 'Video editor',
        description: '',
        holder: member.id,
      })
      expect(await told(added)).toEqual([
        [
          member.email,
          `P4P Hub: Admin gave you the role “Video editor” in the national team “${name}”`,
        ],
      ])
      const made = await prisma.role.findFirstOrThrow({ where: { name: 'Video editor' } })
      expect(outbox[0].text).toContain(`https://hub.test/teams/comms/roles/${made.id}`)
      // The same Save sent twice adds nothing, and tells nobody again.
      expect(await told(added)).toEqual([])
    })

    it('gives back one without a name, and stores nothing', async () => {
      const sent = roleForm({ name: ' ', holder: [admin.id, member.id] })
      const page = `/manage/comms/role?id=${role.id}&from=page`
      const { to, kept } = await refused(manage.saveRole, sent, admin, page)
      expect(to).toMatch(new RegExp(`^/manage/comms/role\\?id=${role.id}&from=page&kept=`))
      expectGivenBack(kept, sent)
      expect(kept.said).toEqual(['The name is empty.'])
      expect(await stored()).toMatchObject({ description: 'The old text.' })
      expect((await stored()).holders).toHaveLength(1)
    })

    it('says so where somebody it is given to has left the team, and keeps the text', async () => {
      const left = await createPerson({ name: 'Left' })
      const sent = roleForm({ holder: [admin.id, left.id] })
      const { kept } = await refused(manage.saveRole, sent, admin, '/manage/comms/role')
      expectGivenBack(kept, sent)
      expect(kept.said).toEqual(['Somebody you gave it to is no longer in the team.'])
      expect(await stored()).toMatchObject({ description: 'The old text.' })
    })

    it('says so to whoever manages the team no more, and once the role is gone', async () => {
      const page = '/manage/comms/role'
      const mine = await refused(manage.saveRole, roleForm({}), member, page)
      expectGivenBack(mine.kept, roleForm({}))
      expect(mine.kept.said).toEqual(['You can no longer change this.'])
      await prisma.role.delete({ where: { id: role.id } })
      const gone = await refused(manage.saveRole, roleForm({}), admin, page)
      expect(gone.kept.said).toEqual(['This role has been removed.'])
    })
  })

  it('a team’s that an admin adds: gives back one without a name', async () => {
    const sent = form({
      kind: 'national_team',
      name: '',
      description: 'We write.',
      resources: '',
      hidden: 'on',
    })
    const { kept } = await refused(teams.createTeam, sent, admin, '/teams/new?kind=national_team')
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['The name is empty.'])
    expect(await prisma.group.count({ where: { kind: 'national_team' } })).toBe(0)
  })

  it('Admin: saves the content, and gives back an address that is taken, in Admin', async () => {
    const comms = await createGroup({ kind: 'national_team', slug: 'comms', leadId: admin.id })
    await createGroup({ kind: 'national_team', slug: 'taken' })
    const sent = form({
      group: comms.id,
      name: 'Comms team',
      description: 'We write the newsletter.',
      expectations: '',
      questions: '',
      resources: '',
      slug: 'taken',
      hidden: 'on',
    })
    const { to, kept } = await refused(manage.saveManage, sent, admin, '/manage/comms')
    expect(to).toMatch(/^\/manage\/comms\?error=address-taken&kept=[0-9a-f-]+#admin$/)
    expectGivenBack(kept, sent)
    // Said in Admin, from the address: the content is saved.
    expect(kept.said).toEqual([])
    expect(await prisma.group.findUniqueOrThrow({ where: { id: comms.id } })).toMatchObject({
      description: 'We write the newsletter.',
      slug: 'comms',
      hidden: false,
    })
  })
})

describe('Template in a project’s Manage (since 2026-11-29)', () => {
  it('Admin: saves the content, and gives back Template of a project people are in, in Admin', async () => {
    // Merch has its creator and a member: nobody is in a template (rule 47), and nothing ends.
    const sent = form({
      group: merch.id,
      name: 'Merch',
      commitment: '',
      description: 'Shirts and stickers.',
      resources: '',
      instructions: '',
      share: 'private',
      slug: 'merch',
      recommended: '',
      template: 'on',
      templateLine: 'Template for a merch table',
      hidden: 'on',
    })
    const { to, kept } = await refused(manage.saveManage, sent, admin, '/manage/merch')
    expect(to).toMatch(/^\/manage\/merch\?error=has-people&kept=[0-9a-f-]+#admin$/)
    expectGivenBack(kept, sent)
    // Said in Admin, from the address: the content is saved, and nothing of Admin.
    expect(kept.said).toEqual([])
    expect(await prisma.group.findUniqueOrThrow({ where: { id: merch.id } })).toMatchObject({
      description: 'Shirts and stickers.',
      template: false,
      templateLine: '',
      hidden: false,
    })
    expect(await prisma.membership.count({ where: { groupId: merch.id, status: 'member' } })).toBe(
      2,
    )
  })
})

describe('“Share with” in a project’s Manage (since 2026-11-29)', () => {
  // Manage's form of merch, a collab anybody joins: its content, and who it is shared with.
  const manageForm = (fields: Record<string, string>) =>
    form({
      group: merch.id,
      name: 'Merch',
      commitment: '',
      description: '',
      resources: '',
      instructions: '',
      ...fields,
    })
  const saved = async (person: Person, sent: FormData) => {
    current.person = person
    return manage.saveManage(sent).catch((error: Error) => error.message)
  }
  const merchRow = () => prisma.group.findUniqueOrThrow({ where: { id: merch.id } })

  it('sends its creator’s request to list it, once, as “List it for everyone” did', async () => {
    expect(await saved(creator, manageForm({ share: 'listed' }))).toBe('redirect /projects/merch')
    expect(await prisma.request.findFirstOrThrow({ where: { groupId: merch.id } })).toMatchObject({
      kind: 'listing',
      status: 'pending',
      senderId: creator.id,
    })
    expect(await saved(creator, manageForm({ share: 'listed' }))).toBe('redirect /projects/merch')
    expect(await prisma.request.count()).toBe(1)
    expect((await merchRow()).listed).toBe(false)
  })

  it('sends none for “Only the people you invite”, nor for whoever else manages it', async () => {
    await saved(creator, manageForm({ share: 'private' }))
    await setManager(creator, merch.id, member.id, true)
    await saved(member, manageForm({ share: 'listed' }))
    expect(await prisma.request.count()).toBe(0)
  })

  it('lists it for an admin at once, and unlists it, as the box did', async () => {
    expect(await saved(admin, manageForm({ slug: 'merch', share: 'listed' }))).toBe(
      'redirect /projects/merch',
    )
    expect(await merchRow()).toMatchObject({ listed: true })
    expect(await prisma.request.count()).toBe(0)
    await saved(admin, manageForm({ slug: 'merch', share: 'private' }))
    expect(await merchRow()).toMatchObject({ listed: false })
  })

  it('takes “Joining” below it as an admin lists it, and joins it with one click unlisted', async () => {
    // Rule 63 (since 2026-11-30): the list shows it while it says "Everyone", picked as a
    // listed collab is joined, by application.
    const listing = manageForm({
      slug: 'merch',
      share: 'listed',
      join: 'application',
      questions: 'Why?',
    })
    expect(await saved(admin, listing)).toBe('redirect /projects/merch')
    expect(await merchRow()).toMatchObject({ listed: true, byApplication: true, questions: 'Why?' })
    // Unlisted, it is joined with one click, whatever "Joining", hidden then, still sends.
    const unlisting = manageForm({
      slug: 'merch',
      share: 'private',
      join: 'application',
      questions: 'Why?',
    })
    await saved(admin, unlisting)
    expect(await merchRow()).toMatchObject({
      listed: false,
      byApplication: false,
      questions: 'Why?',
    })
  })

  it('takes “Joining” of whoever manages it once it is listed, and of nobody before', async () => {
    await saved(creator, manageForm({ join: 'application' }))
    expect(await merchRow()).toMatchObject({ byApplication: false })
    await prisma.group.update({ where: { id: merch.id }, data: { listed: true } })
    await setManager(creator, merch.id, member.id, true)
    await saved(member, manageForm({ join: 'application' }))
    expect(await merchRow()).toMatchObject({ byApplication: true })
  })
})

describe('the forms that create', () => {
  it('a project: gives back one without a name', async () => {
    const sent = form({
      template: '',
      name: '',
      description: 'Stickers for everyone.',
      share: 'private',
    })
    const { kept } = await refused(projects.createProject, sent, volunteer, '/projects/new')
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['The name is empty.'])
  })

  it('a team’s project: says so where the team is not theirs', async () => {
    const team = await createGroup({ kind: 'national_team', slug: 'comms' })
    const sent = form({
      template: '',
      name: 'Newsletter',
      description: '',
      share: `team:${team.slug}`,
    })
    const page = '/teams/comms/new-project'
    const { kept } = await refused(projects.createProject, sent, volunteer, page)
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['The template or the team you picked is not yours to use.'])
  })

  it('a template: gives back one without a name, and stores nothing', async () => {
    const sent = form({
      name: '',
      description: 'Call your senators.',
      templateLine: 'Template for an evening of calls',
      resources: 'The script',
    })
    const { to, kept } = await refused(projects.createTemplate, sent, admin, '/templates/new')
    expect(to).toMatch(/^\/templates\/new\?kept=/)
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['The name is empty.'])
    expect(await prisma.group.count({ where: { template: true } })).toBe(0)
  })

  it('a template, of whoever is no admin: says so, and keeps the text', async () => {
    const sent = form({
      name: 'Phone bank',
      description: 'Call your senators.',
      templateLine: '',
      resources: '',
    })
    const { kept } = await refused(projects.createTemplate, sent, volunteer, '/templates/new')
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['Only admins create templates.'])
    expect(await prisma.group.count({ where: { template: true } })).toBe(0)
  })

  it('a template, made: hidden, and on to its Manage', async () => {
    current.person = admin
    const sent = form({
      name: 'Phone bank',
      kind: 'project',
      description: '',
      templateLine: '',
      resources: '',
    })
    expect(await projects.createTemplate(sent).catch((error: Error) => error.message)).toBe(
      'redirect /manage/phone-bank',
    )
    expect(await prisma.group.findUniqueOrThrow({ where: { slug: 'phone-bank' } })).toMatchObject({
      template: true,
      hidden: true,
    })
  })

  it('a local group: gives back one without a town', async () => {
    const sent = form({ town: '', description: 'We meet on Thursdays.' })
    const { kept } = await refused(teams.createLocalCommunity, sent, volunteer, '/teams/new')
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['The town is empty.'])
    expect(await prisma.group.count({ where: { kind: 'local_community' } })).toBe(0)
  })
})

describe('the forms of applying', () => {
  it('to a project: gives back an answer that is missing, with the others', async () => {
    const asks = await createGroup({
      kind: 'project',
      slug: 'asks',
      questions: 'Why?\nWhen?',
      creatorId: creator.id,
    })
    const sent = form({
      slug: asks.slug,
      [answerField('Why?')]: 'Because it matters, at length.',
      [answerField('When?')]: '',
      commit: 'on',
    })
    const { kept } = await refused(
      projects.sendApplication,
      sent,
      volunteer,
      '/projects/asks/apply',
    )
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['“When?” has no answer.'])
    expect(await prisma.membership.count({ where: { groupId: asks.id } })).toBe(0)
  })

  it('to a project, sent twice: leads to its page, where the first waits, as before', async () => {
    const open = await createGroup({ kind: 'project', slug: 'open-asks', creatorId: creator.id })
    const sent = form({ slug: open.slug, text: 'I would like to help.', commit: 'on' })
    current.person = volunteer
    current.page = '/projects/open-asks/apply'
    const led = () => projects.sendApplication(sent).catch((error: Error) => error.message)
    expect(await led()).toBe('redirect /projects/open-asks')
    expect(await led()).toBe('redirect /projects/open-asks')
    expect(await prisma.membership.count({ where: { groupId: open.id } })).toBe(1)
  })

  // Rule 73; since 2026-12-14.
  describe('for a role of one’s team', () => {
    let comms: { id: string; slug: string }
    let role: { id: string }
    const page = () => `/teams/comms/roles/${role.id}/apply`
    const led = async (action: (sent: FormData) => Promise<void>, sent: FormData) => {
      current.person = volunteer
      current.page = page()
      return action(sent).catch((error: Error) => error.message)
    }
    const application = (text: string) => form({ slug: 'comms', role: role.id, text })

    beforeEach(async () => {
      comms = await createGroup({ kind: 'national_team', slug: 'comms', leadId: admin.id })
      for (const { id } of [admin, volunteer]) await createMembership(id, comms.id, 'member')
      role = await prisma.role.create({
        data: { groupId: comms.id, name: 'Press officer', byApplication: true },
      })
    })

    it('sends it once, tells the team’s lead, and leads back to the role', async () => {
      const there = `redirect /teams/comms/roles/${role.id}`
      expect(await led(teams.sendRoleApplication, application('I was a reporter.'))).toBe(there)
      expect(later).toHaveLength(1)
      await later[0]()
      expect(outbox.map(({ to }) => to)).toEqual([admin.email])
      // The same form sent twice.
      expect(await led(teams.sendRoleApplication, application('I was a reporter.'))).toBe(there)
      expect(later).toHaveLength(1)
      expect(await prisma.roleApplication.count()).toBe(1)
      expect(await led(teams.withdraw, application(''))).toBe(there)
      expect(await prisma.roleApplication.count()).toBe(0)
    })

    it('sends one that is empty like any other', async () => {
      const there = `redirect /teams/comms/roles/${role.id}`
      expect(await led(teams.sendRoleApplication, application(' \r\n '))).toBe(there)
      expect(await prisma.roleApplication.findMany()).toMatchObject([{ text: '' }])
      await later[0]()
      expect(outbox.map(({ to }) => to)).toEqual([admin.email])
    })

    it('gives back one for a role that somebody has by now', async () => {
      await prisma.roleHolder.create({
        data: { roleId: role.id, userId: admin.id, groupId: comms.id },
      })
      const sent = application('I was a reporter, at length.')
      const { to, kept } = await refused(teams.sendRoleApplication, sent, volunteer, page())
      expect(to).toContain(`${page()}?kept=`)
      expectGivenBack(kept, sent)
      expect(kept.said).toEqual(['This role takes no applications now.'])
      expect(await prisma.roleApplication.count()).toBe(0)
      expect(later).toHaveLength(0)
    })

    it('to the team, begun on the role’s page: keeps the role’s name, first among the answers', async () => {
      const newcomer = await createPerson({ name: 'Newcomer' })
      const other = await createGroup({ kind: 'national_team', slug: 'policy' })
      const send = async (person: Person, slug: string) => {
        current.person = person
        const sent = form({ slug, role: role.id, text: 'I write.' })
        await projects.sendApplication(sent).catch((error: Error) => error.message)
      }
      const answers = async (group: { id: string }) =>
        (
          await prisma.membership.findUniqueOrThrow({
            where: { userId_groupId: { userId: newcomer.id, groupId: group.id } },
          })
        ).applicationAnswers
      await send(newcomer, 'comms')
      expect(await answers(comms)).toEqual([{ question: 'Role', answer: 'Press officer' }])
      // Another team's role is none of this one's.
      await send(newcomer, 'policy')
      expect(await answers(other)).toEqual([])
    })
  })

  it('for a local circle to become a local group: gives back one without a lead', async () => {
    const town = await createGroup({
      kind: 'local_community',
      byApplication: false,
      listed: false,
      slug: 'asheville',
    })
    await createMembership(volunteer.id, town.id, 'member')
    const sent = form({ slug: town.slug, done: 'Two meetings and a stall at the market.' })
    const page = '/teams/asheville/become-a-group'
    const { kept } = await refused(teams.askLocalGroup, sent, volunteer, page)
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['Who would lead the group is not picked.'])
    expect(await prisma.request.count()).toBe(0)
  })
})

describe('the forms of one’s own', () => {
  it('the profile: gives back one whose ZIP code is not one', async () => {
    const sent = form({
      name: 'Volunteer Renamed',
      zip: '2880',
      about: 'A long answer about me.',
      why: 'Because.',
      interests: ['writing', 'design'],
      other: 'Podcasts',
      experience: '',
      hours: 'from_2_to_5',
    })
    const { kept } = await refused(me.saveProfile, sent, volunteer, '/me/edit')
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['A ZIP code has five digits.'])
    expect(await prisma.user.findUniqueOrThrow({ where: { id: volunteer.id } })).toMatchObject({
      name: 'Volunteer',
    })
  })

  it('a task’s result: gives back one where the task is no longer theirs', async () => {
    const sent = form({ task: task.id, result: 'https://example.com/the-design' })
    const { kept } = await refused(projects.markTaskDone, sent, member, '/projects/merch/1')
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['You can no longer mark this task done.'])
    expect(await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({
      done: false,
    })
  })

  it('claiming a task: back to its page, which asks once to book the time for it', async () => {
    // Matilda's ask, the vault's item `prompt volunteers to book diary time when they claim a
    // hub task`: the page shows it from the query alone (components/task-view.tsx).
    current.person = member
    const led = await projects
      .takeTask(form({ task: task.id }))
      .catch((error: Error) => error.message)
    expect(led).toBe('redirect /projects/merch/1?taken=1')
    expect(await peopleOf(task.id)).toEqual([member.id])
  })

  describe('a task’s result, typed and not sent, beside a button that is not Mark done', () => {
    // Since 2026-11-29: the steps above the field, and "Give this task back" below it, are
    // buttons of its form, and their actions give back what was typed (lib/kept.ts).
    const result = 'https://example.com/the-design, nearly done'
    let step: { id: string }
    beforeEach(async () => {
      await prisma.taskPerson.create({ data: { taskId: task.id, userId: member.id } })
      step = await prisma.taskStep.findFirstOrThrow({ where: { taskId: task.id } })
    })

    it('ticking a step: ticks it, and leads back to the steps with the text in its field', async () => {
      const sent = form({ task: task.id, result })
      const ticked = projects.tickTaskStepOf.bind(null, step.id, true)
      const { to, kept } = await refused(ticked, sent, member, '/projects/merch/1')
      expect(to).toMatch(/^\/projects\/merch\/1\?kept=[0-9a-f-]+#steps$/)
      expectGivenBack(kept, sent)
      expect(kept.said).toEqual([])
      expect(await prisma.taskStep.findUniqueOrThrow({ where: { id: step.id } })).toMatchObject({
        done: true,
      })
      // Unticked again, by the same way.
      const unticked = projects.tickTaskStepOf.bind(null, step.id, false)
      await refused(unticked, sent, member, '/projects/merch/1')
      expect((await prisma.taskStep.findUniqueOrThrow({ where: { id: step.id } })).done).toBe(false)
    })

    it('ticking a step with nothing typed: back to the steps, nothing kept', async () => {
      current.person = member
      const led = await projects
        .tickTaskStepOf(step.id, true, form({ task: task.id, result: ' ' }))
        .catch((error: Error) => error.message)
      expect(led).toBe('redirect /projects/merch/1#steps')
      // A step's form of its own, as whoever manages the project ticks, and as a page opened
      // before 2026-11-29 has it.
      current.person = creator
      const own = await projects
        .tickTaskStep(form({ step: step.id }))
        .catch((error: Error) => error.message)
      expect(own).toBe('redirect /projects/merch/1#steps')
      expect((await prisma.taskStep.findUniqueOrThrow({ where: { id: step.id } })).done).toBe(false)
    })

    it('ticking a step that is no longer theirs to tick: says so, and keeps the text', async () => {
      await prisma.group.update({ where: { id: merch.id }, data: { ended: 'done' } })
      const sent = form({ task: task.id, result })
      const ticked = projects.tickTaskStepOf.bind(null, step.id, true)
      const { kept } = await refused(ticked, sent, member, '/projects/merch/1')
      expectGivenBack(kept, sent)
      expect(kept.said).toEqual(['You can no longer change this.'])
      expect((await prisma.taskStep.findUniqueOrThrow({ where: { id: step.id } })).done).toBe(false)
    })

    it('giving the task back: unclaimed again, with the text to copy', async () => {
      const sent = form({ task: task.id, result })
      const { to, kept } = await refused(projects.giveTaskBack, sent, member, '/projects/merch/1')
      expect(to).toMatch(/^\/projects\/merch\/1\?kept=/)
      expectGivenBack(kept, sent)
      expect(kept.said).toEqual([])
      expect(await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({
        result: '',
      })
      expect(await peopleOf(task.id)).toEqual([])
    })
  })

  it('feedback: gives back its kind and text beyond the day’s five', async () => {
    current.person = volunteer
    const sent = form({ kind: 'problem', text: 'The sixth one.', page: '/projects' })
    for (let n = 0; n < 5; n++) {
      expect(await feedback.sendFeedback(null, sent)).toEqual({ sent: 'problem' })
    }
    expect(await feedback.sendFeedback(null, sent)).toEqual({
      refused: 'limit',
      kind: 'problem',
      text: 'The sixth one.',
    })
  })
})

// The vault's item `make the hub's acceptance email a personal welcome from the admin who
// accepted`, Spec 2 to 4.
describe('the welcome of an application to the hub, on the page of its Accept', () => {
  let applicant: Person
  let waiting: { id: string }
  const page = () => `/applications/accept?id=${waiting.id}`
  const stands = () => prisma.request.findUniqueOrThrow({ where: { id: waiting.id } })

  beforeEach(async () => {
    applicant = await createPerson({ name: 'Olivia Hartman', standing: 'applied' })
    waiting = await prisma.request.create({
      data: { kind: 'hub', userId: applicant.id, senderId: applicant.id },
    })
    resend.next = []
    resend.keys.clear()
    fakeResend()
  })
  afterEach(plainOutbox)

  const pressed = (send: FormData) => {
    current.person = admin
    current.page = page()
    return applications.acceptAndSend(send).then(
      () => 'saved',
      (error: Error) => error.message,
    )
  }
  const welcomes = () =>
    outbox.map(({ to, from, replyTo, subject }) => ({ to, from, replyTo, subject }))
  const accepts = () =>
    stands().then((request) => expect(request).toMatchObject({ status: 'accepted' }))

  it('accepts, and sends the text as it was typed, from the admin, before it answers, once', async () => {
    const sent = form({ request: waiting.id, text: 'Hi Olivia,\r\n\r\nWelcome!\r\n\r\nAdmin' })
    expect(await pressed(sent)).toBe('redirect /applications')
    expect(await stands()).toMatchObject({ status: 'accepted', decidedById: admin.id })
    expect(await prisma.user.findUniqueOrThrow({ where: { id: applicant.id } })).toMatchObject({
      standing: 'trial',
    })
    expect(welcomes()).toEqual([
      {
        to: applicant.email,
        from: 'People for a Pause <hello@peopleforapause.net>',
        replyTo: admin.email,
        subject: 'You’re now a member of People for a Pause. Ready to get started?',
      },
    ])
    expect(outbox[0].text).toContain('Hi Olivia,\n\nWelcome!\n\nAdmin\n\nOpen the volunteer hub')
    // Sent twice, a press that arrives again or a tab that stood open: tried again under the
    // key of that acceptance, which Resend has sent (with another sign-in link), so that
    // nothing more goes, and to the list as the first.
    expect(await pressed(sent)).toBe('redirect /applications')
    expect(outbox).toHaveLength(1)
  })

  it('where its welcome is refused, the acceptance stands, and the page has the text and the address', async () => {
    resend.next = ['refuse']
    const sent = form({ request: waiting.id, text: 'Hi Olivia,\n\nWelcome!\n\nAdmin' })
    const { to, kept } = await refused(applications.acceptAndSend, sent, admin, page())
    expect(to).toMatch(new RegExp(`^/applications/accept\\?id=${waiting.id}&unsent=refused&kept=`))
    expect(kept.said).toEqual([
      `Olivia Hartman is accepted. Send it yourself to ${applicant.email}:`,
    ])
    expect(kept.value('text')).toBe('Hi Olivia,\n\nWelcome!\n\nAdmin')
    await accepts()
    expect(outbox).toEqual([])
    // Pressed again, from the page it came from: tried again, and this time it goes.
    expect(await pressed(sent)).toBe('redirect /applications')
    expect(welcomes()).toHaveLength(1)
  })

  it('where nothing says whether its welcome went, the page says so; sent again, it goes once', async () => {
    resend.next = ['lose']
    const sent = form({ request: waiting.id, text: 'Hi Olivia,\n\nWelcome!\n\nAdmin' })
    const { to, kept } = await refused(applications.acceptAndSend, sent, admin, page())
    expect(to).toMatch(/&unsent=unknown&kept=/)
    expect(kept.said).toEqual([
      `Olivia Hartman is accepted. If they don’t have it, send it yourself to ${applicant.email}:`,
    ])
    await accepts()
    // It went, as Resend knows by its key: pressed again, nothing more goes.
    expect(outbox).toHaveLength(1)
    expect(await pressed(sent)).toBe('redirect /applications')
    expect(outbox).toHaveLength(1)
  })

  it('gives back an empty text, and one with a slot left, and decides and sends nothing', async () => {
    const texts = [
      [' \n ', 'The text is empty.'],
      [
        'Hi Olivia,\n\nI’m Admin, [your role].',
        'A slot is left to fill in or delete: [your role].',
      ],
    ]
    for (const [text, said] of texts) {
      const sent = form({ request: waiting.id, text })
      const { to, kept } = await refused(applications.acceptAndSend, sent, admin, page())
      expect(to).toBe(`${page()}&kept=${new URL(to, 'http://hub').searchParams.get('kept')}`)
      expectGivenBack(kept, sent)
      expect(kept.said).toEqual([said])
    }
    expect(await stands()).toMatchObject({ status: 'pending', decidedById: null })
    expect(later).toEqual([])
  })

  it('says so where the application no longer waits, and keeps the text to copy', async () => {
    const other = await createPerson({ name: 'Other', isAdmin: true })
    expect(await decideRequest(other, waiting.id, 'accepted', 'hub')).not.toBeNull()
    const sent = form({ request: waiting.id, text: 'Hi Olivia,\n\nWelcome.' })
    const { kept } = await refused(applications.acceptAndSend, sent, admin, page())
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['This application no longer waits.'])
    // Whoever is no admin may no longer do it.
    const { kept: theirs } = await refused(applications.acceptAndSend, sent, member, page())
    expect(theirs.said).toEqual(['You can no longer change this.'])
    expect(later).toEqual([])
  })

  // The welcome email's page (Spec 9 and 10 there): the text for everyone and one's own version.
  const welcomePage = '/applications/welcome'
  const onPage = async (action: (data: FormData) => Promise<void>, send: FormData) => {
    // As `requireInHub` reads them, with each request.
    current.person = await prisma.user.findUniqueOrThrow({ where: { id: admin.id } })
    current.page = welcomePage
    return action(send).then(
      () => 'saved',
      (error: Error) => error.message,
    )
  }
  const shared = async () =>
    (await prisma.sharedWelcome.findUniqueOrThrow({ where: { id: 1 } })).text
  const own = async () =>
    (await prisma.user.findUniqueOrThrow({ where: { id: admin.id } })).welcomeText

  it('the welcome email’s page: each text saved as it was typed, slots and all, what was changed alone', async () => {
    await prisma.sharedWelcome.create({ data: { text: 'For everyone.' } })
    const back = `redirect ${welcomePage}?saved=1`
    const first = 'Welcome!\r\n\r\n[A line about them.]'
    const opened = { shared: 'For everyone.', 'was.shared': mark('For everyone.') }
    expect(await onPage(applications.saveWelcome, form({ ...opened, shared: first }))).toBe(back)
    expect(await shared()).toBe('Welcome!\n\n[A line about them.]')
    expect(await own()).toBeNull()
    // "Use your own version": what was typed first, then a copy of the text for everyone.
    const typed = {
      shared: 'Welcome, all.',
      'was.shared': mark('Welcome!\n\n[A line about them.]'),
    }
    expect(await onPage(applications.ownWelcomeOn, form(typed))).toBe(back)
    expect(await shared()).toBe('Welcome, all.')
    expect(await own()).toBe('Welcome, all.')
    // Another admin changes the text for everyone while the page stands open: saving one's own
    // version takes nothing of theirs back.
    await prisma.sharedWelcome.update({ where: { id: 1 }, data: { text: 'By another admin.' } })
    const both = {
      shared: 'Welcome, all.',
      'was.shared': mark('Welcome, all.'),
      own: 'I’m Admin, [your role].',
      'was.own': mark('Welcome, all.'),
    }
    expect(await onPage(applications.saveWelcome, form(both))).toBe(back)
    expect(await shared()).toBe('By another admin.')
    expect(await own()).toBe('I’m Admin, [your role].')
    // Pressed in a tab that stood open from before, "Use your own version" leaves it as it is.
    const stale = { shared: 'By another admin.', 'was.shared': mark('By another admin.') }
    expect(await onPage(applications.ownWelcomeOn, form(stale))).toBe(back)
    expect(await own()).toBe('I’m Admin, [your role].')
    // "Use the text for everyone": theirs is gone, an empty field of it too, and nothing else.
    const off = { ...stale, own: '', 'was.own': mark('I’m Admin, [your role].') }
    expect(await onPage(applications.ownWelcomeOff, form(off))).toBe(back)
    expect(await own()).toBeNull()
    expect(await shared()).toBe('By another admin.')
  })

  it('the welcome email’s page: gives back an empty text, and all of it of whoever is no admin', async () => {
    await prisma.sharedWelcome.create({ data: { text: 'For everyone.' } })
    for (const [sent, why] of [
      [form({ shared: ' \n ' }), 'The text for everyone is empty.'],
      [form({ shared: 'For everyone.', own: '  ' }), 'Your own version is empty.'],
    ] as const) {
      const { kept } = await refused(applications.saveWelcome, sent, admin, welcomePage)
      expectGivenBack(kept, sent)
      expect(kept.said).toEqual([why])
    }
    // Turned on or off, the text for everyone has to hold something all the same.
    for (const action of [applications.ownWelcomeOn, applications.ownWelcomeOff]) {
      const empty = form({ shared: '' })
      const { kept } = await refused(action, empty, admin, welcomePage)
      expect(kept.said).toEqual(['The text for everyone is empty.'])
    }
    expect(await own()).toBeNull()
    const theirs = form({ shared: 'Mine', own: 'Mine too' })
    for (const action of [
      applications.saveWelcome,
      applications.ownWelcomeOn,
      applications.ownWelcomeOff,
    ]) {
      const { kept: back } = await refused(action, theirs, member, welcomePage)
      expectGivenBack(back, theirs)
      expect(back.said).toEqual(['You can no longer change this.'])
    }
    expect(await shared()).toBe('For everyone.')
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: member.id } })).welcomeText,
    ).toBeNull()
  })
})

// The vault's item `let admins reply to feedback by email from the hub`, Spec 1, 2 and 7.
describe('the reply to a piece of feedback, by email', () => {
  let writer: Person
  let feedback: { id: string }
  const page = () => `/feedback/reply?id=${feedback.id}`
  const key = '0b7e4a9e-2d1c-4f7a-9a51-3c6d2f1e8b40'

  beforeEach(async () => {
    // Outside the hub, with no messaging: answered by email.
    writer = await createPerson({ name: 'Theo Lindgren', standing: 'applied' })
    feedback = await prisma.feedback.create({
      data: { userId: writer.id, kind: 'question', text: 'How long does it take?', page: '/apply' },
    })
    resend.next = []
    resend.keys.clear()
    fakeResend()
  })
  afterEach(plainOutbox)
  /** The replies the hub kept of it: who sent each, and what it said. */
  const replies = () =>
    prisma.feedbackReply.findMany({
      where: { feedbackId: feedback.id },
      select: { id: true, authorId: true, text: true },
    })

  it('sends the text from the admin, with what was written, once, and then keeps the reply with its text', async () => {
    current.person = admin
    current.page = page()
    const sent = form({ feedback: feedback.id, key, text: 'Hi Theo,\n\nA day or two.\n\nAdmin' })
    const led = () =>
      replying.sendReply(sent).then(
        () => 'saved',
        (error: Error) => error.message,
      )
    expect(await led()).toBe('redirect /feedback')
    // The reply as it went, under its form's key, without what the email quotes below it.
    const kept = [{ id: key, authorId: admin.id, text: 'Hi Theo,\n\nA day or two.\n\nAdmin' }]
    expect(await replies()).toEqual(kept)
    expect(
      (await prisma.feedback.findUniqueOrThrow({ where: { id: feedback.id } })).resolvedAt,
    ).toBeNull()
    expect(outbox).toMatchObject([
      {
        to: writer.email,
        from: 'People for a Pause <hello@peopleforapause.net>',
        replyTo: admin.email,
        subject: 'Your feedback on the volunteer hub',
        idempotencyKey: `feedback-reply/${key}`,
      },
    ])
    expect(outbox[0].text).toContain('A day or two.\n\nAdmin\n\nOn ')
    expect(outbox[0].text).toContain('you wrote:\n\nHow long does it take?')
    // Sent twice, the same key: Resend sends one email, and the hub keeps one reply.
    expect(await led()).toBe('redirect /feedback')
    expect(outbox).toHaveLength(1)
    expect(await replies()).toEqual(kept)
    expect(later).toEqual([])
  })

  it('keeps no reply where its email is refused, and comes back for a new try under a new key', async () => {
    resend.next = ['refuse']
    const text = 'Hi Theo,\n\nA day or two.\n\nAdmin'
    const sent = form({ feedback: feedback.id, key, text })
    const { to, kept } = await refused(replying.sendReply, sent, admin, page())
    expect(to).toBe(`${page()}&kept=${new URL(to, 'http://hub').searchParams.get('kept')}`)
    expect(kept.said).toEqual(['The email could not be sent.'])
    expect(kept.value('text')).toBe(text)
    // The page makes the form a key of its own: whatever the refusal left of this one.
    expect(kept.value('key')).toBeUndefined()
    expect(await replies()).toEqual([])
    expect(outbox).toEqual([])
  })

  it('keeps no reply where nothing says whether its email went, and keeps its key: sent again as it is, it goes once', async () => {
    resend.next = ['lose']
    const sent = form({ feedback: feedback.id, key, text: 'Hi Theo,\n\nA day or two.\n\nAdmin' })
    const { kept } = await refused(replying.sendReply, sent, admin, page())
    expect(kept.said).toEqual([
      'The hub could not tell whether the email went. Sent again as it is, it goes once.',
    ])
    expect(kept.value('key')).toBe(key)
    expect(await replies()).toEqual([])
    expect(outbox).toHaveLength(1)
    // The form as it came back, sent again: Resend answers as it did, and the reply is kept.
    current.person = admin
    current.page = page()
    const again = form({
      feedback: feedback.id,
      key: kept.value('key')!,
      text: kept.value('text')!,
    })
    await expect(replying.sendReply(again)).rejects.toThrow('redirect /feedback')
    expect(await replies()).toMatchObject([{ id: key, authorId: admin.id }])
    expect(outbox).toHaveLength(1)
  })

  it('gives back an empty text, and one that says no more than its page put in', async () => {
    const texts = [
      [' ', 'The text is empty.'],
      ['Hi Theo,\r\n\r\n\r\n\r\nAdmin', 'Nothing is written between the greeting and your name.'],
    ]
    for (const [text, said] of texts) {
      const sent = form({ feedback: feedback.id, key, text })
      const { to, kept } = await refused(replying.sendReply, sent, admin, page())
      expect(to).toBe(`${page()}&kept=${new URL(to, 'http://hub').searchParams.get('kept')}`)
      expectGivenBack(kept, sent)
      expect(kept.said).toEqual([said])
    }
    expect(await replies()).toEqual([])
    expect(later).toEqual([])
  })

  it('says so where it is answered in a DM, or by whoever is no admin, and keeps the text', async () => {
    const inside = await prisma.feedback.create({
      data: { userId: member.id, kind: 'other', text: 'From the hub', page: '/' },
    })
    const sent = form({ feedback: inside.id, key, text: 'Hi Member,\n\nThanks.' })
    const { kept } = await refused(
      replying.sendReply,
      sent,
      admin,
      `/feedback/reply?id=${inside.id}`,
    )
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['This feedback can no longer be answered by email.'])
    const theirs = form({ feedback: feedback.id, key, text: 'Hi Theo,\n\nMine.' })
    const { kept: back } = await refused(replying.sendReply, theirs, member, page())
    expect(back.said).toEqual(['This feedback can no longer be answered by email.'])
    expect(await prisma.feedbackReply.count()).toBe(0)
    expect(later).toEqual([])
  })
})

describe('the admins’ forms', () => {
  it('a section of Resources: gives back one without a name', async () => {
    const sent = form({ name: ' ' })
    const page = '/resources/edit/section'
    const { kept } = await refused(resources.saveSection, sent, admin, page)
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['The name is empty.'])
  })

  it('a resource: gives back one whose link no page may have', async () => {
    const section = await prisma.resourceSection.create({ data: { position: 1, name: 'Guides' } })
    const sent = form({
      sectionId: section.id,
      title: 'The templates',
      url: '/resources#templates',
      description: 'Where they are.',
    })
    const page = `/resources/edit/resource?section=${section.id}`
    const { kept } = await refused(resources.saveResource, sent, admin, page)
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual([expect.stringMatching(/^The link starts with https:\/\//)])
    expect(await prisma.resource.count()).toBe(0)
  })

  it('a resource that was removed meanwhile: says so, and keeps the text', async () => {
    const section = await prisma.resourceSection.create({ data: { position: 1, name: 'Guides' } })
    const sent = form({ id: crypto.randomUUID(), sectionId: section.id, title: 'T', url: '/teams' })
    const { kept } = await refused(resources.saveResource, sent, admin, '/resources/edit/resource')
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['You can no longer change this.'])
  })

  it('an announcement: gives back one whose last day has passed', async () => {
    const sent = form({
      title: 'Rally on Saturday',
      body: 'Come!\n\nhttps://luma.com/pfp',
      isTask: 'on',
      bar: 'on',
      showUntil: '2020-01-01',
    })
    const { kept } = await refused(announcement.save, sent, admin, '/announcement')
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['The last day to show it has passed.'])
    expect(await prisma.announcement.count()).toBe(0)
  })

  it('a draft that another admin posted meanwhile: Save draft gives it back, and changes nothing', async () => {
    const posted = await prisma.announcement.create({ data: { title: 'Rally on Saturday' } })
    const sent = form({ id: String(posted.id), title: 'Rally on Sunday', body: '', showUntil: '' })
    const page = `/announcement?id=${posted.id}`
    const { kept } = await refused(announcement.saveDraft, sent, admin, page)
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['This announcement is no longer a draft.'])
    expect(await prisma.announcement.findUnique({ where: { id: posted.id } })).toMatchObject({
      title: 'Rally on Saturday',
    })
  })

  it('a draft whose last day has passed since it was saved: Post gives it back, unposted', async () => {
    const draft = await prisma.announcement.create({
      data: { title: 'Rally on Saturday', showUntil: new Date('2020-01-01'), postedAt: null },
    })
    const sent = form({
      id: String(draft.id),
      title: 'Rally on Saturday',
      body: '',
      showUntil: '2020-01-01',
      'was.showUntil': mark('2020-01-01'),
    })
    const { kept } = await refused(announcement.save, sent, admin, `/announcement?id=${draft.id}`)
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['The last day to show it has passed.'])
    expect(await prisma.announcement.findUnique({ where: { id: draft.id } })).toMatchObject({
      postedAt: null,
    })
  })

  it('an announcement’s Take down: gives back one that is no longer current', async () => {
    const old = await prisma.announcement.create({
      data: { title: 'Rally on Saturday', takenDownAt: new Date() },
    })
    await prisma.announcement.create({ data: { title: 'Share our post' } })
    const sent = form({ id: String(old.id), title: 'Rally on Sunday', body: '', showUntil: '' })
    const page = `/announcement?id=${old.id}`
    const { kept } = await refused(announcement.takeDown, sent, admin, page)
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['This announcement is no longer current.'])
    expect(await prisma.announcement.findUnique({ where: { id: old.id } })).toMatchObject({
      title: 'Rally on Saturday',
    })
  })

  it('a direct link: gives back one without a label', async () => {
    const sent = form({ label: '', page: '', lastDay: '2099-12-31' })
    const { kept } = await refused(links.makeLink, sent, admin, '/direct-links')
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['The label is empty.'])
    expect(await prisma.directLink.count()).toBe(0)
  })

  it('a direct link’s last day: gives back one that has passed', async () => {
    const link = await prisma.directLink.create({
      data: { token: 'a-token', label: 'Workshop', lastDay: new Date('2099-12-31') },
    })
    const sent = form({ link: link.id, lastDay: '2020-01-01' })
    const { kept } = await refused(links.saveLastDay, sent, admin, '/direct-links')
    expectGivenBack(kept, sent)
    expect(kept.said).toEqual(['The last day has passed: it is today or later.'])
  })
})

describe('the way in', () => {
  describe('the application, as whoever is in the hub updates their profile with it (since 2026-12-01)', () => {
    const answers = {
      about: 'About me, once more.',
      why: 'Still my kids.',
      interests: ['writing'],
      other: '',
      experience: '',
      hours: 'from_5_to_10',
      event: 'no',
    }

    it('gives back one that lacks an answer, and saves nothing of it', async () => {
      const sent = form({ ...answers, heard: ['friend', 'other'], 'heard-other': ' ' })
      const { to, kept } = await refused(applying.updateAnswers, sent, volunteer, '/apply')
      expect(to).toMatch(/^\/apply\?kept=/)
      expectGivenBack(kept, sent)
      expect(kept.said).toEqual(['Say where you heard about us.'])
      expect(await prisma.user.findUniqueOrThrow({ where: { id: volunteer.id } })).toMatchObject({
        about: null,
        hours: null,
        beenToEvent: null,
        heardFrom: [],
      })
    })

    it('saves every answer it shows, and leads to the profile', async () => {
      current.person = volunteer
      current.page = '/apply'
      const sent = form({
        ...answers,
        heard: ['friend', 'web_search', 'other'],
        'heard-other': 'A poster',
        'heard-search': 'pause ai',
      })
      const led = await applying.updateAnswers(sent).then(
        () => 'saved',
        (error: Error) => error.message,
      )
      expect(led).toBe('redirect /me')
      expect(await prisma.user.findUniqueOrThrow({ where: { id: volunteer.id } })).toMatchObject({
        about: 'About me, once more.',
        whyAiRisk: 'Still my kids.',
        interests: ['writing'],
        hours: 'from_5_to_10',
        beenToEvent: false,
        heardFrom: ['friend', 'web_search', 'other'],
        heardFromOther: 'A poster',
        heardFromSearch: 'pause ai',
      })
    })
  })

  describe('the volunteer agreement (rule 66; since 2026-12-04)', () => {
    const signing = { agree: 'on', adult: 'on', signature: 'Volunteer Person' }

    it('on its page: gives back one without both boxes or a name, and signs nothing', async () => {
      for (const sent of [
        form({ next: '/teams', agree: 'on', signature: 'Volunteer Person' }),
        form({ next: '/teams', ...signing, signature: '  ' }),
      ]) {
        const page = '/agreement?next=%2Fteams'
        const { to, kept } = await refused(agreement.sign, sent, volunteer, page)
        expect(to).toMatch(/^\/agreement\?next=%2Fteams&kept=/)
        expectGivenBack(kept, sent)
        expect(kept.said).toEqual([UNSIGNED])
      }
      expect(await prisma.user.findUniqueOrThrow({ where: { id: volunteer.id } })).toMatchObject({
        agreementVersion: null,
        agreementName: null,
      })
    })

    it('on its page: signs as the name typed, and leads on to the page asked for', async () => {
      current.person = volunteer
      current.page = '/agreement?next=%2Fteams'
      const led = await agreement
        .sign(form({ next: '/teams', ...signing }))
        .catch((error: Error) => error.message)
      expect(led).toBe('redirect /teams')
      expect(await prisma.user.findUniqueOrThrow({ where: { id: volunteer.id } })).toMatchObject({
        agreementVersion: AGREEMENT_VERSION,
        agreementName: 'Volunteer Person',
      })
    })

    it('in the application: gives back a complete one without a signature, and sends nothing', async () => {
      const applicant = await createPerson({ standing: 'signed_up', name: 'Applicant' })
      const sent = form({
        about: 'About me.',
        why: 'My kids.',
        interests: ['writing'],
        other: '',
        experience: '',
        hours: 'from_5_to_10',
        event: 'no',
        heard: ['friend'],
        commitment: 'on',
        agree: 'on',
        signature: 'Applicant Person',
      })
      const { to, kept } = await refused(applying.sendAnswers, sent, applicant, '/apply')
      expect(to).toMatch(/^\/apply\?error=1&committed=1&unsigned=1&kept=/)
      expect(kept.value('agree')).toBe('on')
      expect(kept.value('signature')).toBe('Applicant Person')
      expect(await prisma.user.findUniqueOrThrow({ where: { id: applicant.id } })).toMatchObject({
        standing: 'signed_up',
        agreementVersion: null,
      })
      expect(later).toEqual([])
      // Signed, it is sent, and the agreement with it.
      current.page = '/apply'
      const led = await applying
        .sendAnswers(form({ ...Object.fromEntries(sent), interests: ['writing'], adult: 'on' }))
        .catch((error: Error) => error.message)
      expect(led).toBe('redirect /apply')
      expect(await prisma.user.findUniqueOrThrow({ where: { id: applicant.id } })).toMatchObject({
        standing: 'applied',
        agreementVersion: AGREEMENT_VERSION,
        agreementName: 'Applicant Person',
      })
    })
  })

  it('the sign-in form: gives back an address that is none, once', async () => {
    const sent = form({ email: 'not an address', next: '/' })
    const { to, kept } = await refused(signIn.requestLink, sent, null, '/sign-in')
    expect(to).toMatch(/^\/sign-in\?error=invalid&kept=/)
    expectGivenBack(kept, sent)
  })

  it('a direct link’s form: gives back what was typed, once', async () => {
    await prisma.directLink.create({
      data: { token: 'open-token', label: 'Workshop', lastDay: new Date('2099-12-31') },
    })
    const sent = form({ token: 'open-token', name: 'Someone', email: 'nope', zip: '28804' })
    const { to, kept } = await refused(join.signUpByDirectLink, sent, null, '/join/open-token')
    expect(to).toMatch(/^\/join\/open-token\?error=invalid&kept=/)
    expectGivenBack(kept, sent)
    expect(await prisma.user.count({ where: { name: 'Someone' } })).toBe(0)
  })
})

describe('a local group that an admin establishes (rule 69: until 2026-12-09 the members near it were emailed of it)', () => {
  // The volunteer lives in Asheville; the member, who would lead it, is in the group.
  let community: { id: string; slug: string }
  beforeEach(async () => {
    community = await createGroup({
      kind: 'local_community',
      byApplication: false,
      name: 'Asheville for a Pause',
      slug: 'asheville',
      place: 'Asheville, NC',
      zip: '28801',
    })
    await createMembership(member.id, community.id, 'member')
    current.person = admin
  })
  /** Where the action led; then what it left for after its response, run. */
  const run = async (action: () => Promise<void>) => {
    const led = await action().catch((error: Error) => error.message)
    expect(outbox).toEqual([])
    for (const task of later) await task()
    return led
  }
  /** What the hub emailed whoever lives near it and is not in it. */
  const emailed = () => outbox.filter(({ to }) => to === volunteer.email)

  it('"Make … lead": to Manage’s members; its new lead is told, nobody near it', async () => {
    const sent = form({
      group: community.id,
      name: 'Asheville for a Pause',
      description: '',
      resources: '',
      place: 'Asheville, NC',
      zip: '28801',
      slug: 'asheville',
    })
    expect(await run(() => manage.makeLead(member.id, sent))).toBe(
      'redirect /manage/asheville#members',
    )
    // Its new lead hears that they lead it, as it is named now (the vault's item "map the hub's
    // triggers and notifications as a flowchart", Decided changes, 2).
    expect(outbox.map(({ kind, to, subject }) => [kind, to, subject])).toEqual([
      [
        'given-part',
        member.email,
        'P4P Hub: Admin made you the lead of the local group “Asheville for a Pause”',
      ],
    ])
    // Whoever made themselves its lead is not told.
    later.length = 0
    outbox.length = 0
    await createMembership(admin.id, community.id, 'member')
    expect(await run(() => manage.makeLead(admin.id, sent))).toBe(
      'redirect /manage/asheville#members',
    )
    expect(outbox).toEqual([])
  })

  it('Accept of its application: to the list, and nobody near it is emailed', async () => {
    const request = await prisma.request.create({
      data: { kind: 'local_group', groupId: community.id, senderId: member.id, leadId: member.id },
    })
    expect(await run(() => applications.acceptRequest(form({ request: request.id })))).toBe(
      'redirect /applications',
    )
    expect(emailed()).toEqual([])
  })

  it('a local circle or group that an admin adds: to its page, and nobody near it is emailed', async () => {
    const added = [
      ['local_community', 'Hendersonville circle', 'hendersonville-circle'],
      ['local_group', 'Hendersonville for a Pause', 'hendersonville-for-a-pause'],
    ]
    for (const [kind, name, slug] of added) {
      const where = { place: 'Asheville, NC', zip: '28801', description: '', resources: '' }
      const group = form({ kind, name, ...where })
      expect(await run(() => teams.createTeam(group))).toBe(`redirect /teams/${slug}`)
    }
    expect(emailed()).toEqual([])
  })
})

describe('the email of a project created as a team’s (rule 65; since 2026-12-01)', () => {
  it('"Create project": to the team’s other members after the response, and its page says to how many', async () => {
    const team = await createGroup({
      kind: 'national_team',
      name: 'Comms team',
      slug: 'comms',
      leadId: member.id,
    })
    for (const one of [member, creator, volunteer]) {
      await createMembership(one.id, team.id, 'member')
    }
    current.person = volunteer
    const sent = form({ name: 'Press kit', kind: 'project', description: '', share: 'team:comms' })
    const create = () => projects.createProject(sent).catch((error: Error) => error.message)
    expect(await create()).toBe('redirect /projects/press-kit?emailed=2')
    expect(outbox).toEqual([])
    for (const task of later) await task()
    expect(outbox.map(({ to, subject }) => [to, subject]).sort()).toEqual(
      [
        [creator.email, 'New project in Comms team: Press kit'],
        [member.email, 'New project in Comms team: Press kit'],
      ].sort(),
    )
    // The same form sent twice is the same project: nobody is emailed again, and its page says
    // nothing.
    later.length = 0
    outbox.length = 0
    expect(await create()).toBe('redirect /projects/press-kit')
    for (const task of later) await task()
    expect(outbox).toEqual([])
  })
})

describe('the email of a new event (rule 72; since 2026-12-11)', () => {
  const run = async (action: () => Promise<void>) => {
    later.length = 0
    outbox.length = 0
    const led = await action().catch((error: Error) => error.message)
    for (const task of later) await task()
    return { led, sent: outbox.map(({ to, subject }) => [to, subject]) }
  }

  it('Save of a new one: to the group’s other members after the response, and the events it leads back to say to how many', async () => {
    current.person = creator
    const { name } = await prisma.group.findUniqueOrThrow({ where: { id: merch.id } })
    const sent = form({ group: merch.id, title: 'Sticker swap', time: 'Tuesdays, 7 pm ET' })
    expect(await run(() => manage.saveEvent(sent))).toEqual({
      led: 'redirect /manage/merch?told=1#events',
      sent: [[member.email, `New event in ${name}: Sticker swap`]],
    })
    // The same form sent twice is the same event: nobody is emailed again.
    expect(await run(() => manage.saveEvent(sent))).toEqual({
      led: 'redirect /manage/merch#events',
      sent: [],
    })
    // A change emails nobody.
    const event = await prisma.event.findFirstOrThrow()
    const changed = form({
      group: merch.id,
      event: event.id,
      title: 'Sticker swap at the library',
      time: 'Tuesdays, 7 pm ET',
    })
    expect(await run(() => manage.saveEvent(changed))).toEqual({
      led: 'redirect /manage/merch#events',
      sent: [],
    })
    expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toMatchObject({
      title: 'Sticker swap at the library',
    })
  })

  it('Save of one that "Add an event" on the page opened: back to the page; to nobody where nobody else is in it', async () => {
    current.person = creator
    const sent = form({ group: merch.id, title: 'Design call', day: '2099-01-05', from: 'page' })
    expect(await run(() => manage.saveEvent(sent))).toMatchObject({
      led: 'redirect /projects/merch?told=1#events',
    })
    await prisma.user.update({ where: { id: member.id }, data: { eventEmails: false } })
    const again = form({ group: merch.id, title: 'Second call', from: 'page' })
    expect(await run(() => manage.saveEvent(again))).toEqual({
      led: 'redirect /projects/merch#events',
      sent: [],
    })
  })

  it('"Email me about" on the profile: turned off and on again, where it was changed', async () => {
    current.person = member
    const save = (on: string, was: string) =>
      run(() => me.saveEmails(form({ events: on, 'was:events': was })))
    expect((await save('never', 'on')).led).toBe('redirect /me?emails=saved#email')
    expect((await prisma.user.findUniqueOrThrow({ where: { id: member.id } })).eventEmails).toBe(
      false,
    )
    // A form that stood open since does not take it back where it was not changed there.
    await save('on', 'on')
    expect((await prisma.user.findUniqueOrThrow({ where: { id: member.id } })).eventEmails).toBe(
      false,
    )
    await save('on', 'never')
    expect((await prisma.user.findUniqueOrThrow({ where: { id: member.id } })).eventEmails).toBe(
      true,
    )
  })
})

describe('"Make manager" (rule 29) tells whom it made one (Decided changes, 2 of the vault\'s item "map the hub\'s triggers and notifications as a flowchart")', () => {
  it('emails them once, and nobody of "Remove as manager"', async () => {
    current.person = creator
    const sent = form({
      group: merch.id,
      name: 'Merch',
      commitment: '',
      description: '',
      resources: '',
      instructions: '',
    })
    const run = async (action: () => Promise<void>) => {
      later.length = 0
      outbox.length = 0
      await action().catch((error: Error) => error.message)
      for (const task of later) await task()
      return outbox.map(({ to, subject, kind }) => [to, subject, kind])
    }
    expect(await run(() => manage.makeManager(member.id, sent))).toEqual([
      [member.email, 'P4P Hub: Creator made you a manager of the project “Merch”', 'given-part'],
    ])
    expect(outbox[0].text).toContain('https://hub.test/projects/merch')
    // Made again, as a second click would: nothing new, nobody told.
    expect(await run(() => manage.makeManager(member.id, sent))).toEqual([])
    expect(await run(() => manage.takeBackManager(member.id, sent))).toEqual([])
  })
})
