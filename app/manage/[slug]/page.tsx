import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { Marks, NotSaved, Refused } from '@/components/form'
import { SHARED, ShareWith } from '@/components/project-form'
import { SizeCheck } from '@/components/size-check'
import { Sortable } from '@/components/sortable'
import { MoreAnswers } from '@/components/profile'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import {
  AdminFields,
  ContentBlocks,
  HideBox,
  JoiningChoice,
  LABELS,
  Notice,
  noticeOf,
  ResourcesBlock,
  SaveBar,
} from '@/components/manage-form'
import { Crumb } from '@/components/crumb'
import { PhotoField } from '@/components/photo-field'
import { StarterLines } from '@/components/starter-lines'
import {
  Block,
  button,
  EmailedEvent,
  Empty,
  HiddenBadge,
  PageHead,
  quietAction,
  textLink,
} from '@/components/ui'
import type { GroupEvent } from '@/data/events'
import { getManaged, type ManagedGroup } from '@/data/manage'
import { addsTo, listApplications, listMembers } from '@/data/memberships'
import type { Person } from '@/data/people'
import { starterOf } from '@/data/projects'
import { listRoleApplications } from '@/data/roles'
import {
  dayOf,
  eventWhenLabel,
  firstNameOf,
  openRoleLabel,
  removalLabel,
  taskFactsLabel,
} from '@/lib/format'
import { keptFor, type Kept } from '@/lib/kept'
import { hasLead, isProject, isTeam } from '@/lib/kinds'
import { groupPath, managePath, profilePath, rolePath } from '@/lib/links'
import { editedFieldsOf, projectSettingsOf } from '@/lib/manage'
import { HOURS } from '@/lib/profile'
import { SHARE } from '@/lib/projects'
import { requireInHub } from '@/lib/session'
import { localGroupName, teamName } from '@/lib/teams'
import { stateName } from '@/lib/zip'
import {
  acceptApplication,
  decideRoleApplication,
  deleteGroup,
  endManaged,
  makeLead,
  makeManager,
  makeMember,
  moveTaskBy,
  openAddMember,
  openEvent,
  openRole,
  openTask,
  rejectApplication,
  removeMemberOf,
  removePhoto,
  reopenManaged,
  saveManage,
  takeBackManager,
  undoApplication,
} from './actions'

// Manage (the project ",create hub v2", Spec 14.1): the one page of whoever manages a project,
// a team or a vacancy (its lead; a project's creator, its team's lead and its managers;
// admins), and of a local community's members, who edit its description, resources and events
// there and nothing else (rules 39, 71). Top to bottom: for admins "Hide from volunteers"
// (`HideBox`; since 2026-12-07, before at the foot of Admin, where it was missed); the
// applications; then what the group's page shows, in the page's order (since 2026-12-11,
// Simon: "generally the sorting should be sensible and intuitively matching there"; before,
// the members and roles came first, and the events after what is kept for members): what
// everyone reads; right below it, of a project, a block of its own, "Sharing": who it is
// shared with and below that, while that is everyone, how it is joined (rule 63; since
// 2026-11-30); its events as a list, of a project that runs and is no template, and of a team
// (rule 71; since 2026-12-10); what is kept for
// members; a project's tasks as a list, each with who does it, whether it is done or else its
// due date, and its way up and down (since 2026-11-28); a project's resources, below its tasks
// as on its page (since 2026-11-28; the vault's project ",get protest project template live on
// the hub", Spec 21); a team's roles as a list, each with who holds it (rule 53; since
// 2026-11-29); the members, each but the lead with Remove, beside a team's trial team member
// "Make team member", and beside a project's member "Make manager", or "Remove as manager"
// beside a manager (rule 29; since 2026-11-28), and below them "Add a member", of a team for
// admins and of a project for whoever manages it (rule 51; since 2026-11-29, of a project since
// 2026-12-04), and beside each but the lead, for admins, "Make lead" (rules 11, 48; since
// 2026-11-29), of a local circle with the line above them that it makes it a local group
// (since 2026-12-14); "End project", or the way back for one that has ended; and for admins alone the
// page's address, of a project whether it is listed, its place among the recommended ones and
// Template, and the way out of the hub. A project
// nobody joins has no members to list, and stays in the hub. A template, which nobody is in (rule 30), has no
// applications, members or events, keeps nothing for members and asks nothing of applicants
// (since 2026-11-29). Anybody else finds nothing here.
//
// The whole page is one form with one Save at its foot. Every other button in it (a task's
// arrows, its line, a role's line, an event's line, "Add a task", "Add a role", "Add an event", "Make team member", "Make
// manager", "Make lead", "End project"), and a task that a mouse drags to another place, saves
// too before doing its part (./actions.ts), so that no button takes typed text away. A task's,
// a role's and an event's own fields are in a form of their own, behind its line. Save leads back to the page it manages,
// which shows what was saved.
//
// First come the applications that wait, with Accept and Reject, and the decided ones with
// Undo: buttons of this form like the arrows. Each shows what its applicant wrote: their
// answers under the questions as they were asked, or the one text; a decided one behind
// "Application". What anybody joins takes none, but keeps showing those it had, without Undo
// (since 2026-11-30, when the quests that took applications stopped); a project nobody joins has
// none. Below those that wait to get into a team stand those for its roles (rule 73; since
// 2026-12-14), of a team that anybody joins too, each with the role, Accept and Reject: what is
// decided of one is gone from here.
//
// Why a form came back stands where its fields are: at the top for a form that was not saved,
// which shows again as it was typed (`?kept=`, lib/kept.ts); in Admin for what admins set,
// where the page then opens, the content being saved and what Admin had as it was typed: an
// address that is taken, and Template of a project that somebody has a part in, counted as
// they are now (`inIt`; since 2026-11-29). Whoever may no longer manage it finds what they
// typed to copy (`NotSaved`). Nothing here is of Discord (since 2026-12-01): nothing new goes
// on it, and what has a channel from before keeps it.

