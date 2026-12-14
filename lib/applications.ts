import type { Answer, Application, Decision } from '@/data/memberships'
import type { Person } from '@/data/people'
import type { RoleApplied, RoleDecision } from '@/data/roles'
import type { GroupKind } from '@/generated/prisma/client'
import {
  AcceptedEmail,
  acceptedSubject,
  NewApplicationEmail,
  newApplicationSubject,
  RejectedEmail,
  rejectedSubject,
  VacancyReplyEmail,
  vacancyReplySubject,
} from '@/emails/applications'
import { sendEmail } from './email'
import { env } from './env'
import { emailName, firstNameOf } from './format'
import { tellOfPart } from './hub'
import { isProject } from './kinds'
import { groupPath, managePath, rolePath, START_A_GROUP_SLUG } from './links'
import { mark } from './manage'
import { lines, refuse } from './text'

// Applying and its review (Spec 14, 16, 18): what an apply form may hold, and the emails that
// follow an application and a decision. The actions send them after the response (`after()`):
// an email that fails is logged and changes nothing that was saved.

/**
 * What a group's apply page asks (Spec 14): the questions its lead or an admin set in Manage,
 * one to a line. None: the page asks for the one text.
 */
export function questionsOf(group: { questions: string }): string[] {
  const asked = group.questions.split('\n').filter(Boolean)
  return [...new Set(asked)]
}

/** What the apply page asks where no questions are set: for the one text. */
export function soleQuestion(kind: GroupKind): string {
  return kind === 'vacancy' ? 'Why would you be a good fit?' : 'Why would you like to join?'
}

/**
 * What the application to lead a local group also asks, optionally (Spec 15): which of the
 * local circles the applicant is in (the data's local communities) it is for. The
 * answer is kept under these words, with the community's name, among its answers: one sent
 * before 2026-12-01 under "Your local group" (for an hour that day "Your informal community"),
 * before 2026-11-24 "Your local community".
 */
export const COMMUNITY_QUESTION = 'Your local circle'

/**
 * What an application for a team's role asks (rule 73), and takes no answer to as well, so that
 * nobody has to argue that they are good enough (Simon, 2026-12-14): by the first name of the
 * team's lead, or us where it has none.
 */
export function askedForRole(lead: { name: string } | null): string {
  return `Anything you’d like ${lead ? firstNameOf(lead.name) : 'us'} to know?`
}

/**
 * Under which words an application to a team that was begun on the page of one of its roles keeps
 * that role's name, first among its answers (rule 73).
 */
export const ROLE_QUESTION = 'Role'

/** A question says so itself where it may be left unanswered: "LinkedIn profile (optional)". */
export function isOptional(question: string): boolean {
  return question.toLowerCase().includes('(optional)')
}

/**
 * The name of a question's field, from its words: an answer then stays with the question it
 * was written under, whatever was changed in Manage while the apply page stood open.
 */
export function answerField(question: string): string {
  return `answer.${mark(question)}`
}

/**
 * The apply form: the one text, or where the group has questions an answer to each, plain
 * like everything people write about themselves; for a project also the ticked commitment.
 * Null unless all of it is there: only a question that says "(optional)" may be left
 * unanswered. `why` says why not, a line for each.
 */
export function readApplication(
  group: { kind: GroupKind; questions: string },
  form: FormData,
  why: string[] = [],
): { text: string | null; answers: Answer[] } | null {
  const questions = questionsOf(group)
  const text = lines(form.get('text'))
  const answers = questions.map((question) => ({
    question,
    answer: lines(form.get(answerField(question))),
  }))
  const asked = questions.length > 0
  const refused = refuse(why, [
    ...(asked
      ? answers.map(
          ({ question, answer }) =>
            answer === '' && !isOptional(question) && `“${question}” has no answer.`,
        )
      : [text === '' && 'Your answer is empty.']),
    isProject(group.kind) && form.get('commit') !== 'on' && 'The box to commit is not ticked.',
  ])
  if (refused) return null
  return asked ? { text: null, answers } : { text, answers: [] }
}

async function send(
  what: string,
  email: Omit<Parameters<typeof sendEmail>[0], 'kind'>,
): Promise<void> {
  try {
    await sendEmail({ kind: 'application', ...email })
  } catch (error) {
    console.error(`[applications] the ${what} email could not be sent`, error)
  }
}

/**
 * Tells whoever reviews it that an application came in (rule 29): the email leads to its
 * Manage, and one to lead a local group to the admins' list, where those are decided.
 */
export async function notifyReviewers({ group, reviewers }: Application): Promise<void> {
  const leading = group.kind === 'vacancy' && group.slug === START_A_GROUP_SLUG
  const where = leading ? '/applications' : `${managePath(group)}#applications`
  const url = `${env.BETTER_AUTH_URL}${where}`
  const name = emailName(group.name)
  for (const to of reviewers) {
    await send('new-application', {
      to,
      subject: newApplicationSubject(name),
      body: NewApplicationEmail({ group: name, url }),
    })
  }
}

/**
 * Tells whoever reviews it that an application for a role of their team came in (rule 73), as
 * `notifyReviewers` does: the email leads to the team's Manage.
 */
export async function notifyRoleReviewers({ role, group, reviewers }: RoleApplied): Promise<void> {
  const url = `${env.BETTER_AUTH_URL}${managePath(group)}#applications`
  const named = { group: emailName(group.name), role: emailName(role) }
  for (const to of reviewers) {
    await send('new-application', {
      to,
      subject: newApplicationSubject(named.group, named.role),
      body: NewApplicationEmail({ ...named, url }),
    })
  }
}

/**
 * Tells whoever applied for a role what `decider` decided (rule 73): accepted, as whoever is given
 * a role is told (`tellOfPart`); rejected, that they can apply again.
 */
export async function notifyRoleApplicant(
  { accepted, role, group, applicant }: RoleDecision,
  decider: Person,
): Promise<void> {
  if (accepted) {
    const part = { kind: 'role', role: role.name } as const
    return tellOfPart(applicant, group, part, rolePath(group, role.id), decider)
  }
  const named = { group: emailName(group.name), role: emailName(role.name) }
  await send('rejection', {
    to: applicant.email,
    subject: rejectedSubject(named.group, named.role),
    body: RejectedEmail({ ...named, url: env.BETTER_AUTH_URL, vacancy: false }),
  })
}

/**
 * Tells the applicant what was decided: accepted into a project or a team, the way to it;
 * accepted for a vacancy, the call, replies to the admin who accepted; rejected, that they
 * can apply again.
 */
export async function notifyApplicant({ status, group, applicant, decider }: Decision) {
  const to = applicant.email
  const url = `${env.BETTER_AUTH_URL}${groupPath(group)}`
  const name = emailName(group.name)
  if (status === 'rejected') {
    const vacancy = group.kind === 'vacancy'
    await send('rejection', {
      to,
      subject: rejectedSubject(name),
      body: RejectedEmail({ group: name, url: env.BETTER_AUTH_URL, vacancy }),
    })
  } else if (group.kind === 'vacancy') {
    await send('vacancy-reply', {
      to,
      replyTo: decider.email,
      subject: vacancyReplySubject(name),
      body: VacancyReplyEmail({
        group: name,
        decider: emailName(firstNameOf(decider.name)) || 'The core team',
      }),
    })
  } else {
    await send('acceptance', {
      to,
      subject: acceptedSubject(name),
      body: AcceptedEmail({ group: name, url }),
    })
  }
}
