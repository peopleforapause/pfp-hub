import { ActionButton, EmailLayout, Paragraph } from './layout'

// The emails of applying and its review (Spec 14, 16, 18, 22). None names the applicant or
// quotes what they wrote: the name is theirs to choose, and a lead reads the rest in the hub.
// What they name is a group, and of an application for a role of a team (rule 73) the role too
// (`role`), whose names its lead or the core team typed in.

type Of = { group: string; url: string; role?: string }

/** What was applied to: "to Comms team", "for the role “Designer” in Comms team". */
const appliedTo = ({ group, role }: { group: string; role?: string }) =>
  role ? `for the role “${role}” in ${group}` : `to ${group}`

export const newApplicationSubject = (group: string, role?: string) =>
  `New application: ${role ? `${role}, ${group}` : group}`

/** To the lead of the group, or to the admins where it has none: one came in. */
export function NewApplicationEmail({ url, ...to }: Of) {
  const applied = `Someone has applied ${appliedTo(to)}.`
  return (
    <EmailLayout preview={applied}>
      <Paragraph>{applied}</Paragraph>
      <ActionButton href={url}>Review it</ActionButton>
    </EmailLayout>
  )
}

export const acceptedSubject = (group: string) => `You’re in: ${group}`

/** To the applicant, accepted into a project or a national team. */
export function AcceptedEmail({ group, url }: Of) {
  return (
    <EmailLayout preview={`Your application to ${group} was accepted.`}>
      <Paragraph>Your application to {group} was accepted. Welcome!</Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
    </EmailLayout>
  )
}

export const rejectedSubject = (group: string, role?: string) =>
  `Your application ${appliedTo({ group, role })}`

/** To the applicant, rejected; they can apply again. */
export function RejectedEmail({ url, vacancy, ...to }: Of & { vacancy: boolean }) {
  return (
    <EmailLayout preview={`About your application ${appliedTo(to)}.`}>
      <Paragraph>
        Thank you for applying {appliedTo(to)}. We can’t take your application further this time.
      </Paragraph>
      <Paragraph>
        {vacancy
          ? 'There are many other ways to help in the hub.'
          : 'You’re welcome to apply again later, and there are many other ways to help in the hub.'}
      </Paragraph>
      <ActionButton href={url}>Open the hub</ActionButton>
    </EmailLayout>
  )
}

export const vacancyReplySubject = (vacancy: string) => `Your application: ${vacancy}`

/**
 * To the applicant for a vacancy whom the core team wants to meet (Spec 16): a call. Replies go
 * to the admin who accepted.
 */
export function VacancyReplyEmail({ group, decider }: { group: string; decider: string }) {
  return (
    <EmailLayout preview="Let’s set up a call.">
      <Paragraph>Thank you for applying to {group}. We’d like to set up a call with you.</Paragraph>
      <Paragraph>
        Just reply to this email with a few times that suit you over the next week.
      </Paragraph>
      <Paragraph>{decider}, People for a Pause</Paragraph>
    </EmailLayout>
  )
}
