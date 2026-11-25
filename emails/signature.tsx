import { EmailLayout, Paragraph } from './layout'

export const signatureAlarmSubject = 'The hub may be refusing the website’s signups'

/**
 * To every admin, the first time in a day that `join` refused a caller without Netlify's
 * signature, or met a signature that does not hold (lib/join.ts). `what` says which.
 */
export function SignatureAlarmEmail({ what }: { what: 'refused' | 'signature' }) {
  return (
    <EmailLayout preview="Check that the website’s signups come through Netlify.">
      <Paragraph>
        {what === 'refused'
          ? 'The hub has refused a signup from a caller that did not come through the website’s form: it had no signature of Netlify that holds, and had used up its 5 signups a day.'
          : 'The hub has had a signup request with a signature of Netlify that does not hold.'}
      </Paragraph>
      <Paragraph>
        That may be somebody trying the hub. But if the website’s own requests have lost their
        signature (the secret was changed on Netlify or on Railway), the website’s visitors are held
        to 5 signups a day for each of Netlify’s addresses: a busy day’s signups are refused, and
        the form tells them “Something went wrong”.
      </Paragraph>
      <Paragraph>
        To check: sign up once on peopleforapause.net/join and look in the hub’s log on Railway for
        “[join] created, through Netlify”. The hub’s README says what to do if it reads “not through
        Netlify” (Who a limit counts, 4).
      </Paragraph>
      <Paragraph>This is the only email about it for a day.</Paragraph>
    </EmailLayout>
  )
}
