import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/data/prisma'
import { WELCOME_CAP_PER_HOUR } from '@/data/welcome'
import { createPerson } from '@/test/factories'
import { netlifySignature } from '@/test/netlify'
import { outbox } from '@/test/outbox'
import { setEmailTransport } from './email'
import { handleJoin } from './join'
import { NEWSLETTER_GROUP_ID, setNewsletterFetch } from './newsletter'
import { deliverSignInLink } from './sign-in'

/** The work `join` leaves for after its response (`after()`), run by `runLater`. */
const pending: (() => Promise<void>)[] = []
const handle = (request: Request) => handleJoin(request, (task) => void pending.push(task))
async function runLater() {
  for (const task of pending.splice(0)) await task()
}
beforeEach(() => void pending.splice(0))
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const jane = { name: 'Jane Doe', email: 'jane@example.com', zip: '52240' }

function request(body: BodyInit, headers: Record<string, string> = {}): Request {
  return new Request('https://hub.test/api/join', { method: 'POST', body, headers })
}

/** As the website sends it: form data. */
function join(fields: Record<string, string>, headers: Record<string, string> = {}) {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) form.set(name, value)
  return handle(request(form, headers))
}

/** What Netlify's proxy adds for `visitor`: its own address as the peer, and its signature. */
const throughNetlify = (visitor: string) => ({
  'x-forwarded-for': '198.51.100.1',
  'x-nf-client-connection-ip': visitor,
  'x-nf-sign': netlifySignature(),
})

/** A bot's request: it counts against a limit, and the honeypot keeps it out of the database. */
const bot = { ...jane, _gotcha: 'x' }

describe('a signup', () => {
  it('creates the person with their profile', async () => {
    const response = await join({ ...jane, email: ' Jane@Example.com ', src: 'march-email' })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    expect(await prisma.user.findMany()).toMatchObject([
      {
        email: 'jane@example.com',
        name: 'Jane Doe',
        zip: '52240',
        state: 'IA',
        source: 'march-email',
        emailVerified: false,
        isAdmin: false,
        welcomedAt: null,
      },
    ])
  })

  it('is read from JSON and from a plain form as well', async () => {
    const json = request(JSON.stringify({ ...jane, email: 'json@example.com' }), {
      'content-type': 'application/json',
    })
    const plain = request(new URLSearchParams({ ...jane, email: 'plain@example.com' }))

    expect((await handle(json)).status).toBe(200)
    expect((await handle(plain)).status).toBe(200)
    expect(await prisma.user.count()).toBe(2)
  })

  it('sends a form posted without JavaScript on to the confirmation', async () => {
    const response = await join(jane, { accept: 'text/html,application/xhtml+xml' })

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('https://peopleforapause.net/join#joined')
    expect(await prisma.user.count()).toBe(1)
  })

  it('keeps a name on one line', async () => {
    await join({ ...jane, name: '  Jane\r\n\tvan   Doe\u0000 ' })

    expect((await prisma.user.findFirst())?.name).toBe('Jane van Doe')
  })

  it('ignores fields it does not know, whatever they are called', async () => {
    const body = JSON.stringify({ ...jane, isAdmin: true, __proto__: { isAdmin: true }, id: 'x' })
    const response = await handle(request(body, { 'content-type': 'application/json' }))

    expect(response.status).toBe(200)
    expect(await prisma.user.findFirst()).toMatchObject({ isAdmin: false, emailVerified: false })
    expect((await prisma.user.findFirst())?.id).not.toBe('x')
  })

  it('has no state where the ZIP is in no known region', async () => {
    await join({ ...jane, zip: '00000' })

    expect(await prisma.user.findFirst()).toMatchObject({ zip: '00000', state: null })
  })

  it('is idempotent on the address: sent again, it adds nobody and changes nothing', async () => {
    await join({ ...jane, src: 'first' })
    const again = await join({
      name: 'Jane D.',
      email: 'JANE@example.com',
      zip: '10001',
      src: 'second',
    })

    expect(again.status).toBe(200)
    expect(await again.json()).toEqual({ ok: true })
    expect(await prisma.user.findMany()).toMatchObject([
      { email: 'jane@example.com', name: 'Jane Doe', zip: '52240', state: 'IA', source: 'first' },
    ])
  })

  it('cannot be used to change a person, signed in or not', async () => {
    await join(jane)
    await join({ ...jane, name: 'Mallory was here', zip: '99501' }, throughNetlify('203.0.113.66'))
    await prisma.user.updateMany({ data: { emailVerified: true } })
    await join({ ...jane, name: 'Mallory again', zip: '99501' }, throughNetlify('203.0.113.67'))

    expect(await prisma.user.findMany()).toMatchObject([{ name: 'Jane Doe', zip: '52240' }])
  })

  it('stores sound text even when it is sent broken text', async () => {
    const body = `{"name":"Jane \\ud83d Doe","email":"jane@example.com","zip":"52240","src":"${'🙂'.repeat(120)}"}`
    const response = await handle(request(body, { 'content-type': 'application/json' }))

    expect(response.status).toBe(200)
    const person = await prisma.user.findFirstOrThrow()
    expect(person.name).toBe('Jane \ufffd Doe')
    expect(person.source).toBe('🙂'.repeat(100))
  })

  it('pretends to work when the honeypot is filled in', async () => {
    const response = await join({ ...jane, _gotcha: 'I am a bot' })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    expect(await prisma.user.count()).toBe(0)
  })
})

