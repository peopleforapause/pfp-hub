import type { GroupKind, Prisma } from '@/generated/prisma/client'
import { TEAMS, type TeamKind, type TeamAccess } from '@/lib/kinds'
import { shortNameOf } from '@/lib/format'
import type { Answers } from '@/lib/profile'
import { nameTooLong } from '@/lib/text'
import { stateOfZip } from '@/lib/zip'
import type { Person } from './people'
import { prisma } from './prisma'
import { IN_HUB, inHub, isAdmin, managedBy, SHARED, visibleTo, writesTo } from './rules'

// The people of the hub and their profiles (rule 6; the project ",create hub v2", Spec 16; P 20).
// The list of them is the map's (data/map.ts), which stands where the People page stood.

/** What a list shows of a person, and a profile above its answers. Never the email address. */
const shown = {
  id: true,
  name: true,
  zip: true,
  state: true,
  standing: true,
  isAdmin: true,
  interests: true,
  hours: true,
  lastActiveOn: true,
  discordName: true,
} satisfies Prisma.UserSelect

export type PersonRow = Prisma.UserGetPayload<{ select: typeof shown }> & {
  /** The kind of team they lead, of those the reader may see: a local group first. */
  leads: TeamKind | null
  /**
   * "Message" stands beside them (rule 62; the vault's project ",implement messaging in the
   * hub", Spec 31): the reader and they both have messaging, and they are somebody else.
   */
  messaging: boolean
}

/** The teams the viewer may see (rule 14). */
function teamsFor(viewer: Person) {
  return { kind: { in: [...TEAMS] }, ...visibleTo(viewer) } satisfies Prisma.GroupWhereInput
}

/** Of the teams someone leads, the kind a list and a profile name: a local group first. */
function leadsOf(led: { kind: GroupKind }[]): TeamKind | null {
  return TEAMS.find((kind) => led.some((team) => team.kind === kind)) ?? null
}

/** A team of the person's, with what they are in it. */
export type TeamOf = { name: string; slug: string; kind: TeamKind; access: TeamAccess }

export type Profile = PersonRow & {
  about: string | null
  whyAiRisk: string | null
  wantedWork: string | null
  experience: string | null
  /** For admins alone (Spec 16); null for everybody else. */
  email: string | null
  /**
   * For admins alone: where somebody outside the hub stands, which says what lets them in
   * (Spec 6, 11); null for whoever is in it, and for everybody else.
   */
  outside: Outside | null
  /**
   * For admins alone, on somebody else's profile: how they heard about us, as the application
   * asked it (keys of `HEARD_FROM` in lib/profile.ts, and the lines of "Other" and "Web
   * search"; since 2026-11-30, the vault's item "add how did you hear about us after signup");
   * none for everybody else.
   */
  heardFrom: string[]
  heardFromOther: string | null
  heardFromSearch: string | null
  teams: TeamOf[]
}

/** Where somebody stands who is not in the hub (rule 6). */
export type Outside = Exclude<Person['standing'], 'trial' | 'member'>

/** Rule 6: a person's name as somebody reads it. */
export type Names = (person: { id: string; name: string }) => string

/** Rule 6: the contact persons, whose names everyone reads whole: admins, and whoever leads a group. */
const CONTACTS: Prisma.UserWhereInput[] = [{ isAdmin: true }, { ledGroups: { some: {} } }]

/**
 * Rule 6: how `reader` reads people's names: whole their own, an admin's and a lead's (the
 * contact persons), and of a group they manage its members' and applicants'; an admin reads
 * every name whole. Anybody else's as its first word and the initial of its last, "Jane D."
 * (`shortNameOf`). Without a reader, as everyone in the hub reads them: what a mention writes
 * into a text that all of a channel reads (rule 59). Every function of data/ that gives a
 * person's name to a reader gives it so, and orders by it as it gives it (`byName`).
 */
export async function namesFor(reader: Person | null): Promise<Names> {
  if (reader && isAdmin(reader)) return ({ name }) => name
  const ofReader: Prisma.UserWhereInput[] = reader
    ? [{ id: reader.id }, { memberships: { some: { group: managedBy(reader) } } }]
    : []
  const whole = await prisma.user.findMany({
    where: { OR: [...CONTACTS, ...ofReader] },
    select: { id: true },
  })
  const ids = new Set(whole.map(({ id }) => id))
  return (person) => (ids.has(person.id) ? person.name : shortNameOf(person.name))
}

/**
 * Rule 6: whether the hub's members read the person's name as its first word and an initial,
 * which the form of their profile tells them: anybody's but a contact person's.
 */
export async function isNamedShort(person: Person): Promise<boolean> {
  if (!inHub(person)) return false
  return (await prisma.user.count({ where: { id: person.id, OR: CONTACTS } })) === 0
}

