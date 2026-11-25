import { render } from '@react-email/components'
import type { ReactElement } from 'react'
import { Resend } from 'resend'
import { env } from './env'

// Every email of the hub leaves through this module (Spec 2, 22): templates in emails/ are
// rendered here and handed to one transport.

/** Replies go to this address too, unless a mail names its own Reply-To; it forwards to Felix. */
export const FROM = 'People for a Pause <hello@peopleforapause.net>'

export type OutgoingEmail = {
  from: string
  to: string
  subject: string
  html: string
  text: string
  /** Where a reply goes, if not to the sender. */
  replyTo?: string
  /** Resend sends one email per key within 24 hours, however often it is handed over. */
  idempotencyKey?: string
}

export interface EmailTransport {
  /** Throws if the email was not accepted for delivery. */
  send(email: OutgoingEmail): Promise<void>
}

class ResendTransport implements EmailTransport {
  private readonly resend: Resend

  constructor(apiKey: string) {
    this.resend = new Resend(apiKey)
  }

  async send({ idempotencyKey, ...email }: OutgoingEmail): Promise<void> {
    // `to` as a list of one: never a string the API could split into several recipients.
    const { error } = await this.resend.emails.send(
      { ...email, to: [email.to] },
      idempotencyKey ? { idempotencyKey } : undefined,
    )
    if (error) throw new Error(`Resend refused the email: ${error.message}`)
  }
}

/**
 * Without a Resend key nothing is sent. In development the text is printed, so that a link in
 * it can be opened; in production it is not, because a sign-in link must not end up in a log.
 */
class LogTransport implements EmailTransport {
  async send({ to, subject, text }: OutgoingEmail): Promise<void> {
    console.log(`[email] not sent, RESEND_API_KEY is not set. To: ${to}. Subject: ${subject}`)
    if (!env.isProduction) console.log(text)
  }
}

let transport: EmailTransport | undefined

/** Replaces the transport (tests); `undefined` rebuilds it from the environment. */
export function setEmailTransport(next: EmailTransport | undefined): void {
  transport = next
}

export async function sendEmail(email: {
  to: string
  subject: string
  body: ReactElement
  from?: string
  replyTo?: string
  idempotencyKey?: string
}): Promise<void> {
  const apiKey = env.RESEND_API_KEY
  transport ??= apiKey ? new ResendTransport(apiKey) : new LogTransport()
  await transport.send({
    from: FROM,
    to: email.to,
    subject: email.subject,
    ...(email.replyTo && { replyTo: email.replyTo }),
    ...(email.idempotencyKey && { idempotencyKey: email.idempotencyKey }),
    html: await render(email.body),
    text: await render(email.body, { plainText: true }),
  })
}
