import type { GroupKind } from '@/generated/prisma/client'
import { isProject } from './kinds'

/** The website's privacy page: at the foot of every page, and wherever the hub asks for data. */
export const PRIVACY_URL = 'https://peopleforapause.net/privacy/'

/** The website's signup form (Spec 4): the sign-in page links it for whoever has not signed up. */
export const JOIN_URL = 'https://peopleforapause.net/join/'

/** Our events, on Luma: beside the application in the welcome email, and while one waits (P 10, 12). */
export const EVENTS_URL = 'https://luma.com/pfp'

/** How to write markdown, in a minute: linked where a form's texts are markdown. */
export const MARKDOWN_URL = 'https://commonmark.org/help/'

/**
 * A local team, a member or an event is near a person or a point within this many miles (P
 * 14.4, 18): on Teams, on the map, and on a local circle's or a local group's page (rule 69).
 * 30 since 2026-12-08 (Simon: 50 is too far to meet; at 40 Baltimore would be near DC).
 */
export const NEARBY_MILES = 30

/**
 * The vacancy behind "Apply to lead a local group", at the foot of Teams (P 18; the project
 * ",create hub v2", Spec 13.4): "Start a local group" of before v2, by its fixed address. It
 * is the one vacancy that still has a page, `LEAD_PATH`.
 */
export const START_A_GROUP_SLUG = 'start-a-local-group'

/** "Apply to lead a local group": its application, and what became of it once it is sent. */
export const LEAD_PATH = '/teams/lead'

/**
 * The page that an admin's Accept of an application to the hub opens: the application, and the
 * welcome that it sends (the vault's item `make the hub's acceptance email a personal welcome
 * from the admin who accepted`, Spec 2). `id` is the request's.
 */
export function acceptPath(id: string): string {
  return `/applications/accept?id=${encodeURIComponent(id)}`
}

/** Every announcement, for admins (rule 16): the current ones, then the past ones. */
export const ANNOUNCEMENTS_PATH = '/announcements'

/** An announcement's own page: its instructions, and Mark done of a task. */
export function announcementPath(id: number): string {
  return `${ANNOUNCEMENTS_PATH}/${id}`
}

/** The admins' form of an announcement: a new one, or with its id the one to change. */
export function announcementFormPath(id?: number): string {
  return id === undefined ? '/announcement' : `/announcement?id=${id}`
}

/**
 * "Welcome email": the page of its text for everyone and an admin's own version (Spec 9 and 10
 * there), from Applications.
 */
export const WELCOME_PATH = '/applications/welcome'

/**
 * "How people heard about us": the answers to the application's question counted, for admins,
 * from Applications (the vault's item "add how did you hear about us after signup").
 */
export const HEARD_PATH = '/applications/heard'

/**
 * "Reply by email" of a piece of feedback, from Feedback (the vault's item `let admins reply to
 * feedback by email from the hub`, Spec 1): the feedback, and the reply as it will go. `id` is the
 * feedback's.
 */
export function replyPath(id: string): string {
  return `/feedback/reply?id=${encodeURIComponent(id)}`
}

/**
 * A piece of feedback on Feedback, from its card in a DM, for admins (the vault's item "let the
 * feedback card of a message open its feedback"): the page there, marked and open where it is
 * resolved (`id`), scrolled to it. `id` is the feedback's.
 */
export function feedbackPath(id: string): string {
  return `/feedback?id=${encodeURIComponent(id)}#${feedbackAnchor(id)}`
}

/** The element of a piece of feedback on Feedback, which `feedbackPath` scrolls to. */
export function feedbackAnchor(id: string): string {
  return `feedback-${id}`
}

// A page of the hub, as the hub writes its addresses: /, /teams, /projects/town-halls/2,
// /manage/town-halls/task?id=…. Nothing with dots, backslashes, empty segments or escapes,
// which a browser may read as another site (//example.org, /..//example.org).
const HUB_PAGE = /^\/$|^(?:\/[A-Za-z0-9_-]+)+\/?(?:\?[A-Za-z0-9_=&-]*)?$/