export default async function ManagePage({ params, searchParams }: PageProps<'/manage/[slug]'>) {
  const person = await requireInHub()
  const group = await getManaged(person, { slug: (await params).slug })
  const { error, kept: keptId, told } = await searchParams
  const kept = keptFor(person, keptId)
  if (!group) {
    if (kept) return <NotSaved person={person} kept={kept} fields={LABELS} />
    notFound()
  }
  // Why a value of Admin was not taken.
  const notices = [error]
    .flat()
    .map((one) => noticeOf(one, group))
    .filter((notice) => notice !== null)
  // A form that was not saved comes back whole; after a value of Admin was not taken, the
  // content stands as it was saved, and Admin as it was typed.
  const keptContent = kept && kept.said.length > 0 ? kept : null
  // A vacancy has applicants and no members; whom a project nobody joins enrolls is in it (rule 7);
  // nobody is in a template, nor applies to it (rule 30; since
  // 2026-11-29). A community's member, who edits its texts alone, has none of the rest (rule 39).
  const members =
    !group.manages || group.kind === 'vacancy' || group.enrolls !== null || group.template
      ? null
      : await listMembers(person, group.id)
  // The lead's own membership is no application.
  const applications =
    group.template || group.enrolls !== null
      ? null
      : (await listApplications(person, group.id))?.filter(({ user }) => user.id !== group.leadId)
  const applied = applications?.filter((one) => one.status === 'pending' || wrote(one)) ?? []
  const forRoles = isTeam(group.kind) ? ((await listRoleApplications(person, group.id)) ?? []) : []
  const fields = editedFieldsOf(group)
  // A project's resources stand below its tasks, as on its page (Spec 21 there).
  const resourcesBelow = isProject(group.kind) && fields.includes('resources')
  // What admins set of a project: Template with its line, and of one that is no team's and no
  // template its listing ("Share with", in "Sharing") and its place too.
  const has = person.isAdmin ? projectSettingsOf(group) : null
  const project = has
    ? {
        template: group.template,
        templateLine: group.templateLine,
        ...(has === 'all' && { listed: group.listed, recommended: group.recommended }),
      }
    : undefined
  // Who a project is shared with: not a template's, which everyone finds on Resources, nor a
  // project's that nobody joins (since 2026-11-29).
  const shared = isProject(group.kind) && group.enrolls === null && !group.template
  // How it is joined, below that, of a project that is no team's (rule 63; since 2026-11-30):
  // for an admin, who lists it and unlists it there, while "Share with" says "Everyone", picked
  // as its creator asked where it is not listed yet (with one click where nobody asked); for
  // whoever else manages it, once it is listed. Its questions stand below "By application", and "Anyone can join"
  // says how many applications wait, which it accepts.
  const joins = shared && !group.team && (person.isAdmin || group.listed)
  const waiting = group.byApplication
    ? (applications?.filter(({ status }) => status === 'pending').length ?? 0)
    : 0
  // What stands elsewhere than among the content's fields: a project's questions, below
  // "Joining", and its resources, below its tasks.
  const elsewhere: string[] = isProject(group.kind) ? ['questions'] : []
  if (resourcesBelow) elsewhere.push('resources')
  const settings: Record<string, string | number | boolean | null> = person.isAdmin
    ? { slug: group.slug, hidden: group.hidden, ...project }
    : {}
  // A project's tasks change while it runs (rule 45), but the template's of one that follows
  // a template, which change there (rule 67).
  const tasks = isProject(group.kind) && !group.ended && !group.follows ? group.tasks : null
  // A team's roles are whoever manages it's to change: not a local circle's members'
  // (rule 53).
  const roles = group.manages && isTeam(group.kind) ? group.roles : null
  // A project of its own is ended, and reopened (rule 35): not one nobody joins, nor a template.
  const ends = isProject(group.kind) && group.enrolls === null && !group.template
  // A project's member is made a manager (rule 29), but not who manages it already as its lead,
  // its creator, its team's lead or, of a sub-team's project, the parent's lead (76); nobody of
  // one that follows a template, which admins alone manage.
  const heads =
    isProject(group.kind) && !group.follows
      ? [group.leadId, group.creatorId, group.team?.leadId, group.team?.parent?.leadId].filter(
          (id) => typeof id === 'string',
        )
      : null
  // Admins add people to a team or a project that is not hidden and takes people, and whoever
  // manages a project to it (rule 51; to a project since 2026-12-04).
  const adds = members !== null && (await addsTo(person, group.id))
  // Admins make a member the lead of what has one, and of a local circle, which that
  // makes a local group (rules 11, 48; since 2026-11-29); of a project that kept its lead when
  // it came to be joined with one click too (the quests of 2026-11-30); and whoever leads a
  // team that of its sub-teams (rule 76).
  const circle = group.kind === 'local_community'
  const namesLead = person.isAdmin || group.parent?.leadId === person.id
  const leads = namesLead && (hasLead(group) || circle || group.leadId !== null)

  return (
    <HubFrame person={person}>
      <Crumb href={groupPath(group)}>{group.name}</Crumb>
      <PageHead title="Manage" badge={<HiddenBadge hidden={group.hidden} />} />
      <StarterLines starter={starterOf(group)} />
      <form action={saveManage} data-testid="manage-form">
        <input type="hidden" name="group" value={group.id} />
        {/* The first button of a form is what Enter in a field presses: Save, not a task's line. */}
        <button className="sr-only" tabIndex={-1} aria-hidden="true" />
        <Marks
          kept={keptContent}
          of={{
            ...Object.fromEntries(fields.map((field) => [field, group[field]])),
            ...(joins && { byApplication: group.byApplication }),
            // Rule 76: the team it is in, which Save moves it from only where this form changed it.
            ...(group.family && { team: `${SHARE.team}${group.team?.slug}` }),
          }}
        />
        <Marks kept={kept} of={settings} />
        <Refused kept={keptContent} className="mb-5" />
        <SizeCheck className="mb-5" />
        {person.isAdmin && (
          <HideBox group={group} hidden={group.hidden} kept={kept} className="mb-5" />
        )}

        {applications &&
          (group.byApplication ? (
            <Applications
              applications={applications}
              forRoles={forRoles}
              team={group}
              open={false}
            />
          ) : (
            applied.length + forRoles.length > 0 && (
              <Applications applications={applied} forRoles={forRoles} team={group} open />
            )
          ))}

        {/* Rule 67: of a project that follows a template, whose content its Manage does not
            offer, where that content is changed (Simon's ask, 2026-12-15; `CLAUDE.md`, rule 5). */}
        {group.follows ? (
          <>
            <Block title="Content" testId="content">
              <p data-testid="follows">
                This project follows the template{' '}
                <Link href={managePath(group.follows)} className={textLink}>
                  {group.follows.name}
                </Link>
                . Its texts and tasks change there.
              </p>
            </Block>
            {group.events && <Events events={group.events} told={told} />}
          </>
        ) : (
          <ContentBlocks
            group={group}
            fields={fields.filter((field) => !elsewhere.includes(field))}
            kept={keptContent}
            photo={
              group.takesPhoto && (
                <PhotoField
                  current={group.photo}
                  remove={
                    <button
                      formAction={removePhoto}
                      className={`${button.tool} gap-2`}
                      data-testid="remove-photo"
                    >
                      <Icon name="trash" />
                      Remove photo
                    </button>
                  }
                />
              )
            }
            between={group.events && <Events events={group.events} told={told} />}
            share={
              shared && (
                <div className="group/share flex flex-col gap-5">
                  <Sharing group={group} person={person} kept={kept} />
                  {joins && (
                    <JoiningChoice
                      group={group}
                      byApplication={
                        group.listed ? group.byApplication : group.listingByApplication
                      }
                      waiting={waiting}
                      toggled={person.isAdmin}
                      kept={keptContent}
                    />
                  )}
                </div>
              )
            }
          />
        )}

        {tasks && <Tasks tasks={tasks} template={group.template} />}
        {resourcesBelow && <ResourcesBlock group={group} kept={keptContent} />}

        {roles && <Roles roles={roles} members={members ?? []} />}
        {members && (
          <Block title="Members" id="members" testId="manage-members">
            {/* Explanatory text that Simon asked for (`CLAUDE.md`, rule 5; 2026-12-14: "it should
                be very clear that "make lead" turns a circle into a group"), for the admins alone,
                who make leads, also while nobody is in the circle. */}
            {leads && circle && (
              <p className="mb-3" data-testid="circle-becomes">
                This circle becomes a local group once you make a member its lead.
              </p>
            )}
            {members.length > 0 ? (
              <Members
                members={members}
                leadId={group.leadId}
                isTeam={isTeam(group.kind)}
                heads={heads}
                leads={leads && { becomes: circle ? becomesLine(group.name) : null }}
              />
            ) : (
              <Empty testId="no-members">No members yet.</Empty>
            )}
            {adds && (
              <button
                formAction={openAddMember}
                className={`${button.tool} mt-4`}
                data-testid="add-member"
              >
                Add a member
              </button>
            )}
          </Block>
        )}

        {ends && (
          <section id="end" className="mt-9 scroll-mt-24" data-testid="manage-end">
            {group.ended ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <button formAction={reopenManaged} className={button.tool} data-testid="reopen">
                  Reopen project
                </button>
                <p className="text-[15px] text-muted" data-testid="ended">
                  {group.ended === 'done' ? 'Done' : 'Cancelled'}: it is among the past projects.
                </p>
              </div>
            ) : (
              <details data-testid="end">
                <summary className={quietAction}>End project</summary>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button
                    formAction={endManaged.bind(null, 'done')}
                    className={button.tool}
                    data-testid="end-done"
                  >
                    Set to Done
                  </button>
                  <button
                    formAction={endManaged.bind(null, 'cancelled')}
                    className={button.danger}
                    data-testid="end-cancelled"
                  >
                    Set to Cancelled
                  </button>
                  <p className="text-[15px] text-muted">
                    It moves to Past projects. Nothing is deleted.
                  </p>
                </div>
              </details>
            )}
          </section>
        )}

        {person.isAdmin && (
          <Block title="Admin" id="admin" testId="admin">
            {notices.map((notice) => (
              <Notice key={notice}>{notice}</Notice>
            ))}
            <AdminFields group={group} slug={group.slug} project={project} kept={kept} />
            {group.removal && (
              <details className="mt-5" data-testid="remove">
                <summary className={`${quietAction} text-red`}>Remove from the hub</summary>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <button
                    formAction={deleteGroup}
                    formNoValidate
                    className={button.danger}
                    data-testid="remove-confirm"
                  >
                    Remove
                  </button>
                  <p className="text-[15px] text-muted" data-testid="remove-what">
                    {removalLabel(group.name, group.removal)}
                  </p>
                </div>
              </details>
            )}
          </Block>
        )}

        <SaveBar>
          <button className={button.ink} data-testid="save">
            Save
          </button>
        </SaveBar>
      </form>
    </HubFrame>
  )
}

