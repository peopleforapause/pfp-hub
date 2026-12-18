import { createHash } from 'node:crypto'
import type { Enrolls, GroupKind } from '@/generated/prisma/client'
import { hubToday, isDay } from './days'
import { EVERYONE, webLink } from './format'
import { isLocal, isProject, type Joining } from './kinds'
import { isHubPage, RESERVED_SLUGS } from './links'
import { SHARE } from './projects'
import { lines, markdown, NAME_TOO_LONG, nameTooLong, oneLine, refuse } from './text'
import { isZip } from './zip'

// What Manage saves: which fields a project, a team and the vacancy have (lib/kinds.ts), and
// what each may hold. The forms of app/manage/ are built from this, and their actions read
// them with it; a field a group does not have is never read. A reader given `why` says there
// why it refuses a form, a line for each field it refuses, which the form that comes back
// shows (lib/kept.ts). No text is refused or cut for its length or its number of lines (since
// 2026-11-29, Simon's word in the vault's item "keep what was typed when a hub form refuses a
// save"): only an address, a number's range, the forms of a day and a link, and a name's length
// (`NAME_MAX` of lib/text.ts, since 2026-12-01) are held.

/** The texts: markdown, rendered by components/markdown.tsx. */
const TEXTS = ['description', 'expectations', 'instructions', 'resources'] as const

/**
 * Besides the texts: a line each, of a card and a page's head; a ZIP code; and what the apply
 * page asks, a question to a line (lib/applications.ts).
 */
export type ContentField =
  (typeof TEXTS)[number] | 'name' | 'commitment' | 'place' | 'zip' | 'questions'

/**
 * What a group keeps for its members (data/rules.ts, rules 3, 31 and 40), which the form sets
 * apart: a project its instructions (its resources everyone reads who opens it), a team its
 * resources.
 */
export function forMembers(kind: GroupKind): readonly ContentField[] {
  return isProject(kind) ? ['instructions'] : ['resources']
}

/**
 * Its kind, how it is joined, whether it is a template and whether it is a project nobody joins
 * (`enrolls`) decide which fields a group has.
 */
type Shaped = Pick<Joining, 'kind' | 'byApplication'> & {
  template?: boolean
  enrolls?: Joining['enrolls']
}

/**
 * A group's fields, in the order of its form: first what everyone reads, then the members'.
 * Only what a page of v2 shows: a project has the time it takes (`commitment`), a local team
 * its town (`place`) and its ZIP code, from which its distances are measured. What is joined
 * by application says what it expects of applicants and what it asks them, and a project what
 * it expects also where it is joined with one click, as its page shows that whatever its way
 * in (since 2026-11-30, when the quests that took applications stopped: their expectations
 * stay theirs to change). A project that people join has its questions whatever its way in:
 * its Manage shows them below "By application", which whoever manages it picks there (rule 63;
 * since 2026-11-30), and its apply page asks them while it is joined by application. The
 * vacancy has what its page says and asks, and keeps nothing for members. Nor does a template,
 * which nobody is in, joins or applies to, and whose copies get no instructions, expectations
 * or questions (since 2026-11-29: what one has stays stored, and counts again once it is no
 * template).
 */
export function fieldsOf({
  kind,
  byApplication,
  template = false,
  enrolls = null,
}: Shaped): readonly ContentField[] {
  if (kind === 'vacancy') return ['name', 'description', 'questions']
  const asked: ContentField[] = byApplication && !template ? ['expectations', 'questions'] : []
  if (isProject(kind)) {
    if (template) return ['name', 'commitment', 'description', 'resources']
    // A project nobody joins is applied to by nobody either (rule 7).
    const asks: ContentField[] = enrolls === null ? ['questions'] : []
    return [
      'name',
      'commitment',
      'description',
      'expectations',
      ...asks,
      'resources',
      'instructions',
    ]
  }
  const where: ContentField[] = isLocal(kind) ? ['place', 'zip'] : []
  return ['name', ...where, 'description', ...asked, 'resources']
}

/**
 * What a local community's members edit of it, who do not manage it (data/rules.ts, rule 39):
 * its description and its resources.
 */
export const OF_MEMBERS = ['description', 'resources'] as const satisfies readonly ContentField[]

/**
 * The fields of a group's Manage for the person: all of them, or what a community's member
 * edits; none of a project that follows a template, whose are the template's (rule 67).
 */