/** Rule 6: people in the order of their names as they are read, then of their ids. */
export const byName = <T extends { id: string; name: string }>(a: T, b: T) =>
  a.name.localeCompare(b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/**
 * Rule 6: everyone in the hub, the person among them, by name, for the map's lists of people
 * (data/map.ts), which mark the person "You": what a row shows of each, the name and the
 * Discord name as on a profile. Null for whoever is not in the hub.
 */
export async function listPeople(viewer: Person): Promise<PersonRow[] | null> {
  if (!inHub(viewer)) return null
  const [people, named] = await Promise.all([
    prisma.user.findMany({
      where: IN_HUB,
      select: {
        ...shown,
        email: true,
        ledGroups: { where: teamsFor(viewer), select: { kind: true } },
      },
    }),
    namesFor(viewer),
  ])
  return people
    .map(({ ledGroups, discordName, email, ...person }) => ({
      ...person,
      name: named(person),
      discordName: seesDiscordOf(viewer, person.id) ? discordName : null,
      leads: leadsOf(ledGroups),
      messaging: writesTo(viewer, { ...person, email }),
    }))
    .sort(byName)
}

/** Rule 6: a Discord name reaches admins alone, and the person themself. */
function seesDiscordOf(viewer: Person, userId: string): boolean {
  return isAdmin(viewer) || viewer.id === userId
}

/**
 * Rule 6: someone's profile as `viewer` may see it, null if they may not: with the teams they
 * are in (and, on one's own, those one has applied to), of the teams the viewer may see; the
 * email address, and where somebody outside the hub stands, for admins alone, and how somebody
 * else heard about us for them too.
 */
export async function getProfile(viewer: Person, userId: string): Promise<Profile | null> {
  if (!inHub(viewer)) return null
  const own = viewer.id === userId
  // Whoever is outside the hub (invited, an application of before v2) shows as before v2.
  const visible: Prisma.UserWhereInput[] = [
    IN_HUB,
    { ledGroups: { some: {} } },
    {
      memberships: {
        some: {
          status: 'member',
          group: {
            // Not a project anybody joins or a vacancy: they show nobody to anybody.
            ...SHARED,
            memberships: { some: { userId: viewer.id, status: 'member' } },
          },
        },
      },
    },
    { memberships: { some: { group: { leadId: viewer.id } } } },
  ]
  const team = teamsFor(viewer)
  const named = await namesFor(viewer)
  const profile = await prisma.user.findFirst({
    where: own || isAdmin(viewer) ? { id: userId } : { id: userId, OR: visible },
    select: {
      ...shown,
      about: true,
      whyAiRisk: true,
      wantedWork: true,
      experience: true,
      email: true,
      heardFrom: true,
      heardFromOther: true,
      heardFromSearch: true,
      // A lead is a member of what they lead (rule 11), with a membership or without.
      ledGroups: { where: team, select: { name: true, slug: true, kind: true } },
      memberships: {
        where: { status: own ? { in: ['member', 'pending'] } : 'member', group: team },
        select: {
          status: true,
          trial: true,
          group: { select: { name: true, slug: true, kind: true, leadId: true } },
        },
      },
    },
  })
  if (!profile) return null
  const {
    ledGroups,
    memberships,
    email,
    discordName,
    heardFrom,
    heardFromOther,
    heardFromSearch,
    ...rest
  } = profile
  const reviews = isAdmin(viewer) && !own
  // Of the kinds of a team alone, which the query asked for.
  const teamOf = (
    { name, slug, kind }: (typeof ledGroups)[number],
    access: TeamAccess,
  ): TeamOf => ({
    name,
    slug,
    kind: kind as TeamKind,
    access,
  })
  const teams = [
    ...ledGroups.map((group) => teamOf(group, 'lead')),
    ...memberships.flatMap(({ status, trial, group }) =>
      group.leadId === userId
        ? []
        : [teamOf(group, status === 'pending' ? 'applied' : trial ? 'trial' : 'member')],
    ),
  ].sort(
    // Local teams first, then national ones; by name within each.
    (a, b) => TEAMS.indexOf(a.kind) - TEAMS.indexOf(b.kind) || a.name.localeCompare(b.name),
  )
  return {
    ...rest,
    name: named(rest),
    discordName: seesDiscordOf(viewer, userId) ? discordName : null,
    email: isAdmin(viewer) ? email : null,
    outside: isAdmin(viewer) && !inHub(rest) ? (rest.standing as Outside) : null,
    heardFrom: reviews ? heardFrom : [],
    heardFromOther: reviews ? heardFromOther : null,
    heardFromSearch: reviews ? heardFromSearch : null,
    leads: leadsOf(ledGroups),
    messaging: writesTo(viewer, { ...rest, email }),
    teams,
  }
}

/** Null takes an answer away. */
export type ProfileChanges = Partial<Answers> & { name?: string; zip?: string }

/**
 * Rule 9: a person changes their own profile, and of it only their name, their ZIP code (the
 * state follows from it) and the application's answers, of these what it is given. The caller
 * has checked the values (lib/profile.ts). Nothing changes while their application to the hub
 * waits: what was sent stays as it was sent (rule 23); nor for a name longer than a name may be
 * (`NAME_MAX` of lib/text.ts).
 */
export async function updateOwnProfile(person: Person, changes: ProfileChanges): Promise<void> {
  if (nameTooLong(changes.name)) return
  const { name, zip, about, whyAiRisk, interests, wantedWork, experience, hours } = changes
  const { beenToEvent, whichEvent, heardFrom, heardFromOther, heardFromSearch } = changes
  const state = zip === undefined ? undefined : stateOfZip(zip)
  await prisma.user.updateMany({
    where: { id: person.id, standing: { not: 'applied' } },
    data: {
      ...{ name, zip, state, about, whyAiRisk, interests, wantedWork, experience, hours },
      ...{ beenToEvent, whichEvent, heardFrom, heardFromOther, heardFromSearch },
    },
  })
}