/**
 * Who a project is shared with, first in "Sharing", as "Create a project" says it (since
 * 2026-11-29, in place of Admin's box "Listed for everyone" and of "List it for everyone" at
 * the foot of the project's page), and what the person may do of it. A team's project is its
 * team's, which shows fixed: it is never listed (rule 32); of a team's family, whoever manages
 * it picks another team of the family, which Save moves it to (`family`; rule 76). Admins list a project of no team and
 * unlist it, at once, as the box did (rule 47). Its creator who is no admin asks to list it
 * while it runs, is unlisted and no request of theirs waits (rule 34): "Everyone (needs
 * approval)", which Save sends. Anybody else who manages it sees it fixed, as it is: listed,
 * waiting for approval, or only the people its creator invites.
 */
function Sharing({
  group,
  person,
  kept,
}: {
  group: ManagedGroup
  person: Person
  kept: Kept | null
}) {
  if (group.family) {
    return (
      <ShareWith value={`${SHARE.team}${group.team?.slug}`} kept={kept}>
        {group.family.map(({ slug, name }) => (
          <option key={slug} value={`${SHARE.team}${slug}`}>
            {name}
          </option>
        ))}
      </ShareWith>
    )
  }
  if (group.team) {
    return (
      <ShareWith value="team" fixed>
        <option value="team">{teamName(group.team)}</option>
      </ShareWith>
    )
  }
  if (person.isAdmin) {
    return (
      <ShareWith value={group.listed ? SHARE.listed : SHARE.private} kept={kept}>
        <option value={SHARE.private}>{SHARED.private}</option>
        <option value={SHARE.listed}>{SHARED.listed}</option>
      </ShareWith>
    )
  }
  if (group.creatorId === person.id && !group.listed && !group.listing && !group.ended) {
    return (
      <ShareWith value={SHARE.private} kept={kept}>
        <option value={SHARE.private}>{SHARED.private}</option>
        <option value={SHARE.listed}>{SHARED.asked}</option>
      </ShareWith>
    )
  }
  const now = group.listed ? SHARED.listed : group.listing ? SHARED.asked : SHARED.private
  return (
    <ShareWith value={now} fixed>
      <option value={now}>{now}</option>
    </ShareWith>
  )
}

