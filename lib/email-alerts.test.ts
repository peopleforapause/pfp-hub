import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPerson } from '@/test/factories'
import { outbox } from '@/test/outbox'
import { POST } from '@/app/api/resend/webhook/route'
import { setDiscordFetch } from './discord'
import { EmailError, sendEmail, setEmailTransport, withoutAddresses } from './email'
import { Paragraph } from '@/emails/layout'

// The alerts about the hub's emails go to the admins on Discord: Discord stands in as a fake
// that records each direct message the bot sends, to whom.

const SECRET_BYTES = Buffer.from('a-webhook-secret-for-the-tests')
const SECRET = `whsec_${SECRET_BYTES.toString('base64')}`

let sent: { to: string; content: string }[]
let dmChannels: Map<string, string>

function fakeDiscord(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const path = new URL(String(input)).pathname.replace('/api/v10', '')
  const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null
  if (path === '/users/@me/channels') {
    const channel = `dm-${body.recipient_id}`
    dmChannels.set(channel, body.recipient_id)
    return Promise.resolve(Response.json({ id: channel }))
  }
  const message = /^\/channels\/([^/]+)\/messages$/.exec(path)
  if (message) {
    expect(body.allowed_mentions).toEqual({ parse: [] })
    sent.push({ to: dmChannels.get(message[1])!, content: body.content })
    return Promise.resolve(Response.json({ id: '1' }))
  }
  return Promise.resolve(Response.json({ message: 'Unknown' }, { status: 404 }))
}

beforeEach(() => {
  process.env.DISCORD_CLIENT_ID = 'client'
  process.env.DISCORD_CLIENT_SECRET = 'secret'
  process.env.DISCORD_BOT_TOKEN = 'bot'
  process.env.DISCORD_GUILD_ID = '900000000000000001'
  process.env.RESEND_WEBHOOK_SECRET = SECRET
  sent = []
  dmChannels = new Map()
  setDiscordFetch(fakeDiscord)
})

afterEach(() => {
  for (const name of ['CLIENT_ID', 'CLIENT_SECRET', 'BOT_TOKEN', 'GUILD_ID']) {
    delete process.env[`DISCORD_${name}`]
  }
  delete process.env.RESEND_WEBHOOK_SECRET
  setDiscordFetch(undefined)
  setEmailTransport({ send: async (email) => void outbox.push(email) })
})

/** The admins as they stand: in the hub with Discord, without it, out of the hub. */
async function admins() {
  await createPerson({ isAdmin: true, discordUserId: '111' })
  await createPerson({ isAdmin: true })
  await createPerson({ isAdmin: true, discordUserId: '333', standing: 'signed_up' })
  await createPerson({ discordUserId: '444' })
}

describe('a refusal of Resend that is not the email’s', () => {
  const refusing = (status: number, name: string, message = 'Refused.') =>
    setEmailTransport({
      send: async () => {
        throw new EmailError('refused', message, { status, name, message })
      },
    })
  const send = () =>
    sendEmail({
      kind: 'sign-in',
      to: 'someone@example.com',
      subject: 'Sign in',
      body: Paragraph({ children: 'Hi' }),
    }).catch(() => 'failed')

  it('tells the admins in the hub who connected Discord, once an hour for each reason', async () => {
    await admins()
    refusing(429, 'monthly_quota_exceeded', 'You have exceeded your monthly email sending quota.')
    expect(await send()).toBe('failed')
    expect(sent.map(({ to }) => to)).toEqual(['111'])
    expect(sent[0].content).toContain('sign-in link: monthly_quota_exceeded (429)')
    await send()
    expect(sent).toHaveLength(1)
    refusing(403, 'validation_error', 'The peopleforapause.net domain is not verified.')
    await send()
    expect(sent).toHaveLength(2)
  })

  it('says nothing of a refusal that is this email’s, or of no answer', async () => {
    await admins()
    for (const [status, name] of [
      [422, 'validation_error'],
      [400, 'validation_error'],
      [409, 'invalid_idempotent_request'],
      [0, 'application_error'],
      [500, 'application_error'],
    ] as const) {
      refusing(status, name)
      await send()
    }
    expect(sent).toEqual([])
  })

  it('takes addresses out of what Resend said', () => {
    expect(
      withoutAddresses(
        'You can only send testing emails to your own email address (jane.doe+x@example.org).',
      ),
    ).toBe('You can only send testing emails to your own email address ([address]).')
  })
})

