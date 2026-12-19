import Link from 'next/link'
import { Fragment } from 'react'
import { leaveGroup } from '@/app/projects/actions'
import type { GroupMessaging } from '@/data/messages'
import type { Person } from '@/data/people'
import type { ProjectCard as Project } from '@/data/projects'
import type { NearbyPerson, RoleName, TeamMember, TeamPage } from '@/data/teams'
import { discordOn } from '@/lib/discord'
import { firstNameOf, membersLabel, milesLabel, roleCardLabel } from '@/lib/format'
import { TEAM_KINDS } from '@/lib/kinds'
import {
  becomeGroupPath,
  channelPath,
  dmPath,
  groupPath,
  managePath,
  NEARBY_MILES,
  profilePath,
  rolePath,
  subTeamPath,
  teamProjectPath,
} from '@/lib/links'
import { mapPath } from '@/lib/map'
import { DiscordNotice } from './discord'
import { HubFrame } from './hub-frame'
import { Icon } from './icon'
import { Events } from './events'
import { DiscordBar, Leave, Pending } from './joining'
import { Markdown } from './markdown'
import { ProjectCard } from './project-card'
import { ChannelActions } from './project-view'
import { JoinTeam, AccessBadge, RoleBadge, TeamCard } from './team-card'
import { Crumb } from './crumb'
import { pagePhoto } from './head-photo'
import {
  Block,
  button,
  Card,
  CardMeta,
  Empty,
  Folded,
  FootLink,
  Grid,
  HiddenBadge,
  MetaItem,
  MetaList,
  PageHead,
  PersonList,
  quietAction,
  SmallLinks,
  textLink,
  WaitingCount,
} from './ui'

// A team's page (P 19; rule 40), the same for everyone in the hub, top to bottom: its kind (an
// local circle, a local group or a national team: Spec 12); the description, what the
// team does and who should apply, with Join or "Apply to join" for whoever has no part in it,
// and folded away for whoever is in it; for those the Discord channel, where its projects are
// talked about too (where it has one from before: lib/kinds.ts, `carriesDiscord`); its events,
// where it has any (rule 71; since 2026-12-10, as Matilda asked: the vault's item "consider
// revamping projects so it's not project level quest vs collab but task level", Spec 10), and
// the team's resources; its projects, all of them (a local
// circle's own made from the templates admins picked when it was created among them: rule 67),
// and for whoever is in the team "Create team project" below them (Spec 21.4); its open roles,
// those nobody holds and those shown as open while somebody holds them, which name who does
// (since 2026-12-09; the vault's item "let several people share a role of a hub team"), each a
// card that opens its page (rule 53; a section of their own since 2026-12-09, as Matilda asked,
// below the projects, as Simon put it: the vault's items "make a team's open roles prominent on
// its hub page" and "move a team's open roles below its projects and make the role form's box
// say what it does"), with a button that says what one does there (`OpenRole`); who is in it, by
// what they are there, its lead first, then by role (`byRole` of data/teams.ts),
// each with the roles they hold, each role opening its page (rule 53; since 2026-11-29), and
// below them each sub-team's people under its name (rule 76); of a
// local circle or a local group, whose members are "Circle members" and "Group members", below
// them for whoever is in it or manages
// it who else in the hub lives near it, nearest first (rule 69), whom they invite with
// "Message" (Simon, 2026-12-09). At the foot, for a local circle's member its
// application to become a local group (Spec 15), and Leave (rule 21). Whoever manages it gets
// Manage beside the link back, with the number of applications that wait, and so does an
// local circle's member, who edits its description, resources and events there (rule 39). What
// differs follows from the data (`TeamPage`): nothing here asks who the person is. No page
// shows its invite link (rule 52; since 2026-11-29). With messaging (the vault's project
// ",implement messaging in the hub", Spec 31.1; its prototype's screens 18 and 19): "Open
// channel" beside its name for whoever reads its channel (of a local circle everyone in the
// hub: rule 56), "Ask a question" beside Join for anyone else, which goes to its lead, and
// "Message" beside each member who has messaging; and of a local circle right after it was
// started or joined, the box that leads to its channel to introduce oneself (`HelloBox`).

const NOTES = { lead: 'lead', member: undefined, trial: 'trial team member' }

/** The heading above a team's members: a local team's says whose they are, as "Hub members nearby" stands below. */
const MEMBERS = {
  local_community: 'Circle members',
  local_group: 'Group members',
  national_team: 'Members',
  sub_team: 'Members',
}

