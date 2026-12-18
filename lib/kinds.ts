import type { Enrolls, GroupKind } from '@/generated/prisma/client'

// The kinds of what a person joins or applies to (the project ",create hub v2", Spec 12), and
// what follows from a kind. A project has tasks, each for one person, several or everyone
// (since 2026-12-10, the vault's item "consider revamping projects so it's not project level
// quest vs collab but task level"; before, a project was a quest, with steps that everyone went
// through, or a collab, with tasks); a team is a local community, a local group or a national
// team, of which the pages call the first a local circle (`TEAM_KINDS`; since 2026-12-01, before
// a forming local group); the vacancy that is left is the application to lead a local group. How
// one gets into any of them is not its kind: `byApplication` says whether one applies or joins
// with one click, and `enrolls` marks the project nobody joins (Get started: everyone; until
// 2026-12-04 also the quest that came with a local community, a template since: rule 67).

export const PROJECTS = ['project'] as const satisfies readonly GroupKind[]
export const TEAMS = [
  'local_community',
  'local_group',
  'national_team',
  'sub_team',
] as const satisfies readonly GroupKind[]

const among = (kinds: readonly GroupKind[]) => (kind: GroupKind) => kinds.includes(kind)

export const isProject = among(PROJECTS)
export const isTeam = among(TEAMS)

export type TeamKind = (typeof TEAMS)[number]

/**
 * A team's kind as the pages, the emails and the form notes name it (P 17; Spec 12): a local
 * community is a local circle (anyone creates one, no lead), a local group one that PFP
 * recognized, with a lead; both are joined with one click (since 2026-11-28). Since 2026-12-01
 * (Simon, the vault's item `local group naming, and forming vs established groups`, on
 * Matilda's ask; "local circle" Simon, 2026-12-01 (second rename, same day), after its first
 * hour as "informal community"); before, both were a local group, "Forming" or "Established", which made
 * whatever anyone started read as a local group.
 */
export const TEAM_KINDS = {
  local_community: 'Local circle',
  local_group: 'Local group',
  national_team: 'National team',
  sub_team: 'Sub-team',
} as const satisfies Record<TeamKind, string>

/**
 * The teams that have sub-teams (rule 76; since 2026-12-18, the vault's item "let hub teams have
 * sub-teams, one level deep"): a national team and a local group, one level deep. A sub-team is a
 * team of its own (`sub_team`), with the rest of what a team has, and with no place, no map pin,
 * no starter project and no Discord role.
 */
export const PARENTS = ['national_team', 'local_group'] as const satisfies readonly TeamKind[]
export const hasSubTeams = among(PARENTS)

/**
 * What someone is in a team, as the pages name it (P 17.4): its lead; where one applies, a
 * trial team member, then a team member, with the same rights; `applied` an application that
 * waits. Apart from the hub's own words, "Trial member", "Member" and "Admin" (`STANDINGS`).
 * The code calls it their access: a role is a responsibility in a team alone (`Role`; rule 53
 * of data/rules.ts), which gives no rights, and none of these is ever called one on a page.
 */
export const TEAM_ACCESS = {
  lead: 'Lead',
  member: 'Team member',
  trial: 'Trial team member',
  applied: 'Application sent',
} as const
export type TeamAccess = keyof typeof TEAM_ACCESS

/**
 * Whoever leads a team, as a list of people and a profile say it after where they stand in
 * the hub (Spec 16): of a local group "Group lead", of a national team "Team lead". A local
 * circle has no lead.
 */
export const LEADS = {
  local_community: 'Group lead',
  local_group: 'Group lead',
  national_team: 'Team lead',
  sub_team: 'Team lead',
} as const satisfies Record<TeamKind, string>

/** A team of one place: it has a ZIP code, and its miles from a person are counted from it. */
export const isLocal = among(['local_community', 'local_group'])

/** What the rules ask of a group besides who the person is: its kind and how one gets in. */
export type Joining = { kind: GroupKind; byApplication: boolean; enrolls: Enrolls | null }

/**
 * Whether it has a lead, whom admins name: a team but a local community, and a project joined
 * by application. So a local group (joined with one click since 2026-11-28), a national team
 * and a project by application have one; a local community, a project anybody joins, a project
 * nobody joins and the vacancy, whose applications the core team reviews, have none. A quest
 * that took applications kept its lead when it came to be joined with one click (2026-11-30),
 * whom admins still change in Manage (`setLead`).
 */
export function hasLead({ kind, byApplication }: Pick<Joining, 'kind' | 'byApplication'>): boolean {
  if (isTeam(kind)) return kind !== 'local_community'
  return isProject(kind) && byApplication
}

/**
 * Whether it carries a Discord role and a private channel (Spec 17): only what has its role
 * from before, since nothing new goes on Discord (since 2026-12-01; a local group or circle
 * since 2026-11-24): its members talk in its channel in Messages. Of what has one, a team
 * carries them, and a project while it is listed for everyone. A team's project is talked
 * about in its team's channel, and an unlisted one has none; nor has a template, which nobody
 * is in and which is listed nowhere, whatever it kept of its listing from before it was made
 * one (since 2026-11-29). The bot makes nothing (lib/discord.ts).
 */
export function carriesDiscord(group: {
  kind: GroupKind
  listed: boolean
  teamId: string | null
  enrolls: Enrolls | null
  template: boolean
  discordRoleId: string | null
}): boolean {
  if (group.discordRoleId === null) return false
  if (isTeam(group.kind)) return true
  const { listed, teamId, enrolls, template } = group
  return isProject(group.kind) && listed && teamId === null && enrolls === null && !template
}
