import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { deletePersonRow } from '@/data/deletion'
import { linkDiscord } from '@/data/discord'
import { applyTo, decide, leave } from '@/data/memberships'
import { markActive } from '@/data/people'
import { prisma } from '@/data/prisma'
import { createGroup, createMembership, createPerson } from '@/test/factories'
import { historyNaming } from '@/test/history'

// History (the migration `history`; the vault's item "setup timestamps for everything"): the
// database writes what changed, and when, into `history`, by the trigger `history` of each
// table, whole rows but for a secret. No code writes it: what a new table or column owes it is
// what the first two tests below ask for, and nothing else.

/** The tables that have no trigger `history`, each with why not. */
const UNRECORDED: Record<string, string> = {
  history: 'itself',
  sessions: 'a signed-in browser: its token, and a write with every request',
  accounts: 'Better Auth’s tokens of a linked account',
  verifications: 'Better Auth’s short-lived values',
  sign_in_links: 'the emailed links that sign somebody in',
  page_views: 'a log itself: the pages somebody opened, a row with every page that is read',
  read_marks: 'how far somebody has read a conversation, written with every message they read',
  thread_reads: 'how far somebody has read a thread, written with every reply they read',
  message_emails: 'the emails of messaging that the loop claims and sends, a row with every email',
  emailed: 'which messages each email of messaging held, a row for each message of each email',
  email_states: 'the loop’s mark of each person, written with every email and every morning',
  email_link_key: 'the key that signs the links of messaging’s emails: a secret',
  message_acts:
    'what one person did in messaging in the last day, for its limits, which bound how fast history grows',
  pictures:
    'a picture’s bytes, which history would hold a second time; it never changes, and the text that shows it is recorded',
  page_photos:
    'a page’s photo, whose bytes history would hold a second time; it is never changed but replaced, and goes for good when it is (rule 74)',
  message_files:
    'the files sent in messages, which go for good with their message: history keeps no file (rule 70)',
  file_deletions: 'the files whose bytes the store still has to delete, each for an hour at most',
}

/**
 * A column that holds a secret is no history: its table's trigger names it as left out
 * (`history_record('token')`). What a name can say of that, the second test below asks.
 */
const SECRET = '(token|secret|password|hash|key)'

type Row = Record<string, unknown>
type Change = { op: string; txid: bigint; at: Date; before: Row | null; after: Row | null }

/** What history has of a table, oldest first. */
async function historyOf(table: string): Promise<Change[]> {
  const rows = await prisma.history.findMany({ where: { table }, orderBy: { id: 'asc' } })
  return rows as unknown as Change[]
}

/** A change as [what happened, the column before, the column after]. */
const of = (column: string) => (change: Change) => [
  change.op,
  change.before?.[column] ?? null,
  change.after?.[column] ?? null,
]