export function editedFieldsOf(
  group: Shaped & { manages: boolean; followsId?: string | null },
): readonly ContentField[] {
  if (group.followsId) return []
  const fields = fieldsOf(group)
  return group.manages ? fields : fields.filter((field) => isOfMembers(field))
}

const isOfMembers = (field: string) => (OF_MEMBERS as readonly string[]).includes(field)

/** A page's address: short enough for a link to be read. */
export const SLUG_MAX = 60
/** A project's place among the recommended ones. */
export const PLACE_MAX = 99

/**
 * A link somebody typed into a form: null for none, undefined for one no page may link. Kept
 * as it was typed (a page links what `webLink` makes of it), so that what was saved once is
 * no longer when its form is saved again.
 */
export function readLink(value: unknown): string | null | undefined {
  const typed = oneLine(value)
  if (!typed) return null
  return webLink(typed) ? typed : undefined
}

export type GroupContent = { name: string } & Partial<Record<Exclude<ContentField, 'name'>, string>>

/**
 * The fields of a group's form: all it has, or `fields` where the person edits only some of
 * them (`editedFieldsOf`). Null unless all of it is sound: a name where the form has one, of
 * `NAME_MAX` characters at most, and a local team's ZIP code (its distances are measured from it).
 */
export function readContent(
  group: Shaped,
  form: FormData,
  fields?: undefined,
  why?: string[],
): GroupContent | null
export function readContent(
  group: Shaped,
  form: FormData,
  fields: readonly ContentField[],
  why?: string[],
): Partial<GroupContent> | null
export function readContent(
  group: Shaped,
  form: FormData,
  fields: readonly ContentField[] = fieldsOf(group),
  why: string[] = [],
): Partial<GroupContent> | null {
  const content: Partial<GroupContent> = {}
  const refused: (string | false)[] = []
  for (const field of fields) {
    if (field === 'questions') {
      // A form that does not hold the field was opened before the hub had it: its Save must
      // not take back the questions set since, so they are not read, and stay as they are.
      if (!form.has(field)) continue
      // A question to a line: no line is empty.
      content.questions = lines(form.get(field)).replace(/\n+/g, '\n')
      continue
    }
    const isText = (TEXTS as readonly string[]).includes(field)
    const value = isText ? markdown(form.get(field)) : oneLine(form.get(field))
    refused.push(field === 'name' && !value && 'The name is empty.')
    refused.push(field === 'name' && nameTooLong(value) && NAME_TOO_LONG)
    refused.push(field === 'zip' && !isZip(value) && 'A ZIP code has five digits.')
    content[field] = value
  }
  return refuse(why, refused) ? null : content
}

/** Why a link of a resource is refused (`readPageLink`), named as `what`. */
export function notAPage(what: string): string {
  return `${what} starts with https:// for a page of the web, or with / for a page of the hub, such as /teams, without # or a dot.`
}

/**
 * A link somebody typed for a resource: a page of the web, or a page of the hub (`/teams`).
 * Null for none, undefined for one no page may link.
 */
export function readPageLink(value: unknown): string | null | undefined {
  const typed = oneLine(value)
  return isHubPage(typed) ? typed : readLink(typed)
}

/**
 * The last part of a page's address: lower-case letters and digits, joined by hyphens, and
 * none of the addresses the hub keeps for its own pages (`RESERVED_SLUGS`).
 */
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

export function isSlug(value: string): boolean {
  return value.length <= SLUG_MAX && SLUG.test(value) && !RESERVED_SLUGS.includes(value)
}

/** The address a name gives its page: "Op-eds & letters" is op-eds-letters. May be empty. */
export function slugOf(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, SLUG_MAX)
    .replace(/^-+|-+$/g, '')
}

export type NewSettings = { hidden: boolean }

/**
 * What only admins set of a project (the project ",create hub v2", Spec 14.1): whether it is
 * listed for everyone (not a team's project, nor a template), its place among the recommended
 * ones (none: not recommended), whether it is a template, and the line on what it is a template
 * for, on its card in Resources (the vault's project ",get protest project template live on the
 * hub", Spec 14.1).
 */
export type ProjectSettings = {
  listed: boolean
  recommended: number | null
  template: boolean
  templateLine: string
}

/**
 * What only admins set of a group that is there, in its Admin: the page's address, whether it is
 * hidden, and of a project what `projectSettingsOf` says. Its lead an admin makes beside a member
 * (`setLead` in data/manage.ts; since 2026-11-29).
 */
