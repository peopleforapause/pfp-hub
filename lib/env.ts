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
  /** Netlify signs the website's proxied signups with it (lib/netlify.ts). */
  get JOIN_SIGNING_SECRET(): string | undefined {
    return process.env.JOIN_SIGNING_SECRET || undefined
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
  if (!env.MAILERLITE_API_KEY)
    console.warn('[env] MAILERLITE_API_KEY is not set: no signup reaches the newsletter')
  if (!env.JOIN_SIGNING_SECRET)
    console.warn('[env] JOIN_SIGNING_SECRET is not set: no signup counts as the website’s')
  if (!env.discord) console.warn('[env] a DISCORD_* variable is not set: Discord is off')
  if (!process.env.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY) {
    console.warn(
      '[env] NEXT_SERVER_ACTIONS_ENCRYPTION_KEY is not set: each deploy breaks the forms open at that moment',
    )
  }
}
