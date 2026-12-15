import { headers } from 'next/headers'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { backToAdmin } from '@/app/me/actions'
import { join, joinAsAdmin } from '@/app/projects/actions'
import { dismissGroupInvite } from '@/app/teams/actions'
import { currentAnnouncements } from '@/data/announcement'
import { countUnread } from '@/data/messages'
import type { Person } from '@/data/people'
import { hasMessaging, hasSigned, inHub } from '@/data/rules'
import { type Invitation, invitedTo } from '@/data/teams'
import { initialsOf } from '@/lib/format'
import { groupInvite } from '@/lib/group-invite'
import { applyPath, ASKED_FOR, groupPath, PRIVACY_URL } from '@/lib/links'
import { seesAsMember } from '@/lib/session'
import { AnnouncementBar } from './announcement'
import { FeedbackButton } from './feedback'
import { Icon } from './icon'
import { Act } from './joining'
import { ThemeSwitch } from './theme-switch'
import { button, quietAction, textLink } from './ui'

/**
 * The tabs of the top bar, in their order, each at its address (P; Spec 21). Map stands where
 * People stood (the vault's task "add a events and groups map", Spec, Tabs and pages): a
 * profile, which the map's panel leads to, stands under it. Messages, last, is for whoever has
 * messaging (rule 55; the vault's project ",implement messaging in the hub", Spec 34): nobody
 * else has the tab.
 */
export const TABS = {
  projects: 'Projects',
  teams: 'Teams',
  map: 'Map',
  resources: 'Resources',
  messages: 'Messages',
} as const
export type Tab = keyof typeof TABS

/**
 * The frame of every page, signed in or not: the top bar and the page's column, `wide` for the
 * card grids, narrow for reading, and none at all for the map (`full`: the page lays out the
 * window's whole width itself, down to the foot, which then spans it too). The bar is sticky, so its red and blue ribbon is in every
 * screenful. The name is navy and red in about equal parts (since 2026-11-28; Matilda: black
 * and red reads as radical), "People for" in blue and "a Pause." in red: "a Pause" is one
 * thing, and a red "Pause." alone leaves the name almost twice as blue. It holds the switch between light and dark at its right end (`ThemeSwitch`; Spec
 * 21.1). Before acceptance it holds the name and the switch alone (Spec 6): whoever is signed
 * out, has signed up, is invited or has applied sees no tab and no announcement. For whoever
 * is in the hub: the four tabs, the one the page belongs to (`tab`) in red, beside the blue of
 * "Volunteer hub" and with no line of its own above the ribbon; their initials, which open
 * their profile, right of the switch; and below the bar each current announcement that an admin
 * made the bar, one line each (components/announcement.tsx), and below them the team
 * whose invite link they opened, to join or not (rule 52; since 2026-11-29). Above them all, on
 * every page, while an admin sees the hub as a member, the bar that says so (rule 75). Whoever is signed in, in
 * the hub or before it, has the feedback button in the bottom right corner (on the map's `full`
 * width its mark alone, as on a phone: the panel reaches that corner). At the foot of
 * every page, at the bottom of the window however short the page, the website's privacy page:
 * small and in grey, so that it draws no eye; it stands on the line of the feedback button, at
 * the other end, so that the button covers nothing. `fill` (Messages, as its prototype has it):
 * the page fills the window below the bar, up to 1280 px wide, and scrolls within itself; the
 * frame then has no foot and no feedback button, and the page places both itself
 * (components/messages/view.tsx), where they cover no box to write in, and gives the tab
 * Messages its count (`unread`), as it reads the list anyway. Every other page counts it here
 * (`countUnread`; the vault's project ",implement messaging in the hub", Spec 31.3), as fresh
 * as the page, but for the thread the page shows itself (`reading`: a task's discussion). The
 * bar keeps its width there, so that no tab moves when one opens Messages. With the Messages
 * tab the bar holds five, in smaller letters on a phone, where five would not fit; the
 * feedback button is "Help & feedback" (components/feedback.tsx).
 */
