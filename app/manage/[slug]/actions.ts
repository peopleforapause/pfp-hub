'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import {
  addRole,
  addTask,
  getManaged,
  moveProject,
  moveTask,
  removeGroup,
  removeRole,
  removeTask,
  setJoining,
  setLead,
  updateContent,
  updateRole,
  updateSettings,
  updateTask,
  type GroupPlace,
  type ManagedGroup,
} from '@/data/manage'
import {
  addMember,
  decide,
  makeTeamMember,
  removeMember,
  setManager,
  undoDecision,
} from '@/data/memberships'
import { getPerson, type Person } from '@/data/people'
import { decideOnRole } from '@/data/roles'
import { endProject, reopenProject, requestListing } from '@/data/projects'
import { discordOfGroup } from '@/data/discord'
import { setPagePhoto } from '@/data/page-photos'
import { addEvent, removeEvent, updateEvent, type EventPlace } from '@/data/events'
import { notifyApplicant, notifyRoleApplicant } from '@/lib/applications'
import { dropGroupRoleLogged, syncGroupLogged, syncRolesLogged } from '@/lib/discord'
import type { Part } from '@/emails/hub'
import { emailEvent, tellAdminsOfRequest, tellOfAdding, tellOfPart } from '@/lib/hub'
import { NO_LONGER, sendBack } from '@/lib/kept'
import { isTeam } from '@/lib/kinds'
import {
  addMemberPath,
  adminErrorsPath,
  eventFormPath,
  groupPath,
  managePath,
  roleFormPath,
  rolePath,
  taskFormPath,
  taskPath,
} from '@/lib/links'
import {
  changed,
  editedFieldsOf,
  readContent,
  readEvent,
  readRole,
  readSettings,
  readTask,
} from '@/lib/manage'
import { readPicture } from '@/lib/pictures'
import { readSought } from '@/lib/profile'
import { readJoining, SHARE } from '@/lib/projects'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'
import { teamName } from '@/lib/teams'

// The actions of Manage (the project ",create hub v2", Spec 14.1). Who may do what is the
// data-access module's (rules 10, 11, 44 to 48, 53 and 73). A form that is not saved, for what it
// holds or because its user may no longer change what it changes, comes back as it was sent,
// saying why (`sendBack` in lib/kept.ts), and nothing has changed; the browser has checked
// what it can before (components/form.tsx). Of a form that is saved, only what its user
// changed is written (`changed`).
//
// Manage is one form, and every button in it saves what was typed before it does its own
// part (moving a task, opening a task's or a role's form, deciding an application, ending the
// project): no button takes typed text away.

/**
 * Saves Manage's form: the content (of a local community, for its member who does not manage
 * it, its description and resources: rule 39), for admins the address and what they set of a
 * project, "Share with" among it, and then of a project listed for everyone how it is joined,
 * its "Joining" below "Share with" (rule 63; since 2026-11-30:
 * picking "Anyone can join" accepts the applications that wait, and each applicant is told,
 * as by Accept; an admin who lists a project there picks it in the same Save, after which it
 * is listed). A project's creator who is no admin picks "Everyone (needs approval)" there to
 * ask that it be listed (rule 34; since 2026-11-29, in place of "List it for everyone" at the
 * foot of its page). Returns where the group now is; a form that cannot be saved goes back to
 * Manage, saying why: of what admins set, each value that was not taken, in Admin (an address
 * that is taken, and since 2026-11-29 Template of a project that somebody has a part in, which
 * leaves all of Admin as it was: rule 47).
 */
