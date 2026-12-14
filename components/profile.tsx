import Link from 'next/link'
import type { ReactNode } from 'react'
import type { Profile } from '@/data/profiles'
import { firstNameOf } from '@/lib/format'
import type { Kept } from '@/lib/kept'
import { TEAM_ACCESS } from '@/lib/kinds'
import { groupPath } from '@/lib/links'
import { heardLabels } from '@/lib/profile'
import { TextField } from './form'
import { KIND } from './group-cards'
import { Facts, Initials, Interests, StandingChip } from './person'
import { Block, PageHead, textLink } from './ui'

// A profile (the project ",create hub v2", Spec 16; P 20), one's own and anybody's, and the
// fields of name and ZIP code; the form of one's profile asks the application's questions
// (`ApplicationFields` in components/way-in.tsx).

/**
 * Today's profile with the town in place of the state, what the map's list of people says
 * beside a name ("Trial member", "Member" or "Admin", and "Group lead" or "Team lead") as the
 * red chip beside the name, and below its facts the answers: about, why, the interests as tags
 * with "Something else", the experience; then the teams, linked. `miles` from the reader,
 * none on one's own; `action` stands beside the name and `notice` below the facts: "Connect
 * Discord" on one's own profile, and how it ended. Among the facts, for admins, the email
 * address and how they heard about us, which the profile has for them alone (data/profiles.ts).
 */
export function ProfileView({
  profile,
  own,
  miles,
  today,
  action,
  notice,
}: {
  profile: Profile
  own: boolean
  miles: number | null
  today: string
  action?: ReactNode
  notice?: ReactNode
}) {
  const first = own ? null : firstNameOf(profile.name)
  const question = 'mt-4 font-sans text-[17px] font-bold sm:text-lg'
  const helps = profile.interests.length > 0 || profile.wantedWork
  return (
    <>
      <PageHead
        title={profile.name}
        badge={<StandingChip person={profile} />}
        action={action}
        before={
          <Initials name={profile.name} className="size-16 text-2xl sm:size-[84px] sm:text-3xl" />
        }
      >
        <ul
          className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[15px] font-medium"
          data-testid="facts"
        >
          <Facts
            person={profile}
            miles={miles}
            today={today}
            email={profile.email}
            heard={heardLabels(profile)}
          />
        </ul>
        {notice}
      </PageHead>

      {(profile.about || profile.whyAiRisk || helps || profile.experience) && (
        <Block title={first ? `About ${first}` : 'About you'} testId="profile-about">
          <div className="prose">
            {profile.about && <p className="whitespace-pre-line">{profile.about}</p>}
            {profile.whyAiRisk && (
              <>
                <p className={question}>
                  {first ? `Why ${first} cares about AI risk` : 'Why you care about AI risk'}
                </p>
                <p className="whitespace-pre-line">{profile.whyAiRisk}</p>
              </>
            )}
          </div>
          {helps && (
            <>
              <p className={`${question} mb-2.5`}>
                {first ? `What ${first} would like to help with` : 'What you’d like to help with'}
              </p>
              <Interests interests={profile.interests} />
              {profile.wantedWork && (
                <p className="prose mt-2.5" data-testid="something-else">
                  {profile.wantedWork}
                </p>
              )}
            </>
          )}
          {profile.experience && (
            <div className="prose">
              <p className={question}>
                {first ? `${first}’s relevant experience` : 'Your relevant experience'}
              </p>
              <p className="whitespace-pre-line" data-testid="experience">
                {profile.experience}
              </p>
            </div>
          )}
        </Block>
      )}

      {profile.teams.length > 0 && (
        <Block title={own ? 'Your teams' : 'Teams'} testId="profile-teams">
          <ul className="flex flex-col gap-2">
            {profile.teams.map((team) => (
              <li key={team.slug} className="flex flex-wrap items-baseline gap-x-3">
                <Link href={groupPath(team)} className={textLink}>
                  {team.name}
                </Link>
                <span className="text-[15px] text-muted">
                  {KIND[team.kind]} · {TEAM_ACCESS[team.access]}
                </span>
              </li>
            ))}
          </ul>
        </Block>
      )}
    </>
  )
}

/**
 * What someone answered of the onboarding's questions of why and what work (v1's Spec 6), each
 * under its question: on an application in Manage. Whoever onboarded before they were
 * required may have left them empty. `first` is their first name; null where they are the one
 * who reads it.
 */
export function MoreAnswers({
  person,
  first,
}: {
  person: { whyAiRisk: string | null; wantedWork: string | null }
  first: string | null
}) {
  const answers = [
    {
      of: 'why',
      question: first ? `Why ${first} cares about AI risk` : 'Why you care about AI risk',
      answer: person.whyAiRisk,
    },
    {
      of: 'work',
      question: first ? `What ${first} might want to do` : 'What you might want to do',
      answer: person.wantedWork,
    },
  ]
  return answers.map(
    ({ of, question, answer }) =>
      answer && (
        <div key={of} className="mt-4" data-testid={`answer-${of}`}>
          <p className="font-sans font-bold">{question}</p>
          <p className="whitespace-pre-line">{answer}</p>
        </div>
      ),
  )
}

/**
 * The fields of name and ZIP code; as they were typed, of a form that came back (`kept`). A
 * name longer than `NAME_MAX` (lib/text.ts) its form's reader refuses, and the form comes back
 * as it was typed; but a signup's, whose field takes no more (`maxLength`), as the website's.
 * `short`: the line on who reads the name whole, on the form of one's profile, for whoever it
 * holds for (rule 6, `isNamedShort`). It is an exception to `CLAUDE.md`, rule 5: Simon asked for
 * it, and these are his words (the hub's feedback of 2026-12-12).
 */
export function NameField({
  defaultValue,
  kept,
  maxLength,
  short,
}: {
  defaultValue: string
  kept?: Kept | null
  maxLength?: number
  short?: boolean
}) {
  return (
    <TextField
      name="name"
      label="Name"
      note={
        short &&
        'Members in the hub see only your first name and the first letter of your last name. Please still enter your full name here.'
      }
      defaultValue={defaultValue}
      kept={kept}
      required
      autoComplete="name"
      maxLength={maxLength}
    />
  )
}

export function ZipField({ defaultValue, kept }: { defaultValue: string; kept?: Kept | null }) {
  return (
    <TextField
      name="zip"
      label="ZIP code"
      defaultValue={defaultValue}
      kept={kept}
      required
      autoComplete="postal-code"
      inputMode="numeric"
      pattern="\d{5}"
      maxLength={5}
    />
  )
}