/**
 * How many of a local circle's or a local group's hub members nearby (rule 69) its page lists,
 * nearest first; the map's view of it lists them all, its own members among them.
 */
const NEARBY_SHOWN = 24

/**
 * The box over a local circle's page right after its creator started it or somebody joined it
 * with one click (`hello`; lib/links.ts, `helloPath`), for whoever writes in its channel
 * (rule 56), the same for both: its line, Open channel, which opens the channel, and "Not now",
 * which, as a click beside the box does, shows the page without it. Its line is an exception
 * to `CLAUDE.md`, rule 5: Simon asked for the box and its words (2026-12-06, the vault's item
 * "let everyone in the hub read local circles' channels and say hello on joining one").
 */
function HelloBox({ team }: { team: TeamPage }) {
  const page = groupPath(team)
  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hello-title"
      data-testid="hello"
    >
      <Link
        href={page}
        replace
        scroll={false}
        className="fixed inset-0 bg-scrim"
        aria-label="Not now"
        tabIndex={-1}
      />
      <div className="pointer-events-none relative mx-auto flex min-h-full w-full max-w-[560px] items-center px-4 py-10">
        <div className="pointer-events-auto flex w-full flex-col gap-5 panel p-[18px] shadow-xl sm:p-6">
          <h2 id="hello-title" className="text-xl leading-tight font-extrabold">
            Introduce yourself in the circle’s channel
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={channelPath(team.id)}
              className={`${button.primary} min-w-[150px]`}
              data-testid="hello-open"
            >
              <Icon name="message" /> Open channel
            </Link>
            <Link
              href={page}
              replace
              scroll={false}
              className={quietAction}
              data-testid="hello-not-now"
            >
              Not now
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

/** A member's roles by name, each a link to its page (rule 53), muted as the line they stand in. */
function RoleLinks({ team, roles }: { team: { slug: string }; roles: RoleName[] }) {
  return roles.map((role, index) => (
    <Fragment key={role.id}>
      {index > 0 && ', '}
      <Link href={rolePath(team, role.id)} className="hover:underline" data-testid="role">
        {role.name}
      </Link>
    </Fragment>
  ))
}

/**
 * The people of a team, or of one of its sub-teams (rule 76), in the order `getTeam` gives them
 * (`byRole`), each with what they are in it and the roles they hold there.
 */
function Members({ team, members }: { team: { slug: string }; members: TeamMember[] }) {
  return (
    <PersonList
      people={members.map((member) => ({
        id: member.id,
        name: member.name,
        href: profilePath(member.id),
        note: NOTES[member.access],
        more: member.roles.length > 0 && <RoleLinks team={team} roles={member.roles} />,
        dm: member.messaging ? dmPath(member.id) : null,
      }))}
    />
  )
}

/**
 * An open role's card: its name, who holds it, if anybody does, and at its foot a button that
 * opens the role's page, as the whole card does, and says what one does there (rule 73;
 * `roleCardLabel`); in its place, whoever holds the role or waits for it reads so. Nothing is
 * claimed from here. The button is an exception to what a card is (`Card`): Simon asked for it, as
 * Claim and Apply should show on the team's page already, in a way that says that the role comes
 * first (2026-12-14, the vault's item "let team members claim or apply for open roles on the
 * hub", Spec 8). In ink, as a phone's screenful holds several: in blue they tipped it to 4 times
 * as blue as red. Whose application to the team waits reads that beside the team's name alone.
 */
function OpenRole({ team, role }: { team: TeamPage; role: TeamPage['openRoles'][number] }) {
  const href = rolePath(team, role.id)
  const label = roleCardLabel(role.way, team.way)
  const foot = label ? (
    <Link
      href={href}
      className={`${button.tool} relative`}
      aria-label={`${label}: ${role.name}`}
      data-testid="view-role"
    >
      {label}
    </Link>
  ) : (
    role.way !== 'team' && <RoleBadge way={role.way} />
  )
  return (
    <Card href={href} title={role.name} small testId="role">
      <CardMeta icon="users" parts={[role.holders.join(', ') || null]} />
      {/* At the foot, so that the buttons of a row of cards stand in one line. */}
      {foot && <div className="mt-auto flex min-h-11 items-center pt-2">{foot}</div>}
    </Card>
  )
}

export function TeamView({
  person,
  team,
  projects,
  discord,
  told,
  messaging = null,
  nearby = null,
  hello = false,
}: {
  person: Person
  team: TeamPage
  projects: Project[]
  /** How "Connect Discord" ended, from the query. */
  discord?: string | string[]
  /** To how many of its members an event added from here was emailed (rule 72), from the query. */
  told?: string | string[]
  /** What the page offers of its channel (data/messages.ts, `groupMessaging`). */
  messaging?: GroupMessaging | null
  /**
   * Of a local circle or a local group, for its own people: who else in the hub lives near it
   * (rule 69), empty where nobody does; null for anybody else.
   */
  nearby?: NearbyPerson[] | null
  /** Of a local circle, whether it was just started or joined (its hello box), from the query. */
  hello?: boolean
}) {
  // Its lead, team members and trial team members have the same rights (rule 41).
  const inside = team.leave !== null
  const about = (
    <>
      {team.description && <Markdown>{team.description}</Markdown>}
      {team.expectations && (
        <Block
          title={team.lead ? `What ${firstNameOf(team.lead.name)} expects` : 'What we expect'}
          testId="expectations"
        >
          <div className="border-l-4 border-blue py-1 pl-[18px]">
            <Markdown>{team.expectations}</Markdown>
          </div>
        </Block>
      )}
    </>
  )
  return (
    <HubFrame person={person} tab="teams" wide>
      {hello && inside && messaging?.writes && team.kind === 'local_community' && (
        <HelloBox team={team} />
      )}
      <PageHead
        title={team.name}
        photo={pagePhoto(team.photo)}
        crumb={
          <Crumb
            onPhoto={Boolean(team.photo)}
            href={team.parent ? groupPath(team.parent) : '/teams'}
            aside={
              team.canEdit && (
                <Link
                  href={managePath(team)}
                  className={`${button.tool} gap-2`}
                  data-testid="manage"
                >
                  Manage <WaitingCount count={team.waiting} />
                </Link>
              )
            }
          >
            {team.parent?.name ?? 'Teams'}
          </Crumb>
        }
        badge={
          <>
            <AccessBadge access={team.access} />
            <HiddenBadge hidden={team.hidden} />
          </>
        }
        action={
          messaging ? (
            <div className="flex flex-wrap items-center gap-3">
              {!inside && <JoinTeam team={team} />}
              <ChannelActions
                group={team}
                messaging={messaging}
                alone={inside || team.way === null}
              />
            </div>
          ) : (
            !inside && <JoinTeam team={team} />
          )
        }
      >
        <MetaList>
          {/* Rule 76: a sub-team says whose it is where another team says its kind. */}
          {team.parent ? (
            <MetaItem icon="network">
              Part of{' '}
              <Link href={groupPath(team.parent)} className={textLink} data-testid="parent">
                {team.parent.name}
              </Link>
            </MetaItem>
          ) : (
            <MetaItem>{TEAM_KINDS[team.kind]}</MetaItem>
          )}
          {(team.place || team.miles !== null) && (
            <MetaItem icon="pin">
              <span data-testid="place">
                {[team.place, team.miles === null ? null : milesLabel(team.miles)]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </MetaItem>
          )}
          {team.lead && (
            <MetaItem icon="user">
              Led by{' '}
              <Link href={profilePath(team.lead.id)} className={textLink} data-testid="lead">
                {team.lead.name}
              </Link>
            </MetaItem>
          )}
          <MetaItem icon="users">
            <span data-testid="size">{membersLabel(team.size)}</span>
          </MetaItem>
        </MetaList>
        {team.access === 'applied' && <Pending slug={team.slug} reviewer={team.lead?.name} />}
        <DiscordNotice status={discord} />
      </PageHead>

      {inside ? (
        <Folded title={`About ${team.name}`}>{about}</Folded>
      ) : (
        <div data-testid="about">{about}</div>
      )}

      {team.discord && discordOn() && (
        <DiscordBar
          person={person}
          channel={{ name: team.name, ...team.discord }}
          back={groupPath(team)}
        />
      )}
      {/* Whoever edits its texts adds its events (rule 71). */}
      <Events events={team.events} adds={team.canEdit ? team : null} told={told} />
      {team.resources && (
        <Block title="Resources" testId="resources">
          <Markdown>{team.resources}</Markdown>
        </Block>
      )}

      <Block title="Projects" testId="projects">
        {projects.length > 0 ? (
          <Grid>
            {projects.map((project) => (
              <ProjectCard key={project.id} project={project} standing ofTeam />
            ))}
          </Grid>
        ) : (
          <Empty testId="no-projects">No projects yet.</Empty>
        )}
        {inside && (
          <p className="mt-4">
            <Link
              href={teamProjectPath(team)}
              className={button.secondary}
              data-testid="create-project"
            >
              Create team project
            </Link>
          </p>
        )}
      </Block>

      {team.openRoles.length > 0 && (
        <Block title="Open roles" testId="open-roles">
          <Grid>
            {team.openRoles.map((role) => (
              <OpenRole key={role.id} team={team} role={role} />
            ))}
          </Grid>
        </Block>
      )}
      {/* Rule 76: of every national team and local group, below its open roles (Simon,
          2026-12-18), the sub-teams the person may see, and with none a line that says so; for
          its lead and admins "Create sub-team" in it. */}
      {team.subTeamCards && (
        <Block title="Sub-teams" testId="sub-teams">
          {team.subTeamCards.length > 0 ? (
            <Grid>
              {team.subTeamCards.map((subTeam) => (
                <TeamCard key={subTeam.id} team={subTeam} standing inParent />
              ))}
            </Grid>
          ) : (
            <Empty testId="no-sub-teams">No sub-teams yet.</Empty>
          )}
          {team.addsSubTeams && (
            <p className="mt-4">
              <Link
                href={subTeamPath(team)}
                className={button.secondary}
                data-testid="create-sub-team"
              >
                Create sub-team
              </Link>
            </p>
          )}
        </Block>
      )}

      <Block title={MEMBERS[team.kind]} testId="members">
        {/* A local circle that an admin added has nobody in it yet (since 2026-11-30). */}
        {team.size === 0 ? (
          <Empty testId="no-members">No members yet.</Empty>
        ) : (
          <>
            {team.members.length > 0 && <Members team={team} members={team.members} />}
            {/* Rule 76: each sub-team's people below its name, which opens its page (since
                2026-12-19, the vault's item "let hub team members be sorted by role"). */}
            {team.subTeamMembers.map((subTeam) => (
              <div key={subTeam.slug} data-testid="sub-team-members">
                <h3 className="mt-6 mb-2.5 text-lg font-extrabold">
                  <Link
                    href={groupPath({ kind: 'sub_team', slug: subTeam.slug })}
                    className="hover:underline"
                    data-testid="sub-team-name"
                  >
                    {subTeam.name}
                  </Link>
                </h3>
                <Members team={subTeam} members={subTeam.members} />
              </div>
            ))}
          </>
        )}
      </Block>

      {nearby && (
        <Block title="Hub members nearby" testId="nearby">
          {nearby.length === 0 ? (
            // Simon's ask (2026-12-15): the starter project's task "Message hub members nearby"
            // sends its people here, who should find that nobody is, not a page without it.
            <Empty testId="no-nearby">
              No hub members within {NEARBY_MILES} miles who aren’t in the{' '}
              {team.kind === 'local_group' ? 'group' : 'circle'} yet.
            </Empty>
          ) : (
            <PersonList
              people={nearby.slice(0, NEARBY_SHOWN).map(({ id, name, town, miles, messaging }) => ({
                id,
                name,
                href: profilePath(id),
                note: [town, `${miles} mi`].filter(Boolean).join(' · '),
                dm: messaging ? dmPath(id) : null,
              }))}
            />
          )}
          {nearby.length > NEARBY_SHOWN && !team.hidden && (
            <SmallLinks>
              <Link
                href={mapPath({ kind: 'group', slug: team.slug })}
                className={textLink}
                data-testid="nearby-map"
              >
                All on the map
              </Link>
            </SmallLinks>
          )}
        </Block>
      )}

      {team.becoming === 'open' && (
        <FootLink
          href={becomeGroupPath(team)}
          testId="become-group"
          label="Apply to become a local group"
        />
      )}
      {team.becoming === 'waiting' && (
        <div className="mt-11 border-t border-line pt-6">
          <p role="status" className="border-l-4 border-blue pl-3 font-bold" data-testid="becoming">
            Your circle’s application to become a local group is in.
          </p>
        </div>
      )}
      {team.leave && (
        <div className={team.becoming ? 'mt-6' : 'mt-12'}>
          <Leave
            action={leaveGroup}
            what="team"
            name={team.leads ?? team.name}
            slug={team.slug}
            lead={team.leave === 'lead'}
            admin={person.isAdmin}
            also={team.alsoLeaves}
            // Who leads one of its sub-teams asks its lead to hand that over (rule 76).
            ask={team.access !== 'lead' && team.leave === 'lead' ? (team.lead?.name ?? null) : null}
          />
        </div>
      )}
    </HubFrame>
  )
}
