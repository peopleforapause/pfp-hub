import type { NewCommunity, NewSubTeam } from '@/data/teams'
import { firstOf } from './format'
import { lines, markdown, NAME_MAX, NAME_TOO_LONG, nameTooLong, oneLine, refuse } from './text'
import { isState } from './zip'

// What the forms of the tab Teams may hold (P 18, 19). The forms tell the browser the same,
// so only a request no form sent comes back.

/**
 * A local circle's name follows from its town: "Asheville circle" (Simon, 2026-12-01, the vault's
 * item `local group naming, and forming vs established groups`; from 2026-11-28 "Asheville for a
 * Pause", Spec 14.8, which is now a local group's alone; P 17.1 had "People for a Pause
 * Asheville").
 */
export const COMMUNITY_SUFFIX = 'circle'

export function communityName(town: string): string {
  return `${town} ${COMMUNITY_SUFFIX}`
}

const CIRCLE_ENDING = ` ${COMMUNITY_SUFFIX}`

/**
 * A team's name where it stands on its own: of a sub-team its parent's too, "Comms team › Social
 * media" (rule 76): in Messages, an email, a project's card, a profile, Your teams. Its own page
 * and its parent's say its name alone.
 */
export function teamName({ name, parent }: { name: string; parent?: { name: string } | null }) {
  return parent ? `${parent.name} › ${name}` : name
}

/**
 * The name a local circle takes as it becomes a local group (rule 48; Simon, 2026-12-01): a name
 * that ends in the word "circle", as its town gave it, ends in "for a Pause" instead ("Asheville
 * circle" → "Asheville for a Pause"), whatever its case; any other name, one an admin gave it,
 * stays, and so does one that would be longer than a name may be (`NAME_MAX`). Read without a
 * pattern.
 */
export function localGroupName(name: string): string {
  if (!name.toLowerCase().endsWith(CIRCLE_ENDING)) return name
  const named = `${name.slice(0, -CIRCLE_ENDING.length)} for a Pause`
  return nameTooLong(named) ? name : named
}

/**
 * How many characters a town has at most: as many as leave a name both its circle's name and the
 * local group's it may become (88).
 */
const TOWN_MAX = NAME_MAX - localGroupName(communityName('')).length

/**
 * "Start a local circle": the town, its state (a two-letter code; since 2026-11-29),
 * and a description if they like. A form without the state, opened before it had one, gives
 * none: the creator's own is taken. Null without a town, with one too long for the name it
 * gives (`NAME_MAX` of lib/text.ts; since 2026-12-01), or with a state the hub does not know;
 * `why` says why not.
 */
export function readCommunity(form: FormData, why: string[] = []): NewCommunity | null {
  const town = oneLine(form.get('town'))
  const state = form.has('state') ? oneLine(form.get('state')) : null
  const description = markdown(form.get('description'))
  const refused = refuse(why, [
    !town && 'The town is empty.',
    firstOf(town, TOWN_MAX) !== town && `The town is longer than ${TOWN_MAX} characters.`,
    state !== null && !isState(state) && 'The state is not picked.',
  ])
  return refused ? null : { town, state, description }
}

/**
 * A community's application to become a local group: who would lead it, by their id, and what
 * the community has done so far. Null unless both are there; `why` says why not.
 */
export function readLocalGroupRequest(
  form: FormData,
  why: string[] = [],
): { leadId: string; text: string } | null {
  const leadId = oneLine(form.get('lead'))
  const text = lines(form.get('done'))
  const refused = refuse(why, [
    (!leadId || leadId.length > 100) && 'Who would lead the group is not picked.',
    !text && 'What your circle has done so far is empty.',
  ])
  return refused ? null : { leadId, text }
}

/**
 * "Create sub-team" (rule 76): its name and a description if they like. Null without a name or
 * with one longer than a name may be (`NAME_MAX`); `why` says why not.
 */
export function readSubTeam(form: FormData, why: string[] = []): NewSubTeam | null {
  const name = oneLine(form.get('name'))
  const description = markdown(form.get('description'))
  const refused = refuse(why, [!name && 'The name is empty.', nameTooLong(name) && NAME_TOO_LONG])
  return refused ? null : { name, description }
}
