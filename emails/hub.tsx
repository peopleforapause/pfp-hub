import type { GroupKind } from '@/generated/prisma/client'
import { isTeam, TEAM_KINDS, type TeamKind } from '@/lib/kinds'
import { ActionButton, AdminEmail, EmailLayout, Foot, Paragraph } from './layout'

// The emails about what waits for the core team (the project ",create hub v2", Spec 7, 9, 14.3,
// 15, 19): to the admins when an application to the hub, a request to become a member, a
// request to list a project or a local circle's application to become a local group
// comes in, and to whoever sent it when it is decided; to every admin when someone creates
// a local circle, which waits for nobody; and to whoever an admin adds to a team (since
// 2026-11-29). Their words name the two kinds of local team a local circle and a local
// group (Spec 12, 20; since 2026-12-01, before a local group, forming or established). Their
// texts are the core team's to change (Spec 20). Those to the admins name nobody and quote
// nothing: they read it in the hub; the one on a new local circle names its creator, and
// the one to whoever was added greets them and names whoever added them, each by the first
// name alone (`greetingNameOf`; CLAUDE.md, rule 8). Those about a project or a team name it:
// its creator typed that name.

export const NEW_REQUEST = {
  hub: {
    subject: 'New application to the volunteer hub',
    text: 'Someone has applied to join the volunteer hub.',
  },
  member: {
    subject: 'New request to become a permanent member',
    text: 'A trial member has asked to become a permanent member.',
  },
  listing: {
    subject: 'New request to list a project',
    text: 'A volunteer has asked to list their project for everyone.',
  },
  local_group: {
    subject: 'New application to become a local group',
    text: 'A local circle has applied to become a local group.',
  },
}

/** To every admin: an application to the hub, or a request to become a member, came in. */
export function NewRequestEmail({ kind, url }: { kind: keyof typeof NEW_REQUEST; url: string }) {
  return (
    <EmailLayout preview={NEW_REQUEST[kind].text}>
      <Paragraph>{NEW_REQUEST[kind].text}</Paragraph>
      <ActionButton href={url}>Review it</ActionButton>
    </EmailLayout>
  )
}

/** The welcome's subject (Spec 13 of the item below; "Your application was accepted" before). */
export const hubAcceptedSubject = 'You’re now a member of People for a Pause. Ready to get started?'

// The welcome of whoever an admin accepts into the hub (the vault's item `make the hub's
// acceptance email a personal welcome from the admin who accepted`, Spec 1 to 3 and 9 to 15): the
// text the page of their Accept loads, between the hub's greeting and their first name, the text
// for everyone or their own version of it, which the hub keeps (`getSharedWelcome` in data/hub.ts,
// `users.welcome_text`), sent as they edited it (lib/admin-email.ts); and below it what the hub
// adds, the button and the line on the trial month, which that page shows as they stand here
// (`WelcomeAdds` in components/hub-application.tsx).

/** The button below an admin's text, which signs in. */
export const OPEN_THE_HUB = 'Open the volunteer hub'

/** The line below it, on the trial month (Spec 9): the hub's, as the email said it before. */
export const TRIAL_LINE =
  'You start as a trial member, and after your first month the hub will ask whether you want to renew your commitment and become a permanent member.'

/**
 * To the applicant, accepted (P 13): the text the admin sent from the page of their Accept, as
 * an admin's email has it (`AdminEmail`); then the button, `url`, which signs in as the welcome
 * email's link does, and the line on the trial month.
 */
export function HubAcceptedEmail({ text, url }: { text: string; url: string }) {
  return (
    <AdminEmail text={text}>
      <ActionButton href={url}>{OPEN_THE_HUB}</ActionButton>
      <Paragraph>{TRIAL_LINE}</Paragraph>
    </AdminEmail>
  )
}

export const hubRejectedSubject = 'Your application to the volunteer hub'

/**
 * To the applicant, rejected: they may apply again, with the form filled in with what they
 * sent, which the hub deletes after 30 days (Spec 7; `KEPT_DAYS` in data/hub.ts). `url` is the
 * application. Its first paragraph is that of the rejection from a project or a team
 * (emails/applications.tsx).
 */
