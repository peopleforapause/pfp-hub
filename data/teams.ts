import type { Prisma } from '@/generated/prisma/client'
import {
  carriesDiscord,
  hasSubTeams,
  isLocal,
  PARENTS,
  TEAMS,
  type TeamKind,
  type TeamAccess,
} from '@/lib/kinds'
import { NEARBY_MILES } from '@/lib/links'
import { milesWithin, spotOfGroup } from '@/lib/map'
import { pointOfTown } from '@/lib/places'
import { communityName } from '@/lib/teams'
import { nameTooLong } from '@/lib/text'
import { milesBetween, nearestZip, personMiles, placeOf } from '@/lib/zip'
import { CARRIES } from './discord'
import { countWaiting, HOLDS, isOpenRole, roleOrder } from './groups'
import { createAtFreeAddress, startCircleProjects } from './manage'
import { eventOf, nextEvent, nextEventOf, shownEvents, type GroupEvent } from './events'
import type { Person } from './people'
import { prisma } from './prisma'
import { byName, namesFor, type Names } from './profiles'
import { PHOTO, photoPathOf } from './page-photos'
import {
  canManage,
  editsAsMember,
  IN_HUB,
  inHub,
  MANAGED,
  managedBy,
  visibleTo,
  writesTo,
} from './rules'

// Teams (the project ",create hub v2", Spec 12, 14 and 15; P 17 to 19; rules 39 to 43 of
// data/rules.ts): what the tab Teams lists, a team's page, with its roles (rule 53), a role's
// page, creating a local community, and a community's application to become a local group.
// Joining, applying and leaving are data/memberships.ts, what its members do with its roles
// data/roles.ts, a team's projects data/projects.ts (`listTeamProjects`), and what Manage
// changes, a team's roles among it, data/manage.ts.

const ONLY_TEAMS = { kind: { in: [...TEAMS] } } satisfies Prisma.GroupWhereInput

// Rule 40: what a card says of a team, to anyone in the hub, with the person's own part in it.
const cardFields = (person: Person) =>
  ({
    // Its kind, and who manages it (rule 39).
    ...MANAGED,
    id: true,
    name: true,
    slug: true,
    /** Its first paragraph is the line on a national team's card. */
    description: true,
    /** A local team's town, and where its miles are counted from. */
    place: true,
    zip: true,
    byApplication: true,
    hidden: true,
    lead: { select: { id: true, name: true } },
    _count: { select: { memberships: { where: { status: 'member' } } } },
    memberships: { where: { userId: person.id }, select: { status: true, trial: true } },
    /** Its next event's day (rule 71). */
    events: nextEvent(),
    /**
     * Of a sub-team its parent, who manages it (`MANAGED`) and whether the person is in it, whom
     * one click lets into the sub-team (rule 76).
     */
    parent: {
      select: {
        leadId: true,
        kind: true,
        name: true,
        slug: true,
        memberships: { where: { userId: person.id, status: 'member' }, select: { id: true } },
      },
    },
    /** Of a national team or a local group, its sub-teams that the person may see, by name. */
    subTeams: {
      where: { AND: [visibleTo(person)] },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: { name: true },
    },
  }) satisfies Prisma.GroupSelect

type CardRow = Prisma.GroupGetPayload<{ select: ReturnType<typeof cardFields> }>

export type TeamCard = Pick<
  CardRow,
  'id' | 'name' | 'slug' | 'description' | 'place' | 'lead' | 'hidden'
> & {
  kind: TeamKind
  /** How many are in it. */
  size: number
  /** Miles from where the person lives to a local team; null for a national one, or without a ZIP code. */
  miles: number | null
  /** What the person is in it (rule 41); null: nothing, also after a rejection. */
  access: TeamAccess | null
  /**
   * How the person gets in, where they have no part in it: with one click (`join`: a local
   * group or a local circle), by application (`apply`: a national team), or as an admin
   * at once where others apply (`admin`: rule 17). Null otherwise, and for a hidden team, which
   * takes nobody (rule 14).
   */
  way: 'join' | 'apply' | 'admin' | null
  /** The applications that wait; null unless the person manages it. */
  waiting: number | null
  /** The day of its next event, today's or ahead (rule 71); null for none. */
  nextEvent: string | null
  /** Of a sub-team, the team it is part of (rule 76); null for any other. */
  parent: { kind: TeamKind; name: string; slug: string } | null
  /** Of a national team or a local group, the names of its sub-teams that the person may see. */
  subTeams: string[]
}