/**
 * A task's way one place up (`by` -1) or down (1); at the end of the list it is there and does
 * nothing.
 */
function Move({ id, by, off }: { id: string; by: -1 | 1; off: boolean }) {
  const up = by < 0
  return (
    <button
      // Bound: React takes a button's own name for the action it names.
      formAction={moveTaskBy.bind(null, id, by)}
      disabled={off}
      className={`${button.tool} disabled:cursor-default disabled:opacity-25 disabled:hover:bg-paper`}
      aria-label={up ? 'Move up' : 'Move down'}
      data-testid={up ? 'move-up' : 'move-down'}
    >
      <Icon name={up ? 'up' : 'down'} />
    </button>
  )
}

type Member = NonNullable<Awaited<ReturnType<typeof listMembers>>>[number]

/**
 * A project's tasks as a list (Spec 14.1; rule 45), each with its number in its mark: a task for
 * people with whose it is, whether several people can claim it, and whether it is done or else
 * the day it is due, a template's with its number alone, whom nobody is on (since 2026-11-28); a
 * task for everyone with "Everyone" and the day it is due (until 2026-12-10 a quest's steps, a
 * list of their own: the vault's item "consider revamping projects so it's not project level
 * quest vs collab but task level"). Each line
 * opens the task's form; the arrows move it (since 2026-11-28, the vault's project ",get
 * protest project template live on the hub", Spec 22), and so does a mouse that drags it
 * (`Sortable`); below, a new one. All of them buttons of Manage's form, which save it first.
 */