/** Whether `path` is the address of a page of the hub, and of nothing else. */
export function isHubPage(path: string): boolean {
  return HUB_PAGE.test(path)
}

/** The request header in which proxy.ts names the page that was asked for (lib/session.ts). */
export const ASKED_FOR = 'x-hub-asked-for'

/**
 * The request header in which proxy.ts names the page that is read: its path, without its
 * query, where the request is a GET (lib/session.ts notes it as opened: `opens`).
 */
export const OPENED = 'x-hub-opened'

// A page's path as the hub writes it, without a query: /, /teams, /projects/town-halls/2.
const PAGE_PATH = /^\/$|^(?:\/[A-Za-z0-9_-]+)+$/

/**
 * Whether the opening of the page at `path` is noted (data/people.ts, `noteOpened`): a page's
 * path as the hub writes it, but not a direct link's page, whose address is its secret
 * (`directLinkPath`; /join alone, the invitation's page, is noted), and nothing of signing in
 * or below /api, which no signed-in person opens as a page. The one address that carries a
 * secret is a direct link's: a sign-in link has its token in the query, which no note keeps.
 */
export function isNoted(path: string): boolean {
  return (
    path.length <= 200 &&
    PAGE_PATH.test(path) &&
    !/^\/(?:join\/|sign-in(?:\/|$)|api(?:\/|$))/.test(path)
  )
}

/**
 * Whether a request asks again for the very page it comes from, for the page that stands
 * there: a fresh render in place (`router.refresh()`), which Messages' signal asks for with
 * every message (components/messages/live.tsx). Nobody opened a page then, and proxy.ts names
 * none as read. `asked` is the address that is asked for, its path and query; `from` where the
 * request says it comes from (its `Referer`); `fetched` whether a script of the page asks (its
 * `Sec-Fetch-Dest` is `empty`), as a link within the hub and a fresh render do, and a page
 * that is loaded does not. A link that changes the query alone comes from another address,
 * and is read like any page.
 */
export function rendersAgain(asked: string, from: string | null, fetched: boolean): boolean {
  if (!fetched || !from || !URL.canParse(from)) return false
  const { pathname, search } = new URL(from)
  return pathname + search === asked
}

/**
 * Where signing in leads, and the onboarding after it: `next`, the page somebody asked for
 * before they were signed in, carried there by the sign-in page, its email's link and their
 * forms. Anybody can write a link with a `next` of their own, so it counts only as a page of
 * the hub (`isHubPage`: never another site), and not as one that does something by being
 * opened (/api: Connect Discord) or that signs somebody in (/sign-in: as the link's writer).
 * Everything else is the main page.
 */
export function pageAfterSignIn(next: unknown): string {
  const page = typeof next === 'string' && next.length <= 200 && isHubPage(next)
  return page && !/^\/(?:api|sign-in)(?:[/?]|$)/.test(next) ? next : '/'
}

/** `path` with the page to go on to after it, where that is not the main page anyway. */
export function withNext(path: string, next: unknown): string {
  const page = pageAfterSignIn(next)
  return page === '/'
    ? path
    : `${path}${path.includes('?') ? '&' : '?'}next=${encodeURIComponent(page)}`
}

/**
 * Whether `next`, the page a sign-in link leads on to, is the deletion of one's own account
 * (app/me/delete), which whoever has only signed up opens too. A link there leads through no
 * application (data/sign-in-links.ts, `findSignInLink`) and carries no invitation of the
 * account's (lib/sign-in.ts, `deliverSignInLink`): it lets nobody into the hub on the way.
 */
export function leadsToDeletion(next: string | undefined): boolean {
  return next?.split('?')[0] === '/me/delete'
}

/**
 * A group's page (P; Spec 21): /projects/… for a project, /templates/… for a template (since
 * 2026-11-28, the vault's project ",get protest project template live on the hub"), /teams/…
 * for a team. Of the vacancies only the application to lead a local group has a page; the
 * others, which the switch hid (Spec 13.4), are decided from the admins' list, where their
 * Manage leads back.
 */
