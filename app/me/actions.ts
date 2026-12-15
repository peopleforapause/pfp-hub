'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { deleteOwnAccount, ownAccount } from '@/data/deletion'
import { dropStored } from '@/data/files'
import { setEventEmails } from '@/data/events'
import { setEmailSetting } from '@/data/messages'
import { updateOwnProfile } from '@/data/profiles'
import { setProjectEmails } from '@/data/projects'
import { isAdmin } from '@/data/rules'
import { auth } from '@/lib/auth'
import { deletionRecord, eraseTraces, tracesOf, type Traces } from '@/lib/deletion'
import { sendBack } from '@/lib/kept'
import { pageAfterSignIn } from '@/lib/links'
import { readEmailChanges } from '@/lib/messages'
import { readProfile } from '@/lib/profile'
import {
  requireInHub,
  requirePerson,
  seesAsMember,
  sessionHeaders,
  setMemberView,
} from '@/lib/session'
import { oneLine } from '@/lib/text'

/**
 * The form of your profile (P 20): your name, ZIP code and answers. Without a tag picked, which
 * the browser cannot ask for, the rest is saved, the tags stay as they were, and the form
 * comes back saying so; one that is not saved comes back as it was sent (lib/kept.ts).
 */
export async function saveProfile(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const why: string[] = []
  const profile = readProfile(formData, why)
  if (!profile) return sendBack(person, formData, why)
  const { interests, ...rest } = profile
  await updateOwnProfile(person, interests.length > 0 ? profile : rest)
  revalidatePath('/', 'layout')
  redirect(interests.length > 0 ? '/me' : '/me/edit?error=1')
}

/**
 * "Delete my account" (rule 20), in the hub or before acceptance: the hub's Discord roles on
 * the person's Discord account first (lib/deletion.ts), then their row with everything that hangs
 * on it, then the cookie. They stay on the newsletter, which has its own way out (the project
 * ",create hub v2", Spec 6): MailerLite is not asked. If Discord fails, the account stays, and
 * the page says to try again. An admin or a lead is sent back to the page, which says why.
 */
export async function deleteAccount(): Promise<void> {
  const person = await requirePerson()
  const account = await ownAccount(person)
  if (!account || account.isAdmin || account.leads.length > 0) redirect('/me/delete')
  let traces: Traces
  try {
    traces = await tracesOf(account, account.email, { newsletter: false })
    await eraseTraces(account, traces)
  } catch (error) {
    console.error('[delete-account] Discord failed; the account stays', error)
    redirect('/me/delete?error=1')
  }
  if (!(await deleteOwnAccount(person))) redirect('/me/delete')
  console.log(deletionRecord('delete-account', person.id, traces))
  // The files they uploaded and never sent went with them (rule 70): their bytes too.
  after(() => dropStored().catch((error: unknown) => console.error('[files] dropping', error)))
  // The session went with the row; this takes the cookie away too.
  await auth().api.signOut({ headers: await sessionHeaders() })
  revalidatePath('/', 'layout')
  redirect('/sign-in?deleted=1')
}

/**
 * "Email me about" on your profile (the vault's project ",implement messaging in the hub", Spec
 * 16; the prototype's screen 24): each line whose select you changed is emailed as you set it,
 * for what is written from now on; what you left as it showed stays as it was, and is stored
 * nowhere where it was the default. Likewise whether a new project of a team of yours is
 * emailed (rule 65), and whether a new event of a team or a project of yours is (rule 72), where
 * you changed it: "No", and "Yes" to have them again.
 */
export async function saveEmails(formData: FormData): Promise<void> {
  const person = await requireInHub()
  for (const [of, line, frequency] of readEmailChanges(formData)) {
    await setEmailSetting(person, of, line, frequency)
  }
  const projects = oneLine(formData.get('projects'))
  if (projects && projects !== oneLine(formData.get('was:projects'))) {
    await setProjectEmails(person, projects === 'on')
  }
  const events = oneLine(formData.get('events'))
  if (events && events !== oneLine(formData.get('was:events'))) {
    await setEventEmails(person, events === 'on')
  }
  revalidatePath('/', 'layout')
  redirect('/me?emails=saved#email')
}

/**
 * "See the hub as a member", on an admin's own profile (rule 75): this browser shows them the hub
 * as a member sees it from now on, starting with this page. For anybody else it does nothing.
 */
export async function seeAsMember(): Promise<void> {
  const person = await requireInHub()
  if (isAdmin(person)) await setMemberView(true)
  revalidatePath('/', 'layout')
  redirect('/me')
}

/**
 * "Back to admin", in the bar of every page while an admin sees the hub as a member (rule 75):
 * the page it stood on (`back`) again, as the admin sees it. It counts only for an admin by the
 * database, who alone has the bar: for anybody else it changes nothing.
 */
export async function backToAdmin(formData: FormData): Promise<void> {
  await requirePerson()
  if (await seesAsMember()) await setMemberView(false)
  revalidatePath('/', 'layout')
  redirect(pageAfterSignIn(oneLine(formData.get('back'))))
}