/** Rule 41: what the person is in a team, from its lead and their own membership. */
function accessOf(person: Person, { leadId, memberships }: CardRow): TeamAccess | null {
  if (leadId === person.id) return 'lead'
  const own = memberships.at(0)
  if (!own || own.status === 'rejected') return null
  return own.status === 'pending' ? 'applied' : own.trial ? 'trial' : 'member'
}

/** Whether it is one of being in the team: its lead, a team member, a trial team member. */
const isIn = (access: TeamAccess | null) => access !== null && access !== 'applied'

/**
 * How the person gets into a team (`TeamCard.way`): into a sub-team of a team they are in with
 * one click, and else as into its parent (rule 76), whose way it has (`createSubTeam`).
 */
function wayInto(person: Person, row: CardRow): TeamCard['way'] {
  if (accessOf(person, row) !== null || row.hidden) return null
  if (row.parent && row.parent.memberships.length > 0) return 'join'
  return !row.byApplication ? 'join' : person.isAdmin ? 'admin' : 'apply'
}

/** A team's card, its lead by name as the person reads it (rule 6: `named`, `namesFor`). */
function cardOf(
  person: Person,
  row: CardRow,
  named: Names,
  waiting: Map<string, number> = new Map(),
): TeamCard {
  const { id, name, slug, description, place, lead, hidden, zip, parent } = row
  return {
    ...{ id, name, slug, description, place, hidden },
    parent: parent && { kind: parent.kind as TeamKind, name: parent.name, slug: parent.slug },
    subTeams: row.subTeams.map((one) => one.name),
    lead: lead && { id: lead.id, name: named(lead) },
    // Of the kinds of a team alone, which the query asked for.
    kind: row.kind as TeamKind,
    size: row._count.memberships,
    miles: isLocal(row.kind) && person.zip && zip ? milesBetween(person.zip, zip) : null,
    access: accessOf(person, row),
    way: wayInto(person, row),
    waiting: canManage(person, row) ? (waiting.get(id) ?? 0) : null,
    nextEvent: nextEventOf(row.events),
  }
}

/**
 * What the pages of the tab Teams list (P 18; rule 40): `yours`, the teams the person is in,
 * leads or waits on, local ones first; `nearby`, the local teams within `NEARBY_MILES` that
 * they can get into, nearest first (none they have a part in, and no hidden one, which takes
 * nobody); `local`, every local team, nearest first; `national`, the national teams they have
 * no part in, by name. No team stands in two of `yours`, `nearby` and `national`. `inLocal`
 * says whether they are in a local team, a community or a group, which orders Teams.
 */
export type TeamLists = Record<'yours' | 'nearby' | 'local' | 'national', TeamCard[]> & {
  inLocal: boolean
}

export async function listTeams(person: Person): Promise<TeamLists> {
  if (!inHub(person)) return { yours: [], nearby: [], local: [], national: [], inLocal: false }
  const rows = await prisma.group.findMany({
    where: { ...ONLY_TEAMS, AND: [visibleTo(person)] },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: cardFields(person),
  })
  const [named, waiting] = await Promise.all([
    namesFor(person),
    countWaiting(rows.filter((row) => canManage(person, row)).map(({ id }) => id)),
  ])
  const cards = rows.map((row) => cardOf(person, row, named, waiting))
  const far = (card: TeamCard) => card.miles ?? Infinity
  const local = cards.filter((card) => isLocal(card.kind)).sort((a, b) => far(a) - far(b))
  // Rule 76: each sub-team of theirs right after its parent, where that is theirs too.
  const own = cards.filter((card) => card.access !== null)
  const tops = own
    .filter((card) => card.parent === null)
    .sort((a, b) => TEAMS.indexOf(a.kind) - TEAMS.indexOf(b.kind))
  const below = (top: TeamCard) => own.filter((card) => card.parent?.slug === top.slug)
  const placed = tops.flatMap((top) => [top, ...below(top)])
  return {
    yours: [...placed, ...own.filter((card) => !placed.includes(card))],
    nearby: local.filter((card) => card.way !== null && far(card) <= NEARBY_MILES),
    local,
    national: cards.filter((card) => card.kind === 'national_team' && card.access === null),
    inLocal: local.some((card) => isIn(card.access)),
  }
}