describe('what a signup refuses', () => {
  it.each([
    [{ ...jane, email: 'jane' }, 'invalid email'],
    [{ ...jane, email: '' }, 'invalid email'],
    [{ ...jane, email: `${'a'.repeat(250)}@example.com` }, 'invalid email'],
    [{ ...jane, email: 'jane@example.com,joe@example.com' }, 'invalid email'],
    [{ ...jane, zip: '5224' }, 'invalid zip'],
    [{ ...jane, zip: '52240-1234' }, 'invalid zip'],
    [{ ...jane, name: 'J'.repeat(101) }, 'invalid name'],
    [{ ...jane, email: 'ja\u200bne@example.com' }, 'invalid email'],
    [{ ...jane, email: 'jane@127.0.0.1' }, 'invalid email'],
  ])('%o: %s', async (fields, error) => {
    const response = await join(fields)

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ ok: false, error })
    expect(await prisma.user.count()).toBe(0)
  })

  it('answers an error as JSON even to a form posted without JavaScript', async () => {
    const response = await join({ ...jane, zip: 'abcde' }, { accept: 'text/html' })

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ ok: false, error: 'invalid zip' })
  })

  it('answers a body that breaks off like any that cannot be read', async () => {
    const body = new ReadableStream({
      start: (controller) => controller.enqueue(new TextEncoder().encode('name=Jane&em')),
      pull: (controller) => controller.error(new Error('aborted')),
    })
    const response = await handle(
      new Request('https://hub.test/api/join', {
        method: 'POST',
        body,
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        duplex: 'half',
      } as RequestInit),
    )

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ ok: false, error: 'bad request' })
  })

  it.each([
    ['broken JSON', '{"name":', 'application/json'],
    ['JSON that is no object', '"jane@example.com"', 'application/json'],
    ['a body of another type', 'name=Jane', 'text/plain'],
    [
      'a body too long for a signup',
      `name=${'x'.repeat(20_000)}`,
      'application/x-www-form-urlencoded',
    ],
  ])('%s', async (_what, body, type) => {
    const response = await handle(request(body, { 'content-type': type }))

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ ok: false, error: 'bad request' })
  })
})

