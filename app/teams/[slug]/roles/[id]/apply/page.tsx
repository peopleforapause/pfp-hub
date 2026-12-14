import { notFound, redirect } from 'next/navigation'
import { sendRoleApplication } from '@/app/teams/actions'
import { SendApplication } from '@/components/apply-view'
import { FormCard, NotSaved, TextArea } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { PageHead } from '@/components/ui'
import { getRole } from '@/data/teams'
import { askedForRole } from '@/lib/applications'
import { keptFor } from '@/lib/kept'
import { rolePath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// Where a member of a team applies for a role of it that is by application (rule 73; since
// 2026-12-14; the vault's item "let team members claim or apply for open roles on the hub"), from
// its page, which is its crumb: one question, which may stay empty. Whoever cannot apply for it (they hold it, wait on
// it, claim it or are not in the team; somebody else has it by now) is sent to its page, or, with
// an application that came back unsaved (lib/kept.ts), finds what they wrote to copy.
export default async function ApplyForRolePage({
  params,
  searchParams,
}: PageProps<'/teams/[slug]/roles/[id]/apply'>) {
  const person = await requireInHub()
  const { slug, id } = await params
  const role = await getRole(person, slug, id)
  const kept = keptFor(person, (await searchParams).kept)
  const asked = askedForRole(role?.team.lead ?? null)
  if (role?.way !== 'apply') {
    if (kept) return <NotSaved person={person} kept={kept} fields={{ text: asked }} />
    if (!role) notFound()
    redirect(rolePath(role.team, role.id))
  }

  return (
    <HubFrame person={person} tab="teams">
      <Crumb href={rolePath(role.team, role.id)}>{role.name}</Crumb>
      <PageHead title="Apply for this role" />
      <FormCard action={sendRoleApplication} kept={kept} testId="role-application">
        <input type="hidden" name="slug" value={role.team.slug} />
        <input type="hidden" name="role" value={role.id} />
        <TextArea
          name="text"
          label={asked}
          optional
          defaultValue=""
          kept={kept}
          rows={4}
          testId="application-text"
        />
        <SendApplication />
      </FormCard>
    </HubFrame>
  )
}