export type Settings = { slug: string; hidden: boolean } & Partial<ProjectSettings>

/** What says which settings a group has. */
type Set = { kind: GroupKind; teamId: string | null; enrolls: Enrolls | null; template: boolean }

/**
 * Whether admins set a project's Template, and with `all` its listing and its place: not of a
 * team's project, which is never listed, nor of a template, which everyone in the hub finds on
 * Resources and which stands in no list (since 2026-11-29). What a project had of them stays as
 * it was while it is a template, and counts again once it is none.
 */
export function projectSettingsOf({
  kind,
  teamId,
  enrolls,
  template,
}: Set): 'all' | 'template' | null {
  if (!isProject(kind) || enrolls !== null) return null
  return teamId === null && !template ? 'all' : 'template'
}

/**
 * What only admins set of a group that is being added: whether it is hidden until it is ready
 * (its checkbox). Its address comes from its name, and its lead an admin makes beside a member
 * in its Manage (`setLead` in data/manage.ts; since 2026-12-14 the one way: before, its form
 * named one by their email). A form opened before still sends that email, which names nobody.
 */
export function readNewSettings(form: FormData): NewSettings {
  return { hidden: form.get('hidden') === 'on' }
}

/**
 * And of one that exists (`Settings`): the page's address, whether it is hidden, and of a
 * project what `projectSettingsOf` says it has; no lead, whatever a form opened before
 * 2026-11-29 still sends of one. It is listed where "Share with" says "Everyone" (since
 * 2026-11-29), or, in a form opened before, where the box "Listed for everyone" is ticked. A
 * form without the template's line, opened before the hub had one, leaves the line as it is.
 * Null unless the address, the line and the place are sound.
 */
export function readSettings(group: Set, form: FormData): Settings | null {
  const slug = oneLine(form.get('slug'))
  if (!isSlug(slug)) return null
  const settings = { hidden: form.get('hidden') === 'on' }
  const has = projectSettingsOf(group)
  if (!has) return { slug, ...settings }
  const templateLine = oneLine(form.get('templateLine'))
  const asTemplate = {
    template: form.get('template') === 'on',
    ...(form.has('templateLine') && { templateLine }),
  }
  if (has === 'template') return { slug, ...settings, ...asTemplate }
  const typed = oneLine(form.get('recommended'))
  const recommended = typed ? Number(typed) : null
  const sound =
    recommended === null ||
    (Number.isInteger(recommended) && recommended >= 1 && recommended <= PLACE_MAX)
  if (!sound) return null
  const listed = form.has('share')
    ? oneLine(form.get('share')) === SHARE.listed
    : form.get('listed') === 'on'
  return { slug, ...settings, ...asTemplate, listed, recommended }
}

/**
 * A project's task as Manage changes it (Spec 14.1): its title, its how-to (markdown), who does
 * it (since 2026-12-10, the vault's item "consider revamping projects so it's not project level
 * quest vs collab but task level"): one person, several (`several`) or everyone (`everyone`,
 * never with `several`); its steps, one to a line (`readTaskSteps`), and the day it is due
 * (null: none). Of a task for people also whose it is (`people`, the ids of its people, sorted
 * as `holdersOf` sorts them, so that a form's mark of them tells whether they were changed;
 * none: unclaimed), done or not, and where its result is (`readResult`). Since round 2 of that
 * item, every task has this one form: a task for everyone has what a quest's step had no more.
 */
export type TaskContent = {
  title: string
  body: string
  everyone: boolean
  several: boolean
  people: string[]
  done: boolean
  result: string
  steps: string
  due: string | null
}

/** Who does a task, as its form's choice "Who does it" names it (`who`). */
export const WHO = { one: 'One person', several: 'Several people', everyone: EVERYONE } as const

/**
 * A task's steps as its form has them, one to a line, which whoever has the task ticks on its
 * page (the vault's project ",get protest project template live on the hub", Spec 17): no
 * line is empty. As many as there are lines, each as long as it is (since 2026-11-29; before,
 * 20 of 200 characters at most). Typed as a list, "- Book a room", a line loses its bullet: a
 * step is plain text, with its mark to tick before it.
 */
export function readTaskSteps(value: unknown): string {
  return lines(value)
    .split('\n')
    .map((line) => line.replace(/^[-*•](?: |$)/, ''))
    .filter(Boolean)
    .join('\n')
}

