import { after } from 'next/server'
import { newEventEmails, type EventEmails } from '@/data/events'
import type { RequestDecision } from '@/data/hub'
import type { Adding } from '@/data/memberships'
import { getPerson, listReviewerEmails } from '@/data/people'
import type { Person } from '@/data/people'
import { namesFor } from '@/data/profiles'
import type { GroupDecision } from '@/data/requests'
import { claimTeamEmails, type TeamEmails } from '@/data/projects'
import type { NewGroup } from '@/data/teams'
import {
  AddedEmail,
  addedSubject,
  GivenPartEmail,
  givenPartSubject,
  HubAcceptedEmail,
  hubAcceptedSubject,
  HubRejectedEmail,
  hubRejectedSubject,
  ListedEmail,
  listedSubject,
  LocalGroupEmail,
  localGroupSubject,
  MemberAcceptedEmail,
  memberAcceptedSubject,
  MemberDeclinedEmail,
  memberDeclinedSubject,
  NEW_REQUEST,
  NewEventEmail,
  newEventSubject,
  NewLocalGroupEmail,
  newLocalGroupSubject,
  NewRequestEmail,
  NoLocalGroupEmail,
  noLocalGroupSubject,
  NotListedEmail,
  notListedSubject,
  type Part,
  TeamProjectEmail,
  teamProjectSubject,
} from '@/emails/hub'
import { tellAdmins } from './admin-alarm'
import { handOver, type Outcome, senderOf } from './admin-email'
import { sendEmail } from './email'
import { stopLinks } from './email-links'
import { env } from './env'
import { emailName, eventWhenLabel, greetingNameOf } from './format'
import { isTeam } from './kinds'
import { groupPath } from './links'
import { createSignInUrl, LINK_LIFETIME } from './sign-in'

// The emails about what waits for the core team (the project ",create hub v2", Spec 7, 9,
// 14.3, 15, 19): what follows an application to the hub, a request to become a member, a
// request to list a project and a community's application to become a local group, and a
// decision on any of them, an acceptance into the hub as its admin's own welcome (since
// 2026-11-30); to every admin, a new local group; and to whoever an admin adds to a team, that
// they are in it (since 2026-11-29); to a team's members, of a project created as the team's
// (rule 65; since 2026-12-01); and to a team's or a project's members, of an event added to it
// (rule 72; since 2026-12-11). The actions send them after the response
// (`after()`): an email that fails is logged and changes nothing that was saved. All but the
// welcome, which an admin wrote and is told of (`tellOfAcceptance`; lib/admin-email.ts).

/** Emails to the admins about one kind of request, hub-wide, in a day: a flood is read in the hub. */
const REQUEST_MAILS_PER_DAY = 50

/**
 * Tells whoever reviews for the core team that something came in that waits for the admins
 * (Spec 19): each new one, up to `REQUEST_MAILS_PER_DAY` a day of each kind. That is the
 * admins marked `reviewer`, and every admin while none is (`listReviewerEmails`); every admin
 * finds it in their list either way.
 */
export async function tellAdminsOfRequest(kind: keyof typeof NEW_REQUEST): Promise<void> {
  await tellAdmins(
    `request-${kind}`,
    NEW_REQUEST[kind].subject,
    async () => NewRequestEmail({ kind, url: `${env.BETTER_AUTH_URL}/applications` }),
    '[hub] the admins could not be told of a request',
    { limit: REQUEST_MAILS_PER_DAY, windowMs: 24 * 60 * 60 * 1000 },
    listReviewerEmails,
  )
}

/**
 * Tells every admin that someone created a local circle (Spec 19): every admin, and not
 * the reviewers alone, since a new one is rare; up to `REQUEST_MAILS_PER_DAY` a day. Nothing
 * waits to be decided, so it stands in no list.
 */
export async function tellAdminsOfNewGroup(creator: Person, group: NewGroup): Promise<void> {
  const name = emailName(group.name)
  await tellAdmins(
    'new-local-group',
    newLocalGroupSubject(name),
    async () =>
      NewLocalGroupEmail({
        group: name,
        place: group.place,
        creator: greetingNameOf(creator.name),
        url: `${env.BETTER_AUTH_URL}${groupPath(group)}`,
      }),
    '[hub] the admins could not be told of a new local circle',
    { limit: REQUEST_MAILS_PER_DAY, windowMs: 24 * 60 * 60 * 1000 },
  )
}

/**
 * Tells whoever somebody added to a team or a project that they are in it (rule 51; since
 * 2026-11-29, of a project since 2026-12-04): greets them, and names who added them, an admin
 * or whoever manages the project, each by the first name alone (`greetingNameOf`), and the way
 * to its page. Nobody else hears of it.
 */
