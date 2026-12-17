// `npm run sign-in-link -- <email> [--create] [--admin] [--name "Full Name"]`
//
// Prints a link that signs the person with this address in: valid 14 days, once. Until sign-in
// mail can be delivered it is the only way into the hub. `--create` adds the person if nobody
// has that address; `--admin` makes them an admin, and with that a member of the hub (the
// project ",create hub v2", Spec 11). It talks to the database in DATABASE_URL
// and builds the link from BETTER_AUTH_URL: to act on production, set both to production's
// (README, Deploy).
import './load-env'
import { parseArgs } from 'node:util'
import { prisma } from '@/data/prisma'
import { normalizeEmail } from '@/lib/email-address'
import { createSignInUrl, LINK_LIFETIME } from '@/lib/sign-in'
import { NAME_MAX, nameTooLong } from '@/lib/text'

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      create: { type: 'boolean', default: false },
      admin: { type: 'boolean', default: false },
      name: { type: 'string' },
    },
  })
  const email = normalizeEmail(positionals[0] ?? '')
  if (!email || positionals.length !== 1) {
    throw new Error(
      'Usage: npm run sign-in-link -- <email> [--create] [--admin] [--name "Full Name"]',
    )
  }
  if (nameTooLong(values.name)) throw new Error(`A name has ${NAME_MAX} characters at most.`)

  let person = await prisma.user.findUnique({ where: { email } })
  if (!person && !values.create) {
    throw new Error(`Nobody has signed up as ${email}. Add --create to create the person.`)
  }
  person ??= await prisma.user.create({ data: { email, name: values.name ?? '' } })
  if (values.admin && !person.isAdmin) {
    await prisma.user.update({
      where: { id: person.id },
      // Welcomed too: the welcome email asks to apply, and they are in (data/welcome.ts).
      data: {
        isAdmin: true,
        standing: 'member',
        acceptedAt: person.acceptedAt ?? new Date(),
        welcomedAt: person.welcomedAt ?? new Date(),
      },
    })
  }

  console.log(await createSignInUrl(person.id, LINK_LIFETIME.welcome))
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