/** A role as a team's page lists it (rule 53): its name, which opens its page. */
export type RoleName = { id: string; name: string }

/**
 * What the person does with a role (rule 73). A member of its team: they hold it (`held`), and may
 * give it back; of an open one, they claim it or apply for it; or their application waits
 * (`waiting`). Anybody else, of an open one: they get into the team (`team`), by its own way in
 * (`TeamCard.way`), where it has one for them. Null: nothing.
 */
export type RoleWay = 'held' | 'claim' | 'apply' | 'waiting' | 'team' | null

/** What `roleWay` asks of a role, but who holds it. */
const wayFields = (person: Person) =>
  ({
    several: true,
    byApplication: true,
    applications: { where: { userId: person.id }, select: { id: true } },
  }) satisfies Prisma.RoleSelect

/**
 * Rule 73: what the person does with a role of the team `group`, asked once for the role's page
 * (`getRole`) and its card on the team's (`getTeam`), so that the two never disagree.
 */
function roleWay(
  person: Person,
  group: Pick<CardRow, keyof typeof MANAGED | 'memberships'>,
  role: {
    several: boolean
    byApplication: boolean
    applications: unknown[]
    holders: { userId: string }[]
  },
): RoleWay {
  const open = isOpenRole(role)
  if (group.memberships.at(0)?.status !== 'member') return open ? 'team' : null
  if (role.holders.some(({ userId }) => userId === person.id)) return 'held'
  // Whoever manages the team could give it to themselves: they claim it either way.
  if (open && (canManage(person, group) || !role.byApplication)) return 'claim'
  return role.applications.length > 0 ? 'waiting' : open ? 'apply' : null
}

export type TeamMember = {
  id: string
  name: string
  /** What they are in the team they are listed under: its lead, a team member, a trial team member. */
  access: Exclude<TeamAccess, 'applied'>
  /** The roles they hold in that team, by name (rule 53). */
  roles: RoleName[]
  /** "Message" stands beside them (rule 62): the reader and they both have messaging. */
  messaging: boolean
}

/** A sub-team's people as its parent's page lists them, below its name (rule 76). */
export type SubTeamMembers = { name: string; slug: string; members: TeamMember[] }

export type TeamPage = TeamCard & {
  /** What its lead expects of applicants, and what its apply page asks (lib/applications.ts). */
  expectations: string
  questions: string
  /**
   * Who is in it (`byRole`); of a team with sub-teams, those of the team itself: its lead,
   * whoever holds one of its roles, and whoever is in none of its sub-teams that show here.
   */
  members: TeamMember[]
  /**
   * Of a national team or a local group, each of its sub-teams that the person may see, in the
   * order of `subTeamCards`, with those of its people who show here (rule 40), ordered as
   * `members` by the sub-team's own lead and roles; none for anything else.
   */
  subTeamMembers: SubTeamMembers[]
  /**
   * Its open roles, by name (rule 53): those that nobody holds, and those open to more people,
   * each with the names of its holders who stand among its members here, and what the person
   * does with it on its page (rule 73), which its card says.
   */
  openRoles: (RoleName & { holders: string[]; way: RoleWay })[]
  /** Its members' (rule 3); null for everybody else but whoever manages it. */
  resources: string | null
  /** Its events whose day has not passed, the nearest first, then those without a day (rule 71). */
  events: GroupEvent[]
  /**
   * Its members' Discord channel (Spec 17); null for whoever is not in it, and where it carries
   * none: a team that has no Discord role from before (lib/kinds.ts, `carriesDiscord`).
   */
  discord: { channelId: string | null } | null
  canManage: boolean
  /**
   * Whether its Manage opens for them: they manage it, or it is a local community they are a
   * member of, whose description and resources each member edits there (rule 39).
   */
  canEdit: boolean
  /**
   * Whether Leave is theirs (rule 21): `lead` for its lead, and for the lead of one of its
   * sub-teams (`leads`), who hands it over first (rule 76).
   */
  leave: 'member' | 'lead' | null
  /** What keeps its lead from leaving: the team, or a sub-team of it that they lead, by name. */
  leads: string | null
  /** The sub-teams of it that they are in, by name, which they leave with it (rule 76). */
  alsoLeaves: string[]
  /**
   * Of a national team or a local group, its sub-teams that the person may see (rule 76), none
   * where it has none; null for a local circle and a sub-team, which have none.
   */
  subTeamCards: TeamCard[] | null
  /** Whether they add sub-teams to it (rule 76): its lead and admins, of a national team or a local group. */
  addsSubTeams: boolean
  /**
   * For a member of a local community (rule 43): whether they may send its application to
   * become a local group (`open`), or it waits for the admins (`waiting`). Null otherwise.
   */
  becoming: 'open' | 'waiting' | null
  /** The address of the photo across the head of its page (rule 74); null for none. */
  photo: string | null
}