export async function tellOfAdding({ email, name, group }: Adding, adder: Person): Promise<void> {
  const by = greetingNameOf(adder.name)
  const groupName = emailName(group.name)
  try {
    await sendEmail({
      kind: isTeam(group.kind) ? 'added-to-team' : 'added-to-project',
      to: email,
      subject: addedSubject(groupName, by, group.kind),
      body: AddedEmail({
        group: groupName,
        url: `${env.BETTER_AUTH_URL}${groupPath(group)}`,
        by,
        name: greetingNameOf(name),
        kind: group.kind,
      }),
    })
  } catch (error) {
    console.error('[hub] the email to whoever was added could not be sent', error)
  }
}

/**
 * Tells whoever somebody made the lead of a team or a project (rules 11, 48), one of a
 * project's managers (29) or a holder of a team's role (53) that they are (the vault's item
 * "map the hub's triggers and notifications as a flowchart", Decided changes, 2; since
 * 2026-12-08), as `tellOfAdding` tells of being added: greets them, names who did it, by the
 * first name alone (`greetingNameOf`), and the way to the page, `path`: the role's, else the
 * group's. Nobody else hears of it; the caller tells nobody of what they did to themselves.
 */
export async function tellOfPart(
  { email, name }: { email: string; name: string },
  group: { kind: Adding['group']['kind']; name: string },
  part: Part,
  path: string,
  giver: Person,
): Promise<void> {
  const by = greetingNameOf(giver.name)
  const groupName = emailName(group.name)
  const given = part.kind === 'role' ? { ...part, role: emailName(part.role) } : part
  try {
    await sendEmail({
      kind: 'given-part',
      to: email,
      subject: givenPartSubject(groupName, by, group.kind, given),
      body: GivenPartEmail({
        group: groupName,
        url: `${env.BETTER_AUTH_URL}${path}`,
        by,
        name: greetingNameOf(name),
        kind: group.kind,
        part: given,
      }),
    })
  } catch (error) {
    console.error('[hub] the email to whoever was given a part could not be sent', error)
  }
}

/**
 * Tells the person what was decided by one click (Spec 7, 9): rejected, that they may apply
 * again; and the answer to their request to become a member. An acceptance into the hub is
 * none of these: it is the admin's own welcome (`tellOfAcceptance`), sent from its page.
 */
export async function tellOfDecision({ kind, status, person }: RequestDecision): Promise<void> {
  const hub = env.BETTER_AUTH_URL
  const email =
    kind === 'member'
      ? status === 'accepted'
        ? { subject: memberAcceptedSubject, body: MemberAcceptedEmail({ url: hub }) }
        : { subject: memberDeclinedSubject, body: MemberDeclinedEmail({ url: hub }) }
      : status === 'rejected'
        ? { subject: hubRejectedSubject, body: HubRejectedEmail({ url: `${hub}/apply` }) }
        : null
  if (!email) return
  try {
    await sendEmail({ kind: 'decision', to: person.email, ...email })
  } catch (error) {
    console.error(`[hub] the email about a ${kind} request could not be sent`, error)
  }
}

/**
 * Welcomes whoever an admin accepted into the hub (the vault's item `make the hub's acceptance
 * email a personal welcome from the admin who accepted`, Spec 1 and 3): `text`, as the admin
 * sent it from the page of their Accept, with a link that signs them in as the welcome email's
 * does; from the admin, replies to them (`senderOf`). Sent before the response, under the key of
 * that acceptance (its request and the moment it was decided), so that its "Accept and send"
 * sent again tries it again and Resend sends it once; says what became of it (`handOver`),
 * which the admin is told.
 */
export function tellOfAcceptance(
  { id, person, decidedAt }: RequestDecision,
  admin: Person,
  text: string,
): Promise<Outcome> {
  return handOver('[hub] the welcome of whoever was accepted into the hub', async () => {
    const url = await createSignInUrl(person.id, LINK_LIFETIME.welcome)
    await sendEmail({
      kind: 'admin-welcome',
      to: person.email,
      ...senderOf(admin),
      subject: hubAcceptedSubject,
      body: HubAcceptedEmail({ text, url }),
      idempotencyKey: `accepted/${id}/${decidedAt.getTime()}`,
    })
  })
}

/**
 * Tells whoever sent a request to list a project, or a community's application to become a
 * local group, what was decided (Spec 19); a community that became a local group also its
 * lead, where somebody else sent it, each with the lead's name as they read it (rule 6).
 */
