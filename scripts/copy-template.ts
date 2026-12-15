// `npm run copy-template -- <template address> <circles|groups> [--write]`
//
// Gives each local circle, or each local group, that is not hidden and has no project of the
// template's kind and name yet a project of the template at that address (`/templates/<it>`),
// hidden or not, as a new one of its kind gets one (rule 67): a circle's follows the template,
// a group's is its own, which its lead manages; without a creator, with the team's members in
// it, and nobody emailed. For the teams that were there before a template was picked on
// Advanced. Without `--write` it only names the teams that would get one. Safe to repeat.
// Uses DATABASE_URL alone.
import './load-env'
import { parseArgs } from 'node:util'
import { copyTemplateToTeams, TEAMS_OF } from '@/data/manage'
import { prisma } from '@/data/prisma'

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { write: { type: 'boolean', default: false } },
  })
  const [slug, teams] = positionals
  if (!slug || positionals.length !== 2 || !(teams in TEAMS_OF)) {
    throw new Error('Usage: npm run copy-template -- <template address> <circles|groups> [--write]')
  }
  const kind = TEAMS_OF[teams as keyof typeof TEAMS_OF]
  const done = await copyTemplateToTeams(slug, kind, values.write)
  if (!done) throw new Error(`No template at /templates/${slug}`)
  const verb = values.write ? 'got' : 'would get'
  const end = done.teams.length > 0 ? ':' : '.'
  console.log(`${done.teams.length} ${teams} ${verb} a project of “${done.template}”${end}`)
  for (const name of done.teams) console.log(`  ${name}`)
  if (!values.write && done.teams.length > 0) console.log('Nothing written: add --write.')
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