/**
 * The order of a team's people on its page, and of each of its sub-teams' there (rule 76; since
 * 2026-12-19, the vault's item "let hub team members be sorted by role"): its lead; then whoever
 * holds one of its roles, by the first of them in the roles' order (`roleOrder`), so that a
 * role's holders stand together; then its team members, then its trial team members; by name
 * within each. `roles` are the team's, in their order, as each member's are.
 */
function byRole(roles: { id: string }[]) {
  const rank = ({ access, roles: held }: TeamMember) => {
    if (access === 'lead') return -1
    const first = held.at(0)
    if (first) return roles.findIndex(({ id }) => id === first.id)
    return roles.length + (access === 'trial' ? 1 : 0)
  }
  return (a: TeamMember, b: TeamMember) => rank(a) - rank(b) || byName(a, b)
}

/**
 * Rule 40: one team's page, for whoever is in the hub: its description, lead and size, who is
 * in it, each with the roles they hold, and of a team with sub-teams each sub-team's people
 * (rule 76), its roles that nobody holds (rule 53), and of what is its members' what the person
 * is one for. Null for anything else, and for a hidden team but to whoever manages it.
 */
export async function getTeam(person: Person, slug: string): Promise<TeamPage | null> {
  if (!inHub(person)) return null
  const row = await prisma.group.findFirst({
    where: { slug, ...ONLY_TEAMS, AND: [visibleTo(person)] },
    select: {
      ...cardFields(person),
      events: shownEvents(),
      expectations: true,
      questions: true,
      resources: true,
      discordChannelId: true,
      photo: PHOTO,
      ...CARRIES,
      requests: { where: { kind: 'local_group', status: 'pending' }, select: { id: true } },
    },
  })
  if (!row) return null
  const { expectations, questions, resources, discordChannelId, requests, photo, ...rest } = row
  const { listed, teamId, enrolls, template, discordRoleId, ...cardRow } = rest
  const carries = carriesDiscord({
    kind: row.kind,
    listed,
    teamId,
    enrolls,
    template,
    discordRoleId,
  })
  const manages = canManage(person, row)
  const access = accessOf(person, row)
  const inside = isIn(access)
  // Whoever is outside the hub (invited at the switch) shows as before v2: to the team's own
  // people alone (rules 6 and 40).
  const [rows, names, waiting] = await Promise.all([
    prisma.membership.findMany({
      where: { groupId: row.id, status: 'member', ...(inside || manages ? {} : { user: IN_HUB }) },
      select: {
        trial: true,
        user: { select: { id: true, name: true, standing: true, isAdmin: true, email: true } },
      },
    }),
    namesFor(person),
    manages ? countWaiting([row.id]) : undefined,
  ])
  // Rule 53: a role stands beside each of its holders who shows here; one that nobody holds
  // is open, and one whose holders are all outside the hub stands nowhere for whoever is not
  // of the team, as they do, unless it is open to more people (`several`), which it is
  // whoever holds it.
  const roles = await prisma.role.findMany({
    where: { groupId: row.id },
    orderBy: roleOrder,
    select: {
      id: true,
      name: true,
      ...wayFields(person),
      holders: { where: HOLDS, select: { userId: true } },
    },
  })
  // Rule 76: of a national team or a local group, its sub-teams that the person may see, as
  // cards, with their roles, and who is in each of them; and the one of them the person leads,
  // if any.
  const shownSubTeams = { parentId: row.id, AND: [visibleTo(person)] }
  const [subRows, inSubTeams, ledSubTeam] = hasSubTeams(row.kind)
    ? await Promise.all([
        prisma.group.findMany({
          where: shownSubTeams,
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          select: {
            ...cardFields(person),
            roles: {
              orderBy: roleOrder,
              select: { id: true, name: true, holders: { where: HOLDS, select: { userId: true } } },
            },
          },
        }),
        prisma.membership.findMany({
          where: { status: 'member', group: shownSubTeams },
          select: { userId: true, groupId: true, trial: true },
        }),
        prisma.group.findFirst({
          where: { parentId: row.id, leadId: person.id },
          select: { name: true },
        }),
      ])
    : [[], [], null]
  const subWaiting = await countWaiting(
    subRows.filter((one) => canManage(person, one)).map(({ id }) => id),
  )
  const inSubTeam = (groupId: string, userId: string) =>
    inSubTeams.find((one) => one.groupId === groupId && one.userId === userId)
  // Each person as the team they are listed under has them: what they are in it, its roles.
  // Rule 53: the roles of whoever is outside the hub show to that team's own people alone (`own`),
  // and of a sub-team the parent's people who are not in it are none of them.
  const memberOf = (
    team: {
      leadId: string | null
      roles: { id: string; name: string; holders: { userId: string }[] }[]
      own: boolean
    },
    user: (typeof rows)[number]['user'],
    trial: boolean,
  ): TeamMember => ({
    id: user.id,
    name: names(user),
    access: user.id === team.leadId ? 'lead' : trial ? 'trial' : 'member',
    roles:
      team.own || inHub(user)
        ? team.roles
            .filter(({ holders }) => holders.some(({ userId }) => userId === user.id))
            .map(({ id, name }): RoleName => ({ id, name }))
        : [],
    messaging: writesTo(person, user),
  })
  const own = { leadId: row.leadId, roles, own: inside || manages }
  const members = rows
    .map(({ trial, user }) => memberOf(own, user, trial))
    .filter(
      (member) =>
        member.access === 'lead' ||
        member.roles.length > 0 ||
        !subRows.some((one) => inSubTeam(one.id, member.id)),
    )
    .sort(byRole(roles))
  const subTeamMembers = subRows
    .map((one) => {
      const team = { ...one, own: Boolean(inSubTeam(one.id, person.id)) || canManage(person, one) }
      return {
        name: one.name,
        slug: one.slug,
        members: rows
          .flatMap(({ user }) => {
            const membership = inSubTeam(one.id, user.id)
            return membership ? [memberOf(team, user, membership.trial)] : []
          })
          .sort(byRole(one.roles)),
      }
    })
    .filter((one) => one.members.length > 0)
  return {
    ...cardOf(person, cardRow, names, waiting),
    expectations,
    questions,
    members,
    subTeamMembers,
    openRoles: roles.filter(isOpenRole).map((role) => ({
      id: role.id,
      name: role.name,
      holders: members
        .filter((member) => member.roles.some(({ id }) => id === role.id))
        .map((member) => member.name),
      way: roleWay(person, row, role),
    })),
    resources: inside || manages ? resources : null,
    events: row.events.map(eventOf),
    discord: inside && carries ? { channelId: discordChannelId } : null,
    canManage: manages,
    canEdit: manages || editsAsMember(person, row, row.memberships[0]?.status ?? null),
    leave: !inside ? null : access === 'lead' || ledSubTeam ? 'lead' : 'member',
    leads: access === 'lead' ? row.name : (ledSubTeam?.name ?? null),
    alsoLeaves: subRows.filter((one) => inSubTeam(one.id, person.id)).map(({ name }) => name),
    subTeamCards: hasSubTeams(row.kind)
      ? subRows.map((one) => cardOf(person, one, names, subWaiting))
      : null,
    addsSubTeams: hasSubTeams(row.kind) && manages,
    becoming:
      row.kind !== 'local_community' || !inside ? null : requests.length > 0 ? 'waiting' : 'open',
    photo: photoPathOf(photo),
  }
}

