import { createHmac, timingSafeEqual } from 'node:crypto'
import { listAdminDiscordIds, personIdOfAddress } from '@/data/people'
import { readBody } from './body'
import { directMessage, discordOn } from './discord'
import { EMAIL_KINDS, type EmailKind } from './email'
import { env } from './env'
import { allow } from './rate-limit'

// Alerts about the hub's emails (the vault's item "alert the core team when the hub's emails
// fail or draw spam complaints"). Every email of the hub goes through one Resend team, so the
// alerts go another way: a Discord message from the hub's bot to each admin in the hub who
// connected Discord. They tell of two things:
// 1. Resend refused an email for a reason that is not that email's (the key, the domain, the
//    account paused, a quota or a rate): then it likely refuses every email, sign-in links
//    included. One message per reason an hour (`alertOfRefusal`).
// 2. Resend will send no more to an address: after a spam complaint or a bounce for good it
//    suppresses it, for every email of the hub. Its webhook (`/api/resend/webhook`) tells of
//    each, and the message says which email it was, how, a link to whom it concerns and how to
//    lift it (`handleResendWebhook`). A welcome email's bounce is only logged (`onlyLogged`).
// No message names a person or their address: the link leads to their profile, which only an
// admin sees whole. Each message is logged too, as `[email-alert] …`, which is where it stands
// while Discord is off or no admin has connected it.

const HOUR = 60 * 60 * 1000

/** Where the team's suppressed addresses are listed, and one is lifted. */
const SUPPRESSIONS = 'https://resend.com/emails/suppressions'

/**
 * Sends `text` to every admin in the hub who connected Discord, and logs it. Fails nothing: a
 * message Discord refuses is logged.
 */
export async function alertCoreTeam(text: string): Promise<number> {
  console.error(`[email-alert] ${text}`)
  if (!discordOn()) return 0
  let reached = 0
  try {
    for (const admin of await listAdminDiscordIds()) {
      try {
        await directMessage(admin, text)
        reached++
      } catch (error) {
        console.error('[email-alert] an admin could not be messaged on Discord', error)
      }
    }
  } catch (error) {
    console.error('[email-alert] the admins on Discord could not be read', error)
  }
  return reached
}

/**
 * Resend's refusals that concern the one email they answer (a field of it, its idempotency
 * key): the next email may well go. Every other refusal is the account's (401, 403, 429, and
 * whatever Resend answers while it is paused), and no answer, or a failure of Resend's own
 * servers (0, 5xx), is not a refusal: messaging's emails are tried again, and the rest is logged.
 */
const THIS_EMAILS = [400, 409, 422]

/**
 * Tells the core team that Resend refused an email for a reason that is not that email's: once
 * an hour for each reason, counted in this process, so a deploy may bring one more.
 */
export async function alertOfRefusal(
  kind: EmailKind,
  answer: { status: number; name: string; message: string },
): Promise<void> {
  const { status, name, message } = answer
  if (status === 0 || status >= 500 || THIS_EMAILS.includes(status)) return
  if (!allow('email-alert', `${status} ${name}`, { limit: 1, windowMs: HOUR })) return
  await alertCoreTeam(
    `**The hub's emails may have stopped.** Resend refused ${EMAIL_KINDS[kind]}: ${name} ` +
      `(${status}), “${message}”. Until this is fixed it likely refuses every email of the hub, ` +
      `sign-in links included. Resend's dashboard: https://resend.com/overview. ` +
      `This refusal is not reported again for an hour.`,
  )
}

/** One of Resend's events, as far as the alerts read it (Resend's docs, "Webhooks"). */
type ResendEvent = {
  type?: string
  data?: {
    email_id?: string
    to?: string[]
    tags?: Record<string, string> | { name: string; value: string }[]
    bounce?: { type?: string; subType?: string }
  }
}

/** The tag `kind` of the email (lib/email.ts), as Resend gives it back: an object or a list. */
function kindOf(tags: NonNullable<ResendEvent['data']>['tags']): EmailKind | null {
  const value = Array.isArray(tags) ? tags.find((tag) => tag.name === 'kind')?.value : tags?.kind
  return value && value in EMAIL_KINDS ? (value as EmailKind) : null
}

/**
 * What became of an address by this event: suppressed after a spam complaint, or after a
 * bounce for good (`Permanent`; not one of an address suppressed before, `Suppressed`, which
 * is an email Resend did not send). Null for any other event. Resend suppresses an address on
 * both, for the whole team (its docs, "Suppressions"); the event, not `suppression.added`, is
 * what the alert listens to, because only it carries the email's tag, which says which email
 * it was.
 */