async function save(formData: FormData): Promise<GroupPlace> {
  const person = await requireInHub()
  const group = await getManaged(person, { id: oneLine(formData.get('group')) })
  if (!group) return sendBack(person, formData, [NO_LONGER])
  const why: string[] = []
  const content = readContent(group, formData, editedFieldsOf(group), why)
  // A photo picked for its page (rule 74), as the browser drew it anew; none where none was.
  const photo = group.takesPhoto ? await readPhoto(formData.get('photo'), why) : null
  if (!content || photo === undefined) return sendBack(person, formData, why)
  if (!(await updateContent(person, group.id, changed(content, formData)))) {
    return sendBack(person, formData, [NO_LONGER])
  }
  if (photo) await setPagePhoto(person, group.id, photo)
  let place: GroupPlace = group
  let refused: string | null = null
  if (person.isAdmin) {
    const settings = readSettings(group, formData)
    const set = settings ? changed(settings, formData) : {}
    const saved = settings ? await updateSettings(person, group.id, set) : 'invalid'
    if (!saved) redirect('/')
    if (typeof saved === 'string') refused = saved
    else {
      place = saved
      // Listed, a project carries the Discord role and channel it has from before, if any;
      // unlisted, or made a template, no more (Spec 17).
      if (set.listed !== undefined || set.template !== undefined) {
        after(() => syncGroupLogged(group.id))
      }
    }
  }
  const join = readJoining(formData)
  if (join !== undefined && 'byApplication' in changed({ byApplication: join }, formData)) {
    for (const decision of (await setJoining(person, group.id, join)) ?? []) {
      after(() => notifyApplicant(decision))
      after(() => syncRolesLogged(decision.applicant.id))
    }
  }
  // Rule 76: a project of a team's family moved to another team of it, without an email.
  const share = oneLine(formData.get('share'))
  const team = group.team && share.startsWith(SHARE.team) ? share.slice(SHARE.team.length) : ''
  if (group.team && team && team !== group.team.slug) {
    if (!(await moveProject(person, group.id, team))) return sendBack(person, formData, [NO_LONGER])
  }
  // The request waits for the admins, who are told (Spec 19); one that waits already is not
  // sent again (`requestListing`).
  const asks = !person.isAdmin && share === SHARE.listed
  if (asks && (await requestListing(person, group.slug))) {
    after(() => tellAdminsOfRequest('listing'))
  }
  if (refused) {
    revalidatePath('/', 'layout')
    // The content is saved; what admins set comes back as it was typed, and Admin says why.
    return sendBack(person, formData, [], adminErrorsPath(place, [refused]))
  }
  revalidatePath('/', 'layout')
  return place
}

/**
 * The photo that a form sent in `field` (rule 74): its bytes; null where it sent none; undefined
 * for anything that is no JPEG, PNG or WebP of 1 MB at most, which `why` says.
 */
async function readPhoto(
  field: FormDataEntryValue | null,
  why: string[],
): Promise<Uint8Array<ArrayBuffer> | null | undefined> {
  const bytes = await readPicture(field)
  if (bytes !== null && bytes !== 'large') return bytes
  if (bytes === null && !(field instanceof Blob && field.size > 0)) return null
  why.push('The photo was not saved: pick a JPEG, PNG or WebP of 1 MB at most.')
  return undefined
}

/** Save: back to the page it manages, which shows what was saved (a project's, a team's). */
export async function saveManage(formData: FormData): Promise<void> {
  const group = await save(formData)
  redirect(groupPath(group))
}

/** "Remove photo" (rule 74), below the photo: saves, then the page has none, back to Photo. */
export async function removePhoto(formData: FormData): Promise<void> {
  const saved = await save(formData)
  const person = await requireInHub()
  await setPagePhoto(person, oneLine(formData.get('group')), null)
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#photo`)
}

/**
 * A task's arrow in the list of Manage (`by` -1 up, 1 down), or a drag that moved it (the
 * vault's project ",get protest project template live on the hub", Spec 22).
 */
export async function moveTaskBy(taskId: string, by: number, formData: FormData): Promise<void> {
  const saved = await save(formData)
  const person = await requireInHub()
  // Sent by the browser, where a drag dropped it: whatever is no whole number moves nothing.
  const places = Number.isSafeInteger(by) ? by : 0
  const group = await moveTask(person, oneLine(taskId), places)
  revalidatePath('/', 'layout')
  redirect(group ? `${managePath(saved)}#tasks` : '/')
}

/**
 * The list a new task goes to the end of, where the next one is added: the project's page where
 * "Add a task" there opened its form (`from`), else Manage.
 */
function listOf(group: ManagedGroup, fromPage: boolean): string {
  return `${fromPage ? groupPath(group) : managePath(group)}#tasks`
}

/** A task's line in the list, or "Add a task": on to that task's form, or a new one's. */
export async function openTask(taskId: string, formData: FormData): Promise<void> {
  const group = await save(formData)
  redirect(taskFormPath(group, oneLine(taskId) || undefined))
}

/**
 * Save, of a task's form (rule 45). A new task goes to the end of the list, and back to it,
 * where the next one is added; a task that was changed is shown on its page. Get started's
 * tasks are for everyone and have a button, and no other (Spec 14.2).
 */
export async function saveTask(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const group = await getManaged(person, { id: oneLine(formData.get('group')) })
  if (!group) return sendBack(person, formData, [NO_LONGER])
  const taskId = oneLine(formData.get('task'))
  const fromPage = oneLine(formData.get('from')) === 'page'
  const why: string[] = []
  const task = readTask(formData, group.enrolls === 'everyone', why)
  if (!task) return sendBack(person, formData, why)
  const saved = taskId ? await updateTask(person, taskId, changed(task, formData)) : null
  const added = !taskId && (await addTask(person, group.id, task))
  if (!saved && !added) return sendBack(person, formData, [taskNotSaved(group, taskId)])
  revalidatePath('/', 'layout')
  redirect(saved ? taskPath(saved, saved.number) : listOf(group, fromPage))
}

