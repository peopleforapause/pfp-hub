'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { addGroup } from '@/data/manage'
import type { Person } from '@/data/people'
import { applyForRole, claimRole, giveRoleBack, withdrawFromRole } from '@/data/roles'
import { createCommunity, createSubTeam, getRole, getTeam, requestLocalGroup } from '@/data/teams'
import { notifyRoleReviewers } from '@/lib/applications'
import { syncRolesLogged } from '@/lib/discord'
import { forgetGroupInvite } from '@/lib/group-invite'
import { tellAdminsOfNewGroup, tellAdminsOfRequest } from '@/lib/hub'
import { NO_LONGER, sendBack } from '@/lib/kept'
import { groupPath, helloPath, pageAfterSignIn, rolePath } from '@/lib/links'
import { addedBy, readContent, readNewSettings } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { readCommunity, readLocalGroupRequest, readSubTeam } from '@/lib/teams'
import { lines, oneLine } from '@/lib/text'

// What only a team has (the project ",create hub v2", Spec 14.8, 15, 18, 19; P 18, 19): an
// admin's adding a national team or local group, creating a local community, a community's
// application to become a local group, saying no to a local group's invitation (rule 52), and
// what its members do with its roles (rule 73). Joining, applying, leaving and withdrawing are
// app/projects/actions.ts, for projects and teams alike. A form that is not saved comes back
// as it was sent, saying why (`sendBack` in lib/kept.ts).

/**
 * "Start local circle" (rule 42): a local circle exists, its creator is in it,
 * and its page opens, with the box that leads them to its channel to introduce themselves
 * (`helloPath`). Every admin is emailed after the response (Spec 19), once: not for the
 * same form sent twice. It gets no Discord role or channel (Spec 17.3).
 */
export async function createLocalCommunity(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const why: string[] = []
  const read = readCommunity(formData, why)
  if (!read) return sendBack(person, formData, why)
  const community = await createCommunity(person, read)
  if (!community) return sendBack(person, formData, [NO_LONGER])
  if (community.created) after(() => tellAdminsOfNewGroup(person, community))
  revalidatePath('/', 'layout')
  redirect(helloPath(community))
}

/**
 * "Send application", of a community's application to become a local group (rule 43): the
 * request waits, and the admins are told (Spec 19).
 */
export async function askLocalGroup(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const community = { kind: 'local_community' as const, slug: oneLine(formData.get('slug')) }
  const why: string[] = []
  const read = readLocalGroupRequest(formData, why)
  if (!read) return sendBack(person, formData, why)
  if (await requestLocalGroup(person, community.slug, read.leadId, read.text)) {
    after(() => tellAdminsOfRequest('local_group'))
  } else if ((await getTeam(person, community.slug))?.becoming === 'open') {
    // Not sent twice, nor another member's that waits, which the group's page says: whoever
    // was named has left the group meanwhile.
    return sendBack(person, formData, ['Whoever you named to lead it is no longer in the group.'])
  }
  revalidatePath('/', 'layout')
  redirect(groupPath(community))
}

/**
 * "Not now", beside the invitation to a team below the top bar (rule 52): it is
 * forgotten, and the page it stood on (`back`, a page of the hub) shows again, without it.
 */
export async function dismissGroupInvite(formData: FormData): Promise<void> {
  await requireInHub()
  await forgetGroupInvite()
  revalidatePath('/', 'layout')
  redirect(pageAfterSignIn(oneLine(formData.get('back'))))
}

/** The role that a form of its page is of: its id, and its team as its address names it. */
const roleOf = (formData: FormData) => ({
  team: { slug: oneLine(formData.get('slug')) },
  id: oneLine(formData.get('role')),
})

/**
 * "Claim this role", "Give this role back" and "Withdraw", on a role's page (rule 73), each back to
 * that page, at its team's address of now, which shows what is so now: also where nothing
 * changed, as somebody else claimed it first.
 */
async function onRole(
  formData: FormData,
  act: (person: Person, roleId: string) => Promise<{ slug: string } | null>,
): Promise<never> {
  const person = await requireInHub()
  const { team, id } = roleOf(formData)
  const done = await act(person, id)
  revalidatePath('/', 'layout')
  redirect(rolePath(done ?? team, id))
}

/** "Claim this role": they hold it, which the team's channel says. */
export async function claim(formData: FormData): Promise<void> {
  await onRole(formData, claimRole)
}

/** "Give back", below "Give this role back": they hold it no more, which the channel says too. */
export async function giveBack(formData: FormData): Promise<void> {
  await onRole(formData, giveRoleBack)
}

/** "Withdraw", below what follows a sent application for a role: it is gone; nobody is told. */
export async function withdraw(formData: FormData): Promise<void> {
  await onRole(formData, withdrawFromRole)
}

/**
 * "Send application", of a role's own (rule 73), with a text or without one: it waits, whoever
 * reviews the team's applications is told after the response, and the role's page says what
 * follows. The same form
 * sent twice goes to that page as it is; one that the role no longer takes (somebody else has it,
 * say) comes back as it was written.
 */
export async function sendRoleApplication(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const { team, id } = roleOf(formData)
  const applied = await applyForRole(person, id, lines(formData.get('text')))
  if (applied) after(() => notifyRoleReviewers(applied))
  else if ((await getRole(person, team.slug, id))?.way !== 'waiting') {
    return sendBack(person, formData, ['This role takes no applications now.'])
  }
  revalidatePath('/', 'layout')
  redirect(rolePath(applied?.group ?? team, id))
}

/**
 * "Create national team", or "Create" of a local circle or group, of an admin's form of a new
 * team (the project ",create hub v2", Spec 18; app/teams/new/page.tsx at `?kind=`): an admin's,
 * by the data-access module's rule 11. Nothing of it is there before; then on to its page.
 * Nothing of it goes on Discord (since 2026-12-01): it talks in its channel in Messages.
 */
export async function createTeam(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const adding = addedBy(formData)
  if (!adding) redirect('/teams')
  const why: string[] = []
  const content = readContent(adding, formData, undefined, why)
  if (!content) return sendBack(person, formData, why)
  const group = await addGroup(person, adding, content, readNewSettings(formData))
  if (!group) return sendBack(person, formData, [NO_LONGER])
  revalidatePath('/', 'layout')
  redirect(groupPath(group))
}

/**
 * "Create sub-team" (rule 76), of the form on a national team's or a local group's page for its
 * lead and admins: the sub-team exists, led by whoever made it, a member of it and of its parent,
 * and its page opens. Nobody is emailed: its people join it from there.
 */
export async function createSubTeamOf(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const why: string[] = []
  const read = readSubTeam(formData, why)
  if (!read) return sendBack(person, formData, why)
  const made = await createSubTeam(person, oneLine(formData.get('parent')), read)
  if (!made) return sendBack(person, formData, [NO_LONGER])
  // An admin who was not in the parent is in it now, whose Discord role begins (rule 76).
  after(() => syncRolesLogged(person.id))
  revalidatePath('/', 'layout')
  redirect(groupPath(made))
}
