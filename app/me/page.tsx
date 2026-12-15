import Link from 'next/link'
import { notFound } from 'next/navigation'
import { signOut } from '@/app/sign-in/actions'
import { ConnectDiscord, DiscordConsent, DiscordNotice } from '@/components/discord'
import { EmailList } from '@/components/email-settings'
import { HubFrame } from '@/components/hub-frame'
import { ProfileView } from '@/components/profile'
import { Block, button, quietAction } from '@/components/ui'
import { canConnectDiscord } from '@/data/discord'
import { listEmailSettings } from '@/data/messages'
import { getProfile } from '@/data/profiles'
import { ownEventEmails } from '@/data/events'
import { ownProjectEmails } from '@/data/projects'
import { hasMessaging, isAdmin } from '@/data/rules'
import { hubToday } from '@/lib/days'
import { discordOn } from '@/lib/discord'
import { requireInHub } from '@/lib/session'
import { saveEmails, seeAsMember } from './actions'

// Your profile (the project ",create hub v2", Spec 16; P 20), from your initials in the top
// bar: as others see it, with your teams and the applications to teams that wait, and Edit;
// for whoever has messaging, below it "Email me about", what each of their conversations
// emails them (the vault's project ",implement messaging in the hub", Spec 16; its prototype's
// screen 24), and for whoever is in a team, with messaging or without, whether its new projects
// are emailed (rule 65; Simon, 2026-12-09: the link in such an email alone brings none back),
// and for whoever is in a team or a project, whether their new events are (rule 72; since
// 2026-12-11, Simon's ask).
// Whoever has not connected Discord gets "Connect Discord" here (rule 15: everyone in the hub
// may), but whoever has messaging (rule 55), who connects on the page of a team or a project
// that is linked to Discord (Simon, 2026-12-01: "connect discord only on the projects that are
// still linked to discord"); once connected, the profile shows the Discord name. Signing out is
// here as well, and the way to delete your account (rule 20); and for an admin "See the hub as a
// member", which shows them the hub in this browser as a member sees it (rule 75).
export default async function OwnProfilePage({ searchParams }: PageProps<'/me'>) {
  const person = await requireInHub()
  const profile = await getProfile(person, person.id)
  if (!profile) notFound()
  const connects =
    discordOn() &&
    person.discordUserId === null &&
    canConnectDiscord(person) &&
    !hasMessaging(person)
  const [emails, projects, events] = await Promise.all([
    listEmailSettings(person),
    ownProjectEmails(person),
    ownEventEmails(person),
  ])
  const { discord, emails: saved } = await searchParams

  return (
    <HubFrame person={person}>
      <ProfileView
        profile={profile}
        own
        miles={null}
        today={hubToday()}
        action={connects && <ConnectDiscord back="/me" />}
        notice={
          <>
            {connects && <DiscordConsent />}
            <DiscordNotice status={discord} />
          </>
        }
      />
      {((emails && emails.length > 0) || projects !== null || events !== null) && (
        <Block title="Email me about" id="email" testId="email-settings">
          {saved === 'saved' && (
            <p role="status" className="mb-4 font-bold" data-testid="emails-saved">
              Saved.
            </p>
          )}
          <EmailList rows={emails ?? []} projects={projects} events={events} action={saveEmails} />
        </Block>
      )}
      <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line pt-6">
        <Link href="/me/edit" className={button.primary} data-testid="edit-profile">
          Edit
        </Link>
        <form action={signOut}>
          <button className={`${quietAction} min-h-11`} data-testid="sign-out">
            Sign out
          </button>
        </form>
        {isAdmin(person) && (
          <form action={seeAsMember}>
            <button className={button.tool} data-testid="see-as-member">
              See the hub as a member
            </button>
          </form>
        )}
        <Link href="/me/delete" className={`${quietAction} ml-auto`} data-testid="delete-account">
          Delete account
        </Link>
      </div>
    </HubFrame>
  )
}