/**
 * Somebody in the hub near a local circle or a local group and not in it (rule 69), as a row of
 * the map says them.
 */
export type NearbyPerson = {
  id: string
  name: string
  /** "Asheville, NC". */
  town: string | null
  /** From where the team stands, in steps of 5 (`personMiles` of lib/zip.ts). */
  miles: number
  /** Whether "Message" stands beside them (rule 57). */
  messaging: boolean
}

/**
 * Rule 69: who else is in the hub with a ZIP code on the map within `NEARBY_MILES` of where a
 * local circle or a local group stands, as the map measures it (rule 54: `milesWithin`, from
 * where data/map.ts places the team, `spotOfGroup`), and is not in it, nearest first, then by
 * name: for whoever is in it or manages it, to invite them, empty where nobody is. Null for
 * anybody else, for a team they may not see, for a national team, and for a team without a
 * place.
 */
export async function listNearby(person: Person, slug: string): Promise<NearbyPerson[] | null> {
  if (!inHub(person)) return null
  const team = await prisma.group.findFirst({
    where: { slug, kind: { in: ['local_community', 'local_group'] }, AND: [visibleTo(person)] },
    select: {
      ...MANAGED,
      id: true,
      place: true,
      zip: true,
      memberships: { where: { userId: person.id, status: 'member' }, select: { id: true } },
    },
  })
  if (!team || (team.memberships.length === 0 && !canManage(person, team))) return null
  const at = spotOfGroup(team.place, team.zip)?.spot
  if (!at) return null
  const [people, names] = await Promise.all([
    prisma.user.findMany({
      where: {
        ...IN_HUB,
        id: { not: person.id },
        zip: { not: null },
        memberships: { none: { groupId: team.id, status: 'member' } },
      },
      select: {
        id: true,
        name: true,
        zip: true,
        state: true,
        standing: true,
        isAdmin: true,
        email: true,
      },
    }),
    namesFor(person),
  ])
  return people
    .flatMap((one): NearbyPerson[] => {
      if (milesWithin(one.zip!, at) === null) return []
      const miles = personMiles([at.lat, at.lon], one.zip)!
      const messaging = writesTo(person, one)
      return [{ id: one.id, name: names(one), town: placeOf(one), miles, messaging }]
    })
    .sort((a, b) => a.miles - b.miles || byName(a, b))
}

