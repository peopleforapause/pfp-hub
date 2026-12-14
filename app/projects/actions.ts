'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { getGroup } from '@/data/groups'
import { updateTask } from '@/data/manage'
import { admitAdmin, applyTo, joinOpen, leave } from '@/data/memberships'
import type { Person } from '@/data/people'
import { setOwnDone } from '@/data/progress'
import {
  createProject as create,
  createTemplate as makeTemplate,
  endProject as end,
  giveTaskBack as giveBack,
  setTaskDone,
  takeTask as take,
  tickTaskStep as tick,
} from '@/data/projects'
import { getRole, listOwnCommunities } from '@/data/teams'
import {
  COMMUNITY_QUESTION,
  notifyReviewers,
  readApplication,
  ROLE_QUESTION,
} from '@/lib/applications'
import { syncRolesLogged } from '@/lib/discord'
import { forgetGroupInviteTo } from '@/lib/group-invite'
import { emailTeam, tellAdminsOfRequest } from '@/lib/hub'
import { NO_LONGER, sendBack } from '@/lib/kept'
import {
  groupPath,
  helloPath,
  managePath,
  pageAfterSignIn,
  START_A_GROUP_SLUG,
  taskPath,
} from '@/lib/links'
import { readResult } from '@/lib/manage'
import { readProject, readTemplate } from '@/lib/projects'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'

// What a volunteer does in a project or a team from its page (the project ",create hub v2",
// Spec 12, 14; P 15, 17): join, apply, leave and withdraw; a project's tasks, a task for
// everyone's own done mark among them; and, for a project, creating it (with the request to
// list it) and ending it; a later
// request to list it is sent from its Manage (since 2026-11-29); and an admin's creating a
// template, which the same form's pieces ask (since 2026-11-29). What only a team has
// (creating a community, its application to become a local group) is app/teams/actions.ts.
// Each changes what other pages show too (the cards of Projects): `revalidatePath` makes the
// browser fetch every page afresh, also on the way back. A form with text that is not saved
// comes back as it was sent, saying why (`sendBack` in lib/kept.ts), and so does what was
// typed beside a button that is no Save: a task's result, below its steps and above "Give this
// task back" (since 2026-11-29). Whoever manages a project marks its tasks for people done from
// its page's list too (since 2026-12-09).

/**
 * The Join button of what anybody joins (rule 7): in at once. An invitation to it, below the
 * top bar, whose Join this is too, is done with (rule 52). A local circle's page then offers to
 * introduce oneself in its channel (`helloPath`); Join where its channel's box stands for
 * whoever only reads it (rule 56) leads back there (`back`), now with the box, and Join on a
 * team's role's page back to the role (rule 73).
 */
export async function join(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const group = await joinOpen(person, oneLine(formData.get('slug')))
  if (group) {
    // A member from here on: their Discord role begins, where the group carries one.
    after(() => syncRolesLogged(person.id))
    await forgetGroupInviteTo(group.slug)
  }
  revalidatePath('/', 'layout')
  const back = formData.get('back')
  if (group && back) redirect(pageAfterSignIn(oneLine(back)))
  redirect(!group ? '/' : group.kind === 'local_community' ? helloPath(group) : groupPath(group))
}

/**
 * Join, which an admin has on what others apply to and they are no member of (rule 17), below
 * the top bar too, where it is done with an invitation to it (rule 52), and on a team's role's
 * page, back to which it leads (`back`).
 */
export async function joinAsAdmin(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const group = await admitAdmin(person, oneLine(formData.get('slug')))
  if (group) {
    // A member from here on: their Discord role begins.
    after(() => syncRolesLogged(person.id))
    await forgetGroupInviteTo(group.slug)
  }
  revalidatePath('/', 'layout')
  const back = formData.get('back')
  if (group && back) redirect(pageAfterSignIn(oneLine(back)))
  redirect(group ? groupPath(group) : '/')
}

/**
 * "Send application", on an apply page (rule 12): the application waits, whoever reviews it is
 * told after the response, and the page of what was applied to says what follows. One that
 * cannot be sent because the person is in it or waits already (the same form sent twice), or
 * leads it, goes to that page as it is; one that it no longer takes (it has ended, say) comes
 * back as it was written. One to lead a local group keeps, among its answers, the local
 * community it names, if it is one of the person's (Spec 15); one to a team that was begun on
 * the page of one of its roles keeps the role's name, first of all (rule 73). One to a team
 * whose invite link
 * the person opened is done with that invitation, as Join is (rule 52).
 */
