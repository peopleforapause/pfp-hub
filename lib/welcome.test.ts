import { afterEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/data/prisma'
import { findSignInLink } from '@/data/sign-in-links'
import { listUnwelcomed, WELCOME_CAP_PER_HOUR } from '@/data/welcome'
import { createPerson } from '@/test/factories'
import { outbox } from '@/test/outbox'
import { setEmailTransport } from './email'
import { EVENTS_URL } from './links'
import { sendWelcome, welcomeEveryone } from './welcome'

const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE
/** `count` people who got the welcome email `minutesAgo` minutes ago. */
const welcomed = (count: number, minutesAgo: number) =>
  prisma.user.createMany({
    data: Array.from({ length: count }, (_, i) => ({
      email: `welcomed${i}-${minutesAgo}@example.com`,
      welcomedAt: new Date(Date.now() - minutesAgo * MINUTE),
    })),
  })
const welcomedAt = async (email: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { email } })).welcomedAt

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('the welcome email', () => {
  it('greets by first name and carries a sign-in link that works for 14 days', async () => {
    await createPerson({ email: 'jane@example.com', name: 'jane van Doe' })

    expect(await sendWelcome('jane@example.com')).toBe('sent')

    const [email] = outbox
    expect(email).toMatchObject({
      from: 'People for a Pause <hello@peopleforapause.net>',
      to: 'jane@example.com',
      subject: 'Welcome to People for a Pause!',
      idempotencyKey: expect.stringMatching(/^welcome\//),
    })
    expect(email.text).toContain('Hi Jane,')
    expect(email.text).toContain('Thank you for standing with us,\n\nThe People for a Pause team')
    const url = /https:\/\/hub\.test\/sign-in\/link\?token=([\w-]{43})/.exec(email.text)
    expect(email.html).toContain(url?.[0])
    // Each button is a line of its own: the second one's label does not run into the link.
    expect(email.text).toContain(
      `\n\nApply to join the volunteer hub ${url?.[0]}\nSee our events ${EVENTS_URL}\n\n`,
    )
    expect(await findSignInLink(url?.[1] ?? '')).toMatchObject({ status: 'valid' })
    const [link] = await prisma.signInLink.findMany()
    expect(link.expiresAt.getTime() - Date.now()).toBeGreaterThan(13.9 * DAY)
    expect(await welcomedAt('jane@example.com')).not.toBeNull()
  })

  it('is worded for an account that carries a direct link’s invitation, whose link carries it (rule 25)', async () => {
    const link = await prisma.directLink.create({
      data: { token: 'old-form', label: 'Old form', lastDay: new Date('2099-01-01') },
    })
    await createPerson({
      email: 'jane@example.com',
      name: 'Jane',
      standing: 'signed_up',
      invitation: { connect: { id: link.id } },
    })

    expect(await sendWelcome('jane@example.com')).toBe('sent')

    expect(outbox[0].subject).toBe('Welcome to People for a Pause!')
    expect(outbox[0].text).toContain('you don’t need to apply')
    expect(outbox[0].text).toContain('Open your profile')
    // The link ends its line, the page it leads on to and all: the next button's label is below.
    expect(outbox[0].text).toMatch(
      /\n\nOpen your profile https:\/\/hub\.test\/sign-in\/link\?token=[\w-]{43}&next=%2Fjoin%2Fold-form%3Fthen%3Dprofile\nSee our events /,
    )
    expect(await prisma.signInLink.findMany()).toMatchObject([{ directLinkId: link.id }])
  })

  it('is the one for everybody where the invitation lets them in no more', async () => {
    const lastDay = new Date('2099-01-01')
    await createPerson({
      email: 'jane@example.com',
      standing: 'signed_up',
      invitation: { create: { token: 'ended', label: 'Old form', lastDay, endedAt: new Date() } },
    })
    await createPerson({
      email: 'joe@example.com',
      standing: 'signed_up',
      invitation: {
        create: { token: 'over', label: 'Workshop', lastDay: new Date('2020-01-01') },
      },
    })

    expect(await sendWelcome('jane@example.com')).toBe('sent')
    expect(await sendWelcome('joe@example.com')).toBe('sent')

    expect(outbox).toHaveLength(2)
    for (const email of outbox) {
      expect(email.subject).toBe('Welcome to People for a Pause!')
      expect(email.text).toContain('Apply to join the volunteer hub')
      expect(email.text).not.toContain('Open your profile')
      expect(email.text).not.toContain('next=')
    }
    expect(await prisma.signInLink.count({ where: { directLinkId: { not: null } } })).toBe(0)
  })

  it('greets nobody by a name that does not look like one', async () => {
    await createPerson({ email: 'jane@example.com', name: 'www.evil.example click here' })

    await sendWelcome('jane@example.com')

    expect(outbox[0].text).toMatch(/^Hi,$/m)
    expect(outbox[0].text).not.toContain('evil')
  })

  it('goes to one person once, however often it is asked for', async () => {
    await createPerson({ email: 'jane@example.com' })

    const results = await Promise.all([1, 2, 3].map(() => sendWelcome('jane@example.com')))

    expect(results.sort()).toEqual(['sent', 'skipped', 'skipped'])
    expect(outbox).toHaveLength(1)
  })

  it('goes to one inbox once, whichever +tag signed up', async () => {
    await createPerson({ email: 'jane@example.com' })
    await createPerson({ email: 'jane+pfp@example.com' })
    await createPerson({ email: 'jane+other@example.com' })

    await sendWelcome('jane+pfp@example.com')
    await sendWelcome('jane@example.com')
    await sendWelcome('jane+other@example.com')

    expect(outbox.map((email) => email.to)).toEqual(['jane+pfp@example.com'])
  })

  it('goes to nobody who unsubscribed, and to nobody unknown', async () => {
    await createPerson({ email: 'jane@example.com', newsletterUnsubscribedAt: new Date() })

    expect(await sendWelcome('jane@example.com')).toBe('skipped')
    expect(await sendWelcome('nobody@example.com')).toBe('skipped')
    expect(outbox).toEqual([])
  })

  it('leaves the person to welcome again when it could not be sent', async () => {
    await createPerson({ email: 'jane@example.com' })
    setEmailTransport({
      async send() {
        throw new Error('Resend refused the email')
      },
    })
    try {
      await expect(sendWelcome('jane@example.com')).rejects.toThrow('Resend refused')
    } finally {
      setEmailTransport({ send: async (email) => void outbox.push(email) })
    }

    expect(
      await prisma.user.findUniqueOrThrow({ where: { email: 'jane@example.com' } }),
    ).toMatchObject({ welcomedAt: null, welcomeFailedAt: expect.any(Date) })
    expect(await sendWelcome('jane@example.com')).toBe('sent')
  })
})

describe('the run to everyone not yet welcomed', () => {
  it('lists one address per inbox, oldest first, without the welcomed and the unsubscribed', async () => {
    await createPerson({ email: 'old@example.com', createdAt: new Date('2026-11-01') })
    await createPerson({ email: 'new@example.com', createdAt: new Date('2026-11-09') })
    await createPerson({ email: 'new+2@example.com', createdAt: new Date('2026-11-10') })
    await createPerson({ email: 'done@example.com', welcomedAt: new Date() })
    await createPerson({ email: 'done+2@example.com' })
    await createPerson({ email: 'gone@example.com', newsletterUnsubscribedAt: new Date() })

    expect(await listUnwelcomed()).toEqual(['old@example.com', 'new@example.com'])

    for (const email of await listUnwelcomed()) await sendWelcome(email)
    expect(await listUnwelcomed()).toEqual([])
    expect(outbox).toHaveLength(2)
  })

  /** Resend refuses these addresses, every time. */
  const refusing = (dead: string[]) =>
    setEmailTransport({
      async send(email) {
        if (dead.includes(email.to)) throw new Error('Resend refused the email')
        outbox.push(email)
      },
    })
  const delivering = () => setEmailTransport({ send: async (email) => void outbox.push(email) })

  it('puts an address whose mail failed behind everybody else, whoever failed last at the end', async () => {
    await createPerson({ email: 'dead@example.com', createdAt: new Date('2026-11-01') })
    await createPerson({ email: 'old@example.com', createdAt: new Date('2026-11-02') })
    refusing(['dead@example.com'])
    try {
      expect(await welcomeEveryone({ pauseMs: 0 })).toMatchObject({ sent: 1, failed: 1 })
    } finally {
      delivering()
    }
    await createPerson({ email: 'new@example.com', createdAt: new Date('2026-11-09') })
    await createPerson({
      email: 'failed-before@example.com',
      createdAt: new Date('2026-11-10'),
      welcomeFailedAt: new Date('2026-11-10T12:00:00Z'),
    })

    expect(await listUnwelcomed()).toEqual([
      'new@example.com',
      'failed-before@example.com',
      'dead@example.com',
    ])
  })

  it('gets past dead addresses at the head of the line: they stop one run, and the next reaches the others', async () => {
    const dead = [1, 2, 3, 4, 5].map((n) => `dead${n}@example.com`)
    for (const [n, email] of dead.entries()) {
      await createPerson({ email, createdAt: new Date(`2026-11-0${n + 1}`) })
    }
    await createPerson({ email: 'jane@example.com', createdAt: new Date('2026-11-09') })
    await createPerson({ email: 'joe@example.com', createdAt: new Date('2026-11-10') })
    refusing(dead)
    try {
      // Five failures in a row stop a run: something may be wrong beyond one address.
      expect(await welcomeEveryone({ pauseMs: 0 })).toMatchObject({ sent: 0, failed: 5 })
      expect(await welcomeEveryone({ pauseMs: 0 })).toMatchObject({ sent: 2, failed: 5 })
    } finally {
      delivering()
    }

    expect(outbox.map((email) => email.to)).toEqual(['jane@example.com', 'joe@example.com'])
    expect(await listUnwelcomed()).toEqual(dead)
  })
})

describe('the hourly cap on welcome emails', () => {
  it('sends while the last hour had fewer than the cap', async () => {
    await welcomed(WELCOME_CAP_PER_HOUR - 1, 30)
    await createPerson({ email: 'jane@example.com' })

    expect(await sendWelcome('jane@example.com')).toBe('sent')
    expect(outbox).toHaveLength(1)
  })

  it('sends nothing at the cap, and leaves the person to welcome later', async () => {
    await welcomed(WELCOME_CAP_PER_HOUR, 30)
    await createPerson({ email: 'jane@example.com' })

    expect(await sendWelcome('jane@example.com')).toBe('capped')
    expect(outbox).toEqual([])
    expect(await welcomedAt('jane@example.com')).toBeNull()
    expect(await listUnwelcomed()).toEqual(['jane@example.com'])
  })

  it('counts only the last hour', async () => {
    await welcomed(WELCOME_CAP_PER_HOUR, 61)
    await createPerson({ email: 'jane@example.com' })

    expect(await sendWelcome('jane@example.com')).toBe('sent')
  })

  it('holds when many ask at the same moment', async () => {
    await welcomed(WELCOME_CAP_PER_HOUR - 2, 30)
    const emails = ['a', 'b', 'c', 'd', 'e'].map((name) => `${name}@example.com`)
    for (const email of emails) await createPerson({ email })

    const results = await Promise.all(emails.map((email) => sendWelcome(email)))

    expect(results.filter((result) => result === 'sent')).toHaveLength(2)
    expect(results.filter((result) => result === 'capped')).toHaveLength(3)
    expect(outbox).toHaveLength(2)
  })

  it('stops the run at the cap; the next run goes on from there', async () => {
    await welcomed(WELCOME_CAP_PER_HOUR - 1, 30)
    await createPerson({ email: 'old@example.com', createdAt: new Date('2026-11-01') })
    await createPerson({ email: 'new@example.com', createdAt: new Date('2026-11-09') })

    expect(await welcomeEveryone({ pauseMs: 0 })).toEqual({
      sent: 1,
      skipped: 0,
      failed: 0,
      capped: true,
    })
    expect(outbox.map((email) => email.to)).toEqual(['old@example.com'])

    // An hour on, the cap counts nobody of before.
    await prisma.user.updateMany({
      where: { welcomedAt: { not: null } },
      data: { welcomedAt: new Date(Date.now() - 61 * MINUTE) },
    })
    expect(await welcomeEveryone({ pauseMs: 0 })).toMatchObject({ sent: 1, capped: false })
    expect(await listUnwelcomed()).toEqual([])
  })
})

describe('what the admins hear when the cap is reached', () => {
  /** Two admins, long welcomed; the cap reached; `waiting` people still to welcome. */
  async function atTheCap(waiting: string[]) {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const email of ['ben@example.com', 'felix@example.com']) {
      await createPerson({ email, isAdmin: true, welcomedAt: new Date('2026-11-01') })
    }
    await welcomed(WELCOME_CAP_PER_HOUR, 30)
    for (const email of waiting) await createPerson({ email })
  }
  const told = () => outbox.map((email) => email.to).sort()

  it('is one email each, the first time in a day, saying how many wait', async () => {
    await atTheCap(['jane@example.com', 'joe@example.com'])

    expect(await sendWelcome('jane@example.com')).toBe('capped')

    expect(told()).toEqual(['ben@example.com', 'felix@example.com'])
    const [email] = outbox
    expect(email.subject).toBe('The hub has reached its cap of welcome emails')
    const text = email.text.replace(/\s+/g, ' ')
    expect(text).toContain('The hub has sent 300 welcome emails within an hour')
    expect(text).toContain('Right now 2 people wait for theirs.')

    // The second and third time that day they hear nothing.
    expect(await sendWelcome('joe@example.com')).toBe('capped')
    expect(await welcomeEveryone({ pauseMs: 0 })).toMatchObject({ sent: 0, capped: true })
    expect(outbox).toHaveLength(2)
  })

  it('is sent again a day later, if the cap is reached again', async () => {
    await atTheCap(['jane@example.com'])
    vi.useFakeTimers({ toFake: ['Date'] })
    await sendWelcome('jane@example.com')

    vi.setSystemTime(Date.now() + DAY - 1)
    await sendWelcome('jane@example.com')
    expect(outbox).toHaveLength(2)

    vi.setSystemTime(Date.now() + 1)
    await sendWelcome('jane@example.com')
    expect(outbox).toHaveLength(4)
    expect(outbox[3].text.replace(/\s+/g, ' ')).toContain('Right now 1 person waits for theirs.')
  })

  it('is nothing under the cap', async () => {
    await atTheCap([])
    await prisma.user.deleteMany({ where: { email: 'welcomed0-30@example.com' } })
    await createPerson({ email: 'jane@example.com' })

    expect(await sendWelcome('jane@example.com')).toBe('sent')
    expect(outbox.map((email) => email.to)).toEqual(['jane@example.com'])
  })

  it('failing, or with no admin to tell, changes nothing for the signup', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    await welcomed(WELCOME_CAP_PER_HOUR, 30)
    await createPerson({ email: 'jane@example.com' })
    expect(await sendWelcome('jane@example.com')).toBe('capped')
    expect(outbox).toEqual([])

    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + DAY)
    await createPerson({ email: 'ben@example.com', isAdmin: true, welcomedAt: new Date() })
    setEmailTransport({
      async send() {
        throw new Error('Resend down')
      },
    })
    try {
      expect(await sendWelcome('jane@example.com')).toBe('capped')
    } finally {
      setEmailTransport({ send: async (email) => void outbox.push(email) })
    }

    expect(error.mock.calls.map(([line]) => line)).toEqual([
      '[welcome] the admins could not be told of the cap',
    ])
    expect(await listUnwelcomed()).toEqual(['jane@example.com'])
  })
})