/**
 * Why a task's form that is sound saved nothing (rule 45): the project has ended, the task is
 * gone, or whoever it was given to has left the project meanwhile.
 */
function taskNotSaved(group: ManagedGroup, taskId: string): string {
  if (group.ended) return 'The project has ended.'
  if (taskId && !group.tasks.some(({ id }) => id === taskId)) return 'This task has been removed.'
  if (!group.manages) return NO_LONGER
  return 'Whoever you gave it to is no longer in the project: give it to somebody else, or leave it open.'
}

/** Remove, in a task's form. */
export async function deleteTask(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const group = await removeTask(person, oneLine(formData.get('task')))
  revalidatePath('/', 'layout')
  redirect(group ? `${managePath(group)}#tasks` : '/')
}

/** A role's line in the list, or "Add a role" (rule 53): on to that role's form, or a new one's. */
export async function openRole(roleId: string, formData: FormData): Promise<void> {
  const group = await save(formData)
  redirect(roleFormPath(group, oneLine(roleId) || undefined))
}

/**
 * Save, of a role's form (rule 53): back to Manage's roles, where the next one is added, or,
 * of a role whose form Edit on its page opened (`from`), to that page. Whoever it was given to
 * anew is emailed after the response (`tellOfParts`), but its user; it changes no Discord role.
 */
export async function saveRole(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const group = await getManaged(person, { id: oneLine(formData.get('group')) })
  if (!group) return sendBack(person, formData, [NO_LONGER])
  const roleId = oneLine(formData.get('role'))
  const fromPage = oneLine(formData.get('from')) === 'page'
  const why: string[] = []
  const role = readRole(formData, why)
  if (!role) return sendBack(person, formData, why)
  const change = roleId ? changed(role, formData) : role
  const saved = roleId ? await updateRole(person, roleId, change) : null
  // A role of the same name there already: the same Save sent twice, which adds nothing.
  const again = !roleId && group.roles.some(({ name }) => name === role.name)
  const added = !roleId && (await addRole(person, group.id, role))
  if (!saved && !added) return sendBack(person, formData, [roleNotSaved(group, roleId)])
  const held = group.roles.find(({ id }) => id === roleId)?.holders
  const given = again ? [] : (change.holders ?? []).filter((id) => !held?.includes(id))
  if (given.length > 0) {
    const now = roleId ? null : await getManaged(person, { id: group.id })
    const made = now?.roles.find((one) => !group.roles.some((old) => old.id === one.id))
    const path = roleId || made ? rolePath(group, roleId || made!.id) : groupPath(group)
    tellOfParts(person, group, given, { kind: 'role', role: role.name }, path)
  }
  revalidatePath('/', 'layout')
  redirect(saved && fromPage ? rolePath(saved, roleId) : `${managePath(saved ?? group)}#roles`)
}

/**
 * Emails, after the response, each of these people whom the person made the group's lead or one
 * of its managers, or gave one of its roles, but the person themselves (`tellOfPart`; the
 * vault's item "map the hub's triggers and notifications as a flowchart", Decided changes, 2).
 */
function tellOfParts(
  person: Person,
  group: { kind: ManagedGroup['kind']; name: string; parent?: { name: string } | null },
  userIds: string[],
  part: Part,
  path: string,
): void {
  const told = userIds.filter((id) => id !== person.id)
  if (told.length === 0) return
  // A sub-team's with its parent's (rule 76).
  const named = { kind: group.kind, name: teamName(group) }
  after(async () => {
    for (const id of told) {
      const one = await getPerson(id)
      if (one) await tellOfPart(one, named, part, path, person)
    }
  })
}

/**
 * Why a role's form that is sound saved nothing (rule 53): its user manages the team no more,
 * the role is gone, or somebody it was given to has left the team meanwhile, whose box the form
 * that comes back no longer has.
 */
function roleNotSaved(group: ManagedGroup, roleId: string): string {
  if (!group.manages) return NO_LONGER
  if (roleId && !group.roles.some(({ id }) => id === roleId)) return 'This role has been removed.'
  return 'Somebody you gave it to is no longer in the team.'
}

/** Remove, in a role's form: back to Manage's roles. */
export async function deleteRole(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const group = await removeRole(person, oneLine(formData.get('role')))
  revalidatePath('/', 'layout')
  redirect(group ? `${managePath(group)}#roles` : '/')
}