export function groupPath(group: { kind: GroupKind; slug: string; template?: boolean }): string {
  if (group.kind === 'vacancy') {
    return group.slug === START_A_GROUP_SLUG ? LEAD_PATH : '/applications'
  }
  const tab = !isProject(group.kind) ? 'teams' : group.template ? 'templates' : 'projects'
  return `/${tab}/${encodeURIComponent(group.slug)}`
}

/**
 * A local circle's page right after its creator started it or somebody joined it with one
 * click, with the box that leads to its channel (components/team-view.tsx, `HelloBox`).
 */
export function helloPath(group: { kind: GroupKind; slug: string }): string {
  return `${groupPath(group)}?hello=1`
}

/** Whether a page's query asks for the hello box (`helloPath`). */
export function readHello(value: unknown): boolean {
  return value === '1'
}

/** Resources' "Templates", where everyone finds the templates; `/templates` leads there. */
export const TEMPLATES_PATH = '/resources#templates'

/**
 * "Create a template", the admins' form, from Resources' "Templates" (since 2026-11-29): no
 * template has the address `new` (`RESERVED_SLUGS`).
 */
export const NEW_TEMPLATE_PATH = '/templates/new'

/**
 * What stands below /projects/, /templates/ and /teams/ beside the pages of projects, templates
 * and teams: no project or team gets one of these as its address (lib/manage.ts, `isSlug`).
 */
export const RESERVED_SLUGS: readonly string[] = ['browse', 'new', 'past', 'local', 'lead']

/**
 * Whose page of the hub `path` is, as a resource's row on Resources marks it: a project's
 * (/projects/<slug>, or a page below it), a team's (/teams/<slug>…), or neither.
 */
export function groupOfPage(path: string): 'project' | 'team' | null {
  const [, tab, slug] = path.split('?')[0].split('/')
  if (!slug || RESERVED_SLUGS.includes(slug)) return null
  return tab === 'projects' ? 'project' : tab === 'teams' ? 'team' : null
}

/**
 * "Create a project": its form, which a template fills in (P 15.4); with `template`, that one
 * picked: "Use this template" (the vault's project ",get protest project template live on the
 * hub", Spec 14.5).
 */
export function newProjectPath(template?: { slug: string }): string {
  return template ? `/projects/new?template=${encodeURIComponent(template.slug)}` : '/projects/new'
}

/** "Create team project", from a team's page: the same form, for a project of that team (P 19). */
export function teamProjectPath(team: { slug: string }): string {
  return `/teams/${encodeURIComponent(team.slug)}/new-project`
}

/**
 * "Create sub-team", in the Sub-teams of a national team's or a local group's page, for whoever
 * leads it and admins (data/rules.ts, rule 76; since 2026-12-18).
 */
export function subTeamPath(team: { slug: string }): string {
  return `/teams/${encodeURIComponent(team.slug)}/new-sub-team`
}

/**
 * A team's invite link (data/rules.ts, rule 52; since 2026-11-29), which no page shows: no
 * direct link (`directLinkPath`), it lets nobody into the hub (app/teams/[slug]/invite).
 */
export function groupInvitePath(team: { slug: string }): string {
  return `/teams/${encodeURIComponent(team.slug)}/invite`
}

/**
 * A team's role's page (data/rules.ts, rule 53; since 2026-11-29), below its team's: its id,
 * since two roles of a team may have one name.
 */
export function rolePath(team: { slug: string }, roleId: string): string {
  return `/teams/${encodeURIComponent(team.slug)}/roles/${encodeURIComponent(roleId)}`
}

/** The page where a member of the team applies for the role (rule 73; since 2026-12-14). */
export function applyForRolePath(team: { slug: string }, roleId: string): string {
  return `${rolePath(team, roleId)}/apply`
}

/** A community's application to become a local group (P 19; Spec 15). */
export function becomeGroupPath(team: { slug: string }): string {
  return `/teams/${encodeURIComponent(team.slug)}/become-a-group`
}

/** A person's profile. */
export function profilePath(id: string): string {
  return `/people/${encodeURIComponent(id)}`
}