describe('the limits on signups', () => {
  const DAY = 24 * 60 * 60 * 1000
  /**
   * Lets time pass, as `pass(ms)`. Only the clock is faked, so the database still answers;
   * it stands still in between.
   */
  function clock() {
    vi.useFakeTimers({ toFake: ['Date'] })
    return (ms: number) => void vi.setSystemTime(Date.now() + ms)
  }
  /** The answers to this many requests of a bot, each with what `headers()` gives. */
  async function bots(count: number, headers: (n: number) => Record<string, string>) {
    const answers: number[] = []
    for (let n = 0; n < count; n++) answers.push((await join(bot, headers(n))).status)
    return answers
  }
  const all = (count: number, status: number) => Array.from({ length: count }, () => status)

  it('count the visitor, not the proxy every visitor comes through', async () => {
    // A mailing: many people at once, all forwarded by the same Netlify address.
    for (let n = 0; n < 100; n++) {
      const response = await join(
        { ...jane, email: `visitor${n}@example.com` },
        throughNetlify(`203.0.113.${n}`),
      )
      expect(response.status).toBe(200)
    }
    expect(await prisma.user.count()).toBe(100)
  })

  it('stop one visitor after sixty requests in a day', async () => {
    for (let n = 0; n < 60; n++) {
      const response = await join(
        { ...jane, email: `n${n}@example.com` },
        throughNetlify('203.0.113.7'),
      )
      expect(response.status).toBe(200)
    }
    const refused = await join({ ...jane, email: 'n60@example.com' }, throughNetlify('203.0.113.7'))
    const neighbour = await join(
      { ...jane, email: 'other@example.com' },
      throughNetlify('203.0.113.8'),
    )

    expect(refused.status).toBe(429)
    expect(await refused.json()).toEqual({ ok: false, error: 'rate limited' })
    expect(neighbour.status).toBe(200)
    expect(await prisma.user.count()).toBe(61)
  })

  it('let a visitor in again a day later, not before', async () => {
    const pass = clock()
    const visitor = () => throughNetlify('203.0.113.7')
    expect(await bots(40, visitor)).toEqual(all(40, 200))
    pass(DAY / 2)
    expect(await bots(21, visitor)).toEqual([...all(20, 200), 429])

    // A day after the first forty, their room is back; the twenty of noon still count.
    pass(DAY / 2 - 1)
    expect(await bots(1, visitor)).toEqual([429])
    pass(1)
    expect(await bots(41, visitor)).toEqual([...all(40, 200), 429])
  })

  it('count a request for an address the hub has like any other', async () => {
    // Left alone by such requests, the allowance would tell whether an address is known.
    await join(jane, throughNetlify('203.0.113.9'))
    for (let n = 0; n < 60; n++) {
      expect((await join(jane, throughNetlify('203.0.113.7'))).status).toBe(200)
    }

    const refused = await join({ ...jane, email: 'new@example.com' }, throughNetlify('203.0.113.7'))
    expect(refused.status).toBe(429)
    expect(await prisma.user.count()).toBe(1)
  })

  it('count every address of one IPv6 /48 as one visitor', async () => {
    await bots(60, (n) => throughNetlify(`2001:db8:1:${n.toString(16)}::1`))

    expect((await join(jane, throughNetlify('2001:db8:1:ffff:aaaa:bbbb:cccc:dddd'))).status).toBe(
      429,
    )
    expect((await join(jane, throughNetlify('2001:db8:2::1'))).status).toBe(200)
  })

  it('are none that the website’s visitors share: no few of them can shut the form', async () => {
    // Twenty visitors use up all they have, through one address of Netlify's.
    await bots(1200, (n) => throughNetlify(`203.0.113.${n % 20}`))
    expect((await join(jane, throughNetlify('203.0.113.19'))).status).toBe(429)

    expect((await join(jane, throughNetlify('203.0.113.20'))).status).toBe(200)
  })

  it('count the signed requests that name no visitor as one visitor’s', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    // Each from another of Netlify's addresses: counted by those, they would never be stopped.
    const unnamed = (n: number) => ({
      'x-forwarded-for': `198.51.100.${n}`,
      'x-nf-sign': netlifySignature(),
    })
    expect(await bots(60, unnamed)).toEqual(all(60, 200))

    expect((await join(jane, unnamed(60))).status).toBe(429)
    expect((await join(jane, throughNetlify('203.0.113.7'))).status).toBe(200)
  })

  it('stop a caller without Netlify after five in a day, whatever visitor it names', async () => {
    const naming = (n: number) => ({
      'x-forwarded-for': '192.0.2.66',
      'x-nf-client-connection-ip': `10.0.0.${n}`,
    })
    for (let n = 0; n < 5; n++) {
      const response = await join({ ...jane, email: `n${n}@example.com` }, naming(n))
      expect(response.status).toBe(200)
    }

    const refused = await join(jane, naming(5))
    const elsewhere = await join(jane, { 'x-forwarded-for': '192.0.2.67' })

    expect(refused.status).toBe(429)
    expect(await refused.json()).toEqual({ ok: false, error: 'rate limited' })
    expect(elsewhere.status).toBe(200)
    expect(await prisma.user.count()).toBe(6)
  })

  it('let a caller without Netlify in again a day later, not before', async () => {
    const pass = clock()
    const caller = () => ({ 'x-forwarded-for': '192.0.2.66' })
    expect(await bots(6, caller)).toEqual([...all(5, 200), 429])

    pass(DAY - 1)
    expect(await bots(1, caller)).toEqual([429])
    pass(1)
    expect(await bots(6, caller)).toEqual([...all(5, 200), 429])
  })

  it.each([
    ['forged', () => netlifySignature({ secret: 'a guess' })],
    ['expired', () => netlifySignature({ expiresInSeconds: -1 })],
    ['made up', () => 'eyJhbGciOiJub25lIn0.eyJleHAiOjk5OTk5OTk5OTl9.'],
  ])('count a caller with a %s signature as one without Netlify', async (_what, signature) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const naming = (n: number) => ({
      'x-forwarded-for': '192.0.2.66',
      'x-nf-client-connection-ip': `10.0.0.${n}`,
      'x-nf-sign': signature(),
    })
    expect(await bots(5, naming)).toEqual(all(5, 200))

    expect((await join(jane, naming(5))).status).toBe(429)
  })

  it('do not let a caller without Netlify use up a visitor’s allowance', async () => {
    // It names the visitor it wants to shut out, far more often than a visitor may sign up.
    await bots(100, () => ({
      'x-forwarded-for': '192.0.2.66',
      'x-nf-client-connection-ip': '203.0.113.7',
    }))

    expect(await bots(60, () => throughNetlify('203.0.113.7'))).toEqual(all(60, 200))
  })

  it('do not let Netlify’s visitors use up what a caller from the same address has', async () => {
    // Netlify's proxy and somebody's own server may share an address: they are counted apart.
    await bots(60, () => throughNetlify('203.0.113.7'))

    expect((await join(jane, { 'x-forwarded-for': '198.51.100.1' })).status).toBe(200)
  })

  it('have nothing to count per address: sent ten times, it is recorded once', async () => {
    for (let n = 0; n < 10; n++) {
      const response = await join(jane, throughNetlify(`203.0.113.${n}`))
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ ok: true })
    }

    expect(await prisma.user.count()).toBe(1)
  })

  it('say in the log whether a signup came through Netlify, and by what one was refused', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    await join(jane, throughNetlify('203.0.113.7'))
    await join({ ...jane, email: 'direct@example.com' }, { 'x-forwarded-for': '192.0.2.66' })
    await bots(60, () => throughNetlify('203.0.113.7'))
    await bots(5, () => ({ 'x-forwarded-for': '192.0.2.66' }))

    expect(log.mock.calls.map(([line]) => line)).toEqual([
      '[join] created, through Netlify',
      '[join] created, not through Netlify',
    ])
    expect(warn.mock.calls.map(([line]) => line)).toEqual([
      '[join] rate-limited by visitor',
      '[join] rate-limited by peer',
    ])
  })
})