export function HubRejectedEmail({ url }: { url: string }) {
  return (
    <EmailLayout preview="About your application to the volunteer hub.">
      <Paragraph>
        Thank you for applying to our volunteer hub. We can’t take your application further this
        time.
      </Paragraph>
      <Paragraph>
        You’re welcome to apply again later. The form keeps your answers for 30 days, then we delete
        them.
      </Paragraph>
      <ActionButton href={url}>Open the application</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const memberAcceptedSubject = 'You’re a permanent member now'

/** To the trial member whose request was accepted (Spec 9). `url` is the hub. */
export function MemberAcceptedEmail({ url }: { url: string }) {
  return (
    <EmailLayout preview="Your request was accepted.">
      <Paragraph>
        You asked to become a permanent member of People for a Pause, and you are one now. Thank you
        for your first month with us!
      </Paragraph>
      <ActionButton href={url}>Open the volunteer hub</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const memberDeclinedSubject = 'Your request to become a permanent member'

/** To the trial member whose request was declined: they stay one, and may ask again (Spec 9). */
export function MemberDeclinedEmail({ url }: { url: string }) {
  return (
    <EmailLayout preview="About your request to become a permanent member.">
      <Paragraph>
        We’ve looked at your request to become a permanent member, and the answer is no for now.
      </Paragraph>
      <Paragraph>
        You stay a trial member, with the hub open to you as before. When you want to, send the
        request again from the box on Projects.
      </Paragraph>
      <ActionButton href={url}>Open the volunteer hub</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

type Of = { group: string; url: string }

export const listedSubject = (project: string) => `${project} is listed for everyone`

/** To the project's creator: the request to list it was accepted (Spec 14.3). `url` is its page. */
export function ListedEmail({ group, url }: Of) {
  return (
    <EmailLayout preview={`${group} is listed for everyone.`}>
      <Paragraph>
        You asked us to list {group} for everyone. It is listed now: everyone in the volunteer hub
        finds it among the national projects.
      </Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const notListedSubject = (project: string) => `Your request to list ${project}`

/** To the project's creator: the request was declined; it stays unlisted, and they may ask again. */
export function NotListedEmail({ group, url }: Of) {
  return (
    <EmailLayout preview={`About your request to list ${group}.`}>
      <Paragraph>
        We won’t list {group} for everyone for now. Anyone you give its link to can still open it
        and join.
      </Paragraph>
      <Paragraph>You can send the request again from the foot of its page.</Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const localGroupSubject = (team: string) => `${team} is a local group now`

/**
 * To whoever sent a local circle's application, and to the lead it named: it was
 * accepted (Spec 15). `lead` is the lead's name, as whoever it goes to reads it (rule 6).
 */
export function LocalGroupEmail({ group, url, lead }: Of & { lead: string }) {
  return (
    <EmailLayout preview={`${group} is a local group now.`}>
      <Paragraph>
        {group} applied to become a local group, and it is one now. {lead} leads it.
      </Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const noLocalGroupSubject = (team: string) => `${team}’s application to become a local group`

/**
 * To whoever sent a local circle's application: declined; it stays a local
 * circle, and may apply again.
 */
export function NoLocalGroupEmail({ group, url }: Of) {
  return (
    <EmailLayout preview={`About ${group}’s application to become a local group.`}>
      <Paragraph>
        We haven’t made {group} a local group for now. Nothing changes for its members, and any of
        them can apply again from the community’s page.
      </Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

/**
 * What one is added to, as the pages name its kind (lib/kinds.ts): a project, or a team as a
 * local circle, a local group or a national team; and what its page shows besides who else is
 * in it: a project's tasks, a team's projects.
 */
function addedTo(kind: GroupKind): { what: string; shows: string } {
  if (isTeam(kind)) return { what: TEAM_KINDS[kind as TeamKind].toLowerCase(), shows: 'projects' }
  return { what: 'project', shows: 'tasks' }
}

const addedLine = (group: string, by: string | null, kind: GroupKind) =>
  `${by ?? 'We'} added you to the ${addedTo(kind).what} “${group}”`

export const addedSubject = (group: string, by: string | null, kind: GroupKind) =>
  `P4P Hub: ${addedLine(group, by, kind)}`

/**
 * To whoever somebody added to a team or a project in its Manage (rule 51; since 2026-11-29, of
 * a project since 2026-12-04), in Simon's words of 2026-12-08 (the vault's item "decide whether
 * to change the hub's added-to-a-project email"; the core team's to change): without the bold
 * "People for a Pause" above it, a greeting by `name`, theirs by `greetingNameOf` ("Hi," where
 * that is null), who added them, `by`, the adder's by `greetingNameOf` (null: "We"), what the
 * page shows, and the way to it. Its preview is its first sentence.
 */
export function AddedEmail({
  group,
  url,
  by,
  name,
  kind,
}: Of & { by: string | null; name: string | null; kind: GroupKind }) {
  const { what, shows } = addedTo(kind)
  const added = `${addedLine(group, by, kind)} in our volunteer hub.`
  return (
    <EmailLayout preview={added} header={false}>
      <Paragraph>{name ? `Hi ${name},` : 'Hi,'}</Paragraph>
      <Paragraph>{added} Great to have you in it!</Paragraph>
      <Paragraph>
        Check it out to see the {shows} and who else is in the {what}:
      </Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

/**
 * A part somebody was given in a team or a project (the vault's item "map the hub's triggers
 * and notifications as a flowchart", Decided changes, 2): its lead (rules 11, 48), one of a
 * project's managers (29), or a role of a team (53), by its name.
 */
export type Part = { kind: 'lead' } | { kind: 'manager' } | { kind: 'role'; role: string }

const partLine = (group: string, by: string | null, kind: GroupKind, part: Part) => {
  const what = addedTo(kind).what
  const who = by ?? 'We'
  if (part.kind === 'role')
    return `${who} gave you the role “${part.role}” in the ${what} “${group}”`
  return part.kind === 'lead'
    ? `${who} made you the lead of the ${what} “${group}”`
    : `${who} made you a manager of the ${what} “${group}”`
}

export const givenPartSubject = (group: string, by: string | null, kind: GroupKind, part: Part) =>
  `P4P Hub: ${partLine(group, by, kind, part)}`

/**
 * To whoever somebody made a lead or a manager, or gave a role (the vault's item "map the hub's
 * triggers and notifications as a flowchart", Decided changes, 2: "an email at once, like being
 * added"), as `AddedEmail` is: a greeting by `name` (`greetingNameOf`; "Hi," where that is
 * null), who did it, `by` (null: "We"), what it lets them do, and the way to the page, `url`:
 * of a role the role's, else the team's or the project's. Its preview is its first sentence.
 */
export function GivenPartEmail({
  group,
  url,
  by,
  name,
  kind,
  part,
}: Of & { by: string | null; name: string | null; kind: GroupKind; part: Part }) {
  const given = `${partLine(group, by, kind, part)} in our volunteer hub.`
  return (
    <EmailLayout preview={given} header={false}>
      <Paragraph>{name ? `Hi ${name},` : 'Hi,'}</Paragraph>
      <Paragraph>{given} Thanks for taking it on!</Paragraph>
      <Paragraph>
        {part.kind === 'role'
          ? 'Here is the role, with who else holds it:'
          : part.kind === 'lead'
            ? 'As its lead you manage it from its page:'
            : 'You now manage it from its page, as its creator does:'}
      </Paragraph>
      <ActionButton href={url}>
        {part.kind === 'role' ? 'Open the role' : `Open ${group}`}
      </ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const newLocalGroupSubject = (group: string) => `New local circle: ${group}`

/**
 * To every admin, when someone creates a local circle (Spec 19): its name and town, who
 * created it, by `greetingNameOf` of their name (null: "Someone"), and the way to its page,
 * which shows who is in it. Nothing waits for a decision.
 */
export function NewLocalGroupEmail({
  group,
  place,
  creator,
  url,
}: Of & { place: string | null; creator: string | null }) {
  const created = `${creator ?? 'Someone'} created ${group}, a new local circle${place ? ` in ${place}` : ''}.`
  return (
    <EmailLayout preview={created}>
      <Paragraph>{created}</Paragraph>
      <Paragraph>Nobody has to approve it. You can see who is in it on its page.</Paragraph>
      <ActionButton href={url}>Open the circle</ActionButton>
    </EmailLayout>
  )
}

export const teamProjectSubject = (team: string, project: string) =>
  `New project in ${team}: ${project}`

/**
 * To each other member of a team when somebody creates a project as the team's (rule 65; since
 * 2026-12-01, Matilda's ask): the project and the team by name, that they can join it (a team's
 * project is joined with one click by its team's members: rule 63), the way to its page, and at
 * the foot the page that turns these emails off (`settings`, lib/email-links.ts). It names
 * nobody: who created it the page says, as the reader may read the name (rule 6).
 */
export function TeamProjectEmail({
  group,
  team,
  url,
  settings,
}: Of & { team: string; settings: string }) {
  const added = `${group} is a new project in ${team}. You can join it from its page.`
  return (
    <EmailLayout preview={added}>
      <Paragraph>{added}</Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
      <Foot settings={settings}>We email you when a team you’re in has a new project.</Foot>
    </EmailLayout>
  )
}

export const newEventSubject = (group: string, event: string) => `New event in ${group}: ${event}`

/**
 * To each other member of a team or a project when somebody adds an event to it (rule 72; since
 * 2026-12-11, Simon's ask): the event's title and, as far as it says them, when and (since
 * 2026-12-12) where it is, the way to the group's events (`url`), and at the foot the page that
 * turns these emails off (`settings`, lib/email-links.ts). It names nobody, and holds no link of
 * the event's own, which somebody typed: the group's page has it.
 */
export function NewEventEmail({
  group,
  event,
  when,
  where,
  url,
  settings,
}: Of & { event: string; when: string; where: string; settings: string }) {
  const added = `${event} is a new event in ${group}.`
  return (
    <EmailLayout preview={added}>
      <Paragraph>{added}</Paragraph>
      {when && <Paragraph>When: {when}</Paragraph>}
      {where && <Paragraph>Where: {where}</Paragraph>}
      <ActionButton href={url}>Open {group}</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
      <Foot settings={settings}>
        We email you when a team or project you’re in has a new event.
      </Foot>
    </EmailLayout>
  )
}