export async function sendApplication(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const group = await getGroup(person, oneLine(formData.get('slug')))
  if (!group) redirect('/')
  const why: string[] = []
  const written = readApplication(group, formData, why)
  if (!written) return sendBack(person, formData, why)
  const named = oneLine(formData.get('community'))
  const community =
    group.slug === START_A_GROUP_SLUG && named
      ? (await listOwnCommunities(person)).find(({ id }) => id === named)
      : undefined
  const roleId = oneLine(formData.get('role'))
  const role = roleId ? await getRole(person, group.slug, roleId) : null
  const answers = [
    ...(role ? [{ question: ROLE_QUESTION, answer: role.name }] : []),
    ...written.answers,
    ...(community ? [{ question: COMMUNITY_QUESTION, answer: community.name }] : []),
  ]
  const application = await applyTo(person, group.id, written.text, answers)
  if (application) {
    after(() => notifyReviewers(application))
    await forgetGroupInviteTo(group.slug)
  }
  if (!application) {
    const now = await getGroup(person, group.slug)
    const there = now?.membership === 'pending' || now?.membership === 'member'
    if (!there) return sendBack(person, formData, ['It takes no applications now.'])
  }
  revalidatePath('/', 'layout')
  redirect(groupPath(group))
}

/**
 * Leave and Withdraw (rule 21), on the page of what the person is in or waits on: out, and back
 * to that page, where Apply (or Join) stands again.
 */
async function leaveAs(formData: FormData, status: 'pending' | 'member'): Promise<never> {
  const person = await requireInHub()
  const group = await leave(person, oneLine(formData.get('slug')), status)
  // A member's Discord role ends with the membership; an application that waits has none.
  if (group && status === 'member') after(() => syncRolesLogged(person.id))
  revalidatePath('/', 'layout')
  redirect(group ? groupPath(group) : '/')
}

/** Leave, at the foot of the page of a project or a team the person is a member of. */
export async function leaveGroup(formData: FormData): Promise<void> {
  await leaveAs(formData, 'member')
}

/** Withdraw, below an application that waits. */
export async function withdrawApplication(formData: FormData): Promise<void> {
  await leaveAs(formData, 'pending')
}

async function mark(formData: FormData, done: boolean): Promise<never> {
  const person = await requireInHub()
  const task = await setOwnDone(person, oneLine(formData.get('task')), done)
  revalidatePath('/', 'layout')
  redirect(task ? taskPath(task, task.number) : '/')
}

/** Mark done, on a task for everyone's page: done for the person alone (rule 8). */
export async function markDone(formData: FormData): Promise<void> {
  await mark(formData, true)
}

/** Undo, on the page of a task for everyone that the person marked done. */
export async function undoDone(formData: FormData): Promise<void> {
  await mark(formData, false)
}

/**
 * "Claim this task", on the page of a task of a project the person is in that needs more people
 * (rule 36): back to its page, which once asks them to book the time for it (`?taken=1`).
 */
export async function takeTask(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const task = await take(person, oneLine(formData.get('task')))
  revalidatePath('/', 'layout')
  redirect(task ? `${taskPath(task, task.number)}?taken=1` : '/')
}

/**
 * What was typed into "Where is the result?" and not yet sent, of a button of its form that is
 * not Mark done: it comes back to the task's page with it (`to`), in its field, or, where the
 * person no longer has the task, to copy (since 2026-11-29: no button beside a text takes it
 * away). Where the button did nothing (`done` false), the page says so. Nothing comes back of a
 * form without a result, as of a step's form of its own (a task's step's, ticked).
 */
async function keepResult(
  person: Person,
  formData: FormData,
  done: boolean,
  to: string,
): Promise<void> {
  if (!readResult(formData.get('result'))) return
  await sendBack(person, formData, done ? [] : [NO_LONGER], done ? to : undefined)
}

/**
 * "Give this task back", beside Mark done on the page of the person's own task (rule 36; the
 * vault's project ",get protest project template live on the hub", Spec 11.1): their place on
 * it is free again, and back to its page, where "Claim this task" stands again, with what was
 * typed of its result to copy (`keepResult`).
 */
export async function giveTaskBack(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const task = await giveBack(person, oneLine(formData.get('task')))
  revalidatePath('/', 'layout')
  const page = task ? taskPath(task, task.number) : '/'
  await keepResult(person, formData, task !== null, page)
  redirect(page)
}

