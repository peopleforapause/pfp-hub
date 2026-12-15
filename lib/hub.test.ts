import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/messages/unsubscribe/route'
import { createLink } from '@/data/direct-links'
import { emailLinkKey } from '@/data/messages'
import { getPerson, type Person } from '@/data/people'
import { prisma } from '@/data/prisma'
import { redeemSignInToken } from '@/data/sign-in-links'
import { createCommunity } from '@/data/teams'
import { createPerson } from '@/test/factories'
import { outbox } from '@/test/outbox'
import { EmailError, setEmailTransport, type EmailTransport } from './email'
import { forgetEmailLinkKey, readStops } from './email-links'
import {
  tellAdminsOfNewGroup,
  tellAdminsOfRequest,
  tellOfAcceptance,
  tellOfAdding,
  tellOfDecision,
  tellOfPart,
  tellOfEvent,
  tellOfGroupDecision,
  tellTeam,
} from './hub'
import { admitLinkSignup, joinByLink, readLinkSignup } from './join'
import { resetRateLimits } from './rate-limit'
import { welcomeEveryone } from './welcome'

// The emails of the way into the hub (the project ",create hub v2", Spec 7 to 9, 19), and
// signing up on a direct link's page.

const tokenIn = (text: string) =>
  /https:\/\/hub\.test\/sign-in\/link\?token=([\w-]{43})/.exec(text)?.[1] ?? ''

