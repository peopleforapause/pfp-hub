import Link from 'next/link'
import { join, joinAsAdmin } from '@/app/projects/actions'
import type { RoleWay, TeamCard as Team } from '@/data/teams'
import { membersLabel, milesLabel } from '@/lib/format'
import { isLocal, TEAM_KINDS, TEAM_ACCESS, type TeamAccess } from '@/lib/kinds'
import { teamName } from '@/lib/teams'
import { applyPath, groupPath, rolePath } from '@/lib/links'
import { lineOf } from '@/lib/markdown'
import { NextEvent } from './group-cards'
import { Act } from './joining'
import { Badge, button, Callout, Card, CardMeta, HiddenBadge, WaitingCount } from './ui'

/**
 * What the person is in a team, beside its name (P 17.4), blue as what a person is in; on a
 * team's card `red`, beside its kind stamp, which is blue but on a local circle (`toneOf`;
 * Simon, 2026-12-04). Not on the team's page, whose first screenful on a phone it left over 3
 * times as red as blue (`CLAUDE.md`, rule 5). An application that waits is ink.
 */
export function AccessBadge({
  access,
  tone = 'blue',
}: {
  access: TeamAccess | null
  tone?: 'red' | 'blue'
}) {
  if (!access) return null
  return access === 'applied' ? (
    <Badge icon="clock" tone="ink">
      {TEAM_ACCESS.applied}
    </Badge>
  ) : (
    <Badge icon={access === 'trial' ? undefined : 'check'} tone={tone}>
      {TEAM_ACCESS[access]}
    </Badge>
  )
}

/**
 * What the person is to a role of their team (rule 73), beside its name on its page and at the
 * foot of its card: they hold it, or an application of theirs for it waits.
 */
export function RoleBadge({ way }: { way: RoleWay }) {
  if (way === 'held') return <Badge icon="check">Your role</Badge>
  return way === 'waiting' ? <AccessBadge access="applied" /> : null
}

/**
 * The way into a team for whoever has no part in it (P 17; `team.way`): a local circle
 * and a local group are joined with one click; a national team by application, which "Apply to
 * join" opens; an admin joins one at once (rule 17). On the page of one of its roles (`roleId`;
 * rule 73) the button says that it is the team one joins, the application which role it is for,
 * and Join leads back to the role.
 */
export function JoinTeam({
  team,
  className = button.primary,
  roleId,
}: {
  team: Team
  className?: string
  roleId?: string
}) {
  const wide = `${className} min-w-[150px]`
  const what = roleId ? ' the team' : ''
  if (team.way === 'apply') {
    return (
      <Link href={applyPath(team, roleId)} className={wide} data-testid="apply">
        {`Apply to join${what}`}
      </Link>
    )
  }
  if (team.way === null) return null
  return (
    <Act
      action={team.way === 'admin' ? joinAsAdmin : join}
      slug={team.slug}
      back={roleId && rolePath(team, roleId)}
      className={wide}
      testId="join"
    >
      {`Join${what}`}
    </Act>
  )
}

/**
 * A team's kind as a stamp: red on a local circle, blue on a local group and a national team,
 * so that a local group stands apart from a circle (Simon, 2026-12-04; before, both local kinds
 * were red). What the person is in the team beside it on a card is red (`AccessBadge`), and a
 * nearby team's name red beside a blue Join (`NearbyTeam`), which keep Teams in balance
 * (`CLAUDE.md`, rule 5).
 */
const toneOf = (kind: Team['kind']) => (kind === 'local_community' ? 'red' : 'blue')

/**
 * A local group or circle near the person, at the top of Teams, with its way in
 * on it (P 18): its kind as a stamp, like a card's, its name, miles and members, and Join, in
 * red on the one that is the page's main action, whose name is blue; on the others Join is blue
 * and the name red, which keeps Teams in balance beside the national teams' blue stamps (since
 * 2026-12-04).
 */
export function NearbyTeam({ team, main }: { team: Team; main: boolean }) {
  return (
    <Callout
      kind={TEAM_KINDS[team.kind]}
      tone={toneOf(team.kind)}
      title={
        <Link href={groupPath(team)} className="hover:underline" data-testid="nearby-team">
          {team.name}
        </Link>
      }
      titleTone={main ? 'blue' : 'red'}
      action={<JoinTeam team={team} className={main ? button.primary : button.secondary} />}
      testId="nearby"
    >
      <p>
        {team.miles !== null && `${milesLabel(team.miles)} · `}
        {membersLabel(team.size)}
      </p>
    </Callout>
  )
}

/**
 * A team's card (P 18): its name, its kind as a stamp (`toneOf`), a local one's town and
 * miles, a national team's description, its sub-teams by name (rule 76; since 2026-12-18), its
 * next event (rule 71; since 2026-12-10), how many are in it and who leads it. `standing` adds
 * what the person is there. Whoever manages it sees that it is hidden, and how many
 * applications wait. A sub-team's names its parent too (`teamName`), but `inParent`, on its
 * parent's page, where it needs no stamp of its kind either, below the heading "Sub-teams".
 */
export function TeamCard({
  team,
  standing = false,
  inParent = false,
}: {
  team: Team
  standing?: boolean
  inParent?: boolean
}) {
  const local = isLocal(team.kind)
  return (
    <Card
      href={groupPath(team)}
      title={inParent ? team.name : teamName(team)}
      kind={inParent ? undefined : TEAM_KINDS[team.kind]}
      tone={toneOf(team.kind)}
      badge={
        <span className="flex flex-wrap gap-2">
          {standing && <AccessBadge access={team.access} tone="red" />}
          <HiddenBadge hidden={team.hidden} />
          <WaitingCount count={team.waiting} label />
        </span>
      }
      testId={`card-${team.slug}`}
    >
      {!local && <p>{lineOf(team.description)}</p>}
      {local && (
        <CardMeta
          icon="pin"
          parts={[team.place || null, team.miles === null ? null : milesLabel(team.miles)]}
        />
      )}
      <CardMeta icon="network" parts={team.subTeams} />
      <CardMeta
        icon="users"
        parts={[membersLabel(team.size), team.lead && `Led by ${team.lead.name}`]}
      />
      <NextEvent group={team} />
    </Card>
  )
}
