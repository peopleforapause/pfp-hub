import { describe, expect, it } from 'vitest'
import { forgetRejected, takeOut } from '@/data/hub'
import { prisma } from '@/data/prisma'
import { findSignInLink } from '@/data/sign-in-links'
import { createPerson } from '@/test/factories'
import { outbox } from '@/test/outbox'
import { auth } from './auth'
import { pageAfterSignIn } from './links'
import { admitSignInRequest, createSignInUrl, deliverSignInLink, LINK_LIFETIME } from './sign-in'

const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE

const tokenOf = (url: string) => new URL(url).searchParams.get('token') ?? ''

/**
 * What the landing page's button does, and the application's Apply there (`applyByLink`);
 * `cookie` is what the browser would keep.
 */
async function redeem(token: string) {
  const { headers, response } = await auth().api.redeemSignInLink({
    body: { token },
    headers: new Headers(),
    returnHeaders: true,
  })
  const cookie = headers
    .getSetCookie()
    .map((line) => line.split(';')[0])
    .join('; ')
  const { userId } = response
  return { userId, signedIn: userId !== null, cookie, setCookie: headers.getSetCookie() }
}

const sessionOf = (cookie: string) => auth().api.getSession({ headers: new Headers({ cookie }) })

describe('asking for a sign-in link', () => {
  it('gives a known and an unknown address the same answer, and mails only the known one', async () => {
    const jane = await createPerson({ email: 'jane@example.com', name: 'Jane' })

    const known = admitSignInRequest(' Jane@Example.com ', '203.0.113.1')
    const unknown = admitSignInRequest('nobody@example.com', '203.0.113.2')
    expect(known.answer).toBe('sent')
    expect(unknown.answer).toBe('sent')

    await deliverSignInLink(known.deliverTo!)
    await deliverSignInLink(unknown.deliverTo!)

    expect(outbox).toHaveLength(1)
    expect(outbox[0]).toMatchObject({
      to: 'jane@example.com',
      from: 'People for a Pause <hello@peopleforapause.net>',
      subject: 'Your sign-in link for People for a Pause',
    })
    expect(await prisma.signInLink.findMany()).toMatchObject([{ userId: jane.id, usedAt: null }])
  })

  it('mails a link that works for 14 days', async () => {
    await createPerson({ email: 'jane@example.com', name: 'Jane', emailVerified: true })

    await deliverSignInLink('jane@example.com')

    const [email] = outbox
    const url = /https:\/\/hub\.test\/sign-in\/link\?token=[\w-]{43}/.exec(email.text)?.[0] ?? ''
    expect(email.html).toContain(url)
    const [link] = await prisma.signInLink.findMany()
    const lifetime = link.expiresAt.getTime() - Date.now()
    expect(lifetime).toBeGreaterThan(14 * DAY - MINUTE)
    expect(lifetime).toBeLessThanOrEqual(14 * DAY)
    expect((await redeem(tokenOf(url))).signedIn).toBe(true)
  })

  it('mails a link that leads on to the page that was asked for', async () => {
    await createPerson({ email: 'jane@example.com', emailVerified: true })

    await deliverSignInLink('jane@example.com', { next: '/manage/town-halls' })

    const [email] = outbox
    const url =
      /https:\/\/hub\.test\/sign-in\/link\?token=[\w-]{43}&next=%2Fmanage%2Ftown-halls/.exec(
        email.text,
      )?.[0] ?? ''
    expect(url).not.toBe('')
    expect(email.html).toContain(url.replace('&', '&amp;'))
    expect((await redeem(tokenOf(url))).signedIn).toBe(true)
  })

  it('mails a link to the main page when what was asked for is no page of the hub', async () => {
    await createPerson({ email: 'jane@example.com', emailVerified: true })

    await deliverSignInLink('jane@example.com', { next: 'https://evil.example/' })
    await deliverSignInLink('jane@example.com', { next: '//evil.example' })

    for (const email of outbox) {
      expect(email.text).toMatch(/https:\/\/hub\.test\/sign-in\/link\?token=[\w-]{43}(?![\w&-])/)
      expect(email.text + email.html).not.toContain('evil.example')
    }
    expect(outbox).toHaveLength(2)
  })

  it('names nobody: the name next to an address may have been typed by anyone', async () => {
    await createPerson({
      email: 'jane@example.com',
      name: 'Buy now at https://spam.example',
      emailVerified: true,
    })

    await deliverSignInLink('jane@example.com')

    expect(outbox[0].text + outbox[0].html).not.toContain('spam.example')
  })

  it('refuses what cannot be an address', () => {
    for (const not of [
      '',
      'jane',
      'jane@',
      'jane doe@example.com',
      `${'a'.repeat(250)}@example.com`,
    ]) {
      expect(admitSignInRequest(not, '203.0.113.1')).toEqual({ answer: 'invalid', deliverTo: null })
    }
  })

  it('mails one inbox five times an hour at most, and says "sent" all the same', async () => {
    await createPerson({ email: 'jane@example.com' })
    await createPerson({ email: 'jane+pfp@example.com' })

    for (const local of ['jane', 'Jane', 'jane+pfp', 'jane', 'jane+pfp', 'jane', 'jane+pfp']) {
      const asked = admitSignInRequest(`${local}@example.com`, '203.0.113.1')
      expect(asked.answer).toBe('sent')
      await deliverSignInLink(asked.deliverTo!)
    }

    expect(outbox.map((email) => email.to)).toEqual([
      'jane@example.com',
      'jane@example.com',
      'jane+pfp@example.com',
      'jane@example.com',
      'jane+pfp@example.com',
    ])
  })

  it('does not let asking for addresses nobody has use up an inbox’s share', async () => {
    await createPerson({ email: 'jane@example.com' })

    for (let n = 0; n < 10; n++) await deliverSignInLink(`jane+${n}@example.com`)
    await deliverSignInLink('jane@example.com')

    expect(outbox.map((email) => email.to)).toEqual(['jane@example.com'])
  })

  it('stops one caller after thirty requests in ten minutes, whatever the address', () => {
    const answers = Array.from({ length: 31 }, (_, n) =>
      admitSignInRequest(n % 2 ? `person${n}@example.com` : 'not an address', '203.0.113.1'),
    )

    expect(answers.slice(0, 30).map((a) => a.answer)).toEqual(
      Array.from({ length: 30 }, (_, n) => (n % 2 ? 'sent' : 'invalid')),
    )
    expect(answers[30]).toEqual({ answer: 'rate-limited', deliverTo: null })
    expect(admitSignInRequest('person@example.com', '203.0.113.2').answer).toBe('sent')
  })

  it('does not fail when the email cannot be sent', async () => {
    const { setEmailTransport } = await import('./email')
    await createPerson({ email: 'jane@example.com' })
    setEmailTransport({
      async send() {
        throw new Error('Resend is down')
      },
    })
    try {
      await expect(deliverSignInLink('jane@example.com')).resolves.toBeUndefined()
    } finally {
      setEmailTransport({
        async send(email) {
          outbox.push(email)
        },
      })
    }
  })
})