/**
 * A task's page (Spec 14.1): its number among its project's tasks, from 1. A quest's step kept
 * its number as a task (the vault's item "consider revamping projects so it's not project level
 * quest vs collab but task level"), and so its address.
 */
export function taskPath(group: { kind: GroupKind; slug: string }, number: number): string {
  return `${groupPath(group)}/${number}`
}

/**
 * The page of a project's tasks all in full, one below the other (the vault's project ",get
 * protest project template live on the hub", Spec 19).
 */
export function allTasksPath(group: { kind: GroupKind; slug: string }): string {
  return `${groupPath(group)}/tasks`
}

/** Manage, the page of a group's lead and of admins (Spec 18); one address for every kind. */
export function managePath(group: { slug: string }): string {
  return `/manage/${encodeURIComponent(group.slug)}`
}

/**
 * Manage's Admin, saying why what an admin set was not taken: one `error` for each value
 * (`noticeOf` in components/manage-form.tsx).
 */
export function adminErrorsPath(group: { slug: string }, errors: string[]): string {
  return `${managePath(group)}?${errors.map((error) => `error=${error}`).join('&')}#admin`
}

/**
 * The form of a project's task in Manage: of the task with this id, or of a new one. `fromPage`:
 * opened by "Add a task" on the project's page, which it leads back to.
 */
export function taskFormPath(group: { slug: string }, taskId?: string, fromPage = false): string {
  return formPath(group, 'task', taskId, fromPage)
}

/**
 * The form of a team's role in Manage (rule 53): of the role with this id, or of a new one.
 * `fromPage`: opened by Edit on the role's page, which it leads back to.
 */
export function roleFormPath(group: { slug: string }, roleId?: string, fromPage = false): string {
  return formPath(group, 'role', roleId, fromPage)
}

/**
 * The form of a project's or a team's event in Manage (rule 71): of the event with this id, or
 * of a new one. `fromPage`: opened by "Add an event" on the group's page, which it leads back to.
 */
export function eventFormPath(group: { slug: string }, eventId?: string, fromPage = false): string {
  return formPath(group, 'event', eventId, fromPage)
}

/**
 * "Add a member", from the Manage of a team, for admins, or of a project, for whoever manages
 * it (rule 51): with `name`, whom it finds by that name; with `added`, whom it has just added;
 * with `limited`, that the day's limit refused an Add.
 */
export function addMemberPath(
  group: { slug: string },
  name = '',
  added = '',
  limited = false,
): string {
  const query = new URLSearchParams()
  if (name) query.set('name', name)
  if (added) query.set('added', added)
  if (limited) query.set('limit', '1')
  const search = String(query)
  return `${managePath(group)}/add-member${search && `?${search}`}`
}

function formPath(group: { slug: string }, of: string, id = '', fromPage = false): string {
  const query = new URLSearchParams()
  if (id) query.set('id', id)
  if (fromPage) query.set('from', 'page')
  const search = String(query)
  return `${managePath(group)}/${of}${search && `?${search}`}`
}

/**
 * Messages (the vault's project ",implement messaging in the hub", Spec 23): the tab, with the
 * list of one's conversations.
 */
export const MESSAGES_PATH = '/messages'

/**
 * A channel's page, below Messages: its group's id, not its address, so that a link still opens
 * after an admin changed that (Spec 23).
 */
export function channelPath(groupId: string): string {
  return `${MESSAGES_PATH}/${encodeURIComponent(groupId)}`
}

/**
 * A DM's page, below Messages: the other person's id, so that each of its two people has it at
 * an address of their own, and it opens before its first message (Spec 5, 23).
 */
export function dmPath(personId: string, about?: { group: string } | { feedback: string }): string {
  const path = `${MESSAGES_PATH}/dm/${encodeURIComponent(personId)}`
  if (!about) return path
  // With the card of what it is begun from (Spec 10), which the next message of the one who
  // opens it carries: "Ask a question" on a team's or project's page names its id, "Reply in a
  // DM" on a piece of feedback the feedback's.
  return 'group' in about
    ? `${path}?about=${encodeURIComponent(about.group)}`
    : `${path}?feedback=${encodeURIComponent(about.feedback)}`
}

