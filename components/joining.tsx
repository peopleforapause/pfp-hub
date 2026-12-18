import type { ReactNode } from 'react'
import { withdrawApplication } from '@/app/projects/actions'
import type { Person } from '@/data/people'
import { discordLink } from '@/lib/discord'
import { firstNameOf, listOf } from '@/lib/format'
import { ConnectDiscord, DiscordConsent } from './discord'
import { button, quietAction } from './ui'

// What the page of a project, of a team and of a team's role share (components/project-view.tsx,
// team-view.tsx; app/teams/[slug]/roles): a button that does one thing to what the page is of,
// the quiet lines at its foot, what follows a sent application, and the Discord channel its
// members have.

type Action = (formData: FormData) => Promise<void>

/**
 * A button that does one thing to the project or team at `slug`, or to that team's role with the
 * id `role`: a form of its own. `back`: a page it leads to once it is done.
 */
export function Act({
  action,
  slug,
  role,
  how,
  back,
  className = button.secondary,
  testId,
  children,
}: {
  action: Action
  slug: string
  role?: string
  how?: string
  back?: string
  className?: string
  testId: string
  children: ReactNode
}) {
  return (
    <form action={action}>
      <input type="hidden" name="slug" value={slug} />
      {role && <input type="hidden" name="role" value={role} />}
      {how && <input type="hidden" name="how" value={how} />}
      {back && <input type="hidden" name="back" value={back} />}
      <button className={className} data-testid={testId}>
        {children}
      </button>
    </form>
  )
}

/** At the foot of the page: a quiet line that opens what it does, so that no click does it alone. */
export function Foot({
  summary,
  testId,
  children,
}: {
  summary: string
  testId: string
  children: ReactNode
}) {
  return (
    <details data-testid={testId}>
      <summary className={quietAction}>{summary}</summary>
      <div className="mt-3 flex flex-col gap-3">{children}</div>
    </details>
  )
}

/**
 * What follows a sent application, until whoever reviews it (`reviewer`, else the core team)
 * has decided, or `line` in its place; and the way back, Withdraw (rule 21): `withdraw`, of an
 * application for the team's role with the id `role` its own (rule 73).
 */
export function Pending({
  slug,
  role,
  withdraw = withdrawApplication,
  reviewer,
  line,
}: {
  slug: string
  role?: string
  withdraw?: Action
  reviewer?: string
  line?: string
}) {
  const who = reviewer ? firstNameOf(reviewer) : 'The core team'
  return (
    <section className="mt-[22px] panel p-[18px] sm:px-6 sm:py-5" data-testid="pending">
      <p>{line ?? `${who} usually reviews applications within two days.`}</p>
      <details className="mt-3" data-testid="withdraw">
        <summary className={quietAction}>Withdraw application</summary>
        <div className="mt-3">
          <Act
            action={withdraw}
            slug={slug}
            role={role}
            className={button.danger}
            testId="withdraw-confirm"
          >
            Withdraw
          </Act>
        </div>
      </details>
    </section>
  )
}

/**
 * The Discord channel a member has (Spec 17), where it has one from before 2026-12-01: a team's
 * own, a project's own where it is listed for everyone, its team's on a team's project. One bar
 * in Discord's blurple: "Connect Discord" with the line on what Discord asks, until the person
 * has connected; then the way to the channel. What has no channel shows no bar, and so offers
 * no "Connect Discord" (lib/kinds.ts, `carriesDiscord`).
 */
export function DiscordBar({
  person,
  channel,
  back,
}: {
  person: Person
  channel: { name: string; channelId: string | null }
  back: string
}) {
  const connected = person.discordUserId !== null
  return (
    <section
      className="mt-[22px] flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-box bg-[#5865F2] px-[18px] py-4 text-white sm:px-6"
      data-testid="discord"
    >
      <div className="min-w-0 flex-1 basis-[260px]">
        <p className="text-xl leading-tight font-extrabold">{channel.name} on Discord</p>
        {!connected && <DiscordConsent className="mt-1 text-white/85" />}
      </div>
      {connected ? (
        <a
          href={discordLink(channel.channelId)}
          target="_blank"
          rel="noopener noreferrer"
          className={`${button.onDiscord} min-w-[150px]`}
          data-testid="open-discord"
        >
          {channel.channelId ? 'Open channel' : 'Open Discord'}
        </a>
      ) : (
        <ConnectDiscord back={back} className={button.onDiscord} />
      )}
    </section>
  )
}

/**
 * Leave, at the foot of the page (rule 21): it opens the button that takes the person out.
 * Its lead leaves only once someone else leads it, and is told how.
 */
export function Leave({
  action,
  what,
  name,
  slug,
  lead,
  admin,
  also = [],
  ask = null,
}: {
  action: Action
  /** "project", "team". */
  what: string
  /** What they lead, where they do (`lead`): the team, or a sub-team of it (rule 76). */
  name: string
  slug: string
  lead: boolean
  admin: boolean
  /** The sub-teams of a team that they leave with it, by name (rule 76). */
  also?: string[]
  /**
   * Of a team whose sub-team they lead, by name, its own lead, who makes another member lead
   * that sub-team (rule 76); null for anything else.
   */
  ask?: string | null
}) {
  return (
    <Foot summary={`Leave ${what}`} testId="leave">
      {lead ? (
        <p data-testid="leave-lead">
          You lead {name}.{' '}
          {admin
            ? 'To leave, name another lead in Manage first.'
            : ask
              ? `Before you can leave, ask ${ask} to make someone else its lead.`
              : 'Before you can leave, someone else has to take over. Write to us with the Feedback button in the corner of this page.'}
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Act action={action} slug={slug} className={button.danger} testId="leave-confirm">
            Leave
          </Act>
          {/* The vault's item "let hub teams have sub-teams, one level deep", Spec 1, as Simon
              agreed it (2026-12-18): Leave names the sub-teams one leaves with the team. */}
          {also.length > 0 && (
            <p className="text-[15px] text-muted" data-testid="leave-also">
              You also leave {listOf(also)}.
            </p>
          )}
        </div>
      )}
    </Foot>
  )
}