describe('the newsletter mirror of a signup', () => {
  afterEach(() => {
    delete process.env.MAILERLITE_API_KEY
    setNewsletterFetch(undefined)
  })

  function mailerLite(answer: () => Promise<Response>) {
    process.env.MAILERLITE_API_KEY = 'test-key'
    const sent: unknown[] = []
    setNewsletterFetch(async (_url, init) => {
      sent.push(JSON.parse(String(init?.body)))
      return answer()
    })
    return sent
  }

  it('sends a new signup to the group after the response', async () => {
    const sent = mailerLite(async () => Response.json({ data: { status: 'active' } }))
    const response = await join(jane)

    expect(response.status).toBe(200)
    expect(sent).toEqual([])
    await runLater()
    expect(sent).toEqual([
      {
        email: 'jane@example.com',
        fields: { name: 'Jane Doe', state: 'IA', z_i_p: '52240' },
        groups: [NEWSLETTER_GROUP_ID],
      },
    ])
  })

  it('sends nothing for an address the hub already has', async () => {
    const sent = mailerLite(async () => Response.json({ data: { status: 'active' } }))
    await join(jane)
    await runLater()
    await join({ ...jane, name: 'Mallory' })
    await runLater()

    expect(sent).toHaveLength(1)
  })

  it('keeps the signup when MailerLite fails or cannot be reached', async () => {
    mailerLite(async () => {
      throw new Error('network down')
    })
    const response = await join(jane)
    await runLater()

    expect(response.status).toBe(200)
    expect(await prisma.user.count()).toBe(1)
  })

  it('sets the flag for an address that unsubscribed in MailerLite', async () => {
    mailerLite(async () =>
      Response.json(
        { errors: { email: ['This subscriber is unsubscribed and cannot be imported'] } },
        { status: 422 },
      ),
    )
    await join(jane)
    await runLater()

    expect((await prisma.user.findFirstOrThrow()).newsletterUnsubscribedAt).not.toBeNull()
  })
})

