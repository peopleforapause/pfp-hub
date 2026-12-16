import { describe, expect, it } from 'vitest'
import { createPerson } from '@/test/factories'
import { outbox } from '@/test/outbox'
import {
  greetingOf,
  readEmailText,
  readWelcomeTexts,
  replyDraft,
  senderOf,
  tellOfReply,
  welcomeDraft,
} from './admin-email'

// An email that an admin writes in the hub (the vault's items `make the hub's acceptance email a
// personal welcome from the admin who accepted`, Spec 2 and 3, and `let admins reply to feedback
// by email from the hub`, Spec 1, 2 and 5): whom it is from, its greeting, what its field may
// hold, and the reply to feedback.

const form = (text: string) => {
  const data = new FormData()
  data.set('text', text)
  return data
}

describe('whom it comes from', () => {
  it('is People for a Pause at the hub’s address, with replies to the admin’s own (Spec 14)', () => {
    expect(senderOf({ email: 'matilda@example.org' })).toEqual({
      from: 'People for a Pause <hello@peopleforapause.net>',
      replyTo: 'matilda@example.org',
    })
  })

  it('is at their own address where the hub can send from its domain', () => {
    expect(senderOf({ email: 'simon@peopleforapause.net' })).toEqual({
      from: 'People for a Pause <simon@peopleforapause.net>',
      replyTo: 'simon@peopleforapause.net',
    })
    expect(senderOf({ email: 'felix@peopleforapause.net' }).from).toBe(
      'People for a Pause <felix@peopleforapause.net>',
    )
  })

  it('is at the hub’s address for an address on the old domain, peopleforapause.org', () => {
    expect(senderOf({ email: 'felix@peopleforapause.org' })).toEqual({
      from: 'People for a Pause <hello@peopleforapause.net>',
      replyTo: 'felix@peopleforapause.org',
    })
  })

  it('is at the hub’s address for a domain that only looks like one of its own', () => {
    for (const email of [
      'simon@notify.peopleforapause.net',
      'simon@evilpeopleforapause.net',
      'simon@peopleforapause.net.example',
    ]) {
      expect(senderOf({ email }).from).toBe('People for a Pause <hello@peopleforapause.net>')
    }
  })
})

describe('its greeting', () => {
  it('names whom it is to by their first name, and nobody where that is no plain name', () => {
    expect(greetingOf('jordan miller')).toBe('Hi Jordan,')
    expect(greetingOf('www.spam.example Click')).toBe('Hi,')
    expect(greetingOf('')).toBe('Hi,')
  })
})

describe('what its field may hold', () => {
  it('is plain text with its paragraphs and line breaks', () => {
    const why: string[] = []
    expect(readEmailText(form('  Hi Jordan,\r\n\r\n\r\nWelcome!\r\nRenee  '), why)).toBe(
      'Hi Jordan,\n\nWelcome!\nRenee',
    )
    expect(why).toEqual([])
  })

  it('is never empty', () => {
    const why: string[] = []
    expect(readEmailText(form(' \n \n'), why, { slots: true })).toBeNull()
    expect(why).toEqual(['The text is empty.'])
  })

  it('has no slot left in square brackets where it goes to somebody, and says which', () => {
    const one: string[] = []
    expect(readEmailText(form('Hi,\n\nI’m Renee, [your role].'), one, { slots: true })).toBeNull()
    expect(one).toEqual(['A slot is left to fill in or delete: [your role].'])
    const many: string[] = []
    const slots = '[a] [b] [a] [c] [d] [e]'
    expect(readEmailText(form(slots), many, { slots: true })).toBeNull()
    expect(many).toEqual(['Slots are left to fill in or delete: [a], [b], [c] and 2 more.'])
    const long: string[] = []
    readEmailText(form(`[${'x'.repeat(100)}]`), long, { slots: true })
    expect(long).toEqual([`A slot is left to fill in or delete: [${'x'.repeat(57)}…].`])
  })

  it('keeps its slots where it is an admin’s own text, and what only looks like one anywhere', () => {
    const why: string[] = []
    expect(readEmailText(form('I’m Renee, [your role].'), why)).toBe('I’m Renee, [your role].')
    // A bracket that opens and none that closes on the same line is no slot.
    expect(
      readEmailText(form('Brackets [like\nthis] and ] and [.'), why, { slots: true }),
    ).not.toBeNull()
    expect(why).toEqual([])
  })

  it('is read once however long it is', () => {
    for (const run of ['[', '[a', '[\n', '[]', 'a]']) {
      const text = `${run.repeat(1_000_000 / run.length)}x`
      const start = performance.now()
      readEmailText(form(text), [], { slots: true })
      expect(performance.now() - start).toBeLessThan(2000)
    }
  })
})

