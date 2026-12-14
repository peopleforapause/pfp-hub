import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { PrismaClient } from '@/generated/prisma/client'
import { lines } from '@/lib/text'
import { testDatabaseUrl } from '@/test/database'

// The switch (the project ",create hub v2", Spec 11, 13 and 23): a database of main, filled
// as main's code fills it (test/fixtures/main-database.sql), is brought to this schema by
// the migrations since, as `prisma migrate deploy` will bring production there. Every
// account, answer, membership, application and done mark has to be where Spec 11 and 13 put
// it. A migration that is added later runs here too: whatever it loses, or moves, fails below.

/** The last migration of `main`, the hub as it is live: the fixture's database stands there. */
const MAIN = '20261112191556_step_day'

const url = new URL(testDatabaseUrl())
url.pathname = '/pfp_hub_switch_test'
const SWITCH = url.href

const prismaCli = (args: string[], databaseUrl = SWITCH) =>
  execFileSync('npx', ['prisma', ...args], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: 'pipe',
    encoding: 'utf8',
  })

type Row = Record<string, unknown>
type Tables = Record<string, Map<string, Row>>

const db = new PrismaClient({ datasourceUrl: SWITCH })

/** Every row of every table, by its key: the whole database, to hold one moment against another. */
async function everything(): Promise<Tables> {
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
  const all: Tables = {}
  for (const { tablename } of tables) {
    const rows = await db.$queryRawUnsafe<{ row: Row }[]>(
      `SELECT to_jsonb(t) AS row FROM "${tablename}" t`,
    )
    // step_progress (task_progress since `tasks_for_everyone`) has no id of its own: a done
    // mark is a person's on a step.
    const key = (row: Row) =>
      String(row.id ?? `${String(row.user_id)}/${String(row.step_id ?? row.task_id)}`)
    all[tablename] = new Map(rows.map(({ row }) => [key(row), row]))
  }
  return all
}

let before: Tables
let after: Tables

beforeAll(async () => {
  // A database of its own, beside the one the other tests empty.
  const admin = new PrismaClient({ datasourceUrl: testDatabaseUrl() })
  try {
    await admin.$executeRawUnsafe('DROP DATABASE IF EXISTS pfp_hub_switch_test WITH (FORCE)')
    await admin.$executeRawUnsafe('CREATE DATABASE pfp_hub_switch_test')
  } finally {
    await admin.$disconnect()
  }
  // main's migrations, and no later one: `migrate deploy` takes all that lie beside its schema.
  const main = mkdtempSync(join(tmpdir(), 'pfp-hub-main-'))
  try {
    writeFileSync(
      join(main, 'schema.prisma'),
      'datasource db {\n  provider = "postgresql"\n  url = env("DATABASE_URL")\n}\n',
    )
    for (const name of readdirSync('prisma/migrations')) {
      if (name <= MAIN || name === 'migration_lock.toml') {
        cpSync(join('prisma/migrations', name), join(main, 'migrations', name), { recursive: true })
      }
    }
    prismaCli(['migrate', 'deploy', '--schema', join(main, 'schema.prisma')])
  } finally {
    rmSync(main, { recursive: true, force: true })
  }
  prismaCli(['db', 'execute', '--file', 'test/fixtures/main-database.sql', '--url', SWITCH])
  // The one thing the fixture's people lack: the first name by which the switch finds the
  // reviewer the team named (Spec 19), on its admin and on somebody who is none.
  await db.$executeRaw`UPDATE "users" SET "name" = 'Felix Morgan' WHERE "email" = 'admin@seed.example'`
  await db.$executeRaw`UPDATE "users" SET "name" = 'Felix Hale' WHERE "email" = 'robin.hale@fixture.example'`
  before = await everything()
  // The switch itself.
  prismaCli(['migrate', 'deploy'])
  after = await everything()
}, 120_000)

afterAll(() => db.$disconnect())

const person = (email: string) =>
  db.user.findUniqueOrThrow({ where: { email }, select: { standing: true, acceptedAt: true } })
const group = (slug: string) => db.group.findUniqueOrThrow({ where: { slug } })

