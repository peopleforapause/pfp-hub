import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { FormActions, FormCard, NOT_BLANK, NotSaved, TextArea, TextField } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { button, PageHead, quietAction } from '@/components/ui'
import { getTeam } from '@/data/teams'
import { keptFor } from '@/lib/kept'
import { groupPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'
import { createSubTeamOf } from '../../actions'

// "Create sub-team" (data/rules.ts, rule 76; since 2026-12-18, the vault's item "let hub teams
// have sub-teams, one level deep"), from the page of a national team or a local group, for its
// lead and admins: its name and a description if they like. "Create sub-team" makes it, led by
// whoever made it until they make one of its members lead in its Manage, where the rest of what a
// team has is set, and opens its page. A form that was not saved comes back as it was sent
// (`?kept=`, lib/kept.ts); where whoever sent it may add none there any more, what they typed
// stands to copy.
const TEXTS = { name: 'Name', description: 'Description' }

export default async function NewSubTeamPage({
  params,
  searchParams,
}: PageProps<'/teams/[slug]/new-sub-team'>) {
  const person = await requireInHub()
  const team = await getTeam(person, (await params).slug)
  const kept = keptFor(person, (await searchParams).kept)
  if (!team || !team.addsSubTeams) {
    if (kept) return <NotSaved person={person} kept={kept} fields={TEXTS} />
    if (!team) notFound()
    redirect(groupPath(team))
  }

  return (
    <HubFrame person={person} tab="teams">
      <Crumb href={groupPath(team)}>{team.name}</Crumb>
      <PageHead title="Create sub-team" />
      <FormCard action={createSubTeamOf} kept={kept} testId="sub-team-form">
        <input type="hidden" name="parent" value={team.slug} />
        <TextField
          name="name"
          label={TEXTS.name}
          defaultValue=""
          kept={kept}
          required
          pattern={NOT_BLANK}
        />
        <TextArea
          name="description"
          label={TEXTS.description}
          defaultValue=""
          kept={kept}
          optional
          rows={4}
          markdown
          testId="description"
        />
        <FormActions>
          <button className={button.primary} data-testid="create">
            Create sub-team
          </button>
          <Link href={groupPath(team)} className={`${quietAction} px-1.5`} data-testid="cancel">
            Cancel
          </Link>
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}
