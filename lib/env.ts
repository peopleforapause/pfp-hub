/**
 * The environment, read at each access so that tests and scripts can set values after import.
 * The names are Railway's service variables (README, Environment).
 */
function required(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}

export const env = {
  /** The hub's public address without a trailing slash, e.g. https://hub.peopleforapause.net. */
  get BETTER_AUTH_URL(): string {
    return required('BETTER_AUTH_URL').replace(/\/+$/, '')
  },
  /** Signs the session cookie. */
  get BETTER_AUTH_SECRET(): string {
    return required('BETTER_AUTH_SECRET')
  },
  get RESEND_API_KEY(): string | undefined {
    return process.env.RESEND_API_KEY || undefined
  },
  /** Mirrors signups to the newsletter (lib/newsletter.ts). */
  get MAILERLITE_API_KEY(): string | undefined {
    return process.env.MAILERLITE_API_KEY || undefined
  },
  /** Signs MailerLite's webhook requests. */
  get MAILERLITE_WEBHOOK_SECRET(): string | undefined {
    return process.env.MAILERLITE_WEBHOOK_SECRET || undefined
  },
  /** Signs Resend's webhook requests, whose events the alerts read (lib/email-alerts.ts). */
  get RESEND_WEBHOOK_SECRET(): string | undefined {
    return process.env.RESEND_WEBHOOK_SECRET || undefined
  },
  /** Netlify signs the website's proxied signups with it (lib/netlify.ts). */
  get JOIN_SIGNING_SECRET(): string | undefined {
    return process.env.JOIN_SIGNING_SECRET || undefined
  },
  /** Cloudflare Turnstile on the website's signup form (lib/turnstile.ts): unset, it is off. */
  get TURNSTILE_SECRET_KEY(): string | undefined {
    return process.env.TURNSTILE_SECRET_KEY || undefined
  },
  /** The hub's Discord application (Spec 23): all four, or Discord is off (lib/discord.ts). */
  get discord(): {
    clientId: string
    clientSecret: string
    botToken: string
    guildId: string
  } | null {
    const clientId = process.env.DISCORD_CLIENT_ID
    const clientSecret = process.env.DISCORD_CLIENT_SECRET
    const botToken = process.env.DISCORD_BOT_TOKEN
    const guildId = process.env.DISCORD_GUILD_ID
    if (!clientId || !clientSecret || !botToken || !guildId) return null
    return { clientId, clientSecret, botToken, guildId }
  },
  /**
   * The iCalendar feed of our public Luma calendar, whose events the map shows; without it,
   * none in production, and anywhere else those of a fixture in the repository (lib/luma.ts).
   */
  get LUMA_CALENDAR_ICS(): string | undefined {
    return process.env.LUMA_CALENDAR_ICS || undefined
  },
  /**
   * Messaging's switch (the vault's project ",implement messaging in the hub", Spec 34; README,
   * Environment): `off`, nothing of it shows or happens; `some`, it is there for the admins and
   * for whom `MESSAGING_FOR` names; `everyone`, for whoever is in the hub. Unset, it is off in
   * production, and on for everyone anywhere else: local work, the seed and the tests. Anything
   * else is off. data/rules.ts asks it (`hasMessaging`), and nothing else does.
   */
  get messaging(): 'off' | 'some' | 'everyone' {
    const value = process.env.MESSAGING
    if (!value) return env.isProduction ? 'off' : 'everyone'
    return value === 'some' || value === 'everyone' ? value : 'off'
  },
  /**
   * Who has messaging at `some` besides the admins: their addresses, with commas between them.
   * The accounts a check on production makes for itself, and whoever tries it as a member.
   */
  get messagingFor(): string[] {
    return (process.env.MESSAGING_FOR ?? '')
      .split(',')
      .map((address) => address.trim().toLowerCase())
      .filter(Boolean)
  },
  /**
   * The address messaging's emails come from (the vault's project ",implement messaging in the
   * hub", Spec 20; README, Environment): one that can't be answered, on the mail subdomain kept
   * for them. Without it, or with something that is no address, messaging sends no email.
   */
  get MESSAGE_EMAILS_FROM(): string | undefined {
    const address = process.env.MESSAGE_EMAILS_FROM?.trim()
    return address && /^[^\s@<>",]+@[^\s@<>",]+\.[^\s@<>",]+$/.test(address) ? address : undefined
  },
  /** The hub is public: `join` welcomes each new signup (Spec 5). Set only by the launch. */
  get HUB_LIVE(): boolean {
    return process.env.HUB_LIVE === 'true'
  },
  get isProduction(): boolean {
    return process.env.NODE_ENV === 'production'
  },
  /** The commit Railway built the running image from. */
  get commit(): string | null {
    return process.env.RAILWAY_GIT_COMMIT_SHA || null
  },
}

/** Called once at server start (instrumentation.ts): a deploy that cannot work fails at boot. */
export function validateEnv(): void {
  if (!env.isProduction) return
  const missing = ['DATABASE_URL', 'BETTER_AUTH_URL', 'BETTER_AUTH_SECRET'].filter(
    (name) => !process.env[name],
  )
  if (missing.length > 0) throw new Error(`Missing environment variables: ${missing.join(', ')}`)
  if (!env.RESEND_API_KEY) console.warn('[env] RESEND_API_KEY is not set: no email will be sent')
  if (env.RESEND_API_KEY && !env.RESEND_WEBHOOK_SECRET)
    console.warn('[env] RESEND_WEBHOOK_SECRET is not set: nobody hears of a suppressed address')
  if (!env.MAILERLITE_API_KEY)
    console.warn('[env] MAILERLITE_API_KEY is not set: no signup reaches the newsletter')
  if (!env.JOIN_SIGNING_SECRET)
    console.warn('[env] JOIN_SIGNING_SECRET is not set: no signup counts as the website’s')
  if (!env.TURNSTILE_SECRET_KEY)
    console.warn('[env] TURNSTILE_SECRET_KEY is not set: the signup form has no Turnstile')
  if (!env.discord) console.warn('[env] a DISCORD_* variable is not set: Discord is off')
  if (!env.LUMA_CALENDAR_ICS)
    console.warn('[env] LUMA_CALENDAR_ICS is not set: the map shows no events')
  if (!['off', 'some', 'everyone'].includes(process.env.MESSAGING || 'off'))
    console.warn('[env] MESSAGING is not off, some or everyone: messaging is off')
  if (env.messaging !== 'off' && !env.MESSAGE_EMAILS_FROM)
    console.warn('[env] MESSAGE_EMAILS_FROM is not set: messaging sends no email')
  const filesBucket = ['B2_FILES_KEY_ID', 'B2_FILES_APP_KEY', 'B2_FILES_BUCKET']
  if (env.messaging !== 'off' && !filesBucket.every((name) => process.env[name]))
    console.warn('[env] a B2_FILES_* variable is not set: messages send files only at localhost')
  if (!process.env.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY) {
    console.warn(
      '[env] NEXT_SERVER_ACTIONS_ENCRYPTION_KEY is not set: each deploy breaks the forms open at that moment',
    )
  }
}