/** An event's line in the list, or "Add an event" (rule 71): on to its form, or a new one's. */
export async function openEvent(eventId: string, formData: FormData): Promise<void> {
  const group = await save(formData)
  redirect(eventFormPath(group, oneLine(eventId) || undefined))
}

/**
 * Where an event's form leads back to, where the next one is added: the group's page where "Add
 * an event" there opened it (`from`), else Manage's events; with how many a new one was emailed
 * to (rule 72), for the status line there.
 */
function eventsOf(group: EventPlace, fromPage: boolean, told: number): string {
  const page = fromPage ? groupPath(group) : managePath(group)
  return `${page}${told > 0 ? `?told=${told}` : ''}#events`
}

/**
 * Save, of an event's form (rule 71): back to the events it was opened from (`eventsOf`). A new
 * one is emailed to its group's other members after the response (rule 72; since 2026-12-11),
 * and the events say to how many. A form that saved nothing comes back, saying why: its group's
 * events are not the person's to change any more (the project has ended, or they left the
 * circle), or the event is gone.
 */
export async function saveEvent(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const group = await getManaged(person, { id: oneLine(formData.get('group')) })
  if (!group?.events) return sendBack(person, formData, [NO_LONGER])
  const eventId = oneLine(formData.get('event'))
  const fromPage = oneLine(formData.get('from')) === 'page'
  const why: string[] = []
  const event = readEvent(formData, why)
  if (!event) return sendBack(person, formData, why)
  const added = eventId ? null : await addEvent(person, group.id, event)
  const saved = eventId ? await updateEvent(person, eventId, changed(event, formData)) : added
  if (!saved) {
    const gone = eventId && !group.events.some(({ id }) => id === eventId)
    return sendBack(person, formData, [gone ? 'This event has been removed.' : NO_LONGER])
  }
  const told = added?.added ? await emailEvent(person, added.added) : 0
  revalidatePath('/', 'layout')
  redirect(eventsOf(saved, fromPage, told))
}

/** Remove, in an event's form: back to Manage's events. */
export async function deleteEvent(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const group = await removeEvent(person, oneLine(formData.get('event')))
  revalidatePath('/', 'layout')
  redirect(group ? `${managePath(group)}#events` : '/')
}

/**
 * "Add a member", below a team's members for admins and a project's for whoever manages it
 * (rule 51): on to its page.
 */
export async function openAddMember(formData: FormData): Promise<void> {
  const group = await save(formData)
  redirect(addMemberPath(group))
}

/**
 * Add, beside someone "Add a member" found by name (rule 51): a member at once, whose Discord
 * role follows, and who is emailed after the response (since 2026-11-29), unless they added
 * themselves; back to the same name, saying whom it added, or that the day's limit refused it.
 */
export async function addToGroup(userId: string, formData: FormData): Promise<void> {
  const person = await requireInHub()
  const group = await getManaged(person, { id: oneLine(formData.get('group')) })
  if (!group) redirect('/')
  const member = oneLine(userId)
  const added = await addMember(person, group.id, member)
  if (added && added !== 'day') {
    after(() => syncRolesLogged(member))
    if (member !== person.id) after(() => tellOfAdding(added, person))
  }
  revalidatePath('/', 'layout')
  const name = readSought(formData.get('name'))
  redirect(
    added === 'day'
      ? addMemberPath(group, name, '', true)
      : addMemberPath(group, name, added ? member : ''),
  )
}

/**
 * "Make … lead", below "Make lead" beside a member, for admins (rules 11, 48; since 2026-11-29):
 * they lead the group from then on, and the one before stays a member; a local circle
 * becomes a local group with that. Their Discord roles follow, which an invitation may change,
 * and they are emailed that they lead it, unless they made themselves its lead (`tellOfParts`).
 */
export async function makeLead(userId: string, formData: FormData): Promise<void> {
  const saved = await save(formData)
  const person = await requireInHub()
  const member = oneLine(userId)
  const groupId = oneLine(formData.get('group'))
  if (await setLead(person, groupId, member)) {
    after(() => syncRolesLogged(member))
    // As it is now: a local circle made a local group has its name and its kind.
    const led = await getManaged(person, { id: groupId })
    if (led) tellOfParts(person, led, [member], { kind: 'lead' }, groupPath(led))
  }
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#members`)
}

/** "Make team member", beside a team's trial team member (rule 44). */
export async function makeMember(userId: string, formData: FormData): Promise<void> {
  const saved = await save(formData)
  const person = await requireInHub()
  await makeTeamMember(person, oneLine(formData.get('group')), oneLine(userId))
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#members`)
}