export async function tellOfGroupDecision(decision: GroupDecision): Promise<void> {
  const { kind, status, group, sender, lead } = decision
  const name = emailName(group.name)
  const of = { group: name, url: `${env.BETTER_AUTH_URL}${groupPath(group)}` }
  const emailTo = async (id: string) => {
    if (kind === 'listing') {
      return status === 'accepted'
        ? { subject: listedSubject(name), body: ListedEmail(of) }
        : { subject: notListedSubject(name), body: NotListedEmail(of) }
    }
    if (status === 'rejected' || !lead) {
      return { subject: noLocalGroupSubject(name), body: NoLocalGroupEmail(of) }
    }
    const named = await namesFor(await getPerson(id))
    return {
      subject: localGroupSubject(name),
      body: LocalGroupEmail({ ...of, lead: emailName(named(lead)) }),
    }
  }
  const to = new Map([sender, lead].flatMap((one) => (one ? [[one.id, one.email] as const] : [])))
  for (const [id, address] of to) {
    try {
      await sendEmail({ kind: 'decision', to: address, ...(await emailTo(id)) })
    } catch (error) {
      console.error(`[hub] the email about a ${kind} request could not be sent`, error)
    }
  }
}

/**
 * Between two emails that one click sends to many (a team's new project, rule 65; a new event,
 * rule 72): Resend takes 10 a second of the team's.
 */
const PAUSE_MS = 300

/**
 * Rule 65: right after "Create project" made a team's project, claims the email of it to the
 * team's other members (`claimTeamEmails`, which does so once per project, ever) and sends it
 * after the response (`tellTeam`). Returns to how many it goes, for the page's status line: 0
 * where nothing was claimed, and where the claim failed, which is logged and fails nothing.
 */
export async function emailTeam(person: Person, projectId: string): Promise<number> {
  try {
    const claimed = await claimTeamEmails(person, projectId)
    if (!claimed || claimed.to.length === 0) return 0
    after(() => tellTeam(claimed))
    return claimed.to.length
  } catch (error) {
    console.error('[hub] the email of a team’s new project to its members was not claimed', error)
    return 0
  }
}

/**
 * Rule 65: emails each member of a team that it has a new project, one by one: their own email,
 * with the link that stops these emails (lib/email-links.ts, `projects`) and its one click; a
 * failure is logged, and the others go all the same. A restart meanwhile loses the rest:
 * nothing tries them again.
 */
export async function tellTeam(
  { project, team, to }: TeamEmails,
  pauseMs = PAUSE_MS,
): Promise<void> {
  const url = `${env.BETTER_AUTH_URL}${groupPath(project)}`
  const [name, of] = [emailName(project.name), emailName(team)]
  for (const [index, { id, email }] of to.entries()) {
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, pauseMs))
    try {
      const { settings, unsubscribe } = await stopLinks({ person: id, lines: [], projects: true })
      await sendEmail({
        kind: 'team-project',
        to: email,
        subject: teamProjectSubject(of, name),
        body: TeamProjectEmail({ group: name, team: of, url, settings }),
        idempotencyKey: `team-project/${project.id}/${id}`,
        headers: {
          'List-Unsubscribe': `<${unsubscribe}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      })
    } catch (error) {
      console.error('[hub] the email of a team’s new project to a member could not be sent', error)
    }
  }
}

/**
 * Rule 72: right after Save added an event, whom it is emailed to (`newEventEmails`), sent after
 * the response (`tellOfEvent`). Returns to how many it goes, for the status line: 0 where it
 * goes to nobody, and where reading whom failed, which is logged and fails nothing.
 */
export async function emailEvent(person: Person, eventId: string): Promise<number> {
  try {
    const emails = await newEventEmails(person, eventId)
    if (!emails || emails.to.length === 0) return 0
    after(() => tellOfEvent(emails))
    return emails.to.length
  } catch (error) {
    console.error('[hub] the email of a new event to its group’s members was not read', error)
    return 0
  }
}

/**
 * Rule 72: emails each member of a team or a project that it has a new event, one by one: their
 * own email, with the link that stops these emails (lib/email-links.ts, `events`) and its one
 * click; a failure is logged, and the others go all the same. A restart meanwhile loses the
 * rest: nothing tries them again. When and where it is say the event's own lines, each cut as a
 * name is.
 */
export async function tellOfEvent(
  { event, group, to }: EventEmails,
  pauseMs = PAUSE_MS,
): Promise<void> {
  const url = `${env.BETTER_AUTH_URL}${groupPath(group)}#events`
  const [title, of] = [emailName(event.title), emailName(group.name)]
  const [when, where] = [emailName(eventWhenLabel(event)), emailName(event.location)]
  for (const [index, { id, email }] of to.entries()) {
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, pauseMs))
    try {
      const { settings, unsubscribe } = await stopLinks({ person: id, lines: [], events: true })
      await sendEmail({
        kind: 'new-event',
        to: email,
        subject: newEventSubject(of, title),
        body: NewEventEmail({ group: of, event: title, when, where, url, settings }),
        idempotencyKey: `new-event/${event.id}/${id}`,
        headers: {
          'List-Unsubscribe': `<${unsubscribe}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      })
    } catch (error) {
      console.error('[hub] the email of a new event to a member could not be sent', error)
    }
  }
}