export async function HubFrame({
  person,
  tab,
  wide = false,
  full = false,
  fill = false,
  unread,
  reading = null,
  children,
}: {
  person: Person | null
  tab?: Tab
  wide?: boolean
  full?: boolean
  fill?: boolean
  /**
   * Beside the tab Messages, on its pages: how many conversations and threads have something
   * unread, which they count of what they read. Any other page leaves it out.
   */
  unread?: number
  /** The thread whose first message has this id, which the page shows itself: it counts not. */
  reading?: string | null
  children: ReactNode
}) {
  // Whoever has not signed the volunteer agreement yet sees its page in the frame of the way in
  // (rule 66): no tab leads anywhere before it.
  const inside = person !== null && inHub(person) && hasSigned(person)
  const messaging = inside && hasMessaging(person)
  const tabs = Object.entries(TABS).filter(([page]) => page !== 'messages' || messaging)
  // The count beside the tab while the announcements are read: the page waits for one of them.
  const [announcements, counted] = await Promise.all([
    inside ? currentAnnouncements(person) : null,
    messaging && unread === undefined ? countUnread(person!, reading) : null,
  ])
  const count = messaging ? (unread ?? counted ?? 0) : 0
  const bar = announcements?.filter((announcement) => announcement.bar) ?? []
  const invite = inside ? await groupInvite() : null
  const invitation = invite ? await invitedTo(person!, invite) : null
  const asMember = await seesAsMember()
  const here = (await headers()).get(ASKED_FOR) ?? '/'
  const column = full ? '' : wide ? 'max-w-[1040px]' : 'max-w-[800px]'
  return (
    <div
      className={fill ? 'flex h-dvh flex-col' : 'flex min-h-dvh flex-col overflow-x-clip'}
      // Whose the drafts of the box are, in this browser (lib/messages.ts, `draftKey`).
      data-reader={messaging ? person!.id : undefined}
    >
      <header className="sticky top-0 z-10 bg-paper">
        <div className="mx-auto flex min-h-14 w-full max-w-[1040px] flex-wrap items-center gap-x-8 px-4 sm:min-h-16 sm:px-6">
          <Link
            href="/"
            className="flex flex-col py-2 sm:flex-row sm:items-baseline sm:gap-3"
            data-testid="home"
          >
            <span className="text-lg font-black tracking-[-0.03em] whitespace-nowrap sm:text-xl">
              <span className="text-blue">People for</span>{' '}
              <span className="text-red">a Pause.</span>
            </span>
            <span className="text-[13px] font-bold whitespace-nowrap text-blue sm:border-l sm:border-line sm:pl-3 sm:text-[15px]">
              Volunteer hub
            </span>
          </Link>
          {inside && (
            <nav
              className="order-last flex w-full justify-between border-t border-line sm:justify-start sm:gap-7 lg:order-none lg:w-auto lg:self-stretch lg:border-t-0"
              data-testid="tabs"
            >
              {tabs.map(([page, label]) => (
                <Link
                  key={page}
                  href={`/${page}`}
                  aria-current={page === tab ? 'page' : undefined}
                  className={`flex items-center py-2.5 font-bold ${
                    messaging
                      ? 'text-[14px] whitespace-nowrap sm:px-1 sm:text-base'
                      : 'px-1 text-base'
                  } ${page === tab ? 'text-red' : 'hover:text-red'}`}
                  data-testid={`tab-${page}`}
                >
                  {label}
                  {page === 'messages' && count > 0 && <UnreadCount count={count} />}
                </Link>
              ))}
            </nav>
          )}
          <div className="ml-auto flex items-center gap-2">
            <ThemeSwitch />
            {inside && (
              <Link
                href="/me"
                className="grid size-[38px] flex-none place-items-center rounded-full bg-ink text-sm font-extrabold text-paper hover:bg-ink-hover"
                title="Your profile"
                aria-label="Your profile"
                data-testid="me"
              >
                {initialsOf(person.name, person.email)}
              </Link>
            )}
          </div>
        </div>
        <div className="h-[5px] bg-[linear-gradient(90deg,var(--color-red)_50%,var(--color-blue)_50%)]" />
      </header>
      {asMember && <MemberViewBar back={here} />}
      {bar.length > 0 && <AnnouncementBar announcements={bar} />}
      {invitation && <GroupInviteBar team={invitation} back={here} />}
      {fill ? (
        <main className="mx-auto flex min-h-0 w-full max-w-[1280px] flex-1">{children}</main>
      ) : (
        <>
          <main
            className={
              full ? 'w-full grow' : `mx-auto w-full grow px-4 pt-6 pb-12 sm:px-6 sm:pt-8 ${column}`
            }
          >
            {children}
          </main>
          <footer className={`mx-auto w-full px-4 pb-6 sm:px-6 sm:pb-8 ${column}`}>
            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 border-t border-line pt-4">
              <PrivacyLink />
            </div>
          </footer>
          {person && <FeedbackButton reader={person.id} compact={full} messaging={messaging} />}
        </>
      )}
    </div>
  )
}

