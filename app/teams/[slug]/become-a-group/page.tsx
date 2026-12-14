import { notFound, redirect } from 'next/navigation'
import { SendApplication } from '@/components/apply-view'
import { Choice, FormCard, NotSaved, TextArea } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { PageHead } from '@/components/ui'
import { getTeam } from '@/data/teams'
import { keptFor } from '@/lib/kept'
import { groupPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'
import { askLocalGroup } from '../../actions'

// A local circle's application to become a local group (P 17.1, 19; Spec 15; rule 43),
// which any of its members sends: who would lead it, since a local circle has no lead
// and a local group has, and what the community has done so far. It goes to the core team.
// Whoever is no member of it, and everyone while an application waits, is sent to its page.
// A form that was not saved comes back as it was sent (`?kept=`, lib/kept.ts), and to whoever
// may no longer send it, to copy.
const DONE = 'What has your circle done so far?'

export default async function BecomeGroupPage({
  params,
  searchParams,
}: PageProps<'/teams/[slug]/become-a-group'>) {
  const person = await requireInHub()
  const team = await getTeam(person, (await params).slug)
  const kept = keptFor(person, (await searchParams).kept)
  if (!team || team.becoming !== 'open') {
    if (kept) return <NotSaved person={person} kept={kept} fields={{ done: DONE }} />
    if (!team) notFound()
    redirect(groupPath(team))
  }

  return (
    <HubFrame person={person} tab="teams">
      <Crumb href={groupPath(team)}>{team.name}</Crumb>
      <PageHead title="Become a local group" />
      <p className="mb-7" data-testid="about">
        A local group is recognized by People for a Pause: it has a lead, it is on our website, and
        it gets more of our help.
      </p>
      <FormCard action={askLocalGroup} kept={kept} testId="apply-form">
        <input type="hidden" name="slug" value={team.slug} />
        <Choice
          name="lead"
          legend="Who would lead the group?"
          options={Object.fromEntries(team.members.map(({ id, name }) => [id, name]))}
          defaultValue={null}
          kept={kept}
          testId="lead"
        />
        <TextArea
          name="done"
          label={DONE}
          defaultValue=""
          kept={kept}
          rows={4}
          required
          testId="answer"
        />
        <SendApplication />
      </FormCard>
    </HubFrame>
  )
}
