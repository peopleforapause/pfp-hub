import Link from 'next/link'
import type { ReactNode } from 'react'
import { initialsOf } from '@/lib/format'
import { managePath, MARKDOWN_URL, PRIVACY_URL } from '@/lib/links'
import { HeadPhoto, type Photo } from './head-photo'
import { Icon, type IconName } from './icon'

// The pieces the pages are built from. Colors follow the roles in app/globals.css.

const SHAPE =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-control text-center leading-tight font-bold'
const BUTTON = `${SHAPE} min-h-11 border-2 px-[18px] py-2.5 text-base`

/**
 * A page's one main action is `primary`, red; an action beside it `secondary`, blue. What only
 * leads and admins get is ink, so that their tools tip no screen's balance of red and blue:
 * `ink` saves a form of Manage, `tool` is every smaller one (Manage itself, Edit, Add, a step's
 * way up and down), and an action in a row of a list, of which a page may have many ("Claim"
 * on a task's line, "View & claim" on an open role's card). `danger` takes something out of the hub. `discord` is Discord's, `onDiscord`
 * the same on Discord's blurple.
 */
export const button = {
  primary: `${BUTTON} border-red bg-red text-paper hover:border-red-deep hover:bg-red-deep`,
  secondary: `${BUTTON} border-blue bg-paper text-blue hover:bg-blue-tint`,
  ink: `${BUTTON} border-ink bg-ink text-paper hover:border-ink-hover hover:bg-ink-hover`,
  tool: `${SHAPE} min-h-9 border border-line-strong bg-paper px-3 py-1 text-[15px] text-ink hover:border-ink hover:bg-paper-2`,
  danger: `${BUTTON} border-red bg-paper text-red hover:bg-red hover:text-paper`,
  /** Discord's own button, in Discord's blurple (Spec 23, 27). */
  discord: `${BUTTON} border-[#5865F2] bg-[#5865F2] text-white hover:border-[#4752C4] hover:bg-[#4752C4]`,
  /** Discord's button on a blurple bar: white, in Discord's blurple. */
  onDiscord: `${BUTTON} border-white bg-white text-[#5865F2] hover:bg-[#E3E5FC]`,
}

/** A link in a line of text: in the color of the text around it, underlined in blue. */
export const textLink =
  'font-semibold underline decoration-blue decoration-2 underline-offset-2 hover:text-blue'

/** A small action that should not draw the eye: Cancel, Undo, Sign out. */
export const quietAction = 'cursor-pointer text-[15px] font-semibold underline'

/**
 * The room that the foot of Messages' rightmost pane (its box, or Join) leaves at its right end on
 * a laptop, where the feedback button stands in the window's corner (components/feedback.tsx):
 * its 44 px, its 20 px from the edge, 12 px between. From 1408 px on (1280 + 2 × 64) the button
 * stands beside Messages, which is 1280 px wide at most, and the foot needs none.
 */
export const feedbackRoom = 'lg:max-[88rem]:pr-[76px]'

/**
 * A page's head: the title in ink, with a badge, and beside it (on a phone right below it) the
 * page's call to action. `before` stands left of it all: a profile's initials. `crumb`, the
 * link back (components/crumb.tsx), stands above it, and on the photo's top where it has one. No chip stands
 * above a title and no title is blue, on every page as on Projects (Simon, 2026-11-29): what a
 * chip said that the page says nowhere else is the first of the facts below it (`MetaItem`).
 */