/** A role's page (rule 53). */
export type RolePage = RoleName & {
  /** What it is, whom it reports to, and all else of it: markdown. */
  description: string
  team: TeamCard
  /** Who holds it, by name: of its holders, those who show on the team's page (rule 40). */
  holders: { id: string; name: string }[]
  /** It is open: nobody holds it, or it is open to more people (`several`). */
  open: boolean
  /** Its team's members apply for it, where they would else claim it (rule 73). */
  byApplication: boolean
  /** What the person does here (rule 73). */
  way: RoleWay
  /** Whether the person manages its team, and so changes it (Edit). */
  canManage: boolean
}

/**
 * Rules 53 and 73: a role's page, for whoever reads its team's page (rule 40): its name, its
 * text, what the person does with it, and who holds it, of whom those outside the hub show to
 * the team's own people alone, as among its members. Null for anything else: a role of another
 * team than the one at `slug`, and a hidden team's but to whoever manages it.
 */
export async function getRole(
  person: Person,
  slug: string,
  roleId: string,
): Promise<RolePage | null> {
  if (!inHub(person)) return null
  const role = await prisma.role.findFirst({
    where: { id: roleId, group: { slug, ...ONLY_TEAMS, AND: [visibleTo(person)] } },
    select: {
      id: true,
      name: true,
      description: true,
      ...wayFields(person),
      group: { select: cardFields(person) },
      holders: {
        where: HOLDS,
        select: {
          userId: true,
          membership: { select: { user: { select: { id: true, name: true, standing: true } } } },
        },
      },
    },
  })
  if (!role) return null
  const { id, name, description, group } = role
  const manages = canManage(person, group)
  const own = manages || isIn(accessOf(person, group))
  const named = await namesFor(person)
  return {
    ...{ id, name, description },
    team: cardOf(person, group, named),
    holders: role.holders
      .map(({ membership }) => membership.user)
      .filter((user) => own || inHub(user))
      .map((user) => ({ id: user.id, name: named(user) }))
      .sort(byName),
    open: isOpenRole(role),
    byApplication: role.byApplication,
    way: roleWay(person, group, role),
    canManage: manages,
  }
}