describe('Resend’s webhook', () => {
  function post(event: unknown, { secret = SECRET_BYTES, at = Date.now() } = {}) {
    const raw = JSON.stringify(event)
    const id = 'msg_1'
    const timestamp = String(Math.floor(at / 1000))
    const signature = createHmac('sha256', secret).update(`${id}.${timestamp}.${raw}`).digest()
    return POST(
      new Request('https://hub.test/api/resend/webhook', {
        method: 'POST',
        body: raw,
        headers: {
          'svix-id': id,
          'svix-timestamp': timestamp,
          'svix-signature': `v1,bm90IGl0 v1,${signature.toString('base64')}`,
        },
      }),
    )
  }
  const event = (type: string, to: string, data: Record<string, unknown> = {}) => ({
    type,
    created_at: '2026-12-02T12:00:00.000Z',
    data: { email_id: 'e-1', to: [to], subject: 'Sign in', tags: { kind: 'messaging' }, ...data },
  })

  it('tells of a complaint: which email, how, a link to whom, how to lift it; no address, no name', async () => {
    await admins()
    const member = await createPerson({ email: 'jane@example.org', name: 'Jane Doe' })
    const response = await post(event('email.complained', 'Jane@example.org'))
    expect(response.status).toBe(200)
    expect(sent).toHaveLength(1)
    const { content } = sent[0]
    expect(content).toContain('email of messaging')
    expect(content).toContain('marked as spam (complaint)')
    expect(content).toContain(`https://hub.test/people/${member.id}`)
    expect(content).toContain('https://resend.com/emails/suppressions')
    expect(content).not.toMatch(/jane|doe|@/i)
  })

  it('tells of a bounce for good, and of none that may pass or that Resend did not send', async () => {
    await admins()
    await post(event('email.bounced', 'x@example.org', { bounce: { type: 'Temporary' } }))
    await post(
      event('email.bounced', 'x@example.org', {
        bounce: { type: 'Permanent', subType: 'Suppressed' },
      }),
    )
    await post(event('email.delivered', 'x@example.org'))
    expect(sent).toEqual([])
    await post(
      event('email.bounced', 'x@example.org', {
        tags: [{ name: 'kind', value: 'test' }],
        bounce: { type: 'Permanent', subType: 'General' },
      }),
    )
    expect(sent).toHaveLength(1)
    expect(sent[0].content).toMatch(/^\*\*Test, nothing is wrong\.\*\* /)
    expect(sent[0].content).toContain('a test email of the hub to it bounced for good (bounce)')
    // Nobody of the hub has the address: the email at Resend shows whom.
    expect(sent[0].content).toContain('https://resend.com/emails/e-1')
  })

  it('only logs a welcome email’s bounce for good, and tells of its complaint', async () => {
    await admins()
    const logged = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const welcome = { tags: { kind: 'welcome' } }
    await post(
      event('email.bounced', 'x@example.org', {
        ...welcome,
        bounce: { type: 'Permanent', subType: 'General' },
      }),
    )
    expect(sent).toEqual([])
    expect(logged).toHaveBeenCalledWith(
      expect.stringContaining('[email-alert] (only logged) **Resend will send no more'),
    )
    logged.mockRestore()
    await post(event('email.complained', 'x@example.org', welcome))
    expect(sent).toHaveLength(1)
    expect(sent[0].content).toContain('a welcome email of the hub to it was marked as spam')
  })

  it('refuses what Resend did not sign, or signed long ago', async () => {
    await admins()
    const complaint = event('email.complained', 'x@example.org')
    expect((await post(complaint, { secret: Buffer.from('another') })).status).toBe(401)
    expect((await post(complaint, { at: Date.now() - 10 * 60 * 1000 })).status).toBe(401)
    delete process.env.RESEND_WEBHOOK_SECRET
    expect((await post(complaint)).status).toBe(401)
    expect(sent).toEqual([])
  })
})