/**
 * Where a task's result is, as whoever marks it done writes it, or whoever manages its project
 * (the vault's project ",get protest project template live on the hub", Spec 11): a link or a
 * short note, markdown like its how-to.
 */
export function readResult(value: unknown): string {
  return markdown(value)
}

/**
 * A task's form in Manage: its title and its how-to; who does it (`who`: `WHO`), but in a
 * project nobody joins, whose tasks are all for everyone (`fixed`: Get started, which admins
 * alone manage); its steps and its due date (a template's form has its title, how-to, who does
 * it and steps alone: its task is nobody's and not done, and a copy gets no due date); of a
 * task for people, whose it is ("Claimed by", a box for
 * each of the project's members, of which those ticked are sent), whether it is done and where
 * its result is (a new task's form has neither: it is not done). The form shows whose it is,
 * Done and its result while who does it is not "Everyone": of those nothing is read then, and
 * what its task has of them stays as it is. Whose it is, the data-access module holds against
 * the project's members. Null unless there is a title, who does it is picked and the due date,
 * if any, is a day; `why` says why not.
 */
export function readTask(
  form: FormData,
  fixed: boolean,
  why: string[] = [],
): (Pick<TaskContent, 'title' | 'body' | 'everyone' | 'several'> & Partial<TaskContent>) | null {
  const title = oneLine(form.get('title'))
  const who = fixed ? 'everyone' : oneLine(form.get('who'))
  const everyone = who === 'everyone'
  const due = oneLine(form.get('due'))
  // In the order of the form.
  const refused = refuse(why, [
    !title && 'The title is empty.',
    !Object.hasOwn(WHO, who) && 'Who does it is not picked.',
    due !== '' && !isDay(due) && 'The due date is no day.',
  ])
  if (refused) return null
  const body = markdown(form.get('body'))
  const steps = form.has('steps') ? readTaskSteps(form.get('steps')) : undefined
  const shared = {
    title,
    body,
    everyone,
    several: who === 'several',
    ...(steps !== undefined && { steps }),
    ...(form.has('due') && { due: due || null }),
  }
  if (everyone) return shared
  const result = form.has('result') ? readResult(form.get('result')) : undefined
  const people = form.getAll('person').map((id) => oneLine(id).slice(0, 100))
  return {
    ...shared,
    people: holdersOf(people.filter(Boolean)),
    done: form.get('done') === 'on',
    ...(result !== undefined && { result }),
  }
}

/**
 * An event of a project or a team as Manage changes it (the vault's item "consider revamping
 * projects so it's not project level quest vs collab but task level", Spec 10): its title, its
 * day (null: none, it stands until it is removed), when it starts as one line says it (empty:
 * not said), where it is as one line says it (since 2026-12-12, Simon's ask; empty: not said),
 * and its link (an address of the web; null: none).
 */
export type EventContent = {
  title: string
  day: string | null
  time: string
  location: string
  link: string | null
}

/**
 * An event's form in Manage (rule 71): null unless there is a title, the day, if any, is a day
 * that has not passed (`today`: one that has shows nowhere) and the link, if any, an address
 * of the web; `why` says why not.
 */
export function readEvent(
  form: FormData,
  why: string[] = [],
  today = hubToday(),
): EventContent | null {
  const title = oneLine(form.get('title'))
  const day = oneLine(form.get('day'))
  const link = readLink(form.get('link'))
  const refused = refuse(why, [
    !title && 'The title is empty.',
    day !== '' && !isDay(day) && 'The day is no day.',
    isDay(day) && day < today && 'The day has passed.',
    link === undefined && 'The link starts with https://.',
  ])
  if (refused) return null
  return {
    title,
    day: day || null,
    time: oneLine(form.get('time')),
    location: oneLine(form.get('location')),
    link: link ?? null,
  }
}

/**
 * A team's role as Manage changes it (data/rules.ts, rule 53): its name, its text (markdown),
 * where all else of it stands, who holds it, by their ids, sorted, so that a form's mark of
 * them tells whether they were changed, whether it is open to more people while held, and
 * whether the team's members apply for it, where they would else claim it (rule 73): of a form
 * that did not ask that, undefined.
 */
export type RoleContent = {
  name: string
  description: string
  holders: string[]
  several: boolean
  byApplication?: boolean
}

/**
 * What a new role's text starts with (the vault's item "create a role feature within Teams in
 * the hub", Spec 11): the four things Matilda asked a role to say, a heading each, to write
 * below and to change.
 */