/**
 * "Make manager" (`made`) and "Remove as manager", beside a project's member (rule 29; the
 * vault's project ",get protest project template live on the hub", Spec 20). Whoever was made
 * one is emailed (`tellOfParts`). Whoever took it back from themselves, and manages the
 * project no more, goes on to its page.
 */
async function manager(userId: string, formData: FormData, made: boolean): Promise<never> {
  const saved = await save(formData)
  const person = await requireInHub()
  const groupId = oneLine(formData.get('group'))
  const member = oneLine(userId)
  const set = await setManager(person, groupId, member, made)
  revalidatePath('/', 'layout')
  const still = await getManaged(person, { id: groupId })
  if (set && made && still) {
    tellOfParts(person, still, [member], { kind: 'manager' }, groupPath(still))
  }
  redirect(still?.manages ? `${managePath(saved)}#members` : groupPath(saved))
}

/** "Make manager", beside a project's member. */
export async function makeManager(userId: string, formData: FormData): Promise<void> {
  await manager(userId, formData, true)
}

/** "Remove as manager", beside a project's manager. */
export async function takeBackManager(userId: string, formData: FormData): Promise<void> {
  await manager(userId, formData, false)
}

/** "Set to Done" and "Set to Cancelled", below "End project" (rule 35): a past project. */
export async function endManaged(how: 'done' | 'cancelled', formData: FormData): Promise<void> {
  const saved = await save(formData)
  const person = await requireInHub()
  if (how === 'done' || how === 'cancelled') await endProject(person, saved.slug, how)
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#end`)
}

/** "Reopen project", of one that has ended: it runs again. */
export async function reopenManaged(formData: FormData): Promise<void> {
  const saved = await save(formData)
  const person = await requireInHub()
  await reopenProject(person, saved.slug)
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#end`)
}

/** Remove from the hub: an admin takes the group out, with all that hangs on it. */
export async function deleteGroup(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const groupId = oneLine(formData.get('group'))
  const discord = await discordOfGroup(groupId)
  const kind = await removeGroup(person, groupId)
  // Its Discord role goes with it; the channel stays, for the server's admins only.
  if (kind) after(() => dropGroupRoleLogged(discord?.discordRoleId ?? null))
  revalidatePath('/', 'layout')
  redirect(kind === 'vacancy' ? '/applications' : kind && isTeam(kind) ? '/teams' : '/')
}

async function decideApplication(
  membershipId: string,
  formData: FormData,
  status: 'member' | 'rejected',
): Promise<never> {
  const saved = await save(formData)
  const person = await requireInHub()
  const decision = await decide(person, oneLine(membershipId), status)
  // The applicant is told after the response (Spec 14, 16).
  if (decision) after(() => notifyApplicant(decision))
  if (decision?.status === 'member') after(() => syncRolesLogged(decision.applicant.id))
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#applications`)
}

/** Accept, of an application that waits. */
export async function acceptApplication(membershipId: string, formData: FormData): Promise<void> {
  await decideApplication(membershipId, formData, 'member')
}

/** Reject, of an application that waits. */
export async function rejectApplication(membershipId: string, formData: FormData): Promise<void> {
  await decideApplication(membershipId, formData, 'rejected')
}

/**
 * Accept (`accept`) or Reject, of an application for one of a team's roles (rule 73): the
 * applicant, who holds the role with the one, is told after the response.
 */
export async function decideRoleApplication(
  applicationId: string,
  accept: boolean,
  formData: FormData,
): Promise<void> {
  const saved = await save(formData)
  const person = await requireInHub()
  const decision = await decideOnRole(person, oneLine(applicationId), accept === true)
  if (decision) after(() => notifyRoleApplicant(decision, person))
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#applications`)
}

/** Remove, beside a member: they are in the group no more, and nobody is emailed. */
export async function removeMemberOf(userId: string, formData: FormData): Promise<void> {
  const saved = await save(formData)
  const person = await requireInHub()
  const member = oneLine(userId)
  // Their Discord role ends with the membership (Spec 23).
  const group = oneLine(formData.get('group'))
  if (await removeMember(person, group, member)) after(() => syncRolesLogged(member))
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#members`)
}

/** Undo, of a decided application: it waits again, and nobody is emailed. */
export async function undoApplication(membershipId: string, formData: FormData): Promise<void> {
  const saved = await save(formData)
  const person = await requireInHub()
  const undone = await undoDecision(person, oneLine(membershipId))
  if (undone) after(() => syncRolesLogged(undone.userId))
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#applications`)
}
