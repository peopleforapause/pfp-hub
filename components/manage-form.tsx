import type { ReactNode } from 'react'
import type { ManagedGroup } from '@/data/manage'
import { hasLead, isProject, type Joining } from '@/lib/kinds'
import {
  fieldsOf,
  forMembers,
  PLACE_MAX,
  SLUG_MAX,
  type ContentField,
  type ProjectSettings,
} from '@/lib/manage'
import { soleQuestion } from '@/lib/applications'
import { notTemplateLabel, openLabel } from '@/lib/format'
import type { Kept } from '@/lib/kept'
import { groupPath } from '@/lib/links'
import { CheckBox, Choice, NOT_BLANK, TextArea, TextField } from './form'
import { KIND } from './group-cards'
import { Block, MarkdownLink } from './ui'

// What the form of Manage and the form that adds a group are both built from (app/manage/):
// the content of a group, what only admins set, the bar with the form's button, and the line
// that says why a value of Admin was not taken. A form that was not saved comes back as it was
// sent (`kept`, lib/kept.ts), and `Refused` (components/form.tsx) says why.

const NOTICES: Record<string, string> = {
  invalid: 'Check the address.',
  // A project has its place among the recommended ones too.
  'invalid-project': 'Check the address and the place.',
  'address-taken': 'Another page has that address.',
}
/**
 * Why a value of Admin was not taken, from its address's `?error=`; null for no error it knows.
 * Template of a project that somebody has a part in says who, counted as they are now (`inIt`).
 */
export function noticeOf(
  error: unknown,
  group: Joining & { inIt?: ManagedGroup['inIt'] },
): string | null {
  // After "Create": the group is there, and its lead is not who was named; a local group
  // without one is a local circle (since 2026-11-30).
  if (error === 'new-lead') {
    if (group.kind === 'local_community') {
      return 'Nobody has signed up with the lead’s email you gave: it is a local circle until you make one of its members lead.'
    }
    return hasLead(group)
      ? `Nobody has signed up with the lead’s email you gave: you lead the ${KIND[group.kind].toLowerCase()} until you make one of its members lead.`
      : null
  }
  if (error === 'has-people') return group.inIt ? notTemplateLabel(group.inIt) : null
  if (error === 'invalid' && isProject(group.kind)) return NOTICES['invalid-project']
  return typeof error === 'string' && Object.hasOwn(NOTICES, error) ? NOTICES[error] : null
}

export function Notice({ children }: { children: ReactNode }) {
  return children ? (
    <p role="status" className="mb-5 border-l-4 border-red pl-3 font-bold" data-testid="notice">
      {children}
    </p>
  ) : null
}

// A project's `commitment` is the time it takes, a local team's `place` its town.
export const LABELS: Record<ContentField, string> = {
  name: 'Name',
  commitment: 'Time it takes',
  place: 'Town',
  zip: 'ZIP code',
  description: 'Description',
  expectations: 'Expectations',
  questions: 'Application questions',
  instructions: 'Instructions',
  resources: 'Resources',
}
const ROWS: Partial<Record<ContentField, number>> = { description: 8 }

const CARD = 'flex flex-col gap-5 panel p-[18px] sm:p-6'

/** Below the label of a new local group's lead (CLAUDE.md, rule 5: asked for). */
const WITHOUT_LEAD = 'With a lead it is a local group, without one a local circle.'

/** A group as its form shows it: its kind, how it is joined, and what its fields hold. */
export type Shown = Pick<ManagedGroup, keyof Joining | ContentField>

/** A group that is not there yet: its form, empty. */
export function blank(joining: Joining): Shown {
  const lines = { name: '', commitment: '', place: '', zip: null, questions: '' }
  const texts = { description: '', expectations: '', instructions: '', resources: '' }
  return { ...joining, ...lines, ...texts }
}

/**
 * A group's content (`fieldsOf`, or of them `fields`: what a community's member edits), first
 * what everyone reads, its page's photo above it all (`photo`, rule 74: Manage's, not the form
 * that adds a group), with a project's "Share with" last (`share`; since 2026-11-29), and
 * below it how one listed for everyone is joined (`JoiningChoice`; since 2026-11-30), then
 * what is kept for members; as it was typed, of a form that came back unsaved (`kept`). What
 * stands between the two (`between`) is what the group's page has between them: its events
 * (since 2026-12-11, Simon: Manage in the order of the page).
 */