export const NEW_ROLE_TEXT = [
  '## About the role',
  '## Reports to',
  '## Accountabilities and objectives',
  '## Resources and people to know',
].join('\n\n\n')

/** The ids of the role's holders, as a form's boxes send them and as its mark has them. */
export function holdersOf(ids: readonly string[]): string[] {
  return [...new Set(ids)].sort()
}

/**
 * A role's form in Manage: its name, its text, how the team's members get it (`get`, one of
 * two), whether it is open to more people (a box), and "Held by", a box for each of the team's
 * members, of which those ticked are sent. Who of them is a member, the data-access module holds
 * against the team. Null unless there is a name, of `NAME_MAX` characters at most; `why` says
 * why not.
 */
export function readRole(form: FormData, why: string[] = []): RoleContent | null {
  const name = oneLine(form.get('name'))
  if (refuse(why, [!name && 'The name is empty.', nameTooLong(name) && NAME_TOO_LONG])) return null
  const holders = form.getAll('holder').map((id) => oneLine(id).slice(0, 100))
  const get = form.get('get')
  return {
    name,
    description: markdown(form.get('description')),
    holders: holdersOf(holders.filter(Boolean)),
    several: form.get('several') === 'on',
    byApplication: get === null ? undefined : oneLine(get) === 'application',
  }
}

/** What a form shows of a value, to tell on Save whether its user changed it. */
export function mark(value: string | number | boolean | null | undefined): string {
  return createHash('sha256')
    .update(String(value ?? ''))
    .digest('base64url')
    .slice(0, 16)
}

/**
 * Of what a form sent, what its user changed. A form of Manage carries, as `was.<field>`, the
 * mark of every value it showed when it was opened (`Marks` in components/form.tsx), and its
 * action writes only the fields that differ from it: whoever saves a form that stood open for
 * an hour takes back nothing another has saved in the meantime. Two who change the same field:
 * the later one stands. A request without marks changes all it holds.
 */
export function changed<Read extends object>(read: Read, form: FormData): Partial<Read> {
  const fields = Object.entries(read).filter(
    ([field, value]) => oneLine(form.get(`was.${field}`)) !== mark(value),
  )
  return Object.fromEntries(fields) as Partial<Read>
}

/**
 * Rule 76: the team of its family that "Share with" in a project's Manage moves it to, by its
 * address: the one picked, where this form changed it (`changed`: a form that stood open while
 * somebody else moved the project moves it back nowhere); null for none.
 */
export function readMove(form: FormData): string | null {
  const share = oneLine(form.get('share'))
  if (!share.startsWith(SHARE.team) || !('team' in changed({ team: share }, form))) return null
  return share.slice(SHARE.team.length)
}

/**
 * The forms that add a team, by their buttons beside the title of Teams, in their order (the
 * project ",create hub v2", Spec 18; there since 2026-11-30, before on "Add to the hub"): a
 * national team, and a local circle or a local group, which its form picks (since 2026-12-14,
 * the vault's item "drop the lead's email from the hub's new team forms and offer circle or
 * group"; before, it was a local group's form, which added a local circle where it named no
 * lead who had signed up). A form is at the address of its kind (`?kind=`). A project is
 * created by "Create a project", like anyone's, and listed in its Manage; a volunteer's local
 * community by "Start a local circle".
 */
export const KINDS = {
  national_team: 'New national team',
  local_group: 'New local circle or group',
} as const satisfies Partial<Record<GroupKind, string>>

/**
 * The kind of what is added, as the address of its form and the form name it: a national team,
 * a local circle or a local group; null for anything else.
 */
export function readKind(value: unknown): GroupKind | null {
  const kind = oneLine(value) as GroupKind
  return kind === 'national_team' || isLocal(kind) ? kind : null
}

/** What is added, and how it will be joined: nobody adds a project nobody joins. */
export type Added = Joining & { enrolls: null }

/**
 * How a new one of a kind is joined: a project as whoever adds it says (`open`: with one
 * click), a local group and a local circle with one click (since 2026-11-28), a
 * national team and the vacancy by application.
 */
export function added(kind: GroupKind, open = false): Added {
  const byApplication = isProject(kind) ? !open : !isLocal(kind)
  return { kind, byApplication, enrolls: null }
}

/** What a form that adds a team adds. */
export function addedBy(form: FormData): Added | null {
  const kind = readKind(form.get('kind'))
  return kind && added(kind)
}