describe('the welcome email of a signup', () => {
  afterEach(() => void delete process.env.HUB_LIVE)

  it('is not sent before the hub is live', async () => {
    await join(jane)
    await runLater()

    expect(outbox).toEqual([])
    expect((await prisma.user.findFirstOrThrow()).welcomedAt).toBeNull()
  })

  it('is sent after the response once the hub is live, and only to a new address', async () => {
    process.env.HUB_LIVE = 'true'
    await join(jane)
    expect(outbox).toEqual([])
    await runLater()
    await join({ ...jane, name: 'Mallory' })
    await runLater()

    expect(outbox).toMatchObject([
      { to: 'jane@example.com', text: expect.stringContaining('Hi Jane,') },
      { to: 'jane@example.com', subject: 'Welcome back to People for a Pause' },
    ])
    expect((await prisma.user.findFirstOrThrow()).welcomedAt).not.toBeNull()
  })

  it('over the hourly cap records the signup as always and sends nothing', async () => {
    process.env.HUB_LIVE = 'true'
    await prisma.user.createMany({
      data: Array.from({ length: WELCOME_CAP_PER_HOUR }, (_, i) => ({
        email: `welcomed${i}@example.com`,
        welcomedAt: new Date(),
      })),
    })

    const response = await join(jane)
    await runLater()

    expect(response.status).toBe(200)
    expect(outbox).toEqual([])
    const signup = await prisma.user.findUniqueOrThrow({ where: { email: 'jane@example.com' } })
    expect(signup).toMatchObject({ name: 'Jane Doe', welcomedAt: null })
  })

  it('failing keeps the signup and leaves the person to welcome again', async () => {
    process.env.HUB_LIVE = 'true'
    setEmailTransport({
      async send() {
        throw new Error('Resend down')
      },
    })
    try {
      const response = await join(jane)
      await runLater()
      expect(response.status).toBe(200)
    } finally {
      setEmailTransport({ send: async (email) => void outbox.push(email) })
    }

    expect((await prisma.user.findFirstOrThrow()).welcomedAt).toBeNull()
  })
})