export function ContentBlocks({
  group,
  fields = fieldsOf(group),
  kept,
  photo,
  share,
  between,
}: {
  group: Shown
  fields?: readonly ContentField[]
  kept?: Kept | null
  photo?: ReactNode
  share?: ReactNode
  between?: ReactNode
}) {
  const isForMembers = (field: ContentField) => forMembers(group.kind).includes(field)
  return (
    <>
      <Block title="Content" testId="content">
        <Fields
          group={group}
          fields={fields.filter((field) => !isForMembers(field))}
          kept={kept}
          first={photo}
        >
          {share}
        </Fields>
      </Block>
      {between}
      {fields.some(isForMembers) && (
        <Block title="For members" testId="for-members">
          <Fields group={group} fields={fields.filter(isForMembers)} kept={kept} />
        </Block>
      )}
    </>
  )
}

/**
 * A project's resources, which its Manage has below its steps or tasks, as its page has them
 * (the vault's project ",get protest project template live on the hub", Spec 21; since
 * 2026-11-28): `ContentBlocks` is given its other fields.
 */
export function ResourcesBlock({ group, kept }: { group: Shown; kept?: Kept | null }) {
  return (
    <Block title="Resources" testId="manage-resources">
      <Fields group={group} fields={['resources']} kept={kept} />
    </Block>
  )
}

/**
 * A line each, the texts as markdown, in a card; what precedes them in it (`first`) and what
 * follows them (`children`).
 */
function Fields({
  group,
  fields,
  kept,
  first,
  children,
}: {
  group: Shown
  fields: ContentField[]
  kept?: Kept | null
  first?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className={CARD}>
      {first}
      {fields.map((field) => (
        <Field key={field} group={group} field={field} kept={kept} />
      ))}
      {children}
    </div>
  )
}

/**
 * How a project listed for everyone is joined (data/rules.ts, rule 63; since 2026-11-30,
 * Simon's word): "Joining" in its Manage, right below "Share with", with "Anyone can join" or
 * "By application" picked (`byApplication`), and its questions below while "By application"
 * is picked. `waiting` counts the applications that wait, which picking "Anyone can join"
 * accepts, as it says. Where "Share with" is a list (an admin's), it shows only while that
 * says "Everyone" (`toggled`: "Share with" and this stand together in the `group/share`
 * around them); else it stands, as whoever else manages the project sees it only listed.
 */
export function JoiningChoice({
  group,
  byApplication,
  waiting,
  toggled,
  kept,
}: {
  group: Shown
  byApplication: boolean
  waiting: number
  toggled: boolean
  kept?: Kept | null
}) {
  const shows = toggled ? 'hidden group-has-[[value=listed]:checked]/share:flex' : 'flex'
  return (
    <div className={`group flex-col gap-5 ${shows}`} data-testid="joining">
      <Choice
        name="join"
        legend="Joining"
        options={{ open: openLabel(waiting), application: 'By application' }}
        defaultValue={byApplication ? 'application' : 'open'}
        kept={kept}
        testId="join"
      />
      <div className="hidden group-has-[[value=application]:checked]:block">
        <Field group={group} field="questions" kept={kept} />
      </div>
    </div>
  )
}

function Field({ group, field, kept }: { group: Shown; field: ContentField; kept?: Kept | null }) {
  const shared = { name: field, label: LABELS[field], defaultValue: group[field] ?? '', kept }
  switch (field) {
    case 'name':
      return <TextField {...shared} required pattern={NOT_BLANK} />
    case 'zip':
      return <TextField {...shared} required inputMode="numeric" pattern="\d{5}" maxLength={5} />
    case 'commitment':
    case 'place':
      return <TextField {...shared} />
    case 'questions':
      return (
        <TextArea
          {...shared}
          rows={4}
          note={`One to a line. A question with “(optional)” in it may be left unanswered. With none, the apply page asks “${soleQuestion(group.kind)}”`}
        />
      )
    default:
      return <TextArea {...shared} rows={ROWS[field]} markdown />
  }
}