async function markTask(formData: FormData, done: boolean): Promise<never> {
  const person = await requireInHub()
  // A task is done with where its result is (the vault's project ",get protest project
  // template live on the hub", Spec 11): one that is not saved comes back, to copy.
  const result = done ? readResult(formData.get('result')) : null
  if (done && !result) return sendBack(person, formData, ['“Where is the result?” has no answer.'])
  const task = await setTaskDone(person, oneLine(formData.get('task')), done, result)
  if (!task && done) {
    return sendBack(person, formData, ['You can no longer mark this task done.'])
  }
  revalidatePath('/', 'layout')
  redirect(task ? taskPath(task, task.number) : '/')
}

/** Mark done, with where the result is, on the page of the person's own task. */
export async function markTaskDone(formData: FormData): Promise<void> {
  await markTask(formData, true)
}

/** Undo, on the page of the person's own task that is done. */
export async function undoTaskDone(formData: FormData): Promise<void> {
  await markTask(formData, false)
}

/**
 * Mark done, on a task's line in its project's list, for whoever manages the project (rule 45;
 * since 2026-12-09, Matilda's ask in the vault's item "add a Mark as done button to the task
 * list of a hub project"): done as Done in its form makes it, with no result, and back to the
 * list. Undone, as before, in that form.
 */
export async function markListedTaskDone(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const project = await updateTask(person, oneLine(formData.get('task')), { done: true })
  revalidatePath('/', 'layout')
  redirect(project ? `${groupPath(project)}#tasks` : '/')
}

/**
 * A step of a task, pressed on the task's page: ticked, or unticked again (`done`; rules 36 and
 * 45; the vault's project ",get protest project template live on the hub", Spec 17), and back
 * to the task's steps, with what was typed of its result beside them (`keepResult`).
 */
async function tickStep(formData: FormData, stepId: string, done: boolean): Promise<never> {
  const person = await requireInHub()
  const task = await tick(person, oneLine(stepId), done)
  revalidatePath('/', 'layout')
  const steps = task ? `${taskPath(task, task.number)}#steps` : '/'
  await keepResult(person, formData, task !== null, steps)
  redirect(steps)
}

/** A step pressed where it is a form of its own: whoever has no result to write there. */
export async function tickTaskStep(formData: FormData): Promise<void> {
  await tickStep(formData, oneLine(formData.get('step')), formData.get('done') === 'on')
}

/**
 * A step pressed where it is a button of the form of the task's result, above that field,
 * bound to the step and to whether it is ticked by it (since 2026-11-29).
 */
export async function tickTaskStepOf(
  stepId: string,
  done: boolean,
  formData: FormData,
): Promise<void> {
  await tickStep(formData, stepId, done === true)
}

/**
 * "Create project" (rule 33): the project exists, and its page opens. With "List it for
 * everyone" ticked the request waits, and the admins are told (Spec 19). As a team's project,
 * the team's other members are emailed of it (rule 65; since 2026-12-01), once, and the page
 * says to how many.
 */
export async function createProject(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const why: string[] = []
  const read = readProject(formData, why)
  if (!read) return sendBack(person, formData, why)
  const project = await create(person, read)
  if (!project) {
    return sendBack(person, formData, ['The template or the team you picked is not yours to use.'])
  }
  if (read.list && !read.team) after(() => tellAdminsOfRequest('listing'))
  const emailed = read.team ? await emailTeam(person, project.id) : 0
  revalidatePath('/', 'layout')
  redirect(`${groupPath(project)}${emailed > 0 ? `?emailed=${emailed}` : ''}`)
}

/**
 * "Create template", on "Create a template" from Resources (rule 47; since 2026-11-29): the
 * template exists, hidden, and its Manage opens, where its tasks are added. Whoever is
 * no admin (any more) finds what they typed to copy.
 */
export async function createTemplate(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const why: string[] = []
  const read = readTemplate(formData, why)
  if (!read) return sendBack(person, formData, why)
  const template = await makeTemplate(person, read)
  if (!template) return sendBack(person, formData, ['Only admins create templates.'])
  revalidatePath('/', 'layout')
  redirect(managePath(template))
}

/** "Set to Done" and "Set to Cancelled", below "End project" (rule 35): a past project. */
export async function endProject(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const how = oneLine(formData.get('how'))
  const slug = oneLine(formData.get('slug'))
  const project = how === 'done' || how === 'cancelled' ? await end(person, slug, how) : null
  revalidatePath('/', 'layout')
  redirect(project ? groupPath(project) : '/')
}