export function PageHead({
  title,
  badge,
  action,
  before,
  photo,
  crumb,
  children,
}: {
  title: ReactNode
  badge?: ReactNode
  action?: ReactNode
  before?: ReactNode
  /** A photo of us across the head (components/head-photo.tsx). */
  photo?: Photo
  crumb?: ReactNode
  children?: ReactNode
}) {
  // With a photo the title stands on its fade: the negative margin lifts the head onto the
  // photo's foot, and `relative` paints it above the photo, whose mask makes it a layer.
  const head = (
    <div
      className={
        photo
          ? 'relative -mt-[76px] mb-7 flex items-center gap-5 sm:-mt-[100px]'
          : 'mb-7 flex items-center gap-5'
      }
      data-testid="page-head"
    >
      {before}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3.5">
          <h1 className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-[34px] leading-[1.05] font-black tracking-[-0.035em] text-ink sm:text-[44px]">
            {title}
            {badge}
          </h1>
          {action}
        </div>
        {children}
      </div>
    </div>
  )
  if (!photo) {
    return (
      <>
        {crumb}
        {head}
      </>
    )
  }
  // The link back stands where it stands without a photo, on the photo's top.
  return (
    <>
      <div className="relative">
        <HeadPhoto photo={photo} />
        {crumb && <div className="absolute inset-x-0 top-0 pt-6 sm:pt-8">{crumb}</div>}
      </div>
      {head}
    </>
  )
}

/** The line of facts below a title: how much time, whose it is. In ink, its icons in blue. */
export function MetaList({ children }: { children: ReactNode }) {
  return (
    <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[15px] font-medium">{children}</ul>
  )
}

/**
 * A fact. The one without an icon stands first and says what the page is, as the chip above
 * the title did until 2026-11-29: a project's or a team's kind, a step's or a task's place.
 */
export function MetaItem({ icon, children }: { icon?: IconName; children: ReactNode }) {
  return (
    <li className="inline-flex items-center gap-1.5">
      {icon && <Icon name={icon} className="text-blue" />} <span>{children}</span>
    </li>
  )
}

/**
 * Below a page's head: what the hub asks of the volunteer at this moment, and the one thing to
 * do about it (P 14.4; Spec 8). It pairs a blue title with its red `action`, which stands
 * beside the text (on a phone below it), or a red one (`titleTone`) with a blue action. `kind`
 * says what the thing is, as a card's stamp does, in its `tone`; `label` says in a word why it
 * is there.
 */
export function Callout({
  kind,
  tone,
  titleTone = 'blue',
  label,
  title,
  action,
  testId,
  children,
}: {
  kind?: string
  tone?: 'red' | 'blue'
  titleTone?: 'red' | 'blue'
  label?: string
  title: ReactNode
  action: ReactNode
  testId: string
  children?: ReactNode
}) {
  return (
    <section
      className="mt-[22px] flex flex-wrap items-center justify-between gap-x-6 gap-y-3 panel p-[18px] sm:px-6 sm:py-5"
      data-testid={testId}
    >
      <div className="min-w-0 flex-1 basis-[260px]">
        {(kind || label) && (
          <p className="mb-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {kind && <Stamp tone={tone}>{kind}</Stamp>}
            {label && (
              <span className="text-xs font-extrabold tracking-[0.07em] text-blue uppercase">
                {label}
              </span>
            )}
          </p>
        )}
        <p
          className={`text-[22px] leading-tight font-extrabold tracking-[-0.02em] ${titleTone === 'red' ? 'text-red' : 'text-blue'}`}
        >
          {title}
        </p>
        {children}
      </div>
      {action}
    </section>
  )
}

/** A section of the main page. */
export function Section({
  title,
  testId,
  children,
}: {
  title: string
  testId: string
  children: ReactNode
}) {
  return (
    <section className="mt-9 sm:mt-11" data-testid={testId}>
      <h2 className="mb-4 text-[26px] leading-[1.1] font-black tracking-[-0.03em] sm:text-[30px]">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** A block of a reading page. With an `id` a link can end at it, below the sticky top bar. */
export function Block({
  title,
  id,
  testId,
  children,
}: {
  title: string
  id?: string
  testId?: string
  children: ReactNode
}) {
  return (
    <section id={id} className="mt-9 scroll-mt-24" data-testid={testId}>
      <h2 className="mb-3 text-2xl leading-[1.2] font-extrabold tracking-[-0.02em]">{title}</h2>
      {children}
    </section>
  )
}

export function Grid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(290px,1fr))]">
      {children}
    </div>
  )
}

/** The small links below a section's cards: to all of a kind, to what has ended. */
export function SmallLinks({ children }: { children: ReactNode }) {
  return <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">{children}</p>
}

