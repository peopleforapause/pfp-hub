import { notFound, redirect } from 'next/navigation'
import { applicationTexts, ApplyView } from '@/components/apply-view'
import { NotSaved } from '@/components/form'
import { getRole, getTeam } from '@/data/teams'
import { keptFor } from '@/lib/kept'
import { groupPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// The apply page of a team that is joined by application, a national team (P 17.4): its
// questions, or one text. Opened from the page of one of its open roles (`?role=`; rule 73), it
// says so and the application takes the role along. Whoever cannot apply (they are in it, wait on it or lead it; a local
// group, which anybody joins) is sent to its page, or, with an application that came back
// unsaved (lib/kept.ts), finds what they wrote to copy.
export default async function TeamApplyPage({
  params,
  searchParams,
}: PageProps<'/teams/[slug]/apply'>) {
  const person = await requireInHub()
  const team = await getTeam(person, (await params).slug)
  if (!team) notFound()
  const { kept: keptId, role: roleId } = await searchParams
  const kept = keptFor(person, keptId)
  if (team.way !== 'apply') {
    if (kept) return <NotSaved person={person} kept={kept} fields={applicationTexts(team)} />
    redirect(groupPath(team))
  }
  const role = typeof roleId === 'string' ? await getRole(person, team.slug, roleId) : null
  return (
    <ApplyView
      person={person}
      group={{ ...team, commitment: '' }}
      role={role?.open ? role : null}
      kept={kept}
    />
  )
}
