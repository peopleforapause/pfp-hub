import { isValidElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listFeedback, sendFeedback } from '@/data/feedback'
import { getGroup, listGroups } from '@/data/groups'
import { listRequests } from '@/data/hub'
import { listWaiting } from '@/data/memberships'
import { getPerson, listAdminEmails, type Person } from '@/data/people'
import { prisma } from '@/data/prisma'
import { getProfile, listPeople, namesFor } from '@/data/profiles'
import { isAdmin } from '@/data/rules'
import { AGREEMENT_VERSION } from '@/lib/agreement'
import { auth } from '@/lib/auth'
import { createSignInUrl, LINK_LIFETIME } from '@/lib/sign-in'
import { createGroup, createMembership, createPerson } from '@/test/factories'

// Rule 75: an admin sees the hub as a member, in one browser. The session, the actions and the
// frame run here as a request would run them, for the browser whose cookies `browser` holds:
// its session's and the member's view's, which an action sets (`set`, with how) and deletes.

const browser = vi.hoisted(() => ({
  session: '',
  jar: new Map<string, string>(),
  set: [] as { name: string; options: Record<string, unknown> }[],
}))
vi.mock('next/headers', () => ({
  headers: async () =>
    new Headers({
      cookie: [browser.session, ...[...browser.jar].map(([name, value]) => `${name}=${value}`)]
        .filter(Boolean)
        .join('; '),
      'x-hub-asked-for': '/projects',
    }),
  cookies: async () => ({
    get: (name: string) => {
      const value = browser.jar.get(name)
      return value === undefined ? undefined : { name, value }
    },
    set: (name: string, value: string, options: Record<string, unknown>) => {
      browser.jar.set(name, value)
      browser.set.push({ name, options })
    },
    delete: (name: string) => browser.jar.delete(name),
  }),
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`)
  },
  notFound: () => {
    throw new Error('not found')
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  after: () => {},
}))

const { currentPerson, seesAsMember } = await import('@/lib/session')
const { seeAsMember, backToAdmin } = await import('@/app/me/actions')
const { resolveFeedback } = await import('@/app/feedback/actions')
const { HubFrame } = await import('@/components/hub-frame')

/** Signs this browser in as `person`, by a link, with no other cookie. */
async function signedInAs(person: { id: string }): Promise<void> {
  browser.jar.clear()
  const token = new URL(await createSignInUrl(person.id, LINK_LIFETIME.signIn)).searchParams.get(
    'token',
  )
  const { headers } = await auth().api.redeemSignInLink({
    body: { token: token ?? '' },
    headers: new Headers(),
    returnHeaders: true,
  })
  browser.session = headers
    .getSetCookie()
    .map((line) => line.split(';')[0])
    .join('; ')
}

/** Sends a form with these fields to its action, and returns where it leads. */
async function send(
  action: (form: FormData) => Promise<void>,
  fields: Record<string, string> = {},
): Promise<string> {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) form.set(name, value)
  try {
    await action(form)
  } catch (error) {
    const to = error instanceof Error && /^redirect (.+)$/.exec(error.message)?.[1]
    if (to) return to
    throw error
  }
  throw new Error('The action led nowhere.')
}

/** Whether the frame of a page holds the bar of the member's view. */
async function hasBar(person: Person | null): Promise<boolean> {
  const found = (node: ReactNode): boolean => {
    if (Array.isArray(node)) return node.some(found)
    if (!isValidElement<{ children?: ReactNode }>(node)) return false
    const { type } = node
    return (
      (typeof type === 'function' && type.name === 'MemberViewBar') || found(node.props.children)
    )
  }
  return found(await HubFrame({ person, children: null }))
}

const signed = { agreementVersion: AGREEMENT_VERSION }
let admin: Person
let member: Person
let jane: Person

beforeEach(async () => {
  browser.session = ''
  browser.jar.clear()
  browser.set.length = 0
  admin = await createPerson({ name: 'Ada Admin', isAdmin: true, ...signed })
  member = await createPerson({ name: 'Max Member', ...signed })
  jane = await createPerson({ name: 'Jane Doe', ...signed })
})

describe('rule 75: an admin sees the hub as a member, in one browser', () => {
  it('takes the admin’s flag away in this browser alone, until “Back to admin”', async () => {
    await signedInAs(admin)
    expect(await currentPerson()).toMatchObject({ id: admin.id, isAdmin: true })
    expect(await seesAsMember()).toBe(false)
    expect(await hasBar(await currentPerson())).toBe(false)

    expect(await send(seeAsMember)).toBe('/me')
    expect(browser.set).toEqual([
      {
        name: 'member_view',
        options: expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
      },
    ])
    const seen = await currentPerson()
    expect(seen).toEqual({ ...(await getPerson(admin.id)), isAdmin: false })
    expect(isAdmin(seen!)).toBe(false)
    expect(await seesAsMember()).toBe(true)
    expect(await hasBar(seen)).toBe(true)
    // The database has them as an admin still, and so does their other browser.
    expect(await getPerson(admin.id)).toMatchObject({ isAdmin: true })
    const kept = new Map(browser.jar)
    browser.jar.delete('member_view')
    expect(await currentPerson()).toMatchObject({ isAdmin: true })
    browser.jar = kept

    // Back to the page it stood on, a page of the hub alone.
    expect(await send(backToAdmin, { back: '/applications' })).toBe('/applications')
    expect(browser.jar.has('member_view')).toBe(false)
    expect(await currentPerson()).toMatchObject({ isAdmin: true })
    await send(seeAsMember)
    expect(await send(backToAdmin, { back: 'https://elsewhere.example/' })).toBe('/')
  })

  it('gives an admin from data/ what a member gets, and leaves what they lead theirs', async () => {
    const hidden = await createGroup({ name: 'Hidden', slug: 'hidden', hidden: true })
    const theirs = await createGroup({ name: 'Theirs', slug: 'theirs', leadId: admin.id })
    await createMembership(admin.id, theirs.id, 'member')
    const other = await createGroup({ name: 'Other', slug: 'other' })
    await createMembership(jane.id, other.id, 'pending', 'Let me in')
    await prisma.request.create({ data: { kind: 'hub', userId: jane.id } })
    await sendFeedback(jane, { kind: 'other', text: 'More maps', page: '/map' })

    await signedInAs(admin)
    const asAdmin = (await currentPerson())!
    await send(seeAsMember)
    const seen = (await currentPerson())!

    // What the admin had, the member's view has not: as for a member.
    expect((await listGroups(asAdmin)).map(({ slug }) => slug)).toContain('hidden')
    for (const reader of [seen, member]) {
      expect((await listGroups(reader)).map(({ slug }) => slug)).not.toContain(hidden.slug)
      expect(await getGroup(reader, hidden.slug)).toBeNull()
      expect(await getGroup(reader, other.slug)).toMatchObject({ canManage: false })
      expect(await getProfile(reader, jane.id)).toMatchObject({ name: 'Jane D.', email: null })
      expect((await namesFor(reader))(jane)).toBe('Jane D.')
      expect(await listRequests(reader)).toBeNull()
      expect(await listWaiting(reader)).toBeNull()
      expect(await listFeedback(reader)).toBeNull()
    }
    expect(await getGroup(asAdmin, other.slug)).toMatchObject({ canManage: true })
    expect(await getProfile(asAdmin, jane.id)).toMatchObject({ name: 'Jane Doe' })
    // What they lead stays theirs, as anybody's.
    expect(await getGroup(seen, theirs.slug)).toMatchObject({ canManage: true })
    // What they are to others stays: their name whole, "Admin", the admins' emails.
    expect((await namesFor(member))(admin)).toBe('Ada Admin')
    expect((await listPeople(member))?.find(({ id }) => id === admin.id)).toMatchObject({
      isAdmin: true,
    })
    expect(await listAdminEmails()).toEqual([admin.email])
  })

  it('acts as a member in an action called directly', async () => {
    await sendFeedback(jane, { kind: 'other', text: 'More maps', page: '/map' })
    const feedback = await prisma.feedback.findFirstOrThrow()
    await signedInAs(admin)
    await send(seeAsMember)
    await send(resolveFeedback, { feedback: feedback.id })
    expect(await prisma.feedback.findFirstOrThrow()).toMatchObject({ resolvedAt: null })
    await send(backToAdmin, { back: '/feedback' })
    await send(resolveFeedback, { feedback: feedback.id })
    expect(await prisma.feedback.findFirstOrThrow()).toMatchObject({ resolvedById: admin.id })
  })

  it('does nothing and shows nothing for anybody else, a cookie of their own too', async () => {
    await signedInAs(member)
    browser.jar.set('member_view', 'on')
    expect(await currentPerson()).toEqual(await getPerson(member.id))
    expect(await seesAsMember()).toBe(false)
    expect(await hasBar(await currentPerson())).toBe(false)
    expect(await send(seeAsMember)).toBe('/me')
    expect(browser.set).toEqual([])
    expect(await send(backToAdmin, { back: '/projects' })).toBe('/projects')
    expect(await currentPerson()).toEqual(await getPerson(member.id))

    // Nor for an admin who is not in the hub, whom nothing of it opens.
    const outside = await createPerson({ isAdmin: true, standing: 'applied', ...signed })
    await signedInAs(outside)
    browser.jar.set('member_view', 'on')
    expect(await seesAsMember()).toBe(false)
    expect(await currentPerson()).toEqual(await getPerson(outside.id))
  })
})