describe('a sign-in link', () => {
  it('signs its person in, once', async () => {
    const jane = await createPerson({ email: 'jane@example.com' })
    const token = tokenOf(await createSignInUrl(jane.id, LINK_LIFETIME.signIn))
    expect(await findSignInLink(token)).toEqual({
      status: 'valid',
      userId: jane.id,
      email: 'jane@example.com',
      applies: false,
      directLinkId: null,
    })

    const first = await redeem(token)
    const second = await redeem(token)

    expect(first.userId).toBe(jane.id)
    expect((await sessionOf(first.cookie))?.user.id).toBe(jane.id)
    expect(second).toMatchObject({ userId: null, cookie: '' })
    expect(await findSignInLink(token)).toEqual({
      status: 'used',
      userId: jane.id,
      email: 'jane@example.com',
      applies: false,
      directLinkId: null,
    })
    expect(await prisma.session.count()).toBe(1)
  })

  it('lands on the application for whoever has signed up (Spec 6)', async () => {
    const applying = await createPerson({ standing: 'signed_up' })
    const token = tokenOf(await createSignInUrl(applying.id, LINK_LIFETIME.welcome))
    expect(await findSignInLink(token)).toMatchObject({ status: 'valid', applies: true })
    expect((await findSignInLink(token, '/projects/town-halls'))?.applies).toBe(true)
    // Their account's deletion opens without the application.
    expect((await findSignInLink(token, '/me/delete'))?.applies).toBe(false)
    for (const standing of ['invited', 'applied', 'trial', 'member'] as const) {
      const other = await createPerson({ standing })
      const theirs = tokenOf(await createSignInUrl(other.id, LINK_LIFETIME.welcome))
      expect((await findSignInLink(theirs))?.applies, standing).toBe(false)
    }
    // A direct link's page has a button of its own, or says that the link has ended; but whoever
    // the link turns away gets the application (rule 25).
    const lastDay = new Date('2099-01-01')
    await prisma.directLink.createMany({
      data: [
        { token: 'open-link', label: 'Workshop', lastDay },
        { token: 'ended-link', label: 'Old form', lastDay, endedAt: new Date() },
      ],
    })
    expect((await findSignInLink(token, '/join/open-link'))?.applies).toBe(false)
    expect((await findSignInLink(token, '/join/ended-link'))?.applies).toBe(false)
    await prisma.request.create({
      data: { kind: 'hub', userId: applying.id, status: 'rejected', decidedAt: new Date() },
    })
    expect((await findSignInLink(token, '/join/open-link'))?.applies).toBe(true)
    expect((await findSignInLink(token, '/join/ended-link'))?.applies).toBe(false)
  })

  it('is not used up by being looked at', async () => {
    const jane = await createPerson()
    const token = tokenOf(await createSignInUrl(jane.id, LINK_LIFETIME.signIn))

    // A mail scanner opens the link before the person does.
    for (let n = 0; n < 3; n++) await findSignInLink(token)

    expect((await redeem(token)).signedIn).toBe(true)
  })

  it('signs in only one of several requests made at the same moment', async () => {
    const jane = await createPerson()
    const token = tokenOf(await createSignInUrl(jane.id, LINK_LIFETIME.signIn))

    const results = await Promise.all(Array.from({ length: 8 }, () => redeem(token)))

    expect(results.filter((r) => r.signedIn)).toHaveLength(1)
    expect(await prisma.session.count()).toBe(1)
  })

  it('stops working when it expires', async () => {
    const jane = await createPerson({ email: 'jane@example.com' })
    const token = tokenOf(await createSignInUrl(jane.id, -1))

    expect((await redeem(token)).signedIn).toBe(false)
    expect(await findSignInLink(token)).toEqual({
      status: 'expired',
      userId: jane.id,
      email: 'jane@example.com',
      applies: false,
      directLinkId: null,
    })
    expect(await prisma.session.count()).toBe(0)
  })

  it('works for 14 days when it is the welcome email’s', async () => {
    const jane = await createPerson()
    await createSignInUrl(jane.id, LINK_LIFETIME.welcome)

    const [link] = await prisma.signInLink.findMany()
    const lifetime = link.expiresAt.getTime() - Date.now()
    expect(lifetime).toBeGreaterThan(14 * DAY - MINUTE)
    expect(lifetime).toBeLessThanOrEqual(14 * DAY)
  })

  it('is unknown unless it was issued', async () => {
    await createPerson()

    for (const token of ['', 'x', 'A'.repeat(43)]) {
      expect(await findSignInLink(token)).toBeNull()
      expect((await redeem(token)).signedIn).toBe(false)
    }
  })

  it('is stored as a hash only', async () => {
    const jane = await createPerson()
    const token = tokenOf(await createSignInUrl(jane.id, LINK_LIFETIME.signIn))

    const [link] = await prisma.signInLink.findMany()
    expect(JSON.stringify(link)).not.toContain(token)
    expect(link.tokenHash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('proves the address: the person counts as signed in from then on', async () => {
    const jane = await createPerson()
    expect(jane.emailVerified).toBe(false)

    await redeem(tokenOf(await createSignInUrl(jane.id, LINK_LIFETIME.signIn)))

    expect((await prisma.user.findUniqueOrThrow({ where: { id: jane.id } })).emailVerified).toBe(
      true,
    )
  })

  it('leaves the links of other people and other links of the same person alone', async () => {
    const jane = await createPerson()
    const joe = await createPerson()
    const first = tokenOf(await createSignInUrl(jane.id, LINK_LIFETIME.signIn))
    const second = tokenOf(await createSignInUrl(jane.id, LINK_LIFETIME.welcome))
    const joes = tokenOf(await createSignInUrl(joe.id, LINK_LIFETIME.signIn))

    await redeem(first)

    expect((await findSignInLink(second))?.status).toBe('valid')
    const joesSession = await redeem(joes)
    expect((await sessionOf(joesSession.cookie))?.user.id).toBe(joe.id)
  })

  it('is forgotten a month after it expired', async () => {
    const jane = await createPerson()
    await createSignInUrl(jane.id, -31 * DAY)
    await createSignInUrl(jane.id, -29 * DAY)

    await createSignInUrl(jane.id, LINK_LIFETIME.signIn)

    expect(await prisma.signInLink.count()).toBe(2)
  })
})

describe('the session', () => {
  async function signIn() {
    const jane = await createPerson()
    const signedIn = await redeem(tokenOf(await createSignInUrl(jane.id, LINK_LIFETIME.signIn)))
    return { jane, ...signedIn }
  }

  it('is an httpOnly cookie that lasts 90 days', async () => {
    const { setCookie } = await signIn()

    expect(setCookie).toHaveLength(1)
    const attributes = setCookie[0].toLowerCase().split('; ')
    expect(attributes[0]).toMatch(/^__secure-better-auth\.session_token=/)
    expect(attributes).toEqual(
      expect.arrayContaining(['httponly', 'secure', 'samesite=lax', 'path=/', 'max-age=7776000']),
    )
    const [session] = await prisma.session.findMany()
    expect(session.expiresAt.getTime() - Date.now()).toBeGreaterThan(90 * DAY - MINUTE)
  })

  it('is extended to 90 days again when it is used a day or more later', async () => {
    const { cookie } = await signIn()
    const readOnly = { headers: new Headers({ cookie }), query: { disableRefresh: true } }
    // As if the person had signed in two days ago.
    await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() + 88 * DAY) } })

    // Pages read the session without extending it.
    await auth().api.getSession(readOnly)
    const [untouched] = await prisma.session.findMany()
    expect(untouched.expiresAt.getTime() - Date.now()).toBeLessThan(89 * DAY)

    // proxy.ts reads it like this, and passes the cookie on.
    const { headers } = await auth().api.getSession({
      headers: new Headers({ cookie }),
      returnHeaders: true,
    })
    const [extended] = await prisma.session.findMany()
    expect(extended.expiresAt.getTime() - Date.now()).toBeGreaterThan(90 * DAY - MINUTE)
    expect(headers.getSetCookie().join().toLowerCase()).toContain('max-age=7776000')
  })

  it('is left alone when it was used less than a day ago', async () => {
    const { cookie } = await signIn()

    const { headers } = await auth().api.getSession({
      headers: new Headers({ cookie }),
      returnHeaders: true,
    })

    expect(headers.getSetCookie()).toEqual([])
  })

  it('ends when it has expired', async () => {
    const { cookie } = await signIn()
    await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - MINUTE) } })

    expect(await sessionOf(cookie)).toBeNull()
  })

  it('cannot be forged or altered', async () => {
    const { cookie } = await signIn()
    const [session] = await prisma.session.findMany()
    const [name, value] = cookie.split('=')

    expect(await sessionOf(`${name}=${session.token}`)).toBeNull()
    expect(await sessionOf(`${name}=${value.slice(0, -4)}AAAA`)).toBeNull()
    expect(await sessionOf('')).toBeNull()
  })

  it('ends on signing out', async () => {
    const { cookie } = await signIn()

    await auth().api.signOut({ headers: new Headers({ cookie }) })

    expect(await sessionOf(cookie)).toBeNull()
    expect(await prisma.session.count()).toBe(0)
  })
})