describe('the welcome', () => {
  it('opens with the greeting, the text, and the admin’s first name, which the hub adds (Spec 11, 15)', () => {
    const text = 'On behalf of the team, welcome.\n\nSpeak soon,'
    // Its closing and the name are one sign-off (Spec 15): on the next line, without an empty one.
    expect(welcomeDraft('olivia hartman', text, 'Renee Calloway')).toBe(
      `Hi Olivia,\n\n${text}\nRenee`,
    )
    // Without a first name, neither's: no line for the admin's, and the greeting alone.
    expect(welcomeDraft('www.spam.example', text, 'https://odd.example')).toBe(`Hi,\n\n${text}`)
  })

  it('has its page’s texts, each with its slots, and none empty (Spec 9, 10)', () => {
    const page = (fields: Record<string, string>) => {
      const data = new FormData()
      for (const [name, value] of Object.entries(fields)) data.set(name, value)
      return data
    }
    const why: string[] = []
    expect(readWelcomeTexts(page({ shared: 'Welcome,\r\n\r\n\r\n[a line].' }), why)).toEqual({
      shared: 'Welcome,\n\n[a line].',
    })
    expect(readWelcomeTexts(page({ shared: 'All.', own: ' Mine, [role]. ' }), why)).toEqual({
      shared: 'All.',
      own: 'Mine, [role].',
    })
    expect(why).toEqual([])
    expect(readWelcomeTexts(page({ shared: ' ', own: '\n' }), why)).toBeNull()
    expect(why).toEqual(['The text for everyone is empty.', 'Your own version is empty.'])
    // Turned off, one's own version is not read: an empty one is no matter.
    expect(readWelcomeTexts(page({ shared: 'All.', own: '' }), [], false)).toEqual({
      shared: 'All.',
    })
  })
})

describe('the reply to a piece of feedback', () => {
  it('opens with the greeting, room to write, and the admin’s first name', () => {
    expect(replyDraft('laura whitfield', 'Renee Calloway')).toBe('Hi Laura,\n\n\n\nRenee')
    expect(replyDraft('www.spam.example', 'https://odd.example')).toBe('Hi,\n\n\n\n')
  })

  it('is not sent as its page opened it: what it put in alone says nothing', () => {
    const draft = replyDraft('laura whitfield', 'Renee Calloway')
    const why: string[] = []
    expect(readEmailText(form(draft.replaceAll('\n', '\r\n')), why, { draft })).toBeNull()
    expect(why).toEqual(['Nothing is written between the greeting and your name.'])
    // Square brackets are no slots here, which a reply has none of (Spec 2 there).
    const written = 'Hi Laura,\n\nThanks! [Fixed] on Monday.\n\nRenee'
    expect(readEmailText(form(written), [], { draft })).toBe(written)
  })

  it('goes from the admin, replies to them, with what was written below it, once per form', async () => {
    const admin = await createPerson({ name: 'Renee Calloway', email: 'renee@example.org' })
    const reply = {
      writer: { name: 'Laura Whitfield', email: 'laura@example.org' },
      text: 'Mark done did nothing\nthe first time.',
      createdAt: new Date('2026-11-28T15:00:00Z'),
    }
    const text = 'Hi Laura,\n\nFixed, see https://hub.example/projects.\n\nRenee'
    expect(await tellOfReply(reply, admin, text, 'a-key')).toBe('sent')
    expect(outbox).toHaveLength(1)
    const [email] = outbox
    expect(email).toMatchObject({
      to: 'laura@example.org',
      from: 'People for a Pause <hello@peopleforapause.net>',
      replyTo: 'renee@example.org',
      subject: 'Your feedback on the volunteer hub',
      idempotencyKey: 'feedback-reply/a-key',
    })
    expect(email.text).toBe(
      'People for a Pause\n\nHi Laura,\n\nFixed, see https://hub.example/projects.\n\nRenee\n\nOn Nov 28 you wrote:\n\nMark done did nothing\nthe first time.',
    )
    expect(email.html).toContain('href="https://hub.example/projects"')
  })
})