describe('history', () => {
  it('has every table, but those that are named as left out', async () => {
    const tables = await prisma.$queryRaw<{ name: string; recorded: boolean }[]>`
      SELECT c.relname AS name, EXISTS (
        SELECT FROM pg_trigger t
        WHERE t.tgrelid = c.oid AND t.tgname = 'history' AND t.tgenabled = 'O'
          AND t.tgfoid = 'history_record'::regproc
          -- After, for each row, on INSERT, DELETE and UPDATE.
          AND t.tgtype = 1 + 4 + 8 + 16
      ) AS recorded
      FROM pg_class c
      WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
        AND c.relname <> '_prisma_migrations'`
    expect(tables.length).toBeGreaterThan(Object.keys(UNRECORDED).length)
    for (const { name, recorded } of tables) {
      expect(
        recorded,
        name in UNRECORDED
          ? `"${name}" has the trigger history and stands in UNRECORDED of prisma/history.test.ts: one of the two goes.`
          : `"${name}" has no history. Its migration gets the line\n` +
              `  CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "${name}" FOR EACH ROW EXECUTE FUNCTION history_record();\n` +
              `with any column that holds a secret as an argument (history_record('token')); or, ` +
              `if nothing of it is history (what signs somebody in), "${name}" gets a line in ` +
              `UNRECORDED of prisma/history.test.ts.`,
      ).toBe(!(name in UNRECORDED))
    }
  })

  it('leaves out every column whose name says it holds a secret', async () => {
    const secrets = await prisma.$queryRaw<{ table: string; column: string; out: boolean }[]>`
      SELECT c.relname AS "table", a.attname AS "column",
        position(quote_literal(a.attname) in pg_get_triggerdef(t.oid)) > 0 AS out
      FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
      WHERE t.tgname = 'history' AND a.attname ~ ${SECRET}
      ORDER BY 1, 2`
    expect(secrets).toContainEqual({ table: 'direct_links', column: 'token', out: true })
    for (const { table, column, out } of secrets) {
      expect(
        out,
        `History would keep "${table}"."${column}", whose name says it holds a secret. Its ` +
          `migration makes the table's trigger again with the column as an argument:\n` +
          `  DROP TRIGGER history ON "${table}";\n` +
          `  CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "${table}" FOR EACH ROW EXECUTE FUNCTION history_record('${column}');`,
      ).toBe(true)
    }
  })

  it('keeps a row whole, with what somebody wrote in it, but no secret', async () => {
    const WORDS = 'What somebody wrote.'
    const TOKEN = 'the-secret-of-a-direct-link'
    const person = await createPerson({
      name: WORDS,
      zip: '52240',
      state: 'IA',
      about: WORDS,
      whyAiRisk: WORDS,
      interests: [WORDS],
      discordName: WORDS,
    })
    const group = await createGroup()
    const forEveryone = await prisma.task.create({
      data: { groupId: group.id, position: 1, title: 'S', everyone: true },
    })
    const answers = [{ question: 'Why?', answer: WORDS }]
    await prisma.membership.create({
      data: {
        userId: person.id,
        groupId: group.id,
        applicationText: WORDS,
        applicationAnswers: answers,
      },
    })
    await prisma.taskProgress.create({ data: { userId: person.id, taskId: forEveryone.id } })
    await prisma.event.create({ data: { groupId: group.id, title: WORDS, time: WORDS } })
    await prisma.request.create({ data: { kind: 'local_group', groupId: group.id, text: WORDS } })
    await prisma.feedback.create({ data: { userId: person.id, text: WORDS, page: '/projects' } })
    await prisma.directLink.create({
      data: { token: TOKEN, label: 'A fair', lastDay: new Date('2026-12-31') },
    })
    // Changing what they wrote is a change, and what stood there before stays.
    await prisma.user.update({ where: { id: person.id }, data: { about: `${WORDS} Twice.` } })

    const users = await historyOf('users')
    expect(users.map(of('about'))).toEqual([
      ['INSERT', null, WORDS],
      ['UPDATE', WORDS, `${WORDS} Twice.`],
    ])
    expect(users[0].after).toMatchObject({
      id: person.id,
      email: person.email,
      name: WORDS,
      zip: '52240',
      state: 'IA',
      why_ai_risk: WORDS,
      interests: [WORDS],
      discord_name: WORDS,
    })
    expect((await historyOf('memberships'))[0].after).toMatchObject({
      application_text: WORDS,
      application_answers: answers,
    })
    expect((await historyOf('task_progress'))[0].after).toMatchObject({ user_id: person.id })
    expect((await historyOf('events'))[0].after).toMatchObject({ title: WORDS, time: WORDS })
    expect((await historyOf('requests'))[0].after).toMatchObject({ text: WORDS })
    expect((await historyOf('feedback'))[0].after).toMatchObject({ text: WORDS })
    const [link] = await historyOf('direct_links')
    expect(link.after).toMatchObject({ label: 'A fair' })
    expect(link.after).not.toHaveProperty('token')
    const everything = await prisma.history.findMany({ select: { before: true, after: true } })
    expect(JSON.stringify(everything)).not.toContain(TOKEN)
  })

  it('records a row that is added, changed and removed, as it stood before and after', async () => {
    const started = Date.now()
    const group = await createGroup({ name: 'Town halls' })
    await prisma.group.update({ where: { id: group.id }, data: { name: 'Town halls of Iowa' } })
    // A write that changes nothing but `updated_at` is no change.
    await prisma.group.update({ where: { id: group.id }, data: { name: 'Town halls of Iowa' } })
    await prisma.group.delete({ where: { id: group.id } })
    const changes = await historyOf('groups')
    expect(changes.map(of('name'))).toEqual([
      ['INSERT', null, 'Town halls'],
      ['UPDATE', 'Town halls', 'Town halls of Iowa'],
      ['DELETE', 'Town halls of Iowa', null],
    ])
    for (const { at, before, after } of changes) {
      expect(at.getTime()).toBeGreaterThanOrEqual(started - 1000)
      expect((before ?? after)!.id).toBe(group.id)
    }
  })

  it('tells a change of a long text without letters at once, byte for byte (the item of a limit by the day)', async () => {
    // Compared as jsonb, by the database's collation, two texts of 40,000 emoji took 169 s.
    const person = await createPerson({ about: '🎈'.repeat(40_000) })
    const started = Date.now()
    await prisma.user.update({ where: { id: person.id }, data: { about: '🎉'.repeat(40_000) } })
    await prisma.user.update({ where: { id: person.id }, data: { about: '🎉'.repeat(40_000) } })
    expect(Date.now() - started).toBeLessThan(2000)
    expect((await historyOf('users')).map(({ op }) => op)).toEqual(['INSERT', 'UPDATE'])
  })

  it('records what a removal takes with it, as one act', async () => {
    const group = await createGroup()
    const person = await createPerson()
    await prisma.task.create({ data: { groupId: group.id, position: 1, title: 'S' } })
    await createMembership(person.id, group.id, 'member')
    await prisma.group.delete({ where: { id: group.id } })
    const removed = (await prisma.history.findMany({
      where: { op: 'DELETE' },
    })) as unknown as (Change & {
      table: string
    })[]
    expect(removed.map(({ table }) => table).sort()).toEqual(['groups', 'memberships', 'tasks'])
    expect(new Set(removed.map(({ txid }) => txid)).size).toBe(1)
    expect(removed.find(({ table }) => table === 'memberships')!.before).toMatchObject({
      user_id: person.id,
      group_id: group.id,
      status: 'member',
    })
  })

  it('keeps what an application came to when its row is used again, and that somebody left', async () => {
    const lead = await createPerson()
    const applicant = await createPerson()
    const group = await createGroup({ leadId: lead.id })
    await applyTo(applicant, group.id, 'Please.')
    const { id } = await prisma.membership.findFirstOrThrow({ where: { userId: applicant.id } })
    await decide(lead, id, 'rejected')
    // Applying again writes over the rejection, in the same row (data/memberships.ts).
    await applyTo(applicant, group.id, 'Once more.')
    await decide(lead, id, 'member')
    await leave(applicant, group.slug, 'member')
    const changes = await historyOf('memberships')
    expect(changes.map(of('status'))).toEqual([
      ['INSERT', null, 'pending'],
      ['UPDATE', 'pending', 'rejected'],
      ['UPDATE', 'rejected', 'pending'],
      ['UPDATE', 'pending', 'member'],
      ['DELETE', 'member', null],
    ])
    expect(changes[2].before).toMatchObject({ user_id: applicant.id, decided_by_id: lead.id })
    expect(changes[2].after).toMatchObject({ decided_by_id: null, decided_at: null })
    expect(await prisma.membership.count()).toBe(0)
  })

  it('keeps each day somebody visited and when they connected Discord, which the table has no time for', async () => {
    const person = await createPerson()
    await markActive(person, '2026-11-28')
    await markActive(person, '2026-11-29')
    await linkDiscord(person, '444444444444444444', 'someone')
    const changes = await historyOf('users')
    expect(changes.map(of('last_active_on'))).toEqual([
      ['INSERT', null, null],
      ['UPDATE', null, '2026-11-28'],
      ['UPDATE', '2026-11-28', '2026-11-29'],
      ['UPDATE', '2026-11-29', '2026-11-29'],
    ])
    expect(of('discord_user_id')(changes[3])).toEqual(['UPDATE', null, '444444444444444444'])
  })

  it('never costs a change: what it cannot record goes through all the same', async () => {
    await prisma.$executeRawUnsafe('ALTER TABLE history RENAME TO history_away')
    try {
      const group = await createGroup({ name: 'Unrecorded' })
      await prisma.group.update({ where: { id: group.id }, data: { name: 'Still unrecorded' } })
      expect((await prisma.group.findUniqueOrThrow({ where: { id: group.id } })).name).toBe(
        'Still unrecorded',
      )
    } finally {
      await prisma.$executeRawUnsafe('ALTER TABLE history_away RENAME TO history')
    }
    expect(await historyOf('groups')).toEqual([])
  })

  it('forgets a person who is deleted, with all that the deletion took along and all that named them', async () => {
    const person = await createPerson()
    const other = await createPerson()
    const group = await createGroup({ creatorId: person.id, leadId: person.id })
    const theirs = await createGroup({ leadId: other.id })
    const forEveryone = await prisma.task.create({
      data: { groupId: theirs.id, position: 1, title: 'S', everyone: true },
    })
    await createMembership(person.id, theirs.id, 'member')
    await prisma.manager.create({ data: { userId: person.id, groupId: theirs.id } })
    await prisma.taskProgress.create({ data: { userId: person.id, taskId: forEveryone.id } })
    await prisma.feedback.create({ data: { userId: person.id, text: 'Hi', page: '/' } })
    await prisma.request.create({ data: { kind: 'member', userId: person.id } })
    await prisma.task.create({
      data: {
        groupId: group.id,
        position: 1,
        title: 'T',
        people: { create: { userId: person.id } },
      },
    })
    // A decision of theirs on somebody else's application names them too.
    const decided = await createMembership(other.id, group.id, 'pending')
    await prisma.membership.update({
      where: { id: decided.id },
      data: { status: 'member', decidedById: person.id },
    })
    await markActive(person, '2026-11-29')
    // Their own row and its visit, and eight rows of what they are in, did, lead or decided.
    expect(await historyNaming(person.id)).toBe(10)

    expect(await deletePersonRow(person.id)).toBe(true)
    // The cascades wrote into history as they went: none of it stays.
    expect(await historyNaming(person.id)).toBe(0)
    // What names nobody who is gone stays: the other's own row, their group, the tasks.
    expect((await historyOf('users')).map(({ after }) => after?.id)).toEqual([other.id])
    expect((await historyOf('tasks')).length).toBe(2)
    expect(await historyNaming(other.id)).toBeGreaterThan(0)
    // And what is left of them in the tables, without their name, is history again from here.
    await prisma.group.update({ where: { id: group.id }, data: { name: 'After them' } })
    expect((await historyOf('groups')).filter(({ after }) => after?.id === group.id)).toHaveLength(
      1,
    )
  })

  // The migration `feedback_replies_kept` (the vault's item "let admins reply to feedback by
  // email from the hub", Spec 7): a reply names its feedback and the admin, not whom it was to.
  it('forgets what an admin replied by email to the feedback of a person who is deleted', async () => {
    const writer = await createPerson()
    const other = await createPerson()
    const admin = await createPerson({ isAdmin: true })
    const feedbackOf = (person: { id: string }) =>
      prisma.feedback.create({ data: { userId: person.id, text: 'Hi', page: '/' } })
    const [theirs, anothers] = [await feedbackOf(writer), await feedbackOf(other)]
    await prisma.feedbackReply.createMany({
      data: [
        { id: randomUUID(), feedbackId: theirs.id, authorId: admin.id, text: 'To who goes.' },
        { id: randomUUID(), feedbackId: anothers.id, authorId: admin.id, text: 'To who stays.' },
      ],
    })
    const texts = async () =>
      (await historyOf('feedback_replies')).map(({ op, before, after }) => [
        op,
        (after ?? before)!.text,
      ])
    expect(await texts()).toEqual([
      ['INSERT', 'To who goes.'],
      ['INSERT', 'To who stays.'],
    ])

    expect(await deletePersonRow(writer.id)).toBe(true)
    // The reply went with their feedback, and history has neither that it was sent nor that it
    // went: nothing of what was written to them, and nothing that names their feedback.
    expect(await prisma.feedbackReply.count()).toBe(1)
    expect(await texts()).toEqual([['INSERT', 'To who stays.']])
    const everything = await prisma.history.findMany({ select: { before: true, after: true } })
    expect(JSON.stringify(everything)).not.toContain('To who goes.')
    expect(JSON.stringify(everything)).not.toContain(theirs.id)
    // The admin's name on a reply to somebody else goes with the admin, as every row that names
    // them does: the reply stays, by nobody.
    expect(await deletePersonRow(admin.id)).toBe(true)
    expect(await historyNaming(admin.id)).toBe(0)
    expect(await prisma.feedbackReply.findMany({ select: { text: true, authorId: true } })).toEqual(
      [{ text: 'To who stays.', authorId: null }],
    )
  })
})
