import { afterEach, describe, expect, it, vi } from 'vitest'
import { getChannel, listConversations, sendMessage } from '@/data/messages'
import { prisma } from '@/data/prisma'
import { hasMessaging, inHub } from '@/data/rules'
import { createGroup, createMembership, createPerson } from '@/test/factories'
import { historyNaming } from '@/test/history'
import { deleteAccounts, makeAccounts } from './checking'

// The accounts of a check on production (the vault's project ",implement messaging in the
// hub", Spec 30.4; README, Messaging): made for it, marked TEST, in the hub and no admins,
// with a project of their own, and deleted with it, each by its address.

const ONE = 'us+one@example.org'
const TWO = 'us+two@example.org'
const person = (email: string) => prisma.user.findUniqueOrThrow({ where: { email } })

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('the accounts of a check', () => {
  it('are made in the hub, marked TEST and no admins, with a project of their own to write in', async () => {
    const made = await makeAccounts([' Us+One@Example.org ', TWO])
    expect(made.people).toMatchObject([
      { name: 'TEST One', email: ONE },
      { name: 'TEST Two', email: TWO },
    ])
    for (const { link } of made.people) {
      expect(link).toMatch(/^https:\/\/hub\.test\/sign-in\/link\?token=[\w-]{43}$/)
    }
    const [one, two] = [await person(ONE), await person(TWO)]
    for (const account of [one, two]) {
      expect(inHub(account)).toBe(true)
      expect(account).toMatchObject({ isAdmin: false, zip: null, source: 'check' })
      // Welcomed already: the hub sends them no welcome.
      expect(account.welcomedAt).not.toBeNull()
    }
    const project = await prisma.group.findUniqueOrThrow({
      where: { slug: 'test-project' },
      include: { memberships: true },
    })
    expect(project).toMatchObject({
      name: 'TEST project',
      kind: 'project',
      listed: false,
      hidden: false,
      byApplication: false,
      creatorId: one.id,
    })
    expect(project.memberships.map(({ userId, status }) => [userId, status]).sort()).toEqual(
      [
        [one.id, 'member'],
        [two.id, 'member'],
      ].sort(),
    )
    expect(made.project).toBe('https://hub.test/projects/test-project')
    expect(made.people.map(({ dm }) => dm)).toEqual([
      `https://hub.test/messages/dm/${one.id}`,
      `https://hub.test/messages/dm/${two.id}`,
    ])
    expect(made.channel).toBe(`https://hub.test/messages/${project.id}`)
    // Named to the switch, they write to each other there, and are in nobody else's channel.
    vi.stubEnv('MESSAGING', 'some')
    expect(hasMessaging(one)).toBe(false)
    vi.stubEnv('MESSAGING_FOR', `${ONE},${TWO}`)
    expect(await listConversations(two)).toEqual({
      rows: [{ id: project.id, kind: 'project', name: 'TEST project', last: null, unread: 0 }],
      threads: [],
    })
    expect(await sendMessage(one, project.id, 'Hello')).toBe('sent')
    expect((await getChannel(two, project.id))?.messages).toMatchObject([{ text: 'Hello' }])
  })

  it('are not made where an address has an account, or is none', async () => {
    const real = await createPerson({ email: 'real@example.org' })
    await expect(makeAccounts([ONE, real.email])).rejects.toThrow(
      'Nothing was made: real@example.org has an account already.',
    )
    await expect(makeAccounts([ONE, 'not an address'])).rejects.toThrow('is no email address')
    await expect(makeAccounts([ONE, ONE])).rejects.toThrow('named twice')
    await expect(makeAccounts([])).rejects.toThrow('Name the addresses')
    expect(await prisma.user.count()).toBe(1)
    expect(await prisma.group.count()).toBe(0)
  })

  it('are deleted by their addresses, with their project, what they wrote and what history had of them', async () => {
    await makeAccounts([ONE, TWO])
    const [one, two] = [await person(ONE), await person(TWO)]
    const { id } = await prisma.group.findUniqueOrThrow({ where: { slug: 'test-project' } })
    await sendMessage(one, id, 'Hello')
    await sendMessage(two, id, 'Hello back')
    const bystander = await createPerson()
    const done = await deleteAccounts([ONE, TWO, 'nobody@example.org'])
    expect(done).toEqual([
      'MailerLite was not asked: MAILERLITE_API_KEY is not set',
      'nobody@example.org: no account',
      'deleted the project TEST project (test-project), with its channel',
      expect.stringMatching(/^\[check-accounts\] .* deleted: hub user /),
      expect.stringMatching(/^\[check-accounts\] .* deleted: hub user /),
    ])
    expect(await prisma.user.findMany({ select: { id: true } })).toEqual([{ id: bystander.id }])
    expect(await prisma.group.count()).toBe(0)
    expect(await prisma.conversation.count()).toBe(0)
    expect(await prisma.message.count()).toBe(0)
    for (const account of [one, two]) expect(await historyNaming(account.id)).toBe(0)
    expect(await prisma.history.count({ where: { table: 'messages' } })).toBe(0)
    // Again, it finds nobody.
    expect((await deleteAccounts([ONE])).at(-1)).toBe(`${ONE}: no account`)
  })

  it('delete nobody a check did not make, and no project that somebody else has a part in', async () => {
    const real = await createPerson({ email: 'real@example.org', name: 'TEST Looks So' })
    await makeAccounts([ONE, TWO])
    await expect(deleteAccounts([ONE, real.email])).rejects.toThrow(
      'Nothing was deleted: real@example.org is no account of a check.',
    )
    // An admin is none either, whatever marks them.
    await prisma.user.update({ where: { email: TWO }, data: { isAdmin: true } })
    await expect(deleteAccounts([TWO])).rejects.toThrow('is no account of a check')
    await prisma.user.update({ where: { email: TWO }, data: { isAdmin: false } })
    const project = await prisma.group.findUniqueOrThrow({ where: { slug: 'test-project' } })
    const membership = await createMembership(real.id, project.id, 'member')
    await expect(deleteAccounts([ONE, TWO])).rejects.toThrow(
      'Nothing was deleted: somebody else has a part in TEST project (test-project).',
    )
    expect(await prisma.user.count()).toBe(3)
    // Another group they are in stays, without them.
    await prisma.membership.delete({ where: { id: membership.id } })
    const other = await createGroup({ slug: 'theirs' })
    await createMembership((await person(ONE)).id, other.id, 'member')
    await deleteAccounts([ONE, TWO])
    expect(
      (await prisma.group.findMany({ select: { slug: true } })).map(({ slug }) => slug),
    ).toEqual(['theirs'])
    expect(await prisma.membership.count()).toBe(0)
  })
})