describe('a signup with an address the hub has', () => {
  afterEach(() => void delete process.env.HUB_LIVE)

  it('gets a sign-in link that says so after the response once the hub is live, naming nobody', async () => {
    process.env.HUB_LIVE = 'true'
    const known = await createPerson({ email: 'jane@example.com', welcomedAt: new Date() })

    const response = await join({ ...jane, name: 'Mallory', email: 'Jane@Example.com' })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    expect(outbox).toEqual([])
    await runLater()

    expect(outbox).toMatchObject([
      { to: 'jane@example.com', subject: 'Welcome back to People for a Pause' },
    ])
    expect(outbox[0].text).toContain('You’re already signed up')
    expect(outbox[0].text).not.toContain('Mallory')
    expect(await prisma.signInLink.findMany()).toMatchObject([{ userId: known.id }])
  })

  it('gets nothing before the hub is live', async () => {
    await createPerson({ email: 'jane@example.com' })

    await join(jane)
    await runLater()

    expect(outbox).toEqual([])
  })

  it('shares the sign-in page’s allowance of links per inbox', async () => {
    process.env.HUB_LIVE = 'true'
    await createPerson({ email: 'jane@example.com', welcomedAt: new Date() })
    for (let n = 0; n < 3; n++) await deliverSignInLink('jane@example.com')
    for (let n = 0; n < 3; n++) await join(jane, throughNetlify('203.0.113.7'))
    await runLater()

    expect(outbox).toHaveLength(5)
  })
})

describe('what the admins hear of the website’s signature', () => {
  const DAY = 24 * 60 * 60 * 1000
  const direct = { 'x-forwarded-for': '192.0.2.66' }
  beforeEach(async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const email of ['ben@example.com', 'felix@example.com']) {
      await createPerson({ email, isAdmin: true, welcomedAt: new Date('2026-11-01') })
    }
  })
  const subjects = () => outbox.map((email) => email.subject)

  it('is nothing while every caller stays within its limit', async () => {
    for (let n = 0; n < 5; n++) await join(bot, direct)
    await join(bot, throughNetlify('203.0.113.7'))
    await runLater()
    expect(outbox).toEqual([])
  })

  it('is one email each, the first time in a day a caller without Netlify is refused', async () => {
    for (let n = 0; n < 7; n++) await join(bot, direct)
    await join(bot, { 'x-forwarded-for': '192.0.2.67', 'x-nf-sign': 'not.a.signature' })
    await runLater()

    expect(outbox.map((email) => email.to).sort()).toEqual(['ben@example.com', 'felix@example.com'])
    expect(subjects()[0]).toBe('The hub may be refusing the website’s signups')
    expect(outbox[0].text.replace(/\s+/g, ' ')).toContain('used up its 5 signups a day')

    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + DAY - 1)
    await join(bot, direct)
    await runLater()
    expect(outbox).toHaveLength(2)

    vi.setSystemTime(Date.now() + 1)
    for (let n = 0; n < 6; n++) await join(bot, direct)
    await runLater()
    expect(outbox).toHaveLength(4)
  })

  it('is sent for a signature that does not hold, also when the request is let through', async () => {
    const forged = { ...direct, 'x-nf-sign': netlifySignature({ secret: 'a guess' }) }
    expect((await join(bot, forged)).status).toBe(200)
    await runLater()

    expect(subjects()).toHaveLength(2)
    expect(outbox[0].text.replace(/\s+/g, ' ')).toContain(
      'a signature of Netlify that does not hold',
    )
  })
})