/** At the foot of a page, below a rule: the one thing few come for (P 18, 19). */
export function FootLink({ href, testId, label }: { href: string; testId: string; label: string }) {
  return (
    <div className="mt-11 border-t border-line pt-6">
      <Link
        href={href}
        className="text-xl font-bold text-red underline hover:text-red-deep sm:text-[22px]"
        data-testid={testId}
      >
        {label}
      </Link>
    </div>
  )
}

/** To how many people an action's emails go, from the query's `emailed`: 0 for anything else. */
const emailedOf = (count: string | string[] | undefined) =>
  typeof count === 'string' && /^[1-9]\d{0,5}$/.test(count) ? Number(count) : 0

/**
 * After "Create project" made a team's project (rule 65; since 2026-12-01): to how many of the
 * team's other members its email goes, from the query's `emailed`, which the action sets where
 * that is any. Nothing for anything else.
 */
export function EmailedTeam({
  count,
  team,
  className = '',
}: {
  count: string | string[] | undefined
  team: string
  className?: string
}) {
  const emailed = emailedOf(count)
  if (emailed === 0) return null
  return (
    <p
      role="status"
      className={`border-l-4 border-ink pl-3 font-bold ${className}`}
      data-testid="emailed-team"
    >
      Emailed {emailed} {emailed === 1 ? 'member' : 'members'} of {team} about the new project.
    </p>
  )
}

/**
 * After Save added an event (rule 72; since 2026-12-11): to how many of its group's other
 * members its email goes, from the query's `told`, which the action sets where that is any.
 * Nothing for anything else.
 */
export function EmailedEvent({ count }: { count: string | string[] | undefined }) {
  const emailed = emailedOf(count)
  if (emailed === 0) return null
  return (
    <p
      role="status"
      className="mb-4 border-l-4 border-ink pl-3 font-bold"
      data-testid="emailed-event"
    >
      Emailed {emailed} {emailed === 1 ? 'member' : 'members'} about the new event.
    </p>
  )
}

/** What stands where a list has nothing: one status line. */
export function Empty({ testId, children }: { testId?: string; children: ReactNode }) {
  return (
    <p
      className="rounded-box border-2 border-dashed border-line-dashed px-[18px] py-4 text-muted"
      data-testid={testId}
    >
      {children}
    </p>
  )
}

/**
 * A step or a task once it is done (Spec 21.3): "Done" on its line, in ink, with `undo` beside
 * it, and below it `next`, the way on to the next one.
 */
export function DoneLine({
  label = 'Done',
  undo,
  next,
}: {
  label?: string
  undo?: ReactNode
  next?: ReactNode
}) {
  return (
    <div className="flex flex-col items-start gap-4">
      <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1">
        <p className="flex items-center gap-2 text-[17px] font-bold" data-testid="done">
          <Icon name="check" /> {label}
        </p>
        {undo}
      </div>
      {next}
    </div>
  )
}

/** In a word what a thing is, as a small outlined stamp: a team's kind. */
export function Stamp({ tone = 'red', children }: { tone?: 'red' | 'blue'; children: ReactNode }) {
  return (
    <span
      className={`rounded-tag border-2 px-[5px] text-[11px] leading-[1.45] font-extrabold tracking-[0.08em] whitespace-nowrap uppercase ${
        tone === 'blue' ? 'border-blue text-blue' : 'border-red text-red'
      }`}
      data-testid="stamp"
    >
      {children}
    </span>
  )
}

/**
 * A card has no button: its title is a link stretched over the whole card, and the arrow only
 * says that it opens a page. (An open role's on its team's page has one that opens the same page:
 * `OpenRole` in components/team-view.tsx.) `kind` says in a word what the thing is, as a stamp in the color
 * `tone`, and `status` beside it how far it is. A link inside a card needs `relative` to lie
 * above the title's, and one in `badge`, which comes before it, `z-[1]` too. `small` is a card
 * with less on it, among cards of its own kind: a template's on Resources.
 */
