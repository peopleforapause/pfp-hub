import Link from 'next/link'
import { FormActions, FormCard } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { NameField, ZipField } from '@/components/profile'
import { Crumb } from '@/components/crumb'
import { button, PageHead, PrivacyLink, quietAction } from '@/components/ui'
import { ApplicationFields } from '@/components/way-in'
import { isNamedShort } from '@/data/profiles'
import { keptFor } from '@/lib/kept'
import { requireInHub } from '@/lib/session'
import { saveProfile } from '../actions'

// The form of your profile (P 20), behind Edit: your name, with what members see of it, and ZIP
// code, and what the application asked that you may change later: about you, why, the interests with "Something
// else", the experience and the hours a week. Not whether you have been to an event, or how you
// heard about us, which were for whoever reviewed it. A form that was not saved comes back as it was sent (`?kept=`,
// lib/kept.ts); one without a tag picked is saved but for the tags, and says so (`?error=`).
export default async function EditProfilePage({ searchParams }: PageProps<'/me/edit'>) {
  const person = await requireInHub()
  const { error, kept: keptId } = await searchParams
  const kept = keptFor(person, keptId)

  return (
    <HubFrame person={person}>
      <Crumb href="/me">Your profile</Crumb>
      <PageHead title="Edit your profile" />
      <FormCard
        action={saveProfile}
        notice={error ? 'Pick at least one thing you’d like to help with.' : undefined}
        kept={kept}
        testId="profile-form"
      >
        <NameField defaultValue={person.name} kept={kept} short={await isNamedShort(person)} />
        <ZipField defaultValue={person.zip ?? ''} kept={kept} />
        <ApplicationFields person={person} application={false} kept={kept} />
        <FormActions>
          <button className={button.primary} data-testid="save-profile">
            Save
          </button>
          <Link href="/me" className={`${quietAction} px-1.5`}>
            Cancel
          </Link>
          <PrivacyLink />
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}
