// `npm run newsletter-links -- [--dry-run] [--invite <file> --direct-link <id>]
//   [--invite-no-account=join|direct] [--only-missing] [--groups <label>] [--local]`
//
// Writes the address of the newsletter's hub button (`{$hub_link}`) into MailerLite's field
// `hub_link` of every active subscriber of the group "People for a Pause" (scripts/hub-link.ts):
// the hub for whoever is in it, a personal sign-in link for any other account, which lets a
// signed-up address of the invite list (`--invite`, an address a line) in without applying
// through the direct link `--direct-link`, and the website's signup for an address without an
// account, or with `--invite-no-account=direct` the direct link for an invited one. Then reads
// every value back and checks it: any that does not fit fails the command. Run it right before
// the send: a link works once, for 14 days. `--dry-run` writes nothing and makes no link: it
// counts, and checks the values there are. `--only-missing` writes only empty fields.
// `--groups 12-06` makes or brings up to date a group per category ("In the hub (12-06)", …).
// It prints counts and subscriber ids, never an address or a link. Against production (README,
// Deploy): DATABASE_URL="$DATABASE_PUBLIC_URL", BETTER_AUTH_URL=https://hub.peopleforapause.net
// and MAILERLITE_API_KEY; another hub or a local database needs `--local`.
import './load-env'
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { prisma } from '@/data/prisma'
import { dayOfDate, hubToday } from '@/lib/days'
import { normalizeEmail } from '@/lib/email-address'
import { env } from '@/lib/env'
import { MAILERLITE_API, NEWSLETTER_GROUP_ID } from '@/lib/newsletter'
import { LINK_LIFETIME } from '@/lib/sign-in'
import { CATEGORIES, type Category, categorize, fits, hubLink, type Plan } from './hub-link'

const HUB = 'https://hub.peopleforapause.net'
const FIELD = 'hub_link'
const GROUPS: Record<Category, string> = {
  in_hub: 'In the hub',
  volunteer: 'Volunteers not on the hub yet',
  application: 'Signed up or applied',
  no_account: 'No hub account',
}
// MailerLite takes 50 requests in a batch and 120 requests a minute: a batch every 30 s stays
// below that also where each request in it counts, beside the live signups.
const BATCH = 50
const PAUSE_MS = 30_000

type Subscriber = { id: string; email: string; status: string; fields: Record<string, unknown> }
type Request = { id: string; method: 'PUT' | 'POST' | 'DELETE'; path: string; body?: object }

async function ml<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${MAILERLITE_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.MAILERLITE_API_KEY}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(60_000),
  })
  if (!response.ok) {
    throw new Error(`MailerLite answered ${response.status} to ${path.split('?')[0]}`)
  }
  return (await response.json()) as T
}

/** A group's active subscribers. */
async function activeIn(groupId: string): Promise<Subscriber[]> {
  const found: Subscriber[] = []
  let cursor = ''
  do {
    const page = await ml<{ data: Subscriber[]; meta: { next_cursor: string | null } }>(
      `/groups/${groupId}/subscribers?filter%5Bstatus%5D=active&limit=1000` +
        (cursor && `&cursor=${encodeURIComponent(cursor)}`),
    )
    found.push(...page.data.filter(({ status }) => status === 'active'))
    cursor = page.meta.next_cursor ?? ''
  } while (cursor)
  return found
}

/** Sends the requests in MailerLite's batches: how many failed, each logged by its subscriber. */
async function send(requests: Request[]): Promise<number> {
  let failed = 0
  for (let at = 0; at < requests.length; at += BATCH) {
    if (at > 0) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
    const chunk = requests.slice(at, at + BATCH)
    const { responses } = await ml<{ responses: { code: number }[] }>('/batch', {
      method: 'POST',
      body: JSON.stringify({ requests: chunk.map(({ id: _, ...request }) => request) }),
    })
    chunk.forEach(({ id }, i) => {
      const code = responses[i]?.code ?? 0
      if (code >= 200 && code < 300) return
      failed++
      console.error(`failed: subscriber ${id}, ${code}`)
    })
    console.log(`sent ${at + chunk.length} of ${requests.length}`)
  }
  return failed
}

/** Makes, or brings up to date, a group of each category's active subscribers. */
async function refreshGroups(label: string, categoryOf: Map<string, Category>): Promise<number> {
  let failed = 0
  for (const category of CATEGORIES) {
    const name = `${GROUPS[category]} (${label})`
    const { data: named } = await ml<{ data: { id: string; name: string }[] }>(
      `/groups?filter%5Bname%5D=${encodeURIComponent(name)}`,
    )
    const group =
      named.find((g) => g.name === name) ??
      (
        await ml<{ data: { id: string } }>('/groups', {
          method: 'POST',
          body: JSON.stringify({ name }),
        })
      ).data
    const members = new Set((await activeIn(group.id)).map(({ id }) => id))
    const wanted = new Set([...categoryOf].filter(([, c]) => c === category).map(([id]) => id))
    const path = (id: string) => `api/subscribers/${id}/groups/${group.id}`
    failed += await send([
      ...[...wanted]
        .filter((id) => !members.has(id))
        .map((id) => ({ id, method: 'POST' as const, path: path(id) })),
      ...[...members]
        .filter((id) => !wanted.has(id))
        .map((id) => ({ id, method: 'DELETE' as const, path: path(id) })),
    ])
    console.log(`group ${name}: ${wanted.size}`)
  }
  return failed
}

