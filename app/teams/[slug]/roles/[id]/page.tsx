import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Fragment } from 'react'
import { claim, giveBack, withdraw } from '@/app/teams/actions'
import { HubFrame } from '@/components/hub-frame'
import { Act, Foot, Pending } from '@/components/joining'
import { Markdown } from '@/components/markdown'
import { Crumb } from '@/components/crumb'
import { AccessBadge, JoinTeam } from '@/components/team-card'
import { Badge, button, MetaItem, MetaList, PageHead, textLink } from '@/components/ui'
import { getRole } from '@/data/teams'
import { openRoleLabel } from '@/lib/format'
import { applyForRolePath, groupPath, profilePath, roleFormPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// A team's role's page (rule 53; since 2026-11-29; the vault's item "create a role feature
// within Teams in the hub", Spec 8), for whoever reads its team's page: its name; "Role", the
// first fact, and who holds it, each opening their profile, then "Open" where it shows as an
// open role while held (since 2026-12-09; the vault's item "let several people share a role of
// a hub team"), or "Open" alone, where nobody holds it, either with "by application" where it is
// (rule 73); then its text, which says all else of it. Its crumb is its team. Whoever manages the team gets Edit, the role's form in Manage,
// which leads back here.
//
// Beside its name, what the person does with it (`way`, rule 73; since 2026-12-14, as Matilda and
// Simon asked: the vault's item "let team members claim or apply for open roles on the hub"): a
// member of the team claims an open one, or applies for it, as whoever manages the team set it;
// whoever is not in the team gets the team's way in. Whoever holds it, or waits on an
// application for it, reads so beside its name, as on a team's page, and gives it back at the
// foot, or withdraws. A role gives no rights.
export default async function RolePage({ params }: PageProps<'/teams/[slug]/roles/[id]'>) {
  const person = await requireInHub()
  const { slug, id } = await params
  const role = await getRole(person, slug, id)
  if (!role) notFound()
  const { holders, team, way } = role
  const of = { slug: team.slug, role: role.id }
  const main = `${button.primary} min-w-[150px]`
  // Their application waits: for the role, or of whoever is not in the team to the team.
  const applied = way === 'waiting' || (way === 'team' && team.access === 'applied')
  // While there is something to press, the text stands beside a blue rule, as what a lead expects
  // of applicants does on a team's page: the button's red alone tips a phone's screenful.
  const offered = way === 'claim' || way === 'apply' || (way === 'team' && team.way !== null)

  return (
    <HubFrame person={person} tab="teams">
      <Crumb
        href={groupPath(team)}
        aside={
          role.canManage && (
            <Link
              href={roleFormPath(team, role.id, true)}
              className={button.tool}
              data-testid="edit"
            >
              Edit
            </Link>
          )
        }
      >
        {team.name}
      </Crumb>
      <PageHead
        title={role.name}
        badge={
          way === 'held' ? (
            <Badge icon="check" tone="blue">
              Your role
            </Badge>
          ) : (
            applied && <AccessBadge access="applied" />
          )
        }
        action={
          way === 'claim' ? (
            <Act action={claim} {...of} className={main} testId="claim-role">
              Claim this role
            </Act>
          ) : way === 'apply' ? (
            <Link
              href={applyForRolePath(team, role.id)}
              className={main}
              data-testid="apply-for-role"
            >
              Apply for this role
            </Link>
          ) : (
            way === 'team' && <JoinTeam team={team} roleId={role.id} />
          )
        }
      >
        <MetaList>
          <MetaItem>Role</MetaItem>
          {/* Whoever holds it and shows to the person; of one whose holders do not, neither. */}
          {(role.open || holders.length > 0) && (
            <MetaItem icon={holders.length > 1 ? 'users' : 'user'}>
              <span data-testid="holders">
                {holders.length === 0
                  ? openRoleLabel(role)
                  : holders.map((holder, index) => (
                      <Fragment key={holder.id}>
                        {index > 0 && ', '}
                        <Link href={profilePath(holder.id)} className={textLink}>
                          {holder.name}
                        </Link>
                      </Fragment>
                    ))}
                {holders.length > 0 && role.open && ` · ${openRoleLabel(role)}`}
              </span>
            </MetaItem>
          )}
        </MetaList>
        {way === 'waiting' && <Pending {...of} withdraw={withdraw} reviewer={team.lead?.name} />}
      </PageHead>
      {role.description && (
        <div
          className={offered ? 'border-l-4 border-blue py-1 pl-[18px]' : undefined}
          data-testid="role-text"
        >
          <Markdown>{role.description}</Markdown>
        </div>
      )}
      {way === 'held' && (
        <div className="mt-12">
          <Foot summary="Give this role back" testId="give-role-back">
            <Act
              action={giveBack}
              {...of}
              className={button.danger}
              testId="give-role-back-confirm"
            >
              Give back
            </Act>
          </Foot>
        </div>
      )}
    </HubFrame>
  )
}
