import type { GroupKind } from '@/generated/prisma/client'

/** The website's privacy page: at the foot of every page, and wherever the hub asks for data. */
export const PRIVACY_URL = 'https://peopleforapause.net/privacy/'

/** The website's signup form (Spec 4): the sign-in page links it for whoever has not signed up. */
export const JOIN_URL = 'https://peopleforapause.net/join/'

/** Our events, on Luma: beside the application in the welcome email, and while one waits (P 10, 12). */
export const EVENTS_URL = 'https://luma.com/pfp'

/** How to write markdown, in a minute: linked where a form's texts are markdown. */
export const MARKDOWN_URL = 'https://commonmark.org/help/'

/** A local team is near a person within this many miles (P 14.4, 18). */
export const NEARBY_MILES = 50

/**
 * The vacancy behind "Apply to lead a local group", at the foot of Teams (P 18; the project
 * ",create hub v2", Spec 13.4): "Start a local group" of before v2, by its fixed address. It
 * is the one vacancy that still has a page, `LEAD_PATH`.
 */
export const START_A_GROUP_SLUG = 'start-a-local-group'

/** "Apply to lead a local group": its application, and what became of it once it is sent. */
export const LEAD_PATH = '/teams/lead'

// A page of the hub, as the hub writes its addresses: /, /teams, /projects/town-halls/2,
// /manage/town-halls/step?id=…. Nothing with dots, backslashes, empty segments or escapes,
// which a browser may read as another site (//example.org, /..//example.org).
const HUB_PAGE = /^\/$|^(?:\/[A-Za-z0-9_-]+)+\/?(?:\?[A-Za-z0-9_=&-]*)?$/

/** Whether `path` is the address of a page of the hub, and of nothing else. */
export function isHubPage(path: string): boolean {
  return HUB_PAGE.test(path)
}

/** The request header in which proxy.ts names the page that was asked for (lib/session.ts). */
export const ASKED_FOR = 'x-hub-asked-for'

/** The hub's address before peopleforapause.net. Its DNS record still leads to the hub. */
export const OLD_HUB_HOST = 'hub.peopleforapause.org'

/**
 * Where a page asked for at the hub's old address is sent (proxy.ts): the same page at the
 * hub's address, `hubUrl`, so that links in emails sent before the move, sign-in links among
 * them, still work. Null for any other address, for a form's POST, which a redirect would
 * lose, and while the hub's address is the old one.
 */
export function movedPage(
  host: string | null,
  method: string,
  pathAndQuery: string,
  hubUrl: string,
): string | null {
  if (host !== OLD_HUB_HOST || (method !== 'GET' && method !== 'HEAD')) return null
  if (new URL(hubUrl).host === OLD_HUB_HOST) return null
  // Appended, never resolved: a path such as //evil.example stays a path of the hub.
  return hubUrl + pathAndQuery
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
 * A group's page (P; Spec 21): /projects/… for a project, /teams/… for a team. Of the
 * vacancies only the application to lead a local group has a page; the others, which the
 * switch hid (Spec 13.4), are decided from the admins' list, where their Manage leads back.
 */
export function groupPath(group: { kind: GroupKind; slug: string }): string {
  if (group.kind === 'vacancy') {
    return group.slug === START_A_GROUP_SLUG ? LEAD_PATH : '/applications'
  }
  const tab = group.kind === 'quest' || group.kind === 'collab' ? 'projects' : 'teams'
  return `/${tab}/${encodeURIComponent(group.slug)}`
}

/**
 * What stands below /projects/ and /teams/ beside the pages of projects and teams: no
 * project or team gets one of these as its address (lib/manage.ts, `isSlug`).
 */
export const RESERVED_SLUGS: readonly string[] = ['browse', 'new', 'past', 'local', 'lead']

/** "Create a project": its form, which a template fills in (P 15.4). */
export function newProjectPath(): string {
  return '/projects/new'
}

/** "Create team project", from a team's page: the same form, for a project of that team (P 19). */
export function teamProjectPath(team: { slug: string }): string {
  return `/teams/${encodeURIComponent(team.slug)}/new-project`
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
 * A step's page, and a collab's task's (Spec 14.1): its number among its project's steps or
 * tasks, from 1.
 */
export function stepPath(group: { kind: GroupKind; slug: string }, number: number): string {
  return `${groupPath(group)}/${number}`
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

/** The form of a step in Manage: of the step with this id, or of a new one. */
export function stepFormPath(group: { slug: string }, stepId?: string): string {
  return `${managePath(group)}/step${stepId ? `?id=${encodeURIComponent(stepId)}` : ''}`
}

/** The form of a collab's task in Manage: of the task with this id, or of a new one. */
export function taskFormPath(group: { slug: string }, taskId?: string): string {
  return `${managePath(group)}/task${taskId ? `?id=${encodeURIComponent(taskId)}` : ''}`
}

/** A direct link's page (Spec 8): what an admin copies and sends to whoever was vetted. */
export function directLinkPath(token: string): string {
  return `/join/${encodeURIComponent(token)}`
}

/**
 * The apply page of what is joined by application, below its own page (P 15.3, 17.4): a
 * project's, a team's. The vacancy's page is its application.
 */
export function applyPath(group: { kind: GroupKind; slug: string }): string {
  return group.kind === 'vacancy' ? groupPath(group) : `${groupPath(group)}/apply`
}