/**
 * The number beside the tab Messages, in red (the vault's project ",create messaging
 * prototype", Spec 9 and its Uncertain choices 2 and 5): the conversations and threads with
 * something unread, on every page.
 */
function UnreadCount({ count }: { count: number }) {
  return (
    <span
      className="ml-1.5 inline-grid min-w-5 place-items-center rounded-full bg-red px-1.5 text-xs leading-5 font-extrabold text-paper"
      data-testid="unread-count"
    >
      {count}
    </span>
  )
}

/** The website's privacy page, small and in grey: at the foot of every page. */
export function PrivacyLink() {
  return (
    <a
      href={PRIVACY_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="text-sm text-muted hover:text-ink hover:underline"
      data-testid="footer-privacy"
    >
      Privacy
      <Icon name="external" className="ml-1" />
    </a>
  )
}

/**
 * The bar below the top bar on every page while an admin sees the hub as a member (rule 75), in
 * ink, as what only admins see: that it is so, and "Back to admin", which shows the page it
 * stands on (`back`) again as the admin sees it.
 */
function MemberViewBar({ back }: { back: string }) {
  return (
    <div className="bg-ink text-paper" data-testid="member-view">
      <div className="mx-auto flex w-full max-w-[1040px] flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5 sm:px-6">
        <p className="min-w-0 flex-1 basis-[200px] font-bold">You’re seeing the hub as a member.</p>
        <form action={backToAdmin}>
          <input type="hidden" name="back" value={back} />
          <button className={button.tool} data-testid="back-to-admin">
            Back to admin
          </button>
        </form>
      </div>
    </div>
  )
}

/**
 * The team whose invite link the person opened (rule 52), on every page once they are in the
 * hub, until they join it, here or on its page, apply to it, or say no: the way in its page
 * offers them, Join, with one click, which leads to its page, or "Apply to join", which leads to
 * its application, and "Not now", which forgets it and shows the page again (`back`).
 */
function GroupInviteBar({ team, back }: { team: Invitation; back: string }) {
  return (
    <div className="border-b border-line bg-paper" data-testid="group-invite">
      <div className="mx-auto flex w-full max-w-[1040px] flex-wrap items-center gap-x-5 gap-y-2.5 px-4 py-3 sm:px-6">
        <p className="min-w-0 flex-1 basis-[240px] text-[17px] font-bold">
          You’re invited to join{' '}
          <Link href={groupPath(team)} className={textLink}>
            {team.name}
          </Link>
          .
        </p>
        <div className="flex items-center gap-4">
          {team.way === 'apply' ? (
            <Link
              href={applyPath(team)}
              className={button.primary}
              data-testid="group-invite-apply"
            >
              Apply to join
            </Link>
          ) : (
            <Act
              action={team.way === 'admin' ? joinAsAdmin : join}
              slug={team.slug}
              className={button.primary}
              testId="group-invite-join"
            >
              Join
            </Act>
          )}
          <form action={dismissGroupInvite}>
            <input type="hidden" name="back" value={back} />
            <button className={quietAction} data-testid="group-invite-dismiss">
              Not now
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