export function Card({
  href,
  title,
  kind,
  status,
  tone = 'red',
  badge,
  small = false,
  testId,
  children,
}: {
  href: string
  title: string
  kind?: string
  status?: ReactNode
  tone?: 'red' | 'blue'
  badge?: ReactNode
  small?: boolean
  testId: string
  children?: ReactNode
}) {
  // The arrow stays on the line of the title's last word.
  const words = title.split(' ')
  const last = words.pop()
  const stamp = kind && <Stamp tone={tone}>{kind}</Stamp>
  return (
    <article
      className={`panel relative flex flex-col transition-shadow has-[h3_a:hover]:border-line-strong has-[h3_a:hover]:shadow-lg ${small ? 'gap-1.5 px-4 py-3.5' : 'gap-2 p-5'}`}
      data-testid={testId}
    >
      {(kind || status || badge) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {status ? (
            <span className="flex flex-wrap items-center gap-2">
              {stamp}
              {status}
            </span>
          ) : (
            stamp || <span />
          )}
          {badge}
        </div>
      )}
      <h3
        className={`leading-[1.15] font-extrabold tracking-[-0.02em] ${small ? 'text-lg' : 'text-[22px]'}`}
      >
        <Link href={href} className="after:absolute after:inset-0">
          {words.join(' ')}{' '}
          <span className="whitespace-nowrap">
            {last}
            <Icon name="right" className="ml-2 align-[-0.05em] text-[0.85em] text-red" />
          </span>
        </Link>
      </h3>
      {children}
    </article>
  )
}

/** A line of facts on a card, its parts set apart by dots. */
export function CardMeta({ icon, parts }: { icon: IconName; parts: (string | null)[] }) {
  const shown = parts.filter(Boolean)
  if (shown.length === 0) return null
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm text-muted">
      <Icon name={icon} className="text-blue" />
      {shown.map((part, index) => (
        <span key={index}>{index > 0 ? `· ${part}` : part}</span>
      ))}
    </p>
  )
}

const BADGE =
  'inline-flex items-center gap-[5px] rounded-tag border-2 bg-paper px-2 py-px text-[13px] leading-[1.3] font-bold tracking-[0.02em] whitespace-nowrap'

const BADGE_TONES = {
  blue: 'border-blue text-blue',
  ink: 'border-line-strong text-ink',
  red: 'border-red text-red',
}

/**
 * Where something stands, next to its name: blue for what a person is in and for what is done
 * ("Joined", "Done"), but what they are in a team on its card, which is red (`AccessBadge`), ink
 * for what waits ("Application sent", "Waiting for approval"), red for what was called off
 * ("Cancelled").
 */
export function Badge({
  icon,
  tone = 'blue',
  testId = 'badge',
  children,
}: {
  icon?: IconName
  tone?: keyof typeof BADGE_TONES
  testId?: string
  children: ReactNode
}) {
  return (
    <span className={`${BADGE} ${BADGE_TONES[tone]}`} data-testid={testId}>
      {icon && <Icon name={icon} />} {children}
    </span>
  )
}

/** A red chip beside a title or on a card: "Start here". */
export function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-tag bg-red px-2 py-[3px] text-[13px] leading-[1.3] font-extrabold tracking-[0.07em] whitespace-nowrap text-paper uppercase">
      {children}
    </span>
  )
}

/**
 * What a page says about its team, folded away for whoever is in it already (P 19), and the
 * resources a template brings in the form that creates a project: `title` opens it.
 */
export function Folded({
  title,
  testId = 'about',
  children,
}: {
  title: string
  testId?: string
  children: ReactNode
}) {
  return (
    <details className="group panel" data-testid={testId}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-bold [&::-webkit-details-marker]:hidden">
        {title}
        <Icon name="down" className="text-red group-open:rotate-180" />
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  )
}

/**
 * People by name, each opening their profile: a project's or a team's members. `note` says
 * what one of them is there: "lead"; `more` follows it: a team member's roles. `dm`: the DM
 * with them, behind "Message", its icon alone beside the name (the vault's project ",create
 * messaging prototype", Spec 16 and its Uncertain choice 18), where the reader may write to
 * them (data/rules.ts, rule 62); the rows are then as tall as it. A row's text keeps to its cell
 * and wraps there, inside a word too long for the cell too: a row that kept its width ran into
 * the next one. On a phone "Message" stands at the cell's right, on a wider screen right after
 * the text.
 */