/**
 * What only admins set, in a card: of a group that is added (no `slug` yet) the lead of what has
 * one (lib/kinds.ts), by their email address (required; a local group's optional, which is an
 * local circle without one: since 2026-11-30, `addGroup` in data/manage.ts); of one that
 * is there, whose lead an admin makes beside a member in Manage (since 2026-11-29), the page's
 * address (a new one's comes from its name; a vacancy's stays), below /templates/ for a
 * template; of a project (`project`: lib/manage.ts, `projectSettingsOf`) its place among the
 * recommended ones (where
 * it may be listed, which "Share with" in its content says: since 2026-11-29, in place of the
 * box "Listed for everyone" here), and whether it is a template (Spec 14.1), with the line on
 * its card in Resources that says what it is a template for (the vault's project ",get protest
 * project template live on the hub", Spec 14.1); and, where `hidden` is given (a new team's
 * form), whether it is hidden (`HideBox`), which Manage has at its top instead. Of a form that
 * came back (`kept`), as it was typed.
 */
export function AdminFields({
  group,
  leadEmail,
  slug,
  project,
  hidden,
  kept,
}: {
  group: Joining
  leadEmail?: string
  slug?: string
  project?: Partial<ProjectSettings>
  hidden?: boolean
  kept?: Kept | null
}) {
  const { kind } = group
  const leadOptional = kind === 'local_group'
  return (
    <div className={CARD}>
      {hasLead(group) && slug === undefined && (
        <TextField
          name="leadEmail"
          label="Lead’s email"
          type="email"
          defaultValue={leadEmail ?? ''}
          kept={kept}
          required={!leadOptional}
          optional={leadOptional}
          note={leadOptional && WITHOUT_LEAD}
          maxLength={254}
        />
      )}
      {/* A vacancy has no page of its own, and "Apply to lead a local group" finds its one by
          its address (lib/links.ts): it stays as it is. */}
      {slug !== undefined && kind === 'vacancy' && <input type="hidden" name="slug" value={slug} />}
      {slug !== undefined && kind !== 'vacancy' && (
        <TextField
          name="slug"
          label="Address"
          before={groupPath({ kind, slug: '', template: project?.template })}
          defaultValue={slug}
          kept={kept}
          required
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          maxLength={SLUG_MAX}
        />
      )}
      {project?.recommended !== undefined && (
        <TextField
          name="recommended"
          label="Place among the recommended projects"
          type="number"
          inputMode="numeric"
          optional
          min={1}
          max={PLACE_MAX}
          defaultValue={project.recommended?.toString() ?? ''}
          kept={kept}
        />
      )}
      {project?.template !== undefined && (
        <>
          <CheckBox
            name="template"
            label="Template"
            defaultChecked={project.template}
            kept={kept}
            testId="template"
          />
          <TextField
            name="templateLine"
            label="What it is a template for"
            optional
            defaultValue={project.templateLine ?? ''}
            kept={kept}
          />
        </>
      )}
      {hidden !== undefined && <HideBox group={group} hidden={hidden} kept={kept} />}
    </div>
  )
}

/**
 * "Hide from volunteers", for admins alone (rules 11 and 14): whether the group is hidden, which
 * a project nobody joins never is (rule 11). Manage has it at the top of its form, right below the
 * head, where an admin finds it without scrolling (since 2026-12-07; at the foot of its Admin
 * card it was missed); a new team's form has it in its Admin card (`AdminFields`). Of a form that
 * came back (`kept`), as it was typed.
 */
export function HideBox({
  group,
  hidden,
  kept,
  className,
}: {
  group: Joining
  hidden: boolean
  kept?: Kept | null
  className?: string
}) {
  if (group.enrolls !== null) return null
  return (
    <CheckBox
      name="hidden"
      label="Hide from volunteers"
      defaultChecked={hidden}
      kept={kept}
      testId="hide"
      className={className}
    />
  )
}

/**
 * The foot of the form, which stays in sight: its button, what the button did, the link. Its
 * right end keeps clear of the feedback button wherever that stands over the column.
 */
export function SaveBar({ children }: { children: ReactNode }) {
  return (
    <div
      className="sticky bottom-0 mt-9 flex flex-wrap items-center gap-3 border-t border-line bg-paper py-3 pr-14 sm:pr-40 min-[1120px]:pr-0"
      data-testid="save-bar"
    >
      {children}
      <span className="ml-auto">
        <MarkdownLink />
      </span>
    </div>
  )
}