describe('the switch to v2', () => {
  it('starts from a database of main that holds every kind of thing', () => {
    const count = (table: string) => before[table].size
    expect(count('users')).toBe(21)
    expect(count('groups')).toBe(14)
    expect(count('memberships')).toBe(30)
    expect(count('step_progress')).toBe(10)
    expect(count('sessions')).toBe(2)
    expect(count('sign_in_links')).toBe(2)
    expect(count('feedback')).toBe(1)
    expect(count('announcements')).toBe(1)
    const kinds = [...before.groups.values()].map((row) => row.kind)
    expect(new Set(kinds)).toEqual(
      new Set(['stream', 'open_stream', 'getting_started', 'local_group', 'vacancy']),
    )
  })

  it('reaches the schema, with nothing left over for a migration to do', () => {
    // 0: no difference; 2: one. Anything else throws too.
    expect(() =>
      prismaCli([
        'migrate',
        'diff',
        '--from-url',
        SWITCH,
        '--to-schema-datamodel',
        'prisma/schema.prisma',
        '--exit-code',
      ]),
    ).not.toThrow()
  })

  // Whoever answered the onboarding of before v2, of the fixture's people.
  const ONBOARDED = [
    'applicant@seed.example', // every answer of it; applications that wait, and one rejected
    'lee.park@fixture.example', // joined a stream without application; an application waits
    'far@seed.example', // answered while it asked two things; accepted for a vacancy, which makes nobody a member
    'kevin.doyle@seed.example', // rejected by a lead
    'maria.gonzalez@seed.example',
    'nadia.haddad@seed.example',
  ]

  // What the switch changes of a row that was there: everything else of it stays as it was,
  // to the letter. A later migration that changes more names it here, with its reason.
  const CHANGED: Record<string, string[]> = {
    // 13.1–13.4: the kinds (one kind of project since `tasks_for_everyone`, 2026-12-10);
    // Getting started's name; a local group's meeting line and Luma
    // link, which stand in its resources; the vacancies that are hidden. And a local circle's
    // name, "<town> circle" since `circle_names` (2026-12-01), of which the fixture has none.
    groups: ['kind', 'name', 'resources', 'hidden'],
    // 14.2: a step's link, which stands in its how-to; Get started's too since
    // `tasks_one_format` (round 2 of the vault's item named below, Spec 8).
    steps: ['body'],
    // An application to a local group that waits, which is a team member's since anyone joins
    // one with one click (`local_groups_joined_with_one_click`, 2026-11-28), and one to a
    // quest, a member's since quests are joined so too (`quests_joined_with_one_click`,
    // 2026-11-30).
    memberships: ['status'],
  }
  // The columns the switch takes away: a stream's days (13.2), and what moved (13.3). And the
  // announcement's, which is the first of the announcements since `announcement_history`
  // (2026-12-04): its text the title, its link the instructions, its last day the bar's.
  // And since `tasks_one_format` (round 2 of the vault's item named below, Spec 8 and 10) what a
  // step had that a task has not: its minutes, its button's link, and being an event, with its
  // day.
  const GONE: Record<string, string[]> = {
    groups: ['first_day', 'last_day', 'apply_by', 'meeting_line', 'luma_url'],
    announcements: ['text', 'url', 'last_day'],
    steps: ['minutes', 'action_url', 'is_event', 'day'],
  }
  // The tables whose rows moved to another, with the columns named anew there: since
  // `tasks_for_everyone` (2026-12-10; the vault's item "consider revamping projects so it's not
  // project level quest vs collab but task level") a step is a task for everyone of the same
  // id, and its done marks are the task's.
  const MOVED: Record<string, { to: string; columns: Record<string, string> }> = {
    steps: { to: 'tasks', columns: {} },
    step_progress: { to: 'task_progress', columns: { step_id: 'task_id' } },
  }
  const movedTo = (table: string) => MOVED[table]?.to ?? table
  // A step that was an event is its project's event since `tasks_one_format`, of the same id;
  // its done marks, that one had RSVPed, went with it (Spec 11 there).
  const events = () => [...before.steps.values()].filter((row) => row.is_event === true)
  const ofEvent = (table: string, key: string, row: Row) =>
    (table === 'steps' && row.is_event === true) ||
    (table === 'step_progress' && before.steps.get(String(row.step_id))?.is_event === true)

  it('keeps every row of every table, and of each row all it does not mean to change', () => {
    for (const [table, rows] of Object.entries(before)) {
      expect(after[movedTo(table)], table).toBeDefined()
      for (const [key, row] of rows) {
        if (ofEvent(table, key, row)) {
          expect(after[movedTo(table)].has(key), `${table} ${key}`).toBe(false)
          continue
        }
        const now = after[movedTo(table)].get(key)
        expect(now, `${table} ${key}`).toBeDefined()
        for (const [column, value] of Object.entries(row)) {
          if (GONE[table]?.includes(column)) {
            expect(now).not.toHaveProperty(column)
          } else if (!CHANGED[table]?.includes(column)) {
            const named = MOVED[table]?.columns[column] ?? column
            expect(now![named], `${table}.${column} of ${key}`).toEqual(value)
          }
        }
      }
    }
    // An event, as it was; a link of the web alone.
    expect(events()).toHaveLength(3)
    for (const row of events()) {
      const link = String(row.action_url).startsWith('https://') ? row.action_url : null
      expect(after.events.get(String(row.id))).toMatchObject({
        group_id: row.group_id,
        title: row.title,
        day: row.day,
        time: '',
        link,
      })
    }
    // Any other step is a task for everyone, which nobody has and nobody marked done for all.
    for (const [key, row] of before.steps) {
      if (row.is_event === true) continue
      expect(after.tasks.get(key), key).toMatchObject({
        everyone: true,
        several: false,
        done: false,
      })
    }
  })

  it('adds one thing to what was there: the project that came with a local community', () => {
    for (const table of Object.keys(before)) {
      const added = [...after[movedTo(table)].keys()].filter((key) => !before[table].has(key))
      expect(added, table).toHaveLength(table === 'groups' ? 1 : 0)
    }
    // Every task is a step that was there, and every event; nobody has one.
    expect(after.tasks.size + after.events.size).toBe(before.steps.size)
    const empty = [
      'task_people',
      'task_steps',
      'task_step_ticks',
      'requests',
      'direct_links',
      'resource_sections',
      'resources',
      'managers',
      'roles',
      'role_holders',
      'role_applications',
    ]
    for (const table of empty) {
      expect(after[table].size, table).toBe(0)
    }
  })

  it('makes admins members (Spec 11)', async () => {
    const admin = await person('admin@seed.example')
    expect(admin.standing).toBe('member')
    expect(admin.acceptedAt).not.toBeNull()
  })

  it('counts whoever a lead accepted into a stream or a local group, or leads one, as invited', async () => {
    const invited = [
      'member@seed.example', // in a stream, in one that has ended, and in a local group
      'chris.patel@seed.example', // accepted on answers to a stream's questions
      'lead@seed.example', // leads a stream without being a member of it
      'sam.okafor@seed.example', // leads streams, one of them hidden
      'maya.johnson@seed.example', // leads a local group
      'ruth.coleman@seed.example', // led one until an admin named another lead
      'greg.wilson@seed.example', // that lead, named in Manage
      'priya.raman@seed.example',
      'dave.kowalski@seed.example',
      'elena.novak@seed.example',
      'daniel.salazar@seed.example',
    ]
    for (const email of invited) {
      expect(await person(email), email).toEqual({ standing: 'invited', acceptedAt: null })
    }
  })

  // The switch made them `onboarded`, to complete their profile and be in without approval;
  // since `nobody_onboarded` (2026-11-29, Simon) they are in at once, and the standing is gone.
  it('lets in whoever answered the onboarding, without approval: a trial member', async () => {
    for (const email of ONBOARDED) {
      expect(await person(email), email).toEqual({
        standing: 'trial',
        acceptedAt: expect.any(Date),
      })
    }
  })

  it('leaves everyone else signed up, to apply', async () => {
    const signedUp = [
      'new@seed.example', // never answered the onboarding
      'robin.hale@fixture.example', // signed up on the website and never came
      'toni.marsh@fixture.example', // signed in, and stopped at the onboarding
    ]
    for (const email of signedUp) {
      expect(await person(email), email).toEqual({ standing: 'signed_up', acceptedAt: null })
    }
    const standings = await db.user.groupBy({ by: ['standing'], _count: true })
    expect(Object.fromEntries(standings.map((one) => [one.standing, one._count]))).toEqual({
      member: 1,
      invited: 11,
      trial: 6,
      signed_up: 3,
    })
  })

  it('marks the admin the team named as the one who is emailed about what waits (Spec 19)', async () => {
    const marked = await db.user.findMany({ where: { reviewer: true }, select: { email: true } })
    // By first name, among the admins: not whoever else has it.
    expect(marked).toEqual([{ email: 'admin@seed.example' }])
  })

  it('keeps the onboarding’s answers as the profile, the wanted work as "Something else"', async () => {
    const answered = await db.user.findUniqueOrThrow({ where: { email: 'applicant@seed.example' } })
    expect(answered.about).toContain('Pharmacist')
    expect(answered.whyAiRisk).toContain('My daughter is twelve')
    expect(answered.wantedWork).toContain('Talking to my representatives')
    expect(answered.hours).toBe('from_2_to_5')
    expect(answered.interests).toEqual([])
    // Under 1 hour is no longer offered, and whoever chose it keeps it.
    const little = await db.user.findUniqueOrThrow({ where: { email: 'far@seed.example' } })
    expect(little.hours).toBe('under_1')
  })

  it('makes Getting started the project everyone is in, with its tasks for everyone and done marks (13.1)', async () => {
    const start = await db.group.findUniqueOrThrow({
      where: { slug: 'getting-started' },
      include: { tasks: { include: { progress: true } }, memberships: true },
    })
    expect(start).toMatchObject({
      kind: 'project',
      name: 'Get started',
      enrolls: 'everyone',
      byApplication: false,
      listed: true,
      ended: null,
    })
    // Its first step was an event, which is Get started's event since `tasks_one_format`, and
    // its 2 done marks went with it.
    expect(start.tasks).toHaveLength(3)
    expect(start.tasks.every((task) => task.everyone)).toBe(true)
    expect(start.tasks.flatMap((task) => task.progress)).toHaveLength(4)
    expect(start.memberships).toHaveLength(0)
    expect(await db.event.findMany({ where: { groupId: start.id } })).toMatchObject([
      {
        title: 'RSVP for the next onboarding call (8 pm ET)',
        day: new Date('2026-11-22'),
        link: 'https://luma.com/pfp',
      },
    ])
  })

  it('makes a stream a project, listed, with its lead, joined with one click since 2026-11-30 (13.2)', async () => {
    // One that was joined by application was joined so until every quest came to be joined
    // with one click (`quests_joined_with_one_click`, 2026-11-30: below).
    const applied = await db.group.findUniqueOrThrow({
      where: { slug: 'op-eds' },
      include: { lead: true, tasks: true, memberships: true },
    })
    expect(applied).toMatchObject({
      kind: 'project',
      byApplication: false,
      listed: true,
      enrolls: null,
      ended: null,
      teamId: null,
      creatorId: null,
    })
    expect(applied.lead?.email).toBe('sam.okafor@seed.example')
    // Its first step, the writing workshop, is its event since `tasks_one_format`.
    expect(applied.tasks).toHaveLength(2)
    expect(applied.memberships.map((one) => one.status).sort()).toEqual(['member', 'rejected'])

    const open = await group('social-media')
    expect(open).toMatchObject({
      kind: 'project',
      byApplication: false,
      listed: true,
      leadId: null,
    })
  })

  it('makes a stream that has ended a past project, and lets every other one take people again', async () => {
    // Its last day was 2026-09-30.
    expect((await group('summer-town-halls')).ended).toBe('done')
    // Closed: begun on 2026-11-01, running until 2099. Open, with days far ahead. Without days.
    expect((await group('calls-to-congress')).ended).toBeNull()
    expect((await group('town-halls')).ended).toBeNull()
    expect((await group('op-eds')).ended).toBeNull()
  })

  it('keeps what is hidden hidden', async () => {
    expect(await group('campus-groups')).toMatchObject({ kind: 'project', hidden: true })
    // And the project that came with a local community, which `circle_templates` hid.
    const shown = await db.group.count({ where: { hidden: false, kind: { not: 'vacancy' } } })
    expect(shown).toBe(11)
  })

  it('keeps what a step linked to on its page: in its how-to, worded as its button was, but an event’s link, which is the event’s (14.2)', async () => {
    const tasks = new Map((await db.task.findMany()).map((task) => [task.id, task]))
    const linked = [...before.steps.values()].filter((row) => !row.is_event && row.action_url)
    // The town halls' first step to house.gov, at the switch; Get started's to ControlAI's tool,
    // which kept its button until `tasks_one_format`.
    expect(linked.map(({ title }) => title)).toEqual([
      'Message your representatives',
      'Find a town hall near you',
    ])
    const link = {
      'Message your representatives': '[Open act.controlai.org](https://act.controlai.org/)',
      'Find a town hall near you':
        '[Open house.gov](https://www.house.gov/representatives/find-your-representative)',
    }
    for (const row of linked) {
      expect(tasks.get(String(row.id))?.body).toBe(
        `${String(row.body).trimEnd()}\n\n${link[row.title as keyof typeof link]}`,
      )
    }
    // Every other step's how-to is as it was.
    for (const row of before.steps.values()) {
      if (!row.is_event && !row.action_url) expect(tasks.get(String(row.id))?.body).toBe(row.body)
    }
  })

  it('keeps a local group, its meeting line and Luma link in what its members read (13.3)', async () => {
    const detroit = await group('detroit-area')
    expect(detroit).toMatchObject({
      kind: 'local_group',
      // By application at the switch; with one click since 2026-11-28 (below).
      byApplication: false,
      listed: false,
      zip: '48067',
      place: 'Royal Oak, MI',
    })
    const was = before.groups.get(detroit.id)!
    expect(detroit.resources).toBe(
      `Next meeting: Thu Nov 12, 7 pm · Royal Oak Public Library\n\nhttps://lu.ma/pfp-detroit-area\n\n${String(was.resources)}`,
    )
    // What everyone reads is as it was.
    expect(detroit.description).toBe(was.description)
    // And what had neither is untouched.
    for (const [id, row] of before.groups) {
      if (row.meeting_line === '' && row.luma_url === null) {
        expect(after.groups.get(id)!.resources).toBe(row.resources)
      }
    }
  })

  it('keeps "Start a local group" as the application to lead one, and hides the other vacancies (13.4)', async () => {
    const start = await db.group.findUniqueOrThrow({
      where: { slug: 'start-a-local-group' },
      include: { memberships: true },
    })
    expect(start).toMatchObject({ kind: 'vacancy', hidden: false, byApplication: true })
    expect(start.questions.split('\n')).toHaveLength(6)
    expect(start.memberships).toMatchObject([{ status: 'member' }])
    const other = await db.group.findUniqueOrThrow({
      where: { slug: 'media-outreach' },
      include: { memberships: true },
    })
    expect(other).toMatchObject({ kind: 'vacancy', hidden: true })
    expect(other.memberships).toMatchObject([{ status: 'pending' }])
  })

  it('creates the project that came with a local community, without tasks, at a free address (13.5), a hidden template since 2026-12-04', async () => {
    // `circle_templates` (2026-12-04, rule 67) made it a hidden template, for admins to write
    // and to pick for new local circles, its texts a note to them, and it enrolls nobody.
    // The fixture has no template: hub v2 brought them.
    const quests = await db.group.findMany({
      where: { template: true },
      include: { tasks: true, memberships: true },
    })
    expect(quests).toHaveLength(1)
    expect(quests[0]).toMatchObject({
      kind: 'project',
      name: 'Getting started with local organizing',
      // An admin had given a stream the address local-organizing.
      slug: 'local-organizing-2',
      enrolls: null,
      template: true,
      hidden: true,
      forNewCircles: false,
      byApplication: false,
      listed: false,
      tasks: [],
      memberships: [],
    })
    expect(quests[0].description).toMatch(/^TODO: write this quest, the starter project/)
    expect(quests[0].templateLine).toBe('TODO: the starter project of every new local circle.')
    expect(await group('local-organizing')).toMatchObject({
      kind: 'project',
      enrolls: null,
      template: false,
      hidden: false,
    })
  })

  it('keeps every application with what was written, and makes nobody a trial team member', async () => {
    const memberships = await db.membership.findMany({ include: { user: true, group: true } })
    // Nine waited, of which the three to a local group are team members' since 2026-11-28 and
    // the five to a quest members' since 2026-11-30 (below): the vacancy's waits.
    const waiting = memberships.filter((one) => one.status === 'pending')
    expect(waiting.map((one) => one.group.kind)).toEqual(['vacancy'])
    const answered = memberships.find(
      (one) =>
        one.user.email === 'lee.park@fixture.example' && one.group.slug === 'local-organizing',
    )
    expect(answered?.applicationAnswers).toEqual([
      { question: 'Where do you live?', answer: 'Portland' },
      { question: 'A link to a public profile of yours (optional)', answer: '' },
    ])
    const written = memberships.find(
      (one) => one.user.email === 'applicant@seed.example' && one.group.slug === 'town-halls',
    )
    expect(written?.applicationText).toBe('I’m signed up for the workshop on Nov 10.')
    expect(await db.membership.count({ where: { trial: true } })).toBe(0)
  })

  it('makes a local group one that is joined with one click, whoever waited on it a team member (2026-11-28)', async () => {
    // The vault's project ",get protest project template live on the hub", Spec 13.
    const local = await db.group.findMany({
      where: { kind: 'local_group' },
      include: { memberships: { include: { user: true } } },
    })
    expect(local).toHaveLength(4)
    for (const one of local) expect(one.byApplication, one.slug).toBe(false)
    const detroit = local.find((one) => one.slug === 'detroit-area')!
    const waited = detroit.memberships.filter(
      ({ id }) => before.memberships.get(id)!.status === 'pending',
    )
    expect(waited).toHaveLength(3)
    for (const one of waited) {
      // A team member, as whoever joins now; nobody decided it, and what they wrote stays.
      expect(one).toMatchObject({ status: 'member', trial: false, decidedAt: null })
      expect(one.applicationText).toBe(before.memberships.get(one.id)!.application_text)
      // Being in a group lets nobody into the hub: each stands where the switch put them, but
      // whoever answered the onboarding, whom `nobody_onboarded` let in (2026-11-29).
      if (ONBOARDED.includes(one.user.email)) {
        expect(one.user.standing, one.user.email).toBe('trial')
      } else {
        expect(['trial', 'member'], one.user.email).not.toContain(one.user.standing)
      }
    }
    const pending = { status: 'pending', group: { kind: 'local_group' } } as const
    expect(await db.membership.count({ where: pending })).toBe(0)
  })

  it('makes every quest one that is joined with one click, whoever waited on one a member (2026-11-30)', async () => {
    // The vault's item "let people join quest projects with one click instead of applying".
    const quests = await db.group.findMany({
      where: { kind: 'project' },
      include: { lead: true, memberships: { include: { user: true } } },
    })
    for (const one of quests) expect(one.byApplication, one.slug).toBe(false)
    // A quest keeps its lead.
    expect(quests.find((one) => one.slug === 'op-eds')?.lead?.email).toBe('sam.okafor@seed.example')
    const waited = quests
      .flatMap(({ memberships }) => memberships)
      .filter(({ id }) => before.memberships.get(id)?.status === 'pending')
    // Three on Town halls, one on Calls to Congress, one on Local organizing.
    expect(waited).toHaveLength(5)
    for (const one of waited) {
      // A member, as whoever joins now; nobody decided it, and what they wrote stays, for
      // Manage to show.
      expect(one).toMatchObject({ status: 'member', trial: false, decidedAt: null })
      const was = before.memberships.get(one.id)!
      expect(one.applicationText).toBe(was.application_text)
      expect(one.applicationAnswers).toEqual(was.application_answers)
      // Being in a quest lets nobody into the hub: each stands where the switch put them, but
      // whoever answered the onboarding, whom `nobody_onboarded` let in (2026-11-29).
      if (ONBOARDED.includes(one.user.email)) {
        expect(one.user.standing, one.user.email).toBe('trial')
      } else {
        expect(['trial', 'member'], one.user.email).not.toContain(one.user.standing)
      }
    }
    // Nothing else changed status but the applications that waited on a local group
    // (2026-11-28, above): the vacancy's waits, and every rejection stands.
    const local = await db.membership.findMany({
      where: { group: { kind: 'local_group' } },
      select: { id: true },
    })
    const localWaited = local
      .map(({ id }) => id)
      .filter((id) => before.memberships.get(id)?.status === 'pending')
    const moved = [...after.memberships]
      .filter(([id, row]) => row.status !== before.memberships.get(id)?.status)
      .map(([id]) => id)
    expect(moved.sort()).toEqual([...localWaited, ...waited.map(({ id }) => id)].sort())
  })

  it('emails no team of a project that was its before 2026-12-01, and every team of the next ones', async () => {
    // The vault's item "email members about new projects in the teams and groups they are part
    // of" (`team_project_emails`).
    const groups = await db.group.findMany({ select: { teamId: true, teamEmailed: true } })
    for (const { teamId, teamEmailed } of groups) expect(teamEmailed).toBe(teamId !== null)
    expect(await db.user.count({ where: { projectEmails: false } })).toBe(0)
  })

  it('emails everyone of a new event of their teams and projects, until they turn it off (2026-12-11)', async () => {
    // Rule 72 (`event_emails`).
    expect(await db.user.count({ where: { eventEmails: false } })).toBe(0)
  })

  it('writes the welcome’s text for everyone: Matilda’s, which names no admin (2026-12-01)', () => {
    // The vault's item `make the hub's acceptance email a personal welcome from the admin who
    // accepted` (`shared_welcome`): Spec 12's text, word for word, her straight and curly quotes
    // as they stand, without what only she can say; the hub adds the admin's first name on the
    // line below it (Spec 11, 15). The code has no copy of it: this is the one place it is held
    // against the Spec.
    const spec12 = [
      'On behalf of the People for a Pause team, welcome. We’re glad to have you onboard. [A sentence about something they wrote in their application.]',
      "I'm here to help you and our other volunteers to play to their strengths and build a movement unlike anything the world has seen before, because we both know the occasion calls for it.",
      "So what now? Please explore our Volunteer Hub. You'll find resources, and projects and teams you can apply to join. Start with “Get started” on the Projects page for the first steps.",
      "We're committed to building this movement as fast as possible, so we're relying on the Hub to give you the interface you need with the community and the projects we're all working on together, but you can reach out to our team if you need anything; you can reply to this email or find me in the Hub. Our events are on our calendar: https://www.luma.com/pfp",
      "Some of us use AI tools; of course, you don't have to, and plenty of what needs doing can be done as well or better without them.",
      'I look forward to us playing our parts together to ensure humanity stays in control of AI.',
      'Speak soon,',
    ].join('\n\n')
    expect([...after.shared_welcome.values()]).toEqual([{ id: 1, text: spec12 }])
    // As an admin's field sends it, so that its page, opened and saved, changes nothing.
    expect(lines(spec12)).toBe(spec12)
  })

  it('keeps the announcement as the first of the announcements, taken down after its last day (2026-12-04)', () => {
    // `announcement_history`: its text, link and last day where an announcement has them, posted
    // when it was last saved; its last day had passed, which ended its bar, and it is taken
    // down as that day ended by the hub's day (Pacific time), so that no page brings it back.
    // `announcement_drafts_and_ends` (2026-12-07): posted as it was written, and, its bar ended,
    // no bar and no last day, as each announcement whose bar had ended by then.
    expect([...after.announcements.values()]).toEqual([
      {
        id: 1,
        title: 'March for an AI Treaty, Saturday: DC, New York, San Francisco. Sign up on Luma',
        body: 'https://luma.com/pfp',
        is_task: false,
        bar: false,
        show_until: null,
        taken_down_at: '2026-11-26T08:00:00+00:00',
        posted_at: '2026-11-18T23:17:52.452+00:00',
        created_at: '2026-11-18T23:17:52.452+00:00',
        updated_at: '2026-11-18T23:17:52.452+00:00',
      },
    ])
    expect(after.announcement_done.size).toBe(0)
  })
})