/** A team the bar below the top bar offers (rule 52), with the way in its page offers. */
export type Invitation = Pick<TeamCard, 'kind' | 'name' | 'slug'> & {
  way: NonNullable<TeamCard['way']>
}

/**
 * Rule 52: the team whose invite link the person opened (lib/group-invite.ts), as the bar below
 * the top bar offers it: one whose page offers them a way in (`way`: they have no part in it,
 * and it is not hidden), with that way, so that the link grants nothing its page does not. Null
 * for anything else, and for whoever is not in the hub.
 */
export async function invitedTo(person: Person, slug: string): Promise<Invitation | null> {
  if (!inHub(person)) return null
  const row = await prisma.group.findFirst({
    where: { slug, ...ONLY_TEAMS, AND: [visibleTo(person)] },
    select: cardFields(person),
  })
  const way = row && wayInto(person, row)
  return way ? { kind: row.kind as TeamKind, name: row.name, slug: row.slug, way } : null
}

/**
 * Rule 12: the local communities the person is a member of, by name, none that is hidden:
 * what their application to lead a local group may name (Spec 15). None for whoever is not in
 * the hub.
 */
export async function listOwnCommunities(person: Person): Promise<{ id: string; name: string }[]> {
  if (!inHub(person)) return []
  return prisma.group.findMany({
    where: {
      kind: 'local_community',
      hidden: false,
      memberships: { some: { userId: person.id, status: 'member' } },
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: { id: true, name: true },
  })
}

/** A new local community's town, its state (none: its creator's), and its description. */
export type NewCommunity = { town: string; state?: string | null; description: string }

/** What the email on a new local group says of it (lib/hub.ts), and where its page is. */
const NEW_GROUP = {
  id: true,
  kind: true,
  slug: true,
  name: true,
  place: true,
} satisfies Prisma.GroupSelect
export type NewGroup = Prisma.GroupGetPayload<{ select: typeof NEW_GROUP }>

/**
 * Rule 42: whoever is in the hub creates a local community (P 17.1, 18), also while in a local
 * team (since 2026-12-08, Simon; before, whoever was in one created no second):
 * "<town> circle" (since 2026-12-01; "<town> for a Pause" is a local group's), at the address
 * its town gives, joined with one click. It stands in its town, "<town>, <state>", the state
 * as they picked it or else theirs, at the ZIP code nearest
 * the town's point (lib/places.ts, `pointOfTown`; since 2026-11-29), and at their own ZIP code
 * where the Census has no place of that name in that state, a borough say (Spec 14.8; before
 * 2026-11-29 always at theirs). They are its creator and a member, and a member of the
 * projects it gets that follow the templates admins picked for new ones, which have no creator
 * (`startCircleProjects`, rule 67). One of the
 * same name by the same person within the last minute is the same form sent twice: that one is
 * returned, as not `created`. Null, creating nothing, for whoever is not in the hub, and for a
 * town whose name would be longer than a name may be (`NAME_MAX` of lib/text.ts). The
 * action then tells every admin of a new one (Spec 19); it gets no Discord role or channel
 * (Spec 17.3).
 */
export async function createCommunity(
  person: Person,
  { town, state: picked, description }: NewCommunity,
): Promise<(NewGroup & { created: boolean }) | null> {
  if (!inHub(person)) return null
  const name = communityName(town)
  if (nameTooLong(name)) return null
  const twin = await prisma.group.findFirst({
    where: { creatorId: person.id, name, createdAt: { gte: new Date(Date.now() - 60_000) } },
    select: NEW_GROUP,
  })
  if (twin) return { ...twin, created: false }
  const state = picked ?? person.state
  const point = state ? pointOfTown(town, state) : null
  const zip = (point && state && nearestZip(point, state)) ?? person.zip
  const created = await createAtFreeAddress('local_community', town, (slug) =>
    prisma.group.create({
      data: {
        kind: 'local_community',
        name,
        slug,
        byApplication: false,
        description,
        place: state ? `${town}, ${state}` : town,
        zip,
        creatorId: person.id,
        memberships: { create: { userId: person.id, status: 'member' } },
      },
      select: NEW_GROUP,
    }),
  )
  await startCircleProjects(created.id)
  return { ...created, created: true }
}

/** A new sub-team's name and description (rule 76). */
export type NewSubTeam = { name: string; description: string }

/**
 * Rule 76: whoever leads a national team or a local group, and an admin, adds a sub-team to it
 * ("Create sub-team" on its page), at the address its name gives, joined as its parent is (a
 * member of the parent joins it with one click: `joinOpen`), led by whoever added it, who is a
 * member of it with that and so of its parent (the trigger `sub_team_parents`), until they make
 * one of its members its lead in its Manage (`setLead`). It starts with nothing else, and gets no
 * starter project, no place and no Discord role. One of the same name added to the same team
 * within the last minute is the same form sent twice: that one is returned. Null, adding
 * nothing, for anybody else, for a team that is no national team or local group (a sub-team
 * among them: one level deep), and for a name longer than a name may be (`NAME_MAX`).
 */
export async function createSubTeam(
  person: Person,
  parentSlug: string,
  { name, description }: NewSubTeam,
): Promise<{ id: string; kind: 'sub_team'; slug: string } | null> {
  if (!inHub(person) || !name || nameTooLong(name)) return null
  const parent = await prisma.group.findFirst({
    where: { slug: parentSlug, kind: { in: [...PARENTS] }, AND: [managedBy(person)] },
    select: { id: true, byApplication: true },
  })
  if (!parent) return null
  const made = { id: true, slug: true } satisfies Prisma.GroupSelect
  const twin = await prisma.group.findFirst({
    where: { parentId: parent.id, name, createdAt: { gte: new Date(Date.now() - 60_000) } },
    select: made,
  })
  if (twin) return { ...twin, kind: 'sub_team' }
  // A membership that begins without an application.
  const admitted = { status: 'member', decidedAt: new Date(), decidedById: person.id } as const
  const created = await createAtFreeAddress('sub_team', name, (slug) =>
    prisma.group.create({
      data: {
        kind: 'sub_team',
        name,
        slug,
        description,
        parentId: parent.id,
        byApplication: parent.byApplication,
        leadId: person.id,
        memberships: { create: { userId: person.id, ...admitted } },
      },
      select: made,
    }),
  )
  return { ...created, kind: 'sub_team' }
}

/**
 * Rule 43: a member of a local community asks that it become a local group, naming who would
 * lead it, one of its members who is in the hub, and what it has done so far (P 19; Spec 15).
 * The request waits for the admins, in the row of an earlier one that was refused. False,
 * changing nothing, for anybody else, for a lead who is no member of it, for anything but a
 * local community, and while a request waits.
 */
export async function requestLocalGroup(
  person: Person,
  slug: string,
  leadId: string,
  text: string,
): Promise<boolean> {
  if (!inHub(person)) return false
  const member = (userId: string) =>
    ({
      memberships: { some: { userId, status: 'member', user: IN_HUB } },
    }) satisfies Prisma.GroupWhereInput
  const community = await prisma.group.findFirst({
    where: {
      slug,
      kind: 'local_community',
      hidden: false,
      AND: [member(person.id), member(leadId)],
    },
    select: { id: true },
  })
  if (!community) return false
  const sent = { senderId: person.id, leadId, text }
  const created = await prisma.request.createMany({
    data: [{ kind: 'local_group', groupId: community.id, ...sent }],
    skipDuplicates: true,
  })
  if (created.count > 0) return true
  const again = await prisma.request.updateMany({
    where: { kind: 'local_group', groupId: community.id, status: 'rejected' },
    data: { ...sent, status: 'pending', createdAt: new Date(), decidedAt: null, decidedById: null },
  })
  return again.count > 0
}