function Tasks({ tasks, template }: { tasks: ManagedGroup['tasks']; template: boolean }) {
  const last = tasks.length - 1
  return (
    <Block title="Tasks" id="tasks" testId="manage-tasks">
      {tasks.length > 0 && (
        <Sortable ids={tasks.map(({ id }) => id)} move={moveTaskBy}>
          <ol className="mb-4 panel">
            {tasks.map((task, index) => {
              const done = task.done && !task.everyone && !template
              return (
                <li
                  key={task.id}
                  className="relative flex items-center gap-3.5 border-line px-4 py-3 not-first:border-t"
                  data-testid="manage-task"
                >
                  <span
                    className={`grid size-7 flex-none place-items-center rounded-full border-2 bg-paper text-sm font-extrabold ${done ? 'border-ink text-ink' : 'border-line-strong text-muted'}`}
                  >
                    {done ? <Icon name="check" /> : index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <button
                      formAction={openTask.bind(null, task.id)}
                      className="cursor-pointer text-left text-[17px] font-bold after:absolute after:inset-0 hover:underline"
                      data-testid="open-task"
                    >
                      {task.title}
                    </button>
                    {(task.everyone || !template) && (
                      <span className="block text-sm text-muted" data-testid="task-facts">
                        {taskFactsLabel(task)}
                      </span>
                    )}
                  </div>
                  <div className="relative flex flex-none gap-1.5" data-arrows>
                    <Move id={task.id} by={-1} off={index === 0} />
                    <Move id={task.id} by={1} off={index === last} />
                  </div>
                </li>
              )
            })}
          </ol>
        </Sortable>
      )}
      <button formAction={openTask.bind(null, '')} className={button.tool} data-testid="add-task">
        Add a task
      </button>
    </Block>
  )
}

/**
 * A project's or a team's events as a list (rule 71; since 2026-12-10, round 2 of the vault's
 * item "consider revamping projects so it's not project level quest vs collab but task level",
 * Spec 10): those its page shows, in its order, each with its day and time and where it is,
 * which opens its form; below, a new one. Buttons of Manage's form, which save it first. After
 * Save added one, to how many it was emailed (rule 72; `told`).
 */
function Events({ events, told }: { events: GroupEvent[]; told?: string | string[] }) {
  return (
    <Block title="Events" id="events" testId="manage-events">
      <EmailedEvent count={told} />
      {events.length > 0 && (
        <ul className="mb-4 panel">
          {events.map((event) => {
            const facts = [eventWhenLabel(event), event.location].filter(Boolean).join(' · ')
            return (
              <li
                key={event.id}
                className="relative border-line px-4 py-3 not-first:border-t"
                data-testid="manage-event"
              >
                <button
                  formAction={openEvent.bind(null, event.id)}
                  className="cursor-pointer text-left text-[17px] font-bold after:absolute after:inset-0 hover:underline"
                  data-testid="open-event"
                >
                  {event.title}
                </button>
                {facts && (
                  <span className="block text-sm text-muted" data-testid="event-facts">
                    {facts}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <button formAction={openEvent.bind(null, '')} className={button.tool} data-testid="add-event">
        Add an event
      </button>
    </Block>
  )
}

/**
 * A team's roles as a list (rule 53; since 2026-11-29), by name, each with who holds it, by
 * name, then "Open" where it shows as an open role all the same, or "Open" alone, where nobody
 * holds it, and where members apply for it, "by application" (rule 73): each line opens the
 * role's form; below, a new one. Buttons of Manage's form, which save it first.
 */
function Roles({ roles, members }: { roles: ManagedGroup['roles']; members: Member[] }) {
  return (
    <Block title="Roles" id="roles" testId="manage-roles">
      {roles.length > 0 && (
        <ul className="mb-4 panel">
          {roles.map((role) => {
            const holders = members.filter(({ id }) => role.holders.includes(id))
            return (
              <li
                key={role.id}
                className="relative border-line px-4 py-3 not-first:border-t"
                data-testid="manage-role"
              >
                <button
                  formAction={openRole.bind(null, role.id)}
                  className="cursor-pointer text-left text-[17px] font-bold after:absolute after:inset-0 hover:underline"
                  data-testid="open-role"
                >
                  {role.name}
                </button>
                <span className="block text-sm text-muted" data-testid="role-facts">
                  {[
                    holders.map(({ name }) => name).join(', '),
                    (holders.length === 0 || role.several) && openRoleLabel(role),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <button formAction={openRole.bind(null, '')} className={button.tool} data-testid="add-role">
        Add a role
      </button>
    </Block>
  )
}

/**
 * The line before a local circle's "Make … lead" (Spec 15; below it until 2026-12-14): that it
 * becomes a local group, and by which name where that changes (`localGroupName`; since
 * 2026-12-01): "Asheville circle becomes the local group Asheville for a Pause."
 */
function becomesLine(name: string): string {
  const named = localGroupName(name)
  return named === name
    ? `${name} becomes a local group.`
    : `${name} becomes the local group ${named}.`
}

/**
 * The members (Spec 14.1), each with what they are in it, and Remove (rule 19): it opens the
 * button that removes them, a button of Manage's form like Undo. Beside the lead there is none:
 * an admin makes another member lead first. A team's trial team member is named as one, with
 * "Make team member" (rule 44): a team's trial has no end of its own. A project's manager is named
 * as one, with "Remove as manager", and its other members have "Make manager", but who manages
 * it already (`heads`: its lead, its creator, its team's lead), who are named managers too,
 * its lead "lead" (since 2026-12-04); a team has none (`heads` null).
 * Rule 29; since 2026-11-28. A template has no members to list (rule 30). Where an admin
 * `leads` (rules 11, 48; since 2026-11-29), each member but the lead has "Make lead", which opens
 * the button that makes them its lead: the one before stays a member, and a local circle
 * becomes a local group, which the line before it says (`becomes`: `becomesLine`).
 */
function Members({
  members,
  leadId,
  isTeam,
  heads,
  leads,
}: {
  members: Member[]
  leadId: string | null
  isTeam: boolean
  heads: string[] | null
  leads: false | { becomes: string | null }
}) {
  return (
    <ul className="panel">
      {members.map((member) => (
        <li
          key={member.id}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 border-line px-4 py-2.5 not-first:border-t"
          data-testid="manage-member"
        >
          <span>
            <Link href={profilePath(member.id)} className="font-bold hover:underline">
              {member.name}
            </Link>
            {member.id === leadId && <span className="text-muted"> · lead</span>}
            {(member.manager || (member.id !== leadId && heads?.includes(member.id))) && (
              <span className="text-muted" data-testid="member-manager">
                {' '}
                · manager
              </span>
            )}
            {isTeam && member.trial && (
              <span className="text-muted" data-testid="member-trial">
                {' '}
                · trial team member
              </span>
            )}
          </span>
          <span className="ml-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
            {isTeam && member.trial && (
              <button
                formAction={makeMember.bind(null, member.id)}
                className={button.tool}
                data-testid="make-member"
              >
                Make team member
              </button>
            )}
            {member.manager ? (
              <button
                formAction={takeBackManager.bind(null, member.id)}
                className={quietAction}
                data-testid="take-back-manager"
              >
                Remove as manager
              </button>
            ) : (
              heads &&
              !heads.includes(member.id) && (
                <button
                  formAction={makeManager.bind(null, member.id)}
                  className={button.tool}
                  data-testid="make-manager"
                >
                  Make manager
                </button>
              )
            )}
            {leads && member.id !== leadId && (
              <details className="text-right" data-testid="make-lead">
                <summary className={quietAction}>Make lead</summary>
                {/* Before the button, in ink: Simon asked that it be very clear (2026-12-14). */}
                {leads.becomes && (
                  <p className="mt-2" data-testid="make-lead-what">
                    {leads.becomes}
                  </p>
                )}
                <button
                  formAction={makeLead.bind(null, member.id)}
                  className={`${button.tool} mt-2`}
                  data-testid="make-lead-confirm"
                >
                  Make {member.name} lead
                </button>
              </details>
            )}
            {/* Not its lead, nor a lead of one of its sub-teams, who stays (rules 19, 76). */}
            {member.id !== leadId && !member.leadsSubTeam && (
              <details className="text-right" data-testid="remove-member">
                <summary className={quietAction}>Remove</summary>
                <button
                  formAction={removeMemberOf.bind(null, member.id)}
                  className={`${button.danger} mt-2`}
                  data-testid="remove-member-confirm"
                >
                  Remove {member.name}
                </button>
              </details>
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}

type ApplicationRows = NonNullable<Awaited<ReturnType<typeof listApplications>>>
type RoleApplicationRows = NonNullable<Awaited<ReturnType<typeof listRoleApplications>>>

/** Whether the applicant wrote something: answers, or the one text of before v2. */
const wrote = ({ answers, applicationText }: ApplicationRows[number]) =>
  answers.length > 0 || Boolean(applicationText)

/**
 * The applications (Spec 17, 18): those that wait, oldest first, each with what the applicant
 * wrote and what a lead reviews of them, Accept and Reject, those for a team's roles last, each
 * with its role (rule 73); below, the decided ones, newest
 * first, with Undo, which makes one wait again, and what they wrote behind "Application" (a
 * call follows an accepted vacancy). The lead's own membership is none of them. Of what is
 * joined with one click (`open`; since 2026-11-30) the applications it had before: who wrote
 * something, whether or not anybody decided it (a local group's that waited on 2026-11-28 were
 * accepted by a migration), without Undo, as nothing waits there.
 */
function Applications({
  applications,
  forRoles,
  team,
  open,
}: {
  applications: ApplicationRows
  /** Those for the roles of a team, `team`. */
  forRoles: RoleApplicationRows
  team: { slug: string }
  open: boolean
}) {
  const waiting = applications.filter(({ status }) => status === 'pending')
  const decided = applications
    .filter((one) => one.status !== 'pending' && (open ? wrote(one) : one.decidedAt))
    .sort((a, b) => Number(b.decidedAt) - Number(a.decidedAt))
  return (
    <Block title="Applications" id="applications" testId="applications">
      {waiting.length + forRoles.length > 0 ? (
        <ul className="flex flex-col gap-4">
          {waiting.map((application) => (
            <Waiting
              key={application.id}
              application={application}
              accept={acceptApplication.bind(null, application.id)}
              reject={rejectApplication.bind(null, application.id)}
            >
              <Written application={application} />
            </Waiting>
          ))}
          {forRoles.map((application) => (
            <Waiting
              key={application.id}
              application={application}
              role={
                <Link
                  href={rolePath(team, application.role.id)}
                  className={textLink}
                  data-testid="for-role"
                >
                  {application.role.name}
                </Link>
              }
              accept={decideRoleApplication.bind(null, application.id, true)}
              reject={decideRoleApplication.bind(null, application.id, false)}
            >
              {application.text && (
                <p className="mb-3 whitespace-pre-line" data-testid="application-text">
                  {application.text}
                </p>
              )}
            </Waiting>
          ))}
        </ul>
      ) : (
        !open && <Empty testId="no-applications">No applications waiting.</Empty>
      )}
      {decided.length > 0 && (
        <>
          <h3 className="mt-6 mb-2 text-lg font-extrabold">Decided</h3>
          <ul className="panel" data-testid="decided">
            {decided.map((application) => (
              <li
                key={application.id}
                className="border-line px-4 py-2.5 not-first:border-t"
                data-testid="decided-application"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link
                    href={profilePath(application.user.id)}
                    className="font-bold hover:underline"
                  >
                    {application.user.name}
                  </Link>
                  <span className="text-[15px] text-muted">
                    {application.status === 'member' ? 'Accepted' : 'Rejected'}
                    {application.decidedBy && ` by ${application.decidedBy.name}`}
                    {application.decidedAt && `, ${dayOf(application.decidedAt)}`}
                  </span>
                  {!open && (
                    <button
                      formAction={undoApplication.bind(null, application.id)}
                      className={`${quietAction} ml-auto`}
                      data-testid="undo-decision"
                    >
                      Undo
                    </button>
                  )}
                </div>
                {wrote(application) && (
                  <details data-testid="decided-written">
                    <summary className={`${quietAction} text-muted`}>Application</summary>
                    <div className="mt-2">
                      <Written application={application} />
                    </div>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </Block>
  )
}

/** What an applicant wrote: their answers, each under its question, or the one text. */
function Written({ application }: { application: ApplicationRows[number] }) {
  return (
    <>
      {application.answers.map(({ question, answer }) => (
        <div key={question} className="mb-3" data-testid="application-answer">
          <p className="font-bold">{question}</p>
          <p className="whitespace-pre-line">{answer || '–'}</p>
        </div>
      ))}
      {application.applicationText && (
        <p className="mb-3 whitespace-pre-line" data-testid="application-text">
          {application.applicationText}
        </p>
      )}
    </>
  )
}

/**
 * An application that waits, to get into the group or, of a team, for one of its roles (`role`):
 * who, from where, how many hours, what they wrote (`children`), and Accept and Reject, buttons of
 * Manage's form.
 */
function Waiting({
  application,
  role,
  accept,
  reject,
  children,
}: {
  application: (ApplicationRows | RoleApplicationRows)[number]
  role?: ReactNode
  accept: (formData: FormData) => Promise<void>
  reject: (formData: FormData) => Promise<void>
  children: ReactNode
}) {
  const { user } = application
  const facts = [
    user.state && stateName(user.state),
    user.hours && `${HOURS[user.hours]} a week`,
    `applied ${dayOf(application.createdAt)}`,
  ].filter(Boolean)
  return (
    <li className="panel p-[18px] sm:p-6" data-testid="application">
      <p className="text-[19px] font-extrabold">
        <Link href={profilePath(user.id)} className={textLink}>
          {user.name}
        </Link>
      </p>
      <p className="mb-3 text-[15px] text-muted">
        {role && <>For the role {role} · </>}
        {facts.join(' · ')}
      </p>
      {children}
      {(user.about || user.whyAiRisk || user.wantedWork) && (
        <div className="mb-4 border-l-4 border-line pl-3 text-[15px]">
          {user.about && (
            <>
              <p className="font-bold">About</p>
              <p className="whitespace-pre-line">{user.about}</p>
            </>
          )}
          <MoreAnswers person={user} first={firstNameOf(user.name)} />
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <button formAction={accept} className={button.ink} data-testid="accept">
          Accept
        </button>
        <button formAction={reject} className={button.tool} data-testid="reject">
          Reject
        </button>
      </div>
    </li>
  )
}
