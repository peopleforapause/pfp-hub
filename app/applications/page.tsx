import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { KIND } from '@/components/group-cards'
import { Answer, HubAnswers, inkLink, Who } from '@/components/hub-application'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { Block, button, Empty, PageHead, WaitingCount } from '@/components/ui'
import { listRequests } from '@/data/hub'
import { listLeadApplications, listWaiting } from '@/data/memberships'
import { listGroupRequests } from '@/data/requests'
import { SIGNED_PATH } from '@/lib/agreement'
import { dayOf, membersLabel } from '@/lib/format'
import {
  acceptPath,
  groupPath,
  HEARD_PATH,
  managePath,
  profilePath,
  START_A_GROUP_SLUG,
  WELCOME_PATH,
} from '@/lib/links'
import { lineOf } from '@/lib/markdown'
import { requireInHub } from '@/lib/session'
import { stateName } from '@/lib/zip'
import { acceptLead, acceptRequest, rejectLead, rejectRequest } from './actions'

type Requests = NonNullable<Awaited<ReturnType<typeof listRequests>>>
type GroupRequests = NonNullable<Awaited<ReturnType<typeof listGroupRequests>>>
type Action = (formData: FormData) => Promise<void>

// Everything that waits for a decision, in one list (the project ",create hub v2", Spec 19),
// from Projects, where only admins have it; anybody else finds nothing here. First what waits
// for the core team, each decided here: the applications to the hub, with all they say (Spec
// 7), whose Accept opens the page of the welcome it sends (./accept; the vault's item `make the
// hub's acceptance email a personal welcome from the admin who accepted`, Spec 2), and beside
// the title the way to its texts (./welcome; Spec 9 and 10 there); the requests to become a
// member (Spec 9); the requests to list a project (Spec 14.3);
// the local circles' applications to become a local group, with the lead each names and
// what it has done; and the applications to lead a local group, with their answers (Spec 15). Then
// every application to a project, a team or another vacancy, by what was applied to, whichever
// has waited longest first, those for a team's roles among the team's (rule 73): each with who
// waits, and for which role, and the way to its Manage, where they are read and decided. What is decided leaves the list, and nothing here is undone: the past
// applications to the hub are a page of their own (./past), from beside the title, and a
// project's or a team's stand in its Manage. Beside the title too, how people heard about us,
// counted (./heard), who has signed the volunteer agreement (./agreement, rule 66), and below it
// the application to the hub as applicants see it (/apply,
// which shows it to whoever is in the hub; since 2026-11-30).
export default async function ApplicationsPage() {
  const person = await requireInHub()
  const [waiting, requests, groupRequests, leads] = await Promise.all([
    listWaiting(person),
    listRequests(person),
    listGroupRequests(person),
    listLeadApplications(person),
  ])
  if (!waiting || !requests || !groupRequests || !leads) notFound()
  // The applications to lead a local group stand in the part of their own.
  const elsewhere = waiting.filter(({ group }) => group.slug !== START_A_GROUP_SLUG)
  const groups = Map.groupBy(elsewhere, ({ group }) => group.id)
  const toHub = requests.filter(({ kind }) => kind === 'hub')
  const toMember = requests.filter(({ kind }) => kind === 'member')
  const toList = groupRequests.filter(({ kind }) => kind === 'listing')
  const toGroup = groupRequests.filter(({ kind }) => kind === 'local_group')
  const nothing = waiting.length === 0 && requests.length === 0 && groupRequests.length === 0

  return (
    <HubFrame person={person}>
      <Crumb href="/">Projects</Crumb>
      <PageHead
        title="Applications"
        action={
          <div className="flex flex-wrap gap-2">
            <Link href={WELCOME_PATH} className={button.tool} data-testid="welcome-email">
              Welcome email
            </Link>
            <Link href="/applications/past" className={button.tool} data-testid="past-applications">
              Past applications to the hub
            </Link>
            <Link href={HEARD_PATH} className={button.tool} data-testid="heard-about-us">
              How people heard about us
            </Link>
            <Link href={SIGNED_PATH} className={button.tool} data-testid="agreement-signed">
              Volunteer agreement
            </Link>
          </div>
        }
      >
        <p className="mt-3.5 text-[15px]">
          <Link href="/apply" className={inkLink} data-testid="application-form">
            The application form
          </Link>
        </p>
      </PageHead>
      {nothing && <Empty testId="no-applications">No applications waiting.</Empty>}

      {toHub.length > 0 && (
        <Block title="To the hub" testId="hub-applications">
          <ul className="flex flex-col gap-4">
            {toHub.map((request) => (
              <HubApplication key={request.id} request={request} />
            ))}
          </ul>
        </Block>
      )}

      {toMember.length > 0 && (
        <Block title="To become a member" testId="member-requests">
          <ul className="flex flex-col gap-4">
            {toMember.map(({ id, user, createdAt }) => (
              <Waiting
                key={id}
                testId="member-request"
                of={<Who user={user} />}
                facts={[
                  user.acceptedAt && `in the hub since ${dayOf(user.acceptedAt)}`,
                  `asked ${dayOf(createdAt)}`,
                ]}
                decide={<Decide id={id} reject="Decline" />}
              />
            ))}
          </ul>
        </Block>
      )}

      {toList.length > 0 && (
        <Block title="To list a project" testId="listing-requests">
          <ul className="flex flex-col gap-4">
            {toList.map(({ id, group, sender, createdAt }) => (
              <Waiting
                key={id}
                testId="listing-request"
                of={<What group={group} />}
                facts={[
                  KIND[group.kind],
                  sender && `by ${sender.name}`,
                  membersLabel(group.size),
                  `asked ${dayOf(createdAt)}`,
                ]}
                decide={<Decide id={id} reject="Decline" />}
              >
                {group.description && <p>{lineOf(group.description)}</p>}
              </Waiting>
            ))}
          </ul>
        </Block>
      )}

      {toGroup.length > 0 && (
        <Block title="To become a local group" testId="local-group-requests">
          <ul className="flex flex-col gap-4">
            {toGroup.map(({ id, group, sender, lead, leadStands, text, createdAt }) => (
              <Waiting
                key={id}
                testId="local-group-request"
                of={<What group={group} />}
                facts={[
                  group.place,
                  membersLabel(group.size),
                  sender && `sent by ${sender.name}`,
                  `applied ${dayOf(createdAt)}`,
                ]}
                decide={
                  <Decide id={id} reject="Decline" accept={leadStands ? acceptRequest : null} />
                }
              >
                <dl>
                  <Answer question="Who would lead it">
                    {lead ? (
                      <Link href={profilePath(lead.id)} className={inkLink} data-testid="lead">
                        {lead.name}
                      </Link>
                    ) : (
                      'Nobody'
                    )}
                    {!leadStands && (
                      <span className="font-bold" data-testid="lead-gone">
                        {lead ? ', who is no longer in it' : ': their account is gone'}
                      </span>
                    )}
                  </Answer>
                  <Answer question="What it has done so far">{text}</Answer>
                </dl>
              </Waiting>
            ))}
          </ul>
        </Block>
      )}

      {leads.length > 0 && (
        <Block title="To lead a local group" testId="lead-applications">
          <ul className="flex flex-col gap-4">
            {leads.map(({ id, user, answers, applicationText, createdAt }) => (
              <Waiting
                key={id}
                testId="lead-application"
                of={<Who user={user} />}
                facts={[user.state && stateName(user.state), `applied ${dayOf(createdAt)}`]}
                decide={
                  <Buttons
                    name="application"
                    id={id}
                    accept={acceptLead}
                    reject={rejectLead}
                    rejectLabel="Reject"
                  />
                }
              >
                <dl>
                  {answers.map(({ question, answer }) => (
                    <Answer key={question} question={question}>
                      {answer || '–'}
                    </Answer>
                  ))}
                  {applicationText && <Answer question="Application">{applicationText}</Answer>}
                </dl>
              </Waiting>
            ))}
          </ul>
        </Block>
      )}

      {groups.size > 0 && (
        <Block title="To projects and teams" testId="group-applications">
          <ul className="flex flex-col gap-4">
            {[...groups.values()].map((applications) => {
              const [{ group }] = applications
              return (
                <li key={group.id} className="panel" data-testid="waiting-in">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <p>
                      <span className="block text-[13px] font-bold tracking-[0.07em] text-muted uppercase">
                        {KIND[group.kind]}
                      </span>
                      <span className="text-[19px] font-extrabold">{group.name}</span>
                    </p>
                    <Link
                      href={`${managePath(group)}#applications`}
                      className={`${button.tool} gap-2`}
                      data-testid="review"
                    >
                      Review <WaitingCount count={applications.length} />
                    </Link>
                  </div>
                  <ul>
                    {applications.map(({ id, user, role, createdAt }) => (
                      <li key={id} className="border-t border-line px-4 py-2.5">
                        <span className="font-bold">{user.name}</span>{' '}
                        <span className="text-[15px] text-muted">
                          {[
                            role && `for the role ${role}`,
                            user.state && stateName(user.state),
                            `applied ${dayOf(createdAt)}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              )
            })}
          </ul>
        </Block>
      )}
    </HubFrame>
  )
}

/** A project or a team by name, opening its page. */
function What({ group }: { group: GroupRequests[number]['group'] }) {
  return (
    <Link href={groupPath(group)} className={`${inkLink} text-[19px] font-extrabold`}>
      {group.name}
    </Link>
  )
}

/**
 * What waits, as one card: whose or what's it is, a line of facts, the buttons that decide
 * it, and below them all it says.
 */
function Waiting({
  testId,
  of,
  facts,
  decide,
  children,
}: {
  testId: string
  of: ReactNode
  facts: (string | null | false | undefined)[]
  decide: ReactNode
  children?: ReactNode
}) {
  return (
    <li className="panel" data-testid={testId}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <p>
          {of}
          <span className="block text-[15px] text-muted">{facts.filter(Boolean).join(' · ')}</span>
        </p>
        {decide}
      </div>
      {children && <div className="border-t border-line px-4 py-3 text-[15px]">{children}</div>}
    </li>
  )
}

/**
 * Accept and Reject (or Decline), each a form of its own, of what waits by `name` and `id`; an
 * Accept that is a page's address opens that page, which decides: the welcome's, of an
 * application to the hub, and its link says so, "Edit welcome email, then accept", so that
 * nobody takes it for the one click it was (Simon, 2026-11-30: "The accept button still looks
 * like one-click to me").
 */
function Buttons({
  name,
  id,
  accept,
  reject,
  rejectLabel,
}: {
  name: string
  id: string
  /** None: it cannot be accepted as it stands. */
  accept: Action | string | null
  reject: Action
  rejectLabel: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {typeof accept === 'string' ? (
        <Link href={accept} className={button.ink} data-testid="accept">
          Edit welcome email, then accept
        </Link>
      ) : (
        accept && (
          <form action={accept} data-testid="accept-form">
            <input type="hidden" name={name} value={id} />
            <button className={button.ink} data-testid="accept">
              Accept
            </button>
          </form>
        )
      )}
      <form action={reject} data-testid="reject-form">
        <input type="hidden" name={name} value={id} />
        <button className={button.tool} data-testid="reject">
          {rejectLabel}
        </button>
      </form>
    </div>
  )
}

/** Accept and Reject (or Decline), of a request that waits. */
function Decide({
  id,
  reject,
  accept = acceptRequest,
}: {
  id: string
  reject: string
  accept?: Action | string | null
}) {
  return (
    <Buttons name="request" id={id} accept={accept} reject={rejectRequest} rejectLabel={reject} />
  )
}

/**
 * An application to the hub, with all it says (Spec 7; P 11). Its Accept opens the page of the
 * welcome that it sends (./accept), and its Reject is one click.
 */
function HubApplication({ request: { id, user, createdAt } }: { request: Requests[number] }) {
  return (
    <Waiting
      testId="hub-application"
      of={<Who user={user} />}
      facts={[user.state && stateName(user.state), `applied ${dayOf(createdAt)}`]}
      decide={<Decide id={id} reject="Reject" accept={acceptPath(id)} />}
    >
      <HubAnswers user={user} />
    </Waiting>
  )
}