describe('signing out', () => {
  it('does nothing for a visitor who is not signed in', async () => {
    await expect(auth().api.signOut({ headers: new Headers() })).resolves.toBeDefined()
  })
})

describe('a sign-in link to an account that carries a direct link’s invitation (rule 25)', () => {
  const LAST_DAY = new Date('2099-01-01')
  const PROFILE_PAGE = '/join/old-form?then=profile'
  const PROFILE_NEXT = 'next=%2Fjoin%2Fold-form%3Fthen%3Dprofile'

  /** The link of the old volunteer form, and Jane, who answered it: her account carries it. */
  async function invited(person: Parameters<typeof createPerson>[0] = {}, endedAt?: Date) {
    const link = await prisma.directLink.create({
      data: { token: 'old-form', label: 'Old volunteer form', lastDay: LAST_DAY, endedAt },
    })
    const jane = await createPerson({
      email: 'jane@example.com',
      name: 'Jane Doe',
      standing: 'signed_up',
      invitation: { connect: { id: link.id } },
      ...person,
    })
    return { link, jane }
  }

  // In the plain text a button's link ends its line (emails/layout.tsx, `TEXT_SELECTORS`): the
  // next button's label is on the line below, not behind the page the link leads on to.
  const linkIn = (text: string) =>
    /https:\/\/hub\.test\/sign-in\/link\?token=([\w-]{43})(&next=%2Fjoin%2F[\w-]+%3Fthen%3Dprofile)?$/m.exec(
      text,
    )

  /**
   * "Email me a new link", on the landing of a link that is used or has expired
   * (app/sign-in/link): the sign-in page's form, with that link's address and the page it led
   * on to. Returns what the landing said of the link.
   */
  async function askAgain(token: string, next: string) {
    const landing = await findSignInLink(token, next)
    const asked = admitSignInRequest(landing!.email, '203.0.113.1')
    await deliverSignInLink(asked.deliverTo!, { next: pageAfterSignIn(next) })
    return landing!.status
  }

  it('is the welcome email worded for it, whose link lets them in and leads on to their profile', async () => {
    const { link, jane } = await invited()
    // Asked for on the sign-in page, from wherever.
    const asked = admitSignInRequest('jane@example.com', '203.0.113.1')

    await deliverSignInLink(asked.deliverTo!, { next: '/projects/town-halls' })

    expect(outbox).toHaveLength(1)
    const [email] = outbox
    expect(email).toMatchObject({
      to: 'jane@example.com',
      from: 'People for a Pause <hello@peopleforapause.net>',
      subject: 'Welcome to People for a Pause!',
    })
    expect(email.text).toContain('Hi Jane,')
    expect(email.text).toContain(
      'Our volunteer hub is where our local groups and projects are. You told us about ' +
        'yourself before the hub existed, so your profile is already filled in and you don’t ' +
        'need to apply. Your personal link below takes you in. Volunteers can see each other ' +
        'there, so look over what your profile says.',
    )
    expect(email.text).toContain('Open your profile')
    expect(email.text).toContain('See our events')
    expect(email.text).not.toContain('Apply to join')
    expect(email.text).not.toContain('apply first')
    const url = linkIn(email.text)
    expect(url?.[2]).toBe(`&${PROFILE_NEXT}`)
    expect(email.html).toContain(url![0].replaceAll('&', '&amp;'))
    const [row] = await prisma.signInLink.findMany()
    expect(row).toMatchObject({ userId: jane.id, directLinkId: link.id })
    expect(row.expiresAt.getTime() - Date.now()).toBeGreaterThan(14 * DAY - MINUTE)

    // Its landing has the address and Sign in, not the application; Sign in lets her in.
    const token = url![1]
    expect(await findSignInLink(token, '/join/old-form?then=profile')).toMatchObject({
      status: 'valid',
      applies: false,
      directLinkId: link.id,
    })
    expect((await redeem(token)).signedIn).toBe(true)
    expect(await prisma.user.findUniqueOrThrow({ where: { id: jane.id } })).toMatchObject({
      standing: 'trial',
      directLinkId: link.id,
      emailVerified: true,
    })
  })

  it('is a plain sign-in link once that link has let them in', async () => {
    await invited()
    await deliverSignInLink('jane@example.com')
    await redeem(linkIn(outbox[0].text)![1])

    await deliverSignInLink('jane@example.com')

    expect(outbox.map((email) => email.subject)).toEqual([
      'Welcome to People for a Pause!',
      'Your sign-in link for People for a Pause',
    ])
    expect(linkIn(outbox[1].text)?.[2]).toBeUndefined()
    expect((await prisma.signInLink.findMany({ orderBy: { createdAt: 'asc' } }))[1]).toMatchObject({
      directLinkId: null,
    })
  })

  it('is that email again from "Email me a new link" while they are outside, and a plain link to their profile once inside', async () => {
    const { link, jane } = await invited()
    await deliverSignInLink('jane@example.com')
    const first = linkIn(outbox[0].text)!
    // Unused for longer than it works.
    await prisma.signInLink.updateMany({ data: { expiresAt: new Date(Date.now() - MINUTE) } })

    expect(await askAgain(first[1], PROFILE_PAGE)).toBe('expired')

    expect(outbox).toHaveLength(2)
    expect(outbox[1]).toMatchObject({
      to: 'jane@example.com',
      subject: 'Welcome to People for a Pause!',
    })
    expect(outbox[1].text).toContain('Open your profile')
    const second = linkIn(outbox[1].text)!
    expect(second[1]).not.toBe(first[1])
    // The page it leads on to, once: not the one that was asked for, wrapped in another.
    expect(second[2]).toBe(`&${PROFILE_NEXT}`)
    expect(await findSignInLink(second[1], PROFILE_PAGE)).toMatchObject({
      status: 'valid',
      applies: false,
      directLinkId: link.id,
    })
    expect((await redeem(first[1])).signedIn).toBe(false)
    expect((await redeem(second[1])).signedIn).toBe(true)
    expect(await prisma.user.findUniqueOrThrow({ where: { id: jane.id } })).toMatchObject({
      standing: 'trial',
      directLinkId: link.id,
    })

    // Used: the link she asks for there only signs in, and leads on to the same page, which
    // sends whoever is in the hub to their profile's form (lib/links.ts, `thenAfterLink`).
    expect(await askAgain(second[1], PROFILE_PAGE)).toBe('used')

    expect(outbox).toHaveLength(3)
    expect(outbox[2].subject).toBe('Your sign-in link for People for a Pause')
    const third = linkIn(outbox[2].text)!
    expect(third[2]).toBe(`&${PROFILE_NEXT}`)
    expect(await findSignInLink(third[1], PROFILE_PAGE)).toMatchObject({
      status: 'valid',
      applies: false,
      directLinkId: null,
    })
  })

  it('is what anybody gets once the link has ended or its last day has passed', async () => {
    const { link, jane } = await invited({}, new Date())
    await createPerson({
      email: 'joe@example.com',
      standing: 'signed_up',
      invitation: {
        create: { token: 'over', label: 'Workshop', lastDay: new Date('2020-01-01') },
      },
    })

    await deliverSignInLink('jane@example.com')
    await deliverSignInLink('joe@example.com')

    expect(outbox.map((email) => email.subject)).toEqual([
      'Your sign-in link for People for a Pause',
      'Your sign-in link for People for a Pause',
    ])
    expect(await prisma.signInLink.findMany()).toMatchObject([
      { directLinkId: null },
      { directLinkId: null },
    ])
    // The landing of hers is the application, as anybody's who has signed up.
    expect((await findSignInLink(linkIn(outbox[0].text)![1]))?.applies).toBe(true)
    expect(await prisma.user.findUniqueOrThrow({ where: { id: jane.id } })).toMatchObject({
      standing: 'signed_up',
      invitationId: link.id,
    })
  })

  it('is what anybody gets who is in the hub, has applied or was turned away', async () => {
    await invited({ standing: 'trial' })
    const link = await prisma.directLink.findFirstOrThrow()
    const carrying = { invitation: { connect: { id: link.id } } }
    const applied = await createPerson({
      email: 'ann@example.com',
      standing: 'applied',
      ...carrying,
    })
    await prisma.request.create({ data: { kind: 'hub', userId: applied.id, status: 'pending' } })
    const rejected = await createPerson({
      email: 'rob@example.com',
      standing: 'signed_up',
      ...carrying,
    })
    await prisma.request.create({
      data: { kind: 'hub', userId: rejected.id, status: 'rejected', decidedAt: new Date() },
    })

    for (const email of ['jane', 'ann', 'rob']) {
      await deliverSignInLink(`${email}@example.com`)
      await deliverSignInLink(`${email}@example.com`, { signedUpAgain: true })
    }

    expect(new Set(outbox.map((email) => email.subject))).toEqual(
      new Set(['Your sign-in link for People for a Pause', 'Welcome back to People for a Pause']),
    )
    expect(outbox).toHaveLength(6)
    expect(await prisma.signInLink.count({ where: { directLinkId: { not: null } } })).toBe(0)
  })

  it('is what anybody gets for an account that carries none', async () => {
    await invited()
    await createPerson({ email: 'joe@example.com', standing: 'signed_up' })

    await deliverSignInLink('joe@example.com')

    expect(outbox).toMatchObject([
      { to: 'joe@example.com', subject: 'Your sign-in link for People for a Pause' },
    ])
    expect((await findSignInLink(linkIn(outbox[0].text)![1]))?.applies).toBe(true)
  })

  it('carries the invitation of the direct link whose page it was asked for on', async () => {
    const { jane } = await invited()
    const workshop = await prisma.directLink.create({
      data: { token: 'workshop', label: 'Workshop', lastDay: LAST_DAY },
    })

    await deliverSignInLink('jane@example.com', {
      next: '/join/workshop',
      directLinkId: workshop.id,
    })

    expect(outbox).toMatchObject([{ subject: 'Your link to the People for a Pause volunteer hub' }])
    expect(await prisma.signInLink.findMany()).toMatchObject([
      { userId: jane.id, directLinkId: workshop.id },
    ])
  })

  it('is the plain link where it is asked for to delete the account, and lets nobody in', async () => {
    const { link, jane } = await invited()
    const toDeletion = /https:\/\/hub\.test\/sign-in\/link\?token=([\w-]{43})&next=%2Fme%2Fdelete$/m

    // The sign-in page as "Delete your account" sends a signed-out visitor to it
    // (lib/session.ts, `requirePerson`).
    const asked = admitSignInRequest('jane@example.com', '203.0.113.1')
    await deliverSignInLink(asked.deliverTo!, { next: '/me/delete' })

    expect(outbox).toMatchObject([
      { to: 'jane@example.com', subject: 'Your sign-in link for People for a Pause' },
    ])
    expect(outbox[0].text).not.toContain('Open your profile')
    const token = toDeletion.exec(outbox[0].text)![1]
    // Its landing has the address and Sign in, as for anybody who has signed up; Sign in
    // signs her in and leaves her outside the hub, where no volunteer sees her.
    expect(await findSignInLink(token, '/me/delete')).toMatchObject({
      status: 'valid',
      applies: false,
      directLinkId: null,
    })
    expect((await redeem(token)).signedIn).toBe(true)
    expect(await prisma.user.findUniqueOrThrow({ where: { id: jane.id } })).toMatchObject({
      standing: 'signed_up',
      acceptedAt: null,
      directLinkId: null,
      invitationId: link.id,
    })

    // "Email me a new link" on that landing is the same, also from the page as it says that
    // a try failed; a link asked for from any other page carries the invitation as before.
    expect(await askAgain(token, '/me/delete')).toBe('used')
    await deliverSignInLink('jane@example.com', { next: '/me/delete?error=1' })
    await deliverSignInLink('jane@example.com', { next: '/me' })

    expect(outbox.map((email) => email.subject)).toEqual([
      'Your sign-in link for People for a Pause',
      'Your sign-in link for People for a Pause',
      'Your sign-in link for People for a Pause',
      'Welcome to People for a Pause!',
    ])
    expect(toDeletion.test(outbox[1].text)).toBe(true)
    expect(outbox[2].text).toContain('&next=%2Fme%2Fdelete%3Ferror%3D1')
    expect(
      await prisma.signInLink.findMany({ where: { directLinkId: { not: null } } }),
    ).toHaveLength(1)
  })

  it('lets nobody in where they were turned away, or the direct link ended, after it was mailed', async () => {
    const { link, jane } = await invited()
    const joe = await createPerson({
      email: 'joe@example.com',
      standing: 'signed_up',
      invitation: { connect: { id: link.id } },
    })
    await deliverSignInLink('jane@example.com')
    await deliverSignInLink('joe@example.com')
    const [hers, his] = outbox.map((email) => linkIn(email.text)![1])
    const carrying = { status: 'valid', directLinkId: link.id }

    // An admin has rejected Joe since: the landing of his link is the application, as the
    // direct link's own page leads him to it, and its button signs him in and no more.
    await prisma.request.create({
      data: { kind: 'hub', userId: joe.id, status: 'rejected', decidedAt: new Date() },
    })
    expect(await findSignInLink(his, PROFILE_PAGE)).toMatchObject({ ...carrying, applies: true })
    expect((await redeem(his)).signedIn).toBe(true)

    // The direct link has ended since: the landing of hers has Sign in, which signs her in
    // and no more, and leads on to the link's page, which says that it no longer works.
    await prisma.directLink.update({ where: { id: link.id }, data: { endedAt: new Date() } })
    expect(await findSignInLink(hers, PROFILE_PAGE)).toMatchObject({ ...carrying, applies: false })
    expect((await redeem(hers)).signedIn).toBe(true)

    for (const person of [jane, joe]) {
      expect(await prisma.user.findUniqueOrThrow({ where: { id: person.id } })).toMatchObject({
        standing: 'signed_up',
        acceptedAt: null,
        directLinkId: null,
        emailVerified: true,
      })
    }
  })

  it('is what anybody gets once an admin took them out of the hub, and a link mailed before lets them in no more', async () => {
    const { link, jane } = await invited()
    const admin = await createPerson({ isAdmin: true })
    const now = () => prisma.user.findUniqueOrThrow({ where: { id: jane.id } })
    // Two links: the first lets her in, and an admin takes her out again.
    await deliverSignInLink('jane@example.com')
    await deliverSignInLink('jane@example.com')
    const [first, second] = outbox.map((email) => linkIn(email.text)![1])
    await redeem(first)
    expect(await now()).toMatchObject({ standing: 'trial', directLinkId: link.id })
    expect(await takeOut(admin, jane.id)).toBe(true)

    await deliverSignInLink('jane@example.com')
    await deliverSignInLink('jane@example.com', { signedUpAgain: true })

    expect(outbox.slice(2).map((email) => email.subject)).toEqual([
      'Your sign-in link for People for a Pause',
      'Welcome back to People for a Pause',
    ])
    // The landing of the new link is the application, and it carries no invitation.
    const plain = linkIn(outbox[2].text)!
    expect(plain[2]).toBeUndefined()
    expect(await findSignInLink(plain[1])).toMatchObject({ applies: true, directLinkId: null })
    // The one mailed before she was taken out still carries it: its landing is the
    // application too, and its button signs her in and no more.
    expect(await findSignInLink(second, PROFILE_PAGE)).toMatchObject({
      status: 'valid',
      applies: true,
      directLinkId: link.id,
    })
    expect((await redeem(second)).signedIn).toBe(true)
    expect(await now()).toMatchObject({
      standing: 'signed_up',
      acceptedAt: null,
      directLinkId: null,
      invitationId: link.id,
    })

    // As through the direct link itself, that no holds for 30 days (data/hub.ts, `turnedAway`):
    // then what she wrote is gone (rule 28), and a link mailed to her carries the invitation
    // again while the direct link lets people in.
    await prisma.request.updateMany({
      where: { userId: jane.id },
      data: { decidedAt: new Date(Date.now() - 31 * DAY) },
    })
    expect(await forgetRejected()).toBe(1)
    await deliverSignInLink('jane@example.com')
    expect(outbox[4].subject).toBe('Welcome to People for a Pause!')
    expect(linkIn(outbox[4].text)![2]).toBe(`&${PROFILE_NEXT}`)
  })

  it('counts against its inbox’s five mails an hour, whatever the link', async () => {
    await invited()

    for (let n = 0; n < 4; n++) await deliverSignInLink('jane@example.com')
    await deliverSignInLink('jane@example.com', { next: '/me/delete' })
    // Over the inbox's share: nothing is mailed, and no link is made.
    await deliverSignInLink('jane@example.com')
    await deliverSignInLink('jane@example.com', { signedUpAgain: true })
    await deliverSignInLink('jane@example.com', { next: '/me/delete' })

    expect(outbox.map((email) => email.subject)).toEqual([
      'Welcome to People for a Pause!',
      'Welcome to People for a Pause!',
      'Welcome to People for a Pause!',
      'Welcome to People for a Pause!',
      'Your sign-in link for People for a Pause',
    ])
    expect(await prisma.signInLink.count()).toBe(5)
    expect(await prisma.signInLink.count({ where: { directLinkId: { not: null } } })).toBe(4)
  })
})
