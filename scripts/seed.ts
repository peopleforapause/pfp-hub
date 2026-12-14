// `npm run seed`: fills the local stack with the invented world of scripts/world.ts, so that
// every state of every page can be looked at, and lists whom to sign in as
// (`npm run sign-in-link -- <address>`). `npm run local` does both and starts the hub; the
// walkthrough (scripts/walkthrough.py) signs in as each of them in a browser.
import './load-env'
import { prisma } from '@/data/prisma'
import { inHub, managedBy } from '@/data/rules'
import { stopLinks } from '@/lib/email-links'
import { channelPath, dmPath } from '@/lib/links'
import { CAST, emailOf, seed } from './seeding'
import { PEOPLE } from './world'

async function main() {
  await seed()
  // `-- --json`: for scripts/walkthrough.py, the cast, where the channel of each team and
  // project is, and where a DM with each person is: their addresses hold a group's or a
  // person's id, which every seeding makes anew. And each person as rule 6 has them (`people`):
  // their name and Discord name, whether everyone reads their name whole (an admin's), and
  // whether they manage a group, and so read more of others'.
  if (process.argv.includes('--json')) {
    const cast = CAST.map(([state, key]) => ({ state, email: emailOf(key) }))
    const groups = await prisma.group.findMany({ select: { id: true, slug: true } })
    const channels = Object.fromEntries(groups.map(({ id, slug }) => [slug, channelPath(id)]))
    const people = await prisma.user.findMany({
      where: {
        email: { in: Object.keys(PEOPLE).map((key) => emailOf(key as keyof typeof PEOPLE)) },
      },
    })
    const dms = Object.fromEntries(
      people.map(({ id, email }) => [email.slice(0, email.indexOf('@')), dmPath(id)]),
    )
    // The page that "Change what we email you" of an email of Hannah's opens without signing in
    // (the vault's project ",implement messaging in the hub", Spec 19): of the Asheville group's
    // channel and her DM with Priya.
    const hannah = people.find(({ email }) => email === emailOf('hannah'))!
    const priya = people.find(({ email }) => email === emailOf('priya'))!
    const named = await prisma.conversation.findMany({
      where: {
        OR: [
          { group: { slug: 'asheville' } },
          { firstId: { in: [hannah.id, priya.id] }, secondId: { in: [hannah.id, priya.id] } },
        ],
      },
      select: { id: true, groupId: true },
      orderBy: { groupId: { sort: 'asc', nulls: 'last' } },
    })
    const { settings } = await stopLinks({
      person: hannah.id,
      lines: named.map(({ id, groupId }) => [id, groupId ? ['rest'] : ['mentions']]),
    })
    const emailLink = settings.slice(settings.indexOf('/emails'))
    // And of the email of a new project in a team of Hannah's (rule 65; since 2026-12-01).
    const team = (await stopLinks({ person: hannah.id, lines: [], projects: true })).settings
    const projectsLink = team.slice(team.indexOf('/emails'))
    // And of the email of a new event of a team or a project of hers (rule 72; since 2026-12-11).
    const event = (await stopLinks({ person: hannah.id, lines: [], events: true })).settings
    const eventsLink = event.slice(event.indexOf('/emails'))
    const ruled = await Promise.all(
      people.map(async (person) => ({
        id: person.id,
        email: person.email,
        name: person.name,
        discord: person.discordName,
        inHub: inHub(person),
        whole: person.isAdmin,
        manages: (await prisma.group.count({ where: managedBy(person) })) > 0,
      })),
    )
    console.log(
      JSON.stringify({ cast, channels, dms, emailLink, projectsLink, eventsLink, people: ruled }),
    )
    return
  }
  console.log(`Seeded the invented world: ${Object.keys(PEOPLE).length} people.\n`)
  console.log('Sign in as one of them with `npm run sign-in-link -- <address>`:')
  for (const [state, key, shows] of CAST) {
    console.log(`  ${state.padEnd(16)} ${emailOf(key).padEnd(22)} ${PEOPLE[key].name} ${shows}`)
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