export function PersonList({
  people,
}: {
  people: {
    id: string
    name: string
    href: string
    note?: string
    more?: ReactNode
    dm?: string | null
  }[]
}) {
  const messages = people.some((person) => person.dm)
  return (
    <ul
      className={`grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-x-4 text-[15px] ${messages ? 'gap-y-1' : 'gap-y-2.5'}`}
      data-testid="person-list"
    >
      {people.map((person) => (
        <li key={person.id} className={`flex items-center gap-2 ${messages ? 'min-h-10' : ''}`}>
          <span
            className="grid size-[26px] flex-none place-items-center rounded-full border border-line bg-paper text-[11px] font-extrabold"
            aria-hidden="true"
          >
            {initialsOf(person.name)}
          </span>
          <span className={`min-w-0 wrap-break-word ${messages ? 'flex-1 sm:flex-initial' : ''}`}>
            <Link href={person.href} className="hover:underline">
              {person.name}
            </Link>
            {person.note && <span className="text-muted"> · {person.note}</span>}
            {person.more && <span className="text-muted"> · {person.more}</span>}
          </span>
          {person.dm && (
            <Link
              href={person.dm}
              className="grid size-10 flex-none place-items-center rounded-full text-lg text-blue hover:bg-blue-tint"
              aria-label={`Message ${person.name}`}
              title={`Message ${person.name}`}
              data-testid="message-person"
            >
              <Icon name="message" />
            </Link>
          )}
        </li>
      ))}
    </ul>
  )
}

/** For those who manage a group, in ink: it is hidden (rule 14). */
export function HiddenBadge({ hidden }: { hidden: boolean }) {
  return hidden ? (
    <span className={`${BADGE} border-line-strong text-ink`} data-testid="hidden">
      Hidden
    </span>
  ) : null
}

/**
 * What admins find in no list of Projects, in ink: the project nobody joins on "Advanced".
 * Each row is a `ManageRow`.
 */
export function ManageRows({ children }: { children: ReactNode }) {
  return <ul className="panel">{children}</ul>
}

/** A project by name, with a word on what it is, and the way to its Manage. */
export function ManageRow({
  of,
  fact,
  testId,
}: {
  of: { slug: string; name: string }
  fact: string
  testId: string
}) {
  return (
    <li
      className="flex flex-wrap items-center justify-between gap-3 border-line px-4 py-2.5 not-first:border-t"
      data-testid={testId}
    >
      <p>
        <span className="font-bold">{of.name}</span>{' '}
        <span className="text-[15px] text-muted">· {fact}</span>
      </p>
      <Link href={managePath(of)} className={button.tool} data-testid="manage">
        Manage
      </Link>
    </li>
  )
}

/**
 * How many applications wait, on Manage, a lead's card and the admins' "Applications" (Spec 18,
 * 19), and how many feedbacks are open, on the admins' "Feedback"; none when none.
 */
export function WaitingCount({ count, label = false }: { count: number | null; label?: boolean }) {
  if (!count) return null
  return (
    <span
      className="inline-grid min-w-6 place-items-center rounded-full bg-ink px-1.5 text-[13px] leading-6 font-extrabold text-paper"
      data-testid="waiting"
    >
      {label ? `${count} to review` : count}
    </span>
  )
}

/** Follows the words of a link that leaves the hub. */
export function ExternalMark() {
  return <Icon name="external" className="ml-1 text-red" />
}

/** A link at the end of a form's last row, to a page outside the hub. */
function FormLink({ href, testId, children }: { href: string; testId: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${textLink} ml-auto text-[15px]`}
      data-testid={testId}
    >
      {children}
      <ExternalMark />
    </a>
  )
}

/** Stands wherever the hub asks for data: the website's privacy page. */
export function PrivacyLink() {
  return (
    <FormLink href={PRIVACY_URL} testId="privacy">
      Privacy
    </FormLink>
  )
}

/** Stands where a form's texts are markdown: how to write it. */
export function MarkdownLink() {
  return (
    <FormLink href={MARKDOWN_URL} testId="markdown">
      Markdown
    </FormLink>
  )
}
