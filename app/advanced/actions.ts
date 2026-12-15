'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { pickStarterTemplates, STARTER_PICKS } from '@/data/projects'
import { changed } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'

/**
 * Save of "Default templates for new local circles", and of "… for new local groups", on
 * Advanced (rule 67; `which`, the form's hidden field): of the templates the form showed, each
 * named by its mark (`was.<address>`: `Marks`), every box that was changed in it picks its
 * template for the local teams of that kind made from now on, or unpicks it; the others stay as
 * another admin may have left them meanwhile. Who may is the data-access module's: for anybody
 * but an admin nothing changes, and Advanced is no page of theirs.
 */
export async function saveStarterTemplates(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const which = oneLine(formData.get('which')) === 'groups' ? 'groups' : 'circles'
  const shown = [...formData.keys()].flatMap((key) =>
    key.startsWith('was.') ? [key.slice('was.'.length)] : [],
  )
  const ticked = Object.fromEntries(
    shown.map((slug) => [slug, oneLine(formData.get(`pick.${slug}`)) === 'on']),
  )
  const saved =
    which in STARTER_PICKS && (await pickStarterTemplates(person, which, changed(ticked, formData)))
  if (saved) revalidatePath('/', 'layout')
  redirect(saved ? `/advanced?saved=${which}` : '/advanced')
}
