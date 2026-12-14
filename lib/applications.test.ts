import { describe, expect, it } from 'vitest'
import type { Person } from '@/data/people'
import { outbox } from '@/test/outbox'
import {
  answerField,
  askedForRole,
  isOptional,
  notifyApplicant,
  notifyReviewers,
  notifyRoleApplicant,
  notifyRoleReviewers,
  questionsOf,
  readApplication,
} from './applications'

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

const group = { id: 'g', kind: 'project', name: 'Town halls', slug: 'town-halls' } as const
const decider = { email: 'dana@example.org', name: 'Dana Whitfield' }
const applicant = { id: 'jo', email: 'jo@example.com' }

describe('readApplication', () => {
  const asking = (kind: 'project' | 'local_group' | 'vacancy', questions = '') => ({
    kind,
    questions,
  })

  it('reads the text as plain lines, and for a project wants the commitment ticked', () => {
    expect(
      readApplication(
        asking('project'),
        form({ text: ' I can help \r\n\r\n\r\na lot ', commit: 'on' }),
      ),
    ).toEqual({ text: 'I can help\n\na lot', answers: [] })
    expect(readApplication(asking('project'), form({ text: 'I can help' }))).toBeNull()
    expect(readApplication(asking('local_group'), form({ text: 'I live nearby' }))).toEqual({
      text: 'I live nearby',
      answers: [],
    })
    expect(readApplication(asking('vacancy'), form({ text: '   ' }))).toBeNull()
    // As long as it is (since 2026-11-29: before, 5,000 characters at most).
    const long = 'x'.repeat(50_000)
    expect(readApplication(asking('vacancy'), form({ text: long }))).toEqual({
      text: long,
      answers: [],
    })
  })

  const where = 'Where would your group be?'
  const profile = 'A public profile (Optional)'
  const vacancy = asking('vacancy', `${where}\n${profile}`)

  it('reads an answer to each question the group asks, in place of the text', () => {
    expect(questionsOf(vacancy)).toEqual([where, profile])
    expect(questionsOf({ questions: `${where}\n${where}` })).toEqual([where])
    expect(questionsOf({ questions: '' })).toEqual([])

    const answered = form({
      [answerField(where)]: ' Detroit \r\n\r\n\r\nor Dearborn ',
      [answerField(profile)]: 'https://example.com/me',
      // What the page does not ask is not read.
      text: 'Let me in',
      [answerField('Are you an admin?')]: 'Yes',
    })
    expect(readApplication(vacancy, answered)).toEqual({
      text: null,
      answers: [
        { question: where, answer: 'Detroit\n\nor Dearborn' },
        { question: profile, answer: 'https://example.com/me' },
      ],
    })
  })

  it('wants every question answered but one that says it is optional', () => {
    expect(isOptional(profile)).toBe(true)
    expect(isOptional(where)).toBe(false)
    expect(readApplication(vacancy, form({ [answerField(where)]: 'Detroit' }))).toEqual({
      text: null,
      answers: [
        { question: where, answer: 'Detroit' },
        { question: profile, answer: '' },
      ],
    })
    expect(readApplication(vacancy, form({ [answerField(profile)]: 'x' }))).toBeNull()
    expect(readApplication(vacancy, form({ [answerField(where)]: '  ' }))).toBeNull()
    expect(readApplication(vacancy, form({ text: 'Detroit' }))).toBeNull()
    const why: string[] = []
    expect(readApplication(vacancy, form({ [answerField(profile)]: 'x' }), why)).toBeNull()
    expect(why).toEqual([`“${where}” has no answer.`])
    // A stream's commitment is ticked whatever it asks.
    const stream = asking('project', where)
    expect(readApplication(stream, form({ [answerField(where)]: 'Detroit' }))).toBeNull()
    expect(
      readApplication(stream, form({ [answerField(where)]: 'Detroit', commit: 'on' })),
    ).not.toBeNull()
  })

  it('keeps an answer with its question when the questions change under an open page', () => {
    // The page showed `where` first; Manage has since put a new question before it.
    const now = asking('vacancy', `Why you?\n${where}`)
    expect(readApplication(now, form({ [answerField(where)]: 'Detroit' }))).toBeNull()
    expect(
      readApplication(
        now,
        form({ [answerField(where)]: 'Detroit', [answerField('Why you?')]: 'I organize' }),
      ),
    ).toEqual({
      text: null,
      answers: [
        { question: 'Why you?', answer: 'I organize' },
        { question: where, answer: 'Detroit' },
      ],
    })
  })
})