/** The invite list's addresses, as the hub stores them. */
function readInvited(file: string | undefined): Set<string> {
  if (!file) return new Set()
  const lines = readFileSync(file, 'utf8').split('\n')
  return new Set(
    lines.flatMap((line, i) => {
      if (!line.trim()) return []
      const email = normalizeEmail(line)
      if (!email) throw new Error(`Line ${i + 1} of the invite list is no address.`)
      return [email]
    }),
  )
}

async function main() {
  const { values } = parseArgs({
    options: {
      'dry-run': { type: 'boolean', default: false },
      invite: { type: 'string' },
      'direct-link': { type: 'string' },
      'invite-no-account': { type: 'string', default: 'join' },
      'only-missing': { type: 'boolean', default: false },
      groups: { type: 'string' },
      local: { type: 'boolean', default: false },
    },
  })
  const inviteNoAccount = values['invite-no-account']
  if (inviteNoAccount !== 'join' && inviteNoAccount !== 'direct') {
    throw new Error('--invite-no-account is join or direct.')
  }
  if (!process.env.MAILERLITE_API_KEY) throw new Error('MAILERLITE_API_KEY is not set')
  const localDatabase = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? '')
  if (!values.local && (env.BETTER_AUTH_URL !== HUB || localDatabase)) {
    throw new Error(`The links are made for ${HUB}, in its database: --local for another.`)
  }
  if (values.invite && !values['direct-link']) throw new Error('--invite needs --direct-link.')

  const plan: Plan = { directLink: null, inviteNoAccount }
  if (values['direct-link']) {
    const link = await prisma.directLink.findUnique({
      where: { id: values['direct-link'] },
      select: { id: true, token: true, label: true, lastDay: true, endedAt: true },
    })
    // A volunteer's link lets in only while its direct link does.
    const linksEnd = hubToday(new Date(Date.now() + LINK_LIFETIME.welcome))
    const lastDay = link && !link.endedAt ? dayOfDate(link.lastDay)! : ''
    if (lastDay < linksEnd) {
      throw new Error(`The direct link lets nobody in on ${linksEnd}, while the links work.`)
    }
    console.log(`direct link: ${link!.label}, open until ${lastDay}`)
    plan.directLink = link
  }
  const invited = readInvited(values.invite)

  const subscribers = await activeIn(NEWSLETTER_GROUP_ID)
  const emailOf = ({ email }: Subscriber) => email.trim().toLowerCase()
  const subscribed = new Set(subscribers.map(emailOf))
  const accounts = new Map(
    (
      await prisma.user.findMany({
        where: { email: { in: [...new Set([...subscribed, ...invited])] } },
        select: { id: true, email: true, standing: true, isAdmin: true },
      })
    ).map((account) => [account.email, account]),
  )
  const categoryOf = new Map(
    subscribers.map((s) => [s.id, categorize(accounts.get(emailOf(s)), invited.has(emailOf(s)))]),
  )
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>
  for (const category of categoryOf.values()) counts[category]++
  console.log(`${subscribers.length} active subscribers:`, counts)
  if (invited.size > 0) {
    const unsubscribed = [...invited].filter((email) => !subscribed.has(email))
    console.log(`invite list: ${invited.size}`, {
      subscribed: invited.size - unsubscribed.length,
      'subscribed without an account': [...invited].filter(
        (email) => subscribed.has(email) && !accounts.has(email),
      ).length,
      'not subscribed, with an account': unsubscribed.filter((email) => accounts.has(email)).length,
      'not subscribed, without': unsubscribed.filter((email) => !accounts.has(email)).length,
    })
  }

  const { data: fields } = await ml<{ data: { key: string }[] }>('/fields?limit=100')
  const hasField = fields.some(({ key }) => key === FIELD)
  const toWrite = subscribers.filter((s) => !values['only-missing'] || !s.fields[FIELD])
  console.log(`field ${FIELD}: ${hasField ? 'there' : 'missing'}; to write: ${toWrite.length}`)

  let failed = 0
  if (!values['dry-run']) {
    if (!hasField) {
      const { data } = await ml<{ data: { key: string } }>('/fields', {
        method: 'POST',
        body: JSON.stringify({ name: FIELD, type: 'text' }),
      })
      if (data.key !== FIELD) throw new Error(`MailerLite keyed the new field ${data.key}.`)
    }
    const requests: Request[] = []
    for (const s of toWrite) {
      const email = emailOf(s)
      const category = categoryOf.get(s.id)!
      const value = await hubLink(category, accounts.get(email), invited.has(email), plan)
      const body = { fields: { [FIELD]: value } }
      requests.push({ id: s.id, method: 'PUT', path: `api/subscribers/${s.id}`, body })
    }
    failed += await send(requests)
    if (values.groups) failed += await refreshGroups(values.groups, categoryOf)
  } else if (!hasField) {
    return
  }

  // Read back: each value as its category's, of the subscriber's own account.
  let mismatches = 0
  const after = await activeIn(NEWSLETTER_GROUP_ID)
  for (const s of after) {
    const email = emailOf(s)
    const category = categoryOf.get(s.id)
    const value = typeof s.fields[FIELD] === 'string' ? s.fields[FIELD] : null
    if (category && (await fits(value, email, category, invited.has(email), plan))) continue
    mismatches++
    console.error(`mismatch: subscriber ${s.id}, ${category ?? 'subscribed since'}`)
  }
  console.log(`read back ${after.length}: ${mismatches} mismatches, ${failed} failed requests`)
  if (mismatches > 0 || failed > 0) process.exitCode = 1
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
