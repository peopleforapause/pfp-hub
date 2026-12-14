// `npm run delete-person -- <email> [--with-messages] [--dry-run]`
//
// Deletes a person who asked the team for it (README, Deleting a person; a signed-in person
// can delete their own account from their profile, which keeps them on the newsletter): the
// hub's Discord roles of their account, their subscriber at MailerLite (Forget, which erases
// the data; Delete would keep it), and their row in `users` with everything that hangs on it.
// What they wrote in Messages stays, under "Deleted account", as when they delete their account
// themselves; `--with-messages` deletes it too, and their direct messages whole (on their
// request, or against a flood: the vault's project ",implement messaging in the hub", Spec 6).
// `--dry-run` only says what it would do. It refuses an admin, and a lead until someone else
// leads their groups. Discord and MailerLite go first (lib/deletion.ts): if one fails, the row
// stays, and a second run finishes the work. Uses DATABASE_URL, MAILERLITE_API_KEY and the
// DISCORD_* values.
import './load-env'
import { parseArgs } from 'node:util'
import { deletePersonRow, personToDelete } from '@/data/deletion'
import { prisma } from '@/data/prisma'
import { deletionRecord, eraseTraces, tracesOf } from '@/lib/deletion'
import { discordOn } from '@/lib/discord'
import { normalizeEmail } from '@/lib/email-address'
import { env } from '@/lib/env'

const USAGE = 'Usage: npm run delete-person -- <email> [--with-messages] [--dry-run]'

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'dry-run': { type: 'boolean', default: false },
      'with-messages': { type: 'boolean', default: false },
    },
  })
  const email = normalizeEmail(positionals[0] ?? '')
  if (!email || positionals.length !== 1) throw new Error(USAGE)
  const dryRun = values['dry-run']
  const withMessages = values['with-messages']
  // Without them it would leave the person at MailerLite or on Discord unseen.
  if (!env.MAILERLITE_API_KEY) throw new Error('MAILERLITE_API_KEY is not set')
  if (!discordOn()) throw new Error('Discord is off: a DISCORD_* variable is not set')

  const person = await personToDelete(email)
  if (person?.isAdmin) {
    throw new Error(
      `Refused: ${email} is an admin. Take the admin flag away first (README, Deleting a person).`,
    )
  }
  if (person && person.leads.length > 0) {
    throw new Error(
      `Refused: ${email} leads ${person.leads.join(', ')}. Name another lead in Manage first.`,
    )
  }
  const traces = await tracesOf(person, email, { newsletter: true })
  const { subscriber, roles } = traces

  console.log(`${dryRun ? 'Would delete' : 'Deleting'} ${email}:`)
  if (person) {
    const { memberships, tasksDone, stepsTicked, taskPlaces, sessions, signInLinks } = person.rows
    const { messages, readMarks, hubLines, reactions, mentions, announcementsDone } = person.rows
    const { feedback, roleApplications } = person.rows
    console.log(
      `  hub: the person, ${memberships} applications and memberships, ` +
        `${roleApplications} applications for roles, ${tasksDone} tasks done, ` +
        `${stepsTicked} steps ticked, ${taskPlaces} places on tasks, ` +
        `${announcementsDone} announcements marked done, ` +
        `${feedback} feedback, ${readMarks} read marks, ${reactions} reactions, ` +
        `${mentions} mentions of them, ${hubLines} of the hub's lines about them, ` +
        `${sessions} sessions, ${signInLinks} sign-in links`,
    )
    console.log(
      withMessages
        ? `  Messages: their ${messages} messages go too, and their direct messages whole`
        : `  Messages: their ${messages} messages stay, under "Deleted account" (--with-messages deletes them)`,
    )
  } else {
    console.log('  hub: nobody with this address')
  }
  console.log(
    subscriber
      ? `  MailerLite: Forget the subscriber (${subscriber.status}; groups: ${subscriber.groups.join(', ') || 'none'})`
      : '  MailerLite: no subscriber with this address',
  )
  console.log(
    roles
      ? `  Discord: take away ${roles.length} of the hub's roles (${roles.join(', ') || 'none held'}); they stay on the server`
      : person?.discordUserId
        ? '  Discord: connected, but not on the server'
        : '  Discord: never connected',
  )
  if (dryRun) return
  if (!person && !subscriber) return

  await eraseTraces(person, traces)
  if (person) await deletePersonRow(person.id, withMessages)
  console.log(deletionRecord('delete-person', person?.id ?? null, traces))
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