describe('the emails', () => {
  it('tells each reviewer that an application came in, linking Manage, naming nobody', async () => {
    await notifyReviewers({ group, reviewers: ['dana@example.org', 'ben@example.org'] })

    expect(outbox.map(({ to }) => to)).toEqual(['dana@example.org', 'ben@example.org'])
    expect(outbox[0]).toMatchObject({ subject: 'New application: Town halls' })
    expect(outbox[0].text).toContain('https://hub.test/manage/town-halls#applications')
  })

  it('leads the admins to their one list for an application to lead a local group', async () => {
    const leading = { id: 'v', kind: 'vacancy', name: 'Start a local group' } as const
    await notifyReviewers({
      group: { ...leading, slug: 'start-a-local-group' },
      reviewers: ['dana@example.org'],
    })
    await notifyReviewers({
      group: { ...leading, slug: 'media-lead' },
      reviewers: ['dana@example.org'],
    })
    expect(outbox[0].text).toContain('https://hub.test/applications')
    expect(outbox[1].text).toContain('https://hub.test/manage/media-lead#applications')
  })

  it('tells the accepted the way to their group', async () => {
    await notifyApplicant({ status: 'member', group, applicant, decider })

    expect(outbox).toMatchObject([{ to: 'jo@example.com', subject: 'You’re in: Town halls' }])
    expect(outbox[0].text).toContain('https://hub.test/projects/town-halls')
    expect(outbox[0].replyTo).toBeUndefined()
  })

  it('tells the rejected that they can apply again', async () => {
    await notifyApplicant({ status: 'rejected', group, applicant, decider })

    expect(outbox).toMatchObject([
      { to: 'jo@example.com', subject: 'Your application to Town halls' },
    ])
    expect(outbox[0].text).toContain('apply again')
  })

  it('answers an accepted vacancy with a call, replies to the admin who accepted', async () => {
    const vacancy = { kind: 'vacancy', name: 'Media outreach', slug: 'media-outreach' } as const
    await notifyApplicant({ status: 'member', group: vacancy, applicant, decider })

    expect(outbox).toMatchObject([
      {
        to: 'jo@example.com',
        replyTo: 'dana@example.org',
        subject: 'Your application: Media outreach',
      },
    ])
    expect(outbox[0].text).toContain('set up a call')
    expect(outbox[0].text).toContain('Dana, People for a Pause')
  })

  it('asks of one for a team’s role what its lead is to know, by their first name, or us without one', () => {
    for (const name of ['Dana Whitfield', 'Dana W.']) {
      expect(askedForRole({ name })).toBe('Anything you’d like Dana to know?')
    }
    expect(askedForRole(null)).toBe('Anything you’d like us to know?')
  })

  // Rule 73; since 2026-12-14.
  it('tells of an application for a team’s role, and what came of it, by the role’s name', async () => {
    const team = { kind: 'national_team', name: 'Comms team', slug: 'comms' } as const
    const role = { id: 'r1', name: 'Press officer' }
    await notifyRoleReviewers({ role: role.name, group: team, reviewers: ['dana@example.org'] })
    expect(outbox[0]).toMatchObject({
      to: 'dana@example.org',
      subject: 'New application: Press officer, Comms team',
    })
    expect(outbox[0].text).toContain(
      'Someone has applied for the role “Press officer” in Comms team.',
    )
    expect(outbox[0].text).toContain('https://hub.test/manage/comms#applications')

    const jo = { email: 'jo@example.com', name: 'Jo Doe' }
    const dana = { ...decider, id: 'dana' } as Person
    const decided = { role, group: team, applicant: jo }
    await notifyRoleApplicant({ ...decided, accepted: true }, dana)
    // As whoever is given a role is told.
    expect(outbox[1]).toMatchObject({
      to: 'jo@example.com',
      subject: 'P4P Hub: Dana gave you the role “Press officer” in the national team “Comms team”',
    })
    expect(outbox[1].text).toContain('https://hub.test/teams/comms/roles/r1')
    await notifyRoleApplicant({ ...decided, accepted: false }, dana)
    expect(outbox[2]).toMatchObject({
      to: 'jo@example.com',
      subject: 'Your application for the role “Press officer” in Comms team',
    })
    expect(outbox[2].text).toContain('apply again')
  })

  it('keeps going when an email cannot be sent', async () => {
    const { setEmailTransport } = await import('./email')
    setEmailTransport({
      async send() {
        throw new Error('refused')
      },
    })
    try {
      await expect(
        notifyApplicant({ status: 'member', group, applicant, decider }),
      ).resolves.toBeUndefined()
    } finally {
      setEmailTransport({
        async send(email) {
          outbox.push(email)
        },
      })
    }
  })
})