function form(fields: Record<string, string>): FormData {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

describe('what the admins hear of a new local circle (Spec 19)', () => {
  it('is one email to every admin, the reviewers and the others: its name and town, its creator by first name, its page', async () => {
    await createPerson({ email: 'one@admin.example', isAdmin: true, reviewer: true })
    await createPerson({ email: 'two@admin.example', isAdmin: true })
    const creator = await createPerson({ name: 'Laura Whitfield', zip: '28804', state: 'NC' })
    const group = (await createCommunity(creator, { town: 'Asheville', description: '' }))!
    expect(group.created).toBe(true)

    await tellAdminsOfNewGroup(creator, group)

    expect(outbox.map(({ to, subject }) => [to, subject]).sort()).toEqual([
      ['one@admin.example', 'New local circle: Asheville circle'],
      ['two@admin.example', 'New local circle: Asheville circle'],
    ])
    const [email] = outbox
    expect(email.text).toContain(
      'Laura created Asheville circle, a new local circle in Asheville, NC.',
    )
    expect(email.text).toContain('Nobody has to approve it.')
    expect(email.text).toContain('https://hub.test/teams/asheville')
    // CLAUDE.md, rule 8: the first name alone.
    expect(email.text + email.html).not.toContain('Whitfield')
  })

  it('says "Someone" for a name that is no plain first name, and comes once for a form sent twice', async () => {
    await createPerson({ email: 'one@admin.example', isAdmin: true })
    const creator = await createPerson({ name: 'https://spam.example', zip: '28804', state: 'NC' })
    const group = (await createCommunity(creator, { town: 'Asheville', description: '' }))!
    await tellAdminsOfNewGroup(creator, group)
    expect(outbox[0].text).toContain('Someone created Asheville circle')
    expect(outbox[0].text + outbox[0].html).not.toContain('spam')
    // The same form, sent again within the minute, is the same group: the action emails nobody.
    expect(await createCommunity(creator, { town: 'Asheville', description: '' })).toMatchObject({
      id: group.id,
      created: false,
    })
  })
})

describe('what the admins hear of a request', () => {
  it('is one email to each admin for each that comes in, naming nobody', async () => {
    await createPerson({ email: 'one@admin.example', isAdmin: true })
    await createPerson({ email: 'two@admin.example', isAdmin: true })
    await createPerson({ name: 'Jordan Applicant', email: 'jordan@example.com' })
    await tellAdminsOfRequest('hub')
    await tellAdminsOfRequest('hub')
    await tellAdminsOfRequest('member')
    expect(outbox.map(({ to, subject }) => [to, subject]).sort()).toEqual(
      [
        ['one@admin.example', 'New application to the volunteer hub'],
        ['two@admin.example', 'New application to the volunteer hub'],
        ['one@admin.example', 'New application to the volunteer hub'],
        ['two@admin.example', 'New application to the volunteer hub'],
        ['one@admin.example', 'New request to become a permanent member'],
        ['two@admin.example', 'New request to become a permanent member'],
      ].sort(),
    )
    for (const email of outbox) {
      expect(email.text).toContain('https://hub.test/applications')
      expect(email.text + email.html).not.toMatch(/Jordan|jordan@/)
    }
  })

  it('goes to the admins marked as reviewers alone, and to every admin while none is marked', async () => {
    const one = await createPerson({ email: 'one@admin.example', isAdmin: true })
    await createPerson({ email: 'two@admin.example', isAdmin: true })
    // Marked, and no admin: not theirs to hear of.
    await createPerson({ email: 'marked@example.com', reviewer: true })
    await tellAdminsOfRequest('listing')
    expect(outbox.map(({ to }) => to).sort()).toEqual(['one@admin.example', 'two@admin.example'])
    outbox.length = 0
    await prisma.user.update({ where: { id: one.id }, data: { reviewer: true } })
    for (const kind of ['hub', 'member', 'listing', 'local_group'] as const) {
      await tellAdminsOfRequest(kind)
    }
    expect(outbox.map(({ to }) => to)).toEqual(Array(4).fill('one@admin.example'))
  })

  it('is at most 50 emails a day of a kind: a flood is read in the hub', async () => {
    await createPerson({ email: 'one@admin.example', isAdmin: true })
    for (let sent = 0; sent < 55; sent++) await tellAdminsOfRequest('hub')
    expect(outbox).toHaveLength(50)
  })
})

describe('what whoever sent a project’s or a team’s request hears of a decision', () => {
  const sender = { id: 'laura', email: 'laura@example.com' }
  const project = { id: 'p', kind: 'project', name: 'A talk for churches', slug: 'a-talk' } as const
  const team = { id: 't', kind: 'local_group', name: 'PFP Boise', slug: 'boise' } as const

  it('tells the creator that their project is listed, or is not and stays as it is', async () => {
    await tellOfGroupDecision({
      kind: 'listing',
      status: 'accepted',
      group: project,
      sender,
      lead: null,
    })
    await tellOfGroupDecision({
      kind: 'listing',
      status: 'rejected',
      group: project,
      sender,
      lead: null,
    })
    expect(outbox.map(({ to, subject }) => [to, subject])).toEqual([
      ['laura@example.com', 'A talk for churches is listed for everyone'],
      ['laura@example.com', 'Your request to list A talk for churches'],
    ])
    expect(outbox[0].text).toContain('https://hub.test/projects/a-talk')
    expect(outbox[1].text).toContain('send the request again')
  })

  it('tells the sender and the new lead that their community is a local group now, each once', async () => {
    const lead = { id: 'mei', name: 'Mei Zhao', email: 'mei@example.com' }
    await createPerson(lead)
    await createPerson({ ...sender, name: 'Laura Whitfield' })
    await tellOfGroupDecision({
      kind: 'local_group',
      status: 'accepted',
      group: team,
      sender,
      lead,
    })
    expect(outbox.map(({ to, subject }) => [to, subject])).toEqual([
      ['laura@example.com', 'PFP Boise is a local group now'],
      ['mei@example.com', 'PFP Boise is a local group now'],
    ])
    expect(outbox[0].text).toContain('https://hub.test/teams/boise')
    // Each reads the lead's name as in the hub (rule 6): whole their own alone.
    expect(outbox[0].text).toContain('Mei Z. leads it')
    expect(outbox[0].html).not.toContain('Zhao')
    expect(outbox[1].text).toContain('Mei Zhao leads it')
    // Who sent it would lead it: one email.
    outbox.length = 0
    const self = { ...lead, ...sender }
    await tellOfGroupDecision({
      kind: 'local_group',
      status: 'accepted',
      group: team,
      sender,
      lead: self,
    })
    expect(outbox).toHaveLength(1)
  })

  it('tells the sender that it stays a local circle, to apply again; and nobody where the sender is gone', async () => {
    const community = { ...team, kind: 'local_community' } as const
    const declined = {
      kind: 'local_group',
      status: 'rejected',
      group: community,
      lead: null,
    } as const
    await tellOfGroupDecision({ ...declined, sender })
    expect(outbox.map(({ to, subject }) => [to, subject])).toEqual([
      ['laura@example.com', 'PFP Boise’s application to become a local group'],
    ])
    expect(outbox[0].text).toContain('apply again')
    await tellOfGroupDecision({ ...declined, sender: null })
    expect(outbox).toHaveLength(1)
  })
})

describe('what whoever is added to a team or a project hears (since 2026-11-29; Simon’s text since 2026-12-08)', () => {
  const project = { kind: 'project', name: 'DC rally', slug: 'dc-rally' } as const
  const circle = { kind: 'local_community', name: 'Asheville circle', slug: 'asheville' } as const
  const added = (name: string, group: Parameters<typeof tellOfAdding>[0]['group']) => ({
    email: 'felix@example.com',
    name,
    group,
  })

  it('greets them by first name, names who added them by theirs, the project, what its page shows and the way there', async () => {
    const admin = await createPerson({ name: 'Matilda Brown', isAdmin: true })
    await tellOfAdding(added('Felix Weber', project), admin)
    expect(outbox.map(({ to, subject, kind }) => [to, subject, kind])).toEqual([
      [
        'felix@example.com',
        'P4P Hub: Matilda added you to the project “DC rally”',
        'added-to-project',
      ],
    ])
    const [email] = outbox
    expect(email.text.split('\n').filter(Boolean)).toEqual([
      'Hi Felix,',
      'Matilda added you to the project “DC rally” in our volunteer hub. Great to have you in it!',
      'Check it out to see the tasks and who else is in the project:',
      'Open DC rally https://hub.test/projects/dc-rally',
      'The People for a Pause team',
    ])
    // Its preview is its first sentence; no bold "People for a Pause" above the greeting.
    expect(email.html).toContain(
      'data-skip-in-text="true">Matilda added you to the project “DC rally” in our volunteer hub.<div>',
    )
    expect(email.html).not.toContain('>People for a Pause<')
    // CLAUDE.md, rule 8: the first names alone.
    expect(email.text + email.html).not.toMatch(/Weber|Brown/)
  })

  it('names a team by its kind, as the pages do, and what its page shows: its projects', async () => {
    const admin = await createPerson({ name: 'Matilda', isAdmin: true })
    await tellOfAdding(added('Felix', circle), admin)
    expect(outbox[0].subject).toBe(
      'P4P Hub: Matilda added you to the local circle “Asheville circle”',
    )
    expect(outbox[0].kind).toBe('added-to-team')
    expect(outbox[0].text).toContain(
      'Matilda added you to the local circle “Asheville circle” in our volunteer hub.',
    )
    expect(outbox[0].text).toContain(
      'Check it out to see the projects and who else is in the local circle:',
    )
    expect(outbox[0].text).toContain('https://hub.test/teams/asheville')
    for (const [kind, what] of [
      ['local_group', 'local group'],
      ['national_team', 'national team'],
    ] as const) {
      await tellOfAdding(added('Felix', { ...circle, kind }), admin)
      expect(outbox.at(-1)!.subject).toContain(`added you to the ${what} “Asheville circle”`)
      expect(outbox.at(-1)!.text).toContain(`who else is in the ${what}:`)
    }
  })

  it('says "Hi," and "We" where a name is no plain first name', async () => {
    const admin = await createPerson({ name: 'https://spam.example', isAdmin: true })
    await tellOfAdding(added('evil.com', project), admin)
    expect(outbox[0].subject).toBe('P4P Hub: We added you to the project “DC rally”')
    expect(outbox[0].text.split('\n').filter(Boolean).slice(0, 2)).toEqual([
      'Hi,',
      'We added you to the project “DC rally” in our volunteer hub. Great to have you in it!',
    ])
    expect(outbox[0].text + outbox[0].html).not.toContain('evil.com')
  })
})

describe('what whoever is made lead or manager, or given a role, hears (the vault\'s item "map the hub\'s triggers and notifications as a flowchart", Decided changes, 2)', () => {
  const felix = { email: 'felix@example.com', name: 'Felix Weber' }
  const project = { kind: 'project', name: 'DC rally' } as const
  const group = { kind: 'local_group', name: 'Detroit for a Pause' } as const
  const lines = () => outbox.at(-1)!.text.split('\n').filter(Boolean)

  it('a lead: greets them by first name, names who did it by theirs, the team by its kind, and the way to its page', async () => {
    const admin = await createPerson({ name: 'Matilda Brown', isAdmin: true })
    await tellOfPart(felix, group, { kind: 'lead' }, '/teams/detroit', admin)
    expect(outbox.map(({ to, subject, kind }) => [to, subject, kind])).toEqual([
      [
        'felix@example.com',
        'P4P Hub: Matilda made you the lead of the local group “Detroit for a Pause”',
        'given-part',
      ],
    ])
    expect(lines()).toEqual([
      'Hi Felix,',
      'Matilda made you the lead of the local group “Detroit for a Pause” in our volunteer hub. Thanks for taking it on!',
      'As its lead you manage it from its page:',
      'Open Detroit for a Pause https://hub.test/teams/detroit',
      'The People for a Pause team',
    ])
    // Its preview is its first sentence; no bold "People for a Pause" above the greeting.
    expect(outbox[0].html).toContain(
      'data-skip-in-text="true">Matilda made you the lead of the local group “Detroit for a Pause” in our volunteer hub.<div>',
    )
    expect(outbox[0].html).not.toContain('>People for a Pause<')
    // CLAUDE.md, rule 8: the first names alone.
    expect(outbox[0].text + outbox[0].html).not.toMatch(/Weber|Brown/)
  })

  it('a manager of a project, and a role, with the way to the role', async () => {
    const lead = await createPerson({ name: 'Ben' })
    await tellOfPart(felix, project, { kind: 'manager' }, '/projects/dc-rally', lead)
    expect(outbox.at(-1)!.subject).toBe('P4P Hub: Ben made you a manager of the project “DC rally”')
    expect(lines().slice(1, 4)).toEqual([
      'Ben made you a manager of the project “DC rally” in our volunteer hub. Thanks for taking it on!',
      'You now manage it from its page, as its creator does:',
      'Open DC rally https://hub.test/projects/dc-rally',
    ])
    const role = { kind: 'role', role: 'Press officer' } as const
    await tellOfPart(felix, group, role, '/teams/detroit/roles/r1', lead)
    expect(outbox.at(-1)!.subject).toBe(
      'P4P Hub: Ben gave you the role “Press officer” in the local group “Detroit for a Pause”',
    )
    expect(lines().slice(1, 4)).toEqual([
      'Ben gave you the role “Press officer” in the local group “Detroit for a Pause” in our volunteer hub. Thanks for taking it on!',
      'Here is the role, with who else holds it:',
      'Open the role https://hub.test/teams/detroit/roles/r1',
    ])
  })

  it('says "Hi," and "We" where a name is no plain first name, and a role\'s name to its first 100 characters', async () => {
    const admin = await createPerson({ name: 'https://spam.example', isAdmin: true })
    const long = 'R'.repeat(150)
    await tellOfPart(
      { ...felix, name: 'evil.com' },
      group,
      { kind: 'role', role: long },
      '/x',
      admin,
    )
    expect(outbox[0].subject).toBe(
      `P4P Hub: We gave you the role “${'R'.repeat(100)}…” in the local group “Detroit for a Pause”`,
    )
    expect(lines()[0]).toBe('Hi,')
    expect(outbox[0].text + outbox[0].html).not.toContain('evil.com')
  })
})

describe('what a person hears of a decision', () => {
  const decision = async (kind: 'hub' | 'member', status: 'accepted' | 'rejected') => {
    const person = await createPerson({ name: 'jordan miller', standing: 'signed_up' })
    await tellOfDecision({ id: 'a-request', kind, status, person, decidedAt: new Date() })
    return { person, email: outbox.at(-1)! }
  }

  it('accepted into the hub: nothing of these, since it is the admin’s own welcome', async () => {
    await createPerson({ name: 'jordan miller', standing: 'signed_up' }).then((person) =>
      tellOfDecision({
        id: 'a-request',
        kind: 'hub',
        status: 'accepted',
        person,
        decidedAt: new Date(),
      }),
    )
    expect(outbox).toEqual([])
  })

  it('rejected: that they may apply again, with the way to the application', async () => {
    const { email } = await decision('hub', 'rejected')
    expect(email.subject).toBe('Your application to the volunteer hub')
    expect(email.text).toContain('apply again')
    expect(email.text).toContain('https://hub.test/apply')
    expect(email.text).not.toContain('token=')
  })

  it('the answer to a request to become a member, either way', async () => {
    const accepted = await decision('member', 'accepted')
    expect(accepted.email.subject).toBe('You’re a permanent member now')
    const declined = await decision('member', 'rejected')
    expect(declined.email.subject).toBe('Your request to become a permanent member')
    expect(declined.email.text).toContain('send the request again')
    for (const { email } of [accepted, declined]) expect(email.text).not.toContain('token=')
  })
})

// The vault's item `make the hub's acceptance email a personal welcome from the admin who
// accepted`, Spec 1 to 5.
describe('the welcome of whoever an admin accepted into the hub', () => {
  const decidedAt = new Date('2026-11-30T12:00:00Z')
  const acceptanceOf = (person: { id: string; email: string; name: string }) =>
    ({ id: 'the-request', kind: 'hub', status: 'accepted', person, decidedAt }) as const
  const accepted = async (text: string) => {
    const admin = await createPerson({ name: 'Matilda Ström', email: 'matilda@example.org' })
    const person = await createPerson({ name: 'jordan miller', standing: 'trial' })
    expect(await tellOfAcceptance(acceptanceOf(person), admin, text)).toBe('sent')
    return { person, email: outbox.at(-1)! }
  }

  afterEach(() =>
    setEmailTransport({
      async send(email) {
        outbox.push(email)
      },
    }),
  )

  it('is the admin’s text from them, with replies to them, and a link that signs in', async () => {
    const text = 'Hi Jordan,\n\nWelcome! Our calls:\nhttps://luma.com/pfp.\n\nSpeak soon,\nMatilda'
    const { person, email } = await accepted(text)
    expect(outbox).toHaveLength(1)
    expect(email).toMatchObject({
      to: person.email,
      from: 'People for a Pause <hello@peopleforapause.net>',
      replyTo: 'matilda@example.org',
      subject: 'You’re now a member of People for a Pause. Ready to get started?',
      // The key of that acceptance: sent again, Resend sends it once.
      idempotencyKey: `accepted/the-request/${decidedAt.getTime()}`,
    })
    // The text as plain paragraphs, its line breaks kept, so that the closing and the name the
    // hub put below it are one sign-off (Spec 15), then the button and the trial month.
    expect(email.text).toContain(
      'Hi Jordan,\n\nWelcome! Our calls:\nhttps://luma.com/pfp.\n\nSpeak soon,\nMatilda\n\nOpen the volunteer hub https://hub.test/sign-in/link?token=',
    )
    expect(email.html).toMatch(/Speak soon,<br\/?>Matilda/)
    expect(email.text).toMatch(
      /\n\nYou start as a trial member, and after your first month the hub will ask whether you want to renew your commitment and become a permanent member\.$/,
    )
    // A web address is a link, without what closes the sentence; the rest is no markup.
    expect(email.html).toContain('href="https://luma.com/pfp"')
    expect(email.html).toMatch(/Our calls:<br\/>/)
    expect(email.html).toContain(
      'Hi Jordan, Welcome! Our calls: https://luma.com/pfp. Speak soon, Matilda',
    )
    expect(await redeemSignInToken(tokenIn(email.text))).toBe(person.id)
    const link = await prisma.signInLink.findFirstOrThrow()
    expect(link.expiresAt.getTime() - Date.now()).toBeGreaterThan(13 * 86_400_000)
  })

  it('renders what was typed as text, never as markup', async () => {
    const { email } = await accepted('Hi,\n\n<b>bold</b> & javascript:alert(1) <a href="x">y</a>')
    expect(email.html).not.toContain('<b>')
    expect(email.html).toContain('&lt;b&gt;bold&lt;/b&gt; &amp; javascript:alert(1)')
    expect(email.html).not.toContain('href="x"')
  })

  it('comes from the hub where the admin’s name has no plain first name', async () => {
    const admin = await createPerson({ name: 'https://spam.example', email: 'odd@example.org' })
    const person = await createPerson({ standing: 'trial' })
    await tellOfAcceptance(acceptanceOf(person), admin, 'Hi,\n\nWelcome.')
    expect(outbox[0]).toMatchObject({
      from: 'People for a Pause <hello@peopleforapause.net>',
      replyTo: 'odd@example.org',
    })
  })

  it('says what became of it, before anything is answered: refused, sent before, or not known', async () => {
    const admin = await createPerson({ name: 'Matilda Ström', email: 'matilda@example.org' })
    const person = await createPerson({ name: 'jordan miller', standing: 'trial' })
    const failing = (error: Error): EmailTransport => ({
      async send() {
        throw error
      },
    })
    const outcomes = [
      [new EmailError('refused', 'validation_error'), 'refused'],
      // A key that went before with another body (a fresh sign-in link): it went.
      [new EmailError('sent', 'invalid_idempotent_request'), 'sent'],
      [new EmailError('unknown', 'no answer came'), 'unknown'],
      [new EmailError('busy', 'concurrent_idempotent_requests'), 'unknown'],
      // A transport that throws without saying how did not take it (`EmailTransport`).
      [new Error('down'), 'refused'],
    ] as const
    for (const [error, outcome] of outcomes) {
      setEmailTransport(failing(error))
      expect(await tellOfAcceptance(acceptanceOf(person), admin, 'Hi,\n\nWelcome.')).toBe(outcome)
    }
  })
})

describe('signing up on a direct link’s page', () => {
  const jane = { name: ' Jane  Doe ', email: ' Jane@Example.com ', zip: '52240' }
  const link = async () => {
    const admin = await createPerson({ isAdmin: true })
    return (await createLink(admin, { label: 'Workshop', slug: null, lastDay: '2099-01-01' }))!
  }

  it('reads a name, an address and a ZIP code, and nothing unsound', () => {
    expect(readLinkSignup(form(jane))).toEqual({
      name: 'Jane Doe',
      email: 'jane@example.com',
      zip: '52240',
    })
    for (const wrong of [
      { name: ' ' },
      { email: 'jane' },
      { zip: '5224' },
      { name: 'a'.repeat(101) },
    ]) {
      expect(readLinkSignup(form({ ...jane, ...wrong }))).toBeNull()
    }
  })

  it('takes 60 signups a day from one address, and no more', () => {
    for (let count = 0; count < 60; count++) expect(admitLinkSignup('203.0.113.7')).toBe(true)
    expect(admitLinkSignup('203.0.113.7')).toBe(false)
    expect(admitLinkSignup('203.0.113.8')).toBe(true)
  })

  it('records a new address and sends one email, whose link lets them into the hub', async () => {
    const { id } = await link()
    await joinByLink({ id }, '/join/the-secret', readLinkSignup(form(jane))!)
    const person = await prisma.user.findUniqueOrThrow({ where: { email: 'jane@example.com' } })
    expect(person).toMatchObject({
      name: 'Jane Doe',
      zip: '52240',
      state: 'IA',
      source: 'direct-link',
      // The link's page does not ask whether one wants to volunteer.
      wantsToVolunteer: null,
      standing: 'signed_up',
      emailVerified: false,
    })
    expect(outbox).toHaveLength(1)
    expect(outbox[0]).toMatchObject({
      to: 'jane@example.com',
      subject: 'Your link to the People for a Pause volunteer hub',
    })
    // It names nobody (CLAUDE.md, rule 8), and leads back to the link's page.
    expect(outbox[0].text + outbox[0].html).not.toContain('Jane')
    expect(outbox[0].text).toContain('next=%2Fjoin%2Fthe-secret')
    // No welcome email follows: this was their one email.
    expect(person.welcomedAt).not.toBeNull()
    await welcomeEveryone({ pauseMs: 0 })
    expect(outbox.filter(({ to }) => to === 'jane@example.com')).toHaveLength(1)
    // Only signing in with the link, which proves the address, lets them in.
    expect(await redeemSignInToken(tokenIn(outbox[0].text))).toBe(person.id)
    expect(await getPerson(person.id)).toMatchObject({
      standing: 'trial',
      directLinkId: id,
      emailVerified: true,
    })
  })

  it('changes nothing of an address the hub has, and sends it the same email', async () => {
    const { id } = await link()
    const known = await createPerson({
      email: 'jane@example.com',
      name: 'Jane Known',
      zip: '10001',
      standing: 'applied',
    })
    await joinByLink({ id }, '/join/the-secret', readLinkSignup(form(jane))!)
    expect(await getPerson(known.id)).toMatchObject({
      name: 'Jane Known',
      zip: '10001',
      standing: 'applied',
      welcomedAt: null,
    })
    expect(outbox.map(({ to, subject }) => [to, subject])).toEqual([
      ['jane@example.com', 'Your link to the People for a Pause volunteer hub'],
    ])
    expect(await redeemSignInToken(tokenIn(outbox[0].text))).toBe(known.id)
    expect((await getPerson(known.id))?.standing).toBe('trial')
  })

  it('shares the sign-in page’s allowance of links per inbox', async () => {
    const { id } = await link()
    for (let sent = 0; sent < 7; sent++) {
      await joinByLink({ id }, '/join/the-secret', readLinkSignup(form(jane))!)
    }
    expect(outbox).toHaveLength(5)
    resetRateLimits()
  })
})

describe('the links of an email of a local group established near its reader, which the hub sent until 2026-12-09', () => {
  beforeEach(() => forgetEmailLinkKey())

  it('still open, and its one click still answers: they name nothing, and change nothing', async () => {
    const one = await createPerson({ email: 'one@example.com' })
    // As such an email's links were signed: its reader and `groups`, by the database's key.
    const sig = createHmac('sha256', await emailLinkKey())
      .update(`${one.id}\ngroups`)
      .digest('base64url')
      .slice(0, 32)
    const query = { for: one.id, c: 'groups', sig }
    expect(await readStops(query)).toEqual({ person: one.id, lines: [] })
    const clicked = await POST(
      new Request(`https://hub.test/api/messages/unsubscribe?${new URLSearchParams(query)}`, {
        method: 'POST',
        body: 'List-Unsubscribe=One-Click',
      }),
    )
    expect(clicked.status).toBe(200)
    expect((await getPerson(one.id))!.projectEmails).toBe(true)
    expect(await readStops({ ...query, sig: 'x'.repeat(32) })).toBeNull()
  })
})

describe('the email of a team’s new project to its members (rule 65; since 2026-12-01)', () => {
  const project = {
    id: 'the-project',
    kind: 'project',
    slug: 'press-kit',
    template: false,
    name: 'Press kit',
  } as const
  const toOf = (person: Person) => ({ id: person.id, email: person.email })

  beforeEach(() => forgetEmailLinkKey())
  afterEach(() => {
    vi.unstubAllEnvs()
    setEmailTransport({
      async send(email) {
        outbox.push(email)
      },
    })
  })

  it('goes to each one alone: the project, its team, its page, and the way to stop them', async () => {
    const one = await createPerson({ email: 'one@example.com' })
    const two = await createPerson({ email: 'two@example.com' })
    await tellTeam({ project, team: 'Comms team', to: [toOf(one), toOf(two)] }, 0)
    expect(outbox.map(({ to }) => to)).toEqual(['one@example.com', 'two@example.com'])
    const [first] = outbox
    expect(first.subject).toBe('New project in Comms team: Press kit')
    expect(first.text).toContain(
      'Press kit is a new project in Comms team. You can join it from its page.',
    )
    expect(first.text).toContain('https://hub.test/projects/press-kit')
    expect(first.text).toContain('We email you when a team you’re in has a new project.')
    expect(first.idempotencyKey).toBe(`team-project/the-project/${one.id}`)
    // Its foot opens the page of this one setting, for its reader alone, without signing in.
    const settings = new URL(/https:\/\/hub\.test\/emails\?[^\s\]]+/.exec(first.text)![0])
    expect(await readStops(Object.fromEntries(settings.searchParams))).toEqual({
      person: one.id,
      lines: [],
      projects: true,
    })
    // Its one click turns them off for its reader, whether or not they have messaging.
    vi.stubEnv('MESSAGING', 'off')
    expect(first.headers?.['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    const unsubscribe = new URL(first.headers!['List-Unsubscribe'].slice(1, -1))
    const clicked = await POST(
      new Request(unsubscribe, { method: 'POST', body: 'List-Unsubscribe=One-Click' }),
    )
    expect(clicked.status).toBe(200)
    expect((await getPerson(one.id))!.projectEmails).toBe(false)
    expect((await getPerson(two.id))!.projectEmails).toBe(true)
  })

  it('goes to the others where one fails', async () => {
    const people = [
      await createPerson({ email: 'one@example.com' }),
      await createPerson({ email: 'two@example.com' }),
      await createPerson({ email: 'three@example.com' }),
    ]
    setEmailTransport({
      async send(email) {
        if (email.to === 'two@example.com') throw new EmailError('refused', 'validation_error')
        outbox.push(email)
      },
    })
    await tellTeam({ project, team: 'Comms team', to: people.map(toOf) }, 0)
    expect(outbox.map(({ to }) => to)).toEqual(['one@example.com', 'three@example.com'])
  })

  it('says a name to its first 100 characters (the item of a limit by the day)', async () => {
    const one = await createPerson({ email: 'one@example.com' })
    const long = (name: string) => `${name}${'x'.repeat(1_000)}`
    const cut = (name: string) => `${long(name).slice(0, 100)}…`
    await tellTeam(
      { project: { ...project, name: long('Press kit ') }, team: long('Comms '), to: [toOf(one)] },
      0,
    )
    const [email] = outbox
    expect(email.subject).toBe(`New project in ${cut('Comms ')}: ${cut('Press kit ')}`)
    expect(email.text).toContain(`${cut('Press kit ')} is a new project in ${cut('Comms ')}.`)
    expect(email.text).not.toContain('x'.repeat(100))
  })
})

describe('the email of a new event to its group’s members (rule 72; since 2026-12-11)', () => {
  const event = {
    id: 'the-event',
    title: 'Monthly meetup',
    day: '2099-12-17',
    time: '7 pm ET',
    location: 'Pack Library',
    link: 'https://example.com/rsvp',
  }
  const group = { kind: 'local_community', slug: 'asheville', name: 'Asheville circle' } as const
  const toOf = (person: Person) => ({ id: person.id, email: person.email })

  beforeEach(() => forgetEmailLinkKey())
  afterEach(() => {
    vi.unstubAllEnvs()
    setEmailTransport({
      async send(email) {
        outbox.push(email)
      },
    })
  })

  it('goes to each one alone: the event, when and where it is, its group’s events, and the way to stop them', async () => {
    const one = await createPerson({ email: 'one@example.com' })
    const two = await createPerson({ email: 'two@example.com' })
    await tellOfEvent({ event, group, to: [toOf(one), toOf(two)] }, 0)
    expect(outbox.map(({ to }) => to)).toEqual(['one@example.com', 'two@example.com'])
    const [first] = outbox
    expect(first.kind).toBe('new-event')
    expect(first.subject).toBe('New event in Asheville circle: Monthly meetup')
    expect(first.text).toContain('Monthly meetup is a new event in Asheville circle.')
    expect(first.text).toContain('When: Thu, Dec 17 · 7 pm ET')
    expect(first.text).toContain('Where: Pack Library')
    expect(first.text).toContain('https://hub.test/teams/asheville#events')
    expect(first.text).toContain('We email you when a team or project you’re in has a new event.')
    // The link somebody typed stays on the group's page.
    expect(first.text + first.html).not.toContain('example.com/rsvp')
    expect(first.idempotencyKey).toBe(`new-event/the-event/${one.id}`)
    // Its foot opens the page of this one setting, for its reader alone, without signing in.
    const settings = new URL(/https:\/\/hub\.test\/emails\?[^\s\]]+/.exec(first.text)![0])
    expect(await readStops(Object.fromEntries(settings.searchParams))).toEqual({
      person: one.id,
      lines: [],
      events: true,
    })
    // Its one click turns them off for its reader, whether or not they have messaging, and
    // leaves the emails of a team's new project as they were.
    vi.stubEnv('MESSAGING', 'off')
    expect(first.headers?.['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    const unsubscribe = new URL(first.headers!['List-Unsubscribe'].slice(1, -1))
    const clicked = await POST(
      new Request(unsubscribe, { method: 'POST', body: 'List-Unsubscribe=One-Click' }),
    )
    expect(clicked.status).toBe(200)
    expect(await getPerson(one.id)).toMatchObject({ eventEmails: false, projectEmails: true })
    expect((await getPerson(two.id))!.eventEmails).toBe(true)
  })

  it('says no when of an event that says none, and goes to the others where one fails', async () => {
    const people = [
      await createPerson({ email: 'one@example.com' }),
      await createPerson({ email: 'two@example.com' }),
      await createPerson({ email: 'three@example.com' }),
    ]
    setEmailTransport({
      async send(email) {
        if (email.to === 'two@example.com') throw new EmailError('refused', 'validation_error')
        outbox.push(email)
      },
    })
    const unsaid = { ...event, day: null, time: '', location: '', link: null }
    await tellOfEvent({ event: unsaid, group, to: people.map(toOf) }, 0)
    expect(outbox.map(({ to }) => to)).toEqual(['one@example.com', 'three@example.com'])
    expect(outbox[0].text).not.toContain('When:')
    expect(outbox[0].text).not.toContain('Where:')
  })
})