/**
 * A conversation's page with its message of this id open to edit (the prototype's Spec 10), in
 * the query, so that it works without scripts too, at the message itself, where a page without
 * scripts then stands; `path` is the page as it stands.
 */
export function editPath(path: string, messageId: string): string {
  const id = encodeURIComponent(messageId)
  return `${path}${path.includes('?') ? '&' : '?'}edit=${id}#${id}`
}

/**
 * A conversation's page with its messages from the one with this id on (Spec 13): "Show earlier
 * messages". The query is the page's: a fresh render shows the same.
 */
export function fromPath(path: string, messageId: string): string {
  return `${path}${path.includes('?') ? '&' : '?'}from=${encodeURIComponent(messageId)}`
}

/**
 * A page with a thread's replies from the one with this id on (Spec 13): "Show earlier
 * replies", of a thread beside its channel and of a task's discussion. As `fromPath`, which
 * stays the channel's.
 */
export function repliesPath(path: string, replyId: string): string {
  return `${path}${path.includes('?') ? '&' : '?'}replies=${encodeURIComponent(replyId)}`
}

/**
 * A channel's page with the thread of its message with this id open (Spec 23): beside the
 * channel on a laptop, a screen of its own on a phone. In the query, so that a link and a
 * reload open the same; `from` (`fromPath`) stays the channel's, and `replies` (`repliesPath`)
 * is the thread's.
 */
export function threadPath(
  groupId: string,
  firstId: string,
  from?: string | null,
  replies?: string | null,
): string {
  const path = `${channelPath(groupId)}?thread=${encodeURIComponent(firstId)}`
  const channel = from ? fromPath(path, from) : path
  return replies ? repliesPath(channel, replies) : channel
}

/** Threads: the threads one follows (the messaging prototype's Spec 9). */
export const THREADS_PATH = `${MESSAGES_PATH}/threads`

/**
 * Where a page's way back leads that was opened from Messages (`?back=`): a task's page or a
 * profile opened in a conversation leads back to it, a thread opened in Threads back to Threads
 * (Simon, 2026-12-01; elsewhere they lead to the project's page, the map, the channel). Read as
 * `next` is (`pageAfterSignIn`: a page of the hub, never another site), and a page of Messages
 * alone, which the way back names "Messages"; null for anything else.
 */
export function backTo(value: unknown): string | null {
  const page = pageAfterSignIn(value)
  return /^\/messages(?:[/?]|$)/.test(page) ? page : null
}

/** `path`, whose way back leads to `back`, a page of Messages (`backTo`). */
export function withBack(path: string, back: string): string {
  return `${path}${path.includes('?') ? '&' : '?'}back=${encodeURIComponent(back)}`
}

/**
 * A direct link's page (Spec 8): what an admin copies and sends to whoever was vetted. With
 * `then` "profile", whoever it lets in goes on to their profile's form (`thenAfterLink`), not
 * to the page the link leads to: where a sign-in link that carries an account's invitation leads
 * (rule 25; lib/sign-in.ts). It names that page by a word, since no `next` holds a page's
 * address in its own (`isHubPage`).
 */
export function directLinkPath(token: string, then?: 'profile'): string {
  return `/join/${encodeURIComponent(token)}${then ? `?then=${then}` : ''}`
}

/** Where a direct link's page sends whoever it let in, as its `then` asks; null: as the link does. */
export function thenAfterLink(then: unknown): string | null {
  return then === 'profile' ? '/me/edit' : null
}

/**
 * The apply page of what is joined by application, below its own page (P 15.3, 17.4): a
 * project's, a team's. The vacancy's page is its application. `roleId`: opened from the page of
 * that role of the team, for which the application then says it is (rule 73).
 */
export function applyPath(group: { kind: GroupKind; slug: string }, roleId?: string): string {
  if (group.kind === 'vacancy') return groupPath(group)
  return `${groupPath(group)}/apply${roleId ? `?role=${encodeURIComponent(roleId)}` : ''}`
}
