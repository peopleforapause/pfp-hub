import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  CheckBox,
  Choice,
  FormActions,
  FormCard,
  Marks,
  NOT_BLANK,
  NotSaved,
  TextArea,
  TextField,
} from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { button, MarkdownLink, PageHead, quietAction } from '@/components/ui'
import { getManaged } from '@/data/manage'
import { listMembers } from '@/data/memberships'
import { keptFor } from '@/lib/kept'
import { isTeam } from '@/lib/kinds'
import { managePath, rolePath } from '@/lib/links'
import { NEW_ROLE_TEXT } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { deleteRole, saveRole } from '../actions'

// A team's role's form in Manage (rule 53; since 2026-11-29; the vault's item "create a role
// feature within Teams in the hub", Spec 11), built as a project's task's is, for whoever manages
// the team (a local community's members do not): its name; its text, where all else of it
// stands, which a new role's starts with four headings to write below (`NEW_ROLE_TEXT`); how
// the team's members get it, by a click, as a new one starts, or by application (rule 73; since
// 2026-12-14, as Simon asked: the vault's item "let team members claim or apply for open roles on
// the hub"); whether it shows as an open role even while somebody holds it, among the team's open roles (a
// box, not ticked for a new one; since 2026-12-09, the vault's item "let several people share a
// role of a hub team", as Matilda asked; its words Simon's: the vault's item "move a team's open
// roles below its projects and make the role form's box say what it does"); and "Held by", a box for each of the
// team's members, its lead first, then by name, a trial team member marked. With `?id=` the role of that id, to change or to remove; without, a new one.
// With `?from=page` it was opened by Edit on the role's page, and its crumb, Save and Cancel
// lead back there; otherwise to Manage's roles. A form that was not saved comes back as it was
// sent (`?kept=`, lib/kept.ts), saying why; where it can no longer be shown (the role is gone,
// its user manages the team no more), what was typed stands to copy (`NotSaved`).
const TEXTS = { name: 'Name', description: 'Description' }

export default async function RoleFormPage({
  params,
  searchParams,
}: PageProps<'/manage/[slug]/role'>) {
  const person = await requireInHub()
  const group = await getManaged(person, { slug: (await params).slug })
  const { id, kept: keptId, from } = await searchParams
  const kept = keptFor(person, keptId)
  const role = group?.roles.find((one) => one.id === id) ?? null
  if (!group || !group.manages || !isTeam(group.kind) || (id !== undefined && !role)) {
    if (kept) return <NotSaved person={person} kept={kept} fields={TEXTS} />
    notFound()
  }
  // By name, as they come; the lead first.
  const isLead = (member: { id: string }) => Number(member.id === group.leadId)
  const members = ((await listMembers(person, group.id)) ?? []).sort(
    (a, b) => isLead(b) - isLead(a),
  )
  const held = kept ? kept.values('holder') : (role?.holders ?? [])
  const fromPage = role !== null && from === 'page'
  const back = fromPage ? rolePath(group, role.id) : `${managePath(group)}#roles`

  return (
    <HubFrame person={person}>
      <Crumb href={back}>{fromPage ? role.name : 'Manage'}</Crumb>
      <PageHead title={fromPage ? 'Edit role' : role ? role.name : 'New role'} />
      <FormCard action={saveRole} kept={kept} testId="role-form">
        <input type="hidden" name="group" value={group.id} />
        {role && <input type="hidden" name="role" value={role.id} />}
        {fromPage && <input type="hidden" name="from" value="page" />}
        {role && (
          <Marks
            kept={kept}
            of={{
              name: role.name,
              description: role.description,
              holders: role.holders.join(','),
              several: role.several,
              byApplication: role.byApplication,
            }}
          />
        )}
        <TextField
          name="name"
          label={TEXTS.name}
          defaultValue={role?.name ?? ''}
          kept={kept}
          required
          pattern={NOT_BLANK}
        />
        <TextArea
          name="description"
          label={TEXTS.description}
          rows={12}
          defaultValue={role?.description ?? NEW_ROLE_TEXT}
          kept={kept}
          markdown
          testId="role-description"
        />
        <Choice
          name="get"
          legend="How people get it"
          options={{ claim: 'Team members can claim it', application: 'By application' }}
          defaultValue={role?.byApplication ? 'application' : 'claim'}
          kept={kept}
          testId="role-get"
        />
        <CheckBox
          name="several"
          label="Show as an open role even if someone already holds it"
          defaultChecked={role?.several ?? false}
          kept={kept}
          testId="role-several"
        />
        {members.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-[17px] font-bold">Held by</legend>
            <div className="flex flex-col gap-2" data-testid="role-holders">
              {members.map((member) => (
                <label key={member.id} className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    name="holder"
                    value={member.id}
                    defaultChecked={held.includes(member.id)}
                    className="size-5 flex-none accent-ink"
                  />
                  <span>
                    {member.name}
                    {member.id === group.leadId && <span className="text-muted"> · lead</span>}
                    {member.trial && <span className="text-muted"> · trial team member</span>}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <FormActions>
          <button className={button.ink} data-testid="save-role">
            Save
          </button>
          <Link href={back} className={`${quietAction} px-1.5`}>
            Cancel
          </Link>
          <MarkdownLink />
        </FormActions>
      </FormCard>
      {role && (
        <details className="mt-5" data-testid="remove">
          <summary className={`${quietAction} text-red`}>Remove this role</summary>
          <form action={deleteRole} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <input type="hidden" name="role" value={role.id} />
            <button className={button.danger} data-testid="remove-confirm">
              Remove
            </button>
            <p className="text-[15px] text-muted" data-testid="remove-what">
              “{role.name}”. It can’t be undone.
            </p>
          </form>
        </details>
      )}
    </HubFrame>
  )
}