export function suppressionBy(event: ResendEvent): 'complaint' | 'bounce' | null {
  if (event.type === 'email.complained') return 'complaint'
  const bounce = event.data?.bounce
  if (event.type === 'email.bounced' && bounce?.type === 'Permanent') {
    return bounce.subType === 'Suppressed' ? null : 'bounce'
  }
  return null
}

/** The message about an address that Resend suppressed: no address, no name. */
export async function suppressionAlert(event: ResendEvent): Promise<string | null> {
  const origin = suppressionBy(event)
  if (!origin) return null
  const kind = kindOf(event.data?.tags)
  const to = event.data?.to?.[0]
  const id = to ? await personIdOfAddress(to) : null
  const whom = id
    ? `Whom it concerns: ${env.BETTER_AUTH_URL}/people/${id}`
    : `No account of the hub has the address; the email at Resend: https://resend.com/emails/${event.data?.email_id ?? ''}`
  const what = kind ? EMAIL_KINDS[kind] : 'an email'
  const how = origin === 'complaint' ? 'was marked as spam' : 'bounced for good'
  return (
    `${kind === 'test' ? '**Test, nothing is wrong.** ' : ''}` +
    `**Resend will send no more to an address**: ${what} of the hub to it ${how} (${origin}). ` +
    `No email of the hub reaches it now, sign-in links included. ${whom}\n` +
    `Once they have been asked (is the address right, do they want our emails?), lift it: ` +
    `${SUPPRESSIONS}, find the address, ⋯ → Remove email address.`
  )
}

/**
 * Whether a suppression is only logged, and no admin is told: the welcome email is the first
 * the hub sends a person, so one that bounced for good leaves nobody to ask (an address
 * mistyped or made up on the public signup form).
 */
function onlyLogged(event: ResendEvent): boolean {
  return suppressionBy(event) === 'bounce' && kindOf(event.data?.tags) === 'welcome'
}

/** A webhook's body: far above one event's. */
const MAX_BODY_BYTES = 256 * 1024
/** How far a signature's time may be from now: Svix's own tolerance, against replays. */
const TOLERANCE_SECONDS = 5 * 60

/**
 * Whether Resend signed this body, as Svix signs (Resend's docs, "Verify webhooks requests";
 * Svix's, "Verifying webhooks manually"): HMAC-SHA256 of `<svix-id>.<svix-timestamp>.<body>`
 * with the secret's bytes (base64 after `whsec_`), base64, one of the `v1,…` of `svix-signature`.
 */
export function signedByResend(raw: string, headers: Headers, now = Date.now()): boolean {
  const secret = env.RESEND_WEBHOOK_SECRET
  const id = headers.get('svix-id')
  const timestamp = headers.get('svix-timestamp')
  const signatures = headers.get('svix-signature')
  if (!secret || !id || !timestamp || !signatures) return false
  if (Math.abs(now / 1000 - Number(timestamp)) > TOLERANCE_SECONDS) return false
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64')
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${raw}`).digest()
  return signatures.split(' ').some((entry) => {
    const [version, signature] = entry.split(',')
    const given = Buffer.from(signature ?? '', 'base64')
    return version === 'v1' && given.length === expected.length && timingSafeEqual(given, expected)
  })
}

/** Resend's webhook (`/api/resend/webhook`): answers 401 to a request it did not sign. */
export async function handleResendWebhook(request: Request): Promise<Response> {
  // Anybody can post here: nothing is read beyond the limit before the signature is checked.
  const body = await readBody(request, MAX_BODY_BYTES)
  if (!body) return Response.json({ ok: false }, { status: 413 })
  const raw = new TextDecoder().decode(body)
  if (!signedByResend(raw, request.headers)) {
    // Signed but refused: the secret has changed, and every suppression goes unheard until
    // it is fixed.
    if (request.headers.get('svix-signature'))
      console.warn('[email-alert] webhook signature refused')
    return Response.json({ ok: false }, { status: 401 })
  }
  let event: ResendEvent
  try {
    event = JSON.parse(raw) as ResendEvent
  } catch {
    return Response.json({ ok: false }, { status: 400 })
  }
  const text = await suppressionAlert(event)
  if (text && onlyLogged(event)) console.warn(`[email-alert] (only logged) ${text}`)
  else if (text) await alertCoreTeam(text)
  return Response.json({ ok: true })
}
