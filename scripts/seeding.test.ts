import { describe, expect, it } from 'vitest'
import { getChannel, getDm, getThread, listConversations, listEmailSettings } from '@/data/messages'
import { prisma } from '@/data/prisma'
import { IN_HUB } from '@/data/rules'
import { hubToday } from '@/lib/days'
import { setFileStore } from '@/lib/file-store'
import { memoryStore } from '@/test/file-store'
import { CAST, emailOf, roleId, seed } from './seeding'
import {
  DELETED,
  DIRECT_MESSAGES,
  EMAIL_CHOICES,
  LINES,
  MESSAGES,
  PEOPLE,
  WELCOME_FOR_EVERYONE,
  type PersonKey,
} from './world'

// The seed (the project ",create hub v2", Spec 22) has someone to sign in as for every state:
// held here, so that an item that changes the schema or the world keeps each of them in theirs.

const DAY = 86_400_000

const person = (key: PersonKey) =>
  prisma.user.findUniqueOrThrow({
    where: { email: emailOf(key) },
    include: {
      requests: true,
      directLink: true,
      memberships: { include: { group: true } },
      ledGroups: { include: { memberships: { where: { status: 'pending' } } } },
      createdGroups: { include: { memberships: { where: { status: 'pending' } }, requests: true } },
    },
  })

const daysIn = (acceptedAt: Date | null) => (Date.now() - (acceptedAt?.getTime() ?? NaN)) / DAY

describe('the seed', () => {
  it('writes the invented world, again and again, with everyone of the cast in it', async () => {
    await seed()
    await seed()
    expect(await prisma.user.count()).toBe(Object.keys(PEOPLE).length)
    for (const [state, key] of CAST) {
      expect(await prisma.user.count({ where: { email: emailOf(key) } }), state).toBe(1)
    }
    expect(new Set(CAST.map(([state]) => state)).size).toBe(CAST.length)
  })

  it('has someone in each of the prototype’s six states', async () => {
    await seed()
    // new: signed up, and nothing answered.
    expect(await person('olivia')).toMatchObject({
      standing: 'signed_up',
      about: null,
      requests: [],
    })
    // waiting: applied, and the application waits.
    expect(await person('theo')).toMatchObject({
      standing: 'applied',
      requests: [{ kind: 'hub', status: 'pending' }],
    })
    // accepted, and accepted-nearby: in the hub since today.
    for (const key of ['carmen', 'marcus'] as const) {
      const accepted = await person(key)
      expect(accepted).toMatchObject({ standing: 'trial', discordUserId: null, memberships: [] })
      expect(daysIn(accepted.acceptedAt)).toBeLessThan(1)
    }
    // active: some weeks in, in a community she created, on trial in a team, waiting on another.
    const active = await person('laura')
    expect(active.standing).toBe('trial')
    expect(daysIn(active.acceptedAt)).toBeGreaterThan(14)
    expect(daysIn(active.acceptedAt)).toBeLessThan(30)
    expect(active.createdGroups.map((group) => group.kind).sort()).toEqual([
      'local_community',
      'project',
      'project',
    ])
    const inTeam = (slug: string) => active.memberships.find((one) => one.group.slug === slug)
    expect(inTeam('comms')).toMatchObject({ status: 'member', trial: true })
    expect(inTeam('community-engagement')).toMatchObject({ status: 'pending' })
    // month-end: as active, the trial month over, and nothing sent yet.
    const monthEnd = await person('hannah')
    expect(monthEnd.standing).toBe('trial')
    expect(daysIn(monthEnd.acceptedAt)).toBeGreaterThan(30)
    expect(monthEnd.requests.filter((request) => request.kind === 'member')).toEqual([])
  })

  it('has someone for what the prototype does not show', async () => {
    await seed()
    // Came in by a direct link, without the application's answers.
    const linked = await person('isaac')
    expect(linked).toMatchObject({ standing: 'trial', about: null, hours: null, interests: [] })
    expect(linked.directLink).toMatchObject({ endedAt: null })
    // The link leads to a project, and put him into it (rule 49).
    expect(linked.memberships).toMatchObject([
      { status: 'member', groupId: linked.directLink?.groupId },
    ])
    // In a local group before the switch: invited.
    const invited = await person('gloria')
    expect(invited.standing).toBe('invited')
    // She has not signed the volunteer agreement, which its page asks once she is in (rule 66);
    // whoever is in the hub has.
    expect(invited.agreementVersion).toBeNull()
    expect(await prisma.user.count({ where: { ...IN_HUB, agreementVersion: null } })).toBe(0)
    expect(invited.memberships).toMatchObject([
      { status: 'member', group: { kind: 'local_group' } },
    ])
    // Answered the onboarding before the switch, and was let in without applying (2026-11-29):
    // his profile lacks the interests, which Projects asks for. He applied to a local group then,
    // and is a team member of it since it is joined with one click (2026-11-28).
    const before = await person('peter')
    expect(before.standing).toBe('trial')
    expect(before.acceptedAt).not.toBeNull()
    expect(before).toMatchObject({ about: expect.any(String), interests: [], beenToEvent: null })
    expect(before.memberships).toMatchObject([
      { status: 'member', trial: false, group: { kind: 'local_group', byApplication: false } },
    ])
    // Rejected: signed up again, with the decision on record, of under 30 days: a direct link
    // turns him away (rule 25).
    const rejected = await person('victor')
    expect(rejected).toMatchObject({
      standing: 'signed_up',
      requests: [{ kind: 'hub', status: 'rejected' }],
    })
    expect(daysIn(rejected.requests[0].decidedAt)).toBeLessThan(30)
    // The trial month over, and the request to become a member waits.
    const requested = await person('emily')
    expect(requested.standing).toBe('trial')
    expect(daysIn(requested.acceptedAt)).toBeGreaterThan(30)
    expect(requested.requests).toContainEqual(
      expect.objectContaining({ kind: 'member', status: 'pending' }),
    )
    expect((await person('curtis')).standing).toBe('member')
    // A team's lead, with applications waiting, and a local group's, which nobody applies to.
    const waitingOn = (led: { memberships: unknown[] }[]) =>
      led.reduce((sum, group) => sum + group.memberships.length, 0)
    const teamLead = await person('alicia')
    expect(teamLead.ledGroups).toMatchObject([{ kind: 'national_team' }])
    expect(waitingOn(teamLead.ledGroups)).toBe(2)
    const groupLead = await person('walt')
    expect(groupLead.ledGroups).toMatchObject([{ kind: 'local_group', byApplication: false }])
    expect(waitingOn(groupLead.ledGroups)).toBe(0)
    // A project of his has ended: it stands below his projects (Spec 21.2).
    expect(groupLead.createdGroups).toContainEqual(
      expect.objectContaining({ kind: 'project', ended: 'done' }),
    )
    // A project's creator with applications waiting, who also created a community that has
    // applied to become a local group.
    const creator = await person('mei')
    const project = creator.createdGroups.find((group) => group.kind === 'project')
    expect(project).toMatchObject({ byApplication: true, listed: true })
    expect(project?.memberships).toHaveLength(2)
    const community = creator.createdGroups.find((group) => group.kind === 'local_community')
    expect(community?.requests).toMatchObject([{ kind: 'local_group', status: 'pending' }])
    // A project's manager, a member of it whom its creator made one (rule 29).
    const manager = await person('priya')
    expect(manager.createdGroups).toEqual([])
    expect(await prisma.manager.findMany({ where: { userId: manager.id } })).toMatchObject([
      { groupId: manager.memberships.find((one) => one.group.slug === 'movie-night')?.groupId },
    ])
    // A member without a ZIP code: the map asks her for one, and counts her for the US alone.
    expect(await person('joy')).toMatchObject({ standing: 'member', zip: null, state: null })
    expect(await person('renee')).toMatchObject({ isAdmin: true, standing: 'member' })
  })

  it('has what the map shows: members in several towns and states, one without a ZIP code, and who only signed up', async () => {
    await seed()
    const inHub = { standing: { in: ['trial', 'member'] as ('trial' | 'member')[] } }
    expect(await prisma.user.count({ where: inHub })).toBe(24)
    expect(await prisma.user.count({ where: { ...inHub, zip: null } })).toBe(1)
    const states = await prisma.user.groupBy({
      by: ['state'],
      where: { ...inHub, zip: { not: null } },
    })
    expect(states).toHaveLength(10)
    // Signed up, with a confirmed address and a ZIP code, and not in the hub: the map's "signed
    // up" counts them, and puts them on no dot.
    expect(
      await prisma.user.count({ where: { NOT: inHub, emailVerified: true, zip: { not: null } } }),
    ).toBe(4)
    // Local circles and local groups, each with the ZIP code its town area is found by.
    const local = await prisma.group.groupBy({
      by: ['kind'],
      where: { kind: { in: ['local_community', 'local_group'] }, zip: { not: null } },
      _count: true,
    })
    expect(local.map(({ kind, _count }) => [kind, _count]).sort()).toEqual([
      ['local_community', 2],
      ['local_group', 2],
    ])
  })

  it('has one of every request waiting for the admins, and the direct links to look at', async () => {
    await seed()
    const waiting = await prisma.request.findMany({ where: { status: 'pending' } })
    expect(waiting.map((request) => request.kind).sort()).toEqual([
      'hub',
      'listing',
      'local_group',
      'member',
    ])
    // To lead a local group: applications to the vacancy, one of them naming its community.
    const toLead = await prisma.membership.findMany({
      where: { status: 'pending', group: { slug: 'start-a-local-group' } },
      select: { applicationAnswers: true },
    })
    expect(toLead).toHaveLength(2)
    expect(toLead.map(({ applicationAnswers }) => applicationAnswers).flat()).toContainEqual({
      question: 'Your local circle',
      answer: 'Asheville circle',
    })
    // Whoever has applied to the hub has an application that waits, and nobody else.
    const applied = await prisma.user.findMany({ where: { standing: 'applied' } })
    const applicants = waiting.filter((request) => request.kind === 'hub')
    expect(applied.map((one) => one.id)).toEqual(applicants.map((request) => request.userId))

    const today = new Date(new Date().toISOString().slice(0, 10))
    const links = await prisma.directLink.findMany({ include: { people: true } })
    const open = links.filter((link) => link.endedAt === null && link.lastDay >= today)
    expect(links).toHaveLength(3)
    expect(open).toMatchObject([{ people: [{ email: emailOf('isaac') }] }])
    expect(open[0].groupId).not.toBeNull()
  })

  it('has every kind of group, the project nobody joins, and what is not in any list', async () => {
    await seed()
    const kinds = await prisma.group.groupBy({ by: ['kind'], _count: true })
    expect(kinds.map((one) => one.kind).sort()).toEqual([
      'local_community',
      'local_group',
      'national_team',
      'project',
      'sub_team',
      'vacancy',
    ])
    // A sub-team of the Comms team, led by Caleb, with a project of its own and an application
    // that waits; its members are in Comms too (rule 76).
    const subTeam = await prisma.group.findUniqueOrThrow({
      where: { slug: 'social-media' },
      include: { parent: true, projects: true, memberships: true, lead: true },
    })
    expect(subTeam).toMatchObject({ kind: 'sub_team', byApplication: true, discordRoleId: null })
    expect(subTeam.parent?.slug).toBe('comms')
    expect(subTeam.lead?.email).toBe(emailOf('caleb'))
    expect(subTeam.projects.map(({ slug }) => slug)).toEqual(['weekly-posts'])
    expect(subTeam.memberships.filter(({ status }) => status === 'pending')).toHaveLength(1)
    for (const { userId, status } of subTeam.memberships.filter((one) => one.status === 'member')) {
      expect(
        await prisma.membership.count({
          where: { userId, groupId: subTeam.parentId!, status },
        }),
      ).toBe(1)
    }
    expect(await prisma.group.count({ where: { enrolls: 'everyone' } })).toBe(1)
    expect(await prisma.membership.count({ where: { group: { enrolls: { not: null } } } })).toBe(0)
    expect(await prisma.group.count({ where: { template: true } })).toBe(4)
    // The template every new local circle gets a project of (rule 67).
    expect(await prisma.group.count({ where: { forNewCircles: true, template: true } })).toBe(1)
    expect(await prisma.group.count({ where: { starter: true, followsId: { not: null } } })).toBe(1)
    expect(await prisma.group.count({ where: { ended: { not: null } } })).toBe(2)
    expect(await prisma.group.count({ where: { recommended: { not: null } } })).toBe(2)
    // A team's project is never listed.
    expect(await prisma.group.count({ where: { teamId: { not: null }, listed: true } })).toBe(0)
    expect(await prisma.task.count()).toBeGreaterThan(40)
    // Tasks with their how-tos, the templates' among them (Spec 14.1, 14.4).
    expect(
      await prisma.task.count({ where: { body: { not: '' }, group: { template: true } } }),
    ).toBe(14)
    expect(await prisma.task.count({ where: { body: { not: '' } } })).toBeGreaterThan(15)
    // Every task that is done says where its result is, and no other does (Spec 11 of the
    // vault's project ",get protest project template live on the hub").
    expect(await prisma.task.count({ where: { done: true, result: '' } })).toBe(0)
    expect(await prisma.task.count({ where: { done: false, result: { not: '' } } })).toBe(0)
    // A task with steps, one of them ticked, and a template's, none ticked; four due dates, one
    // of them past (messaging's Spec 11), one a task for everyone's, none in a template (Spec 17
    // and 18 there).
    expect(await prisma.taskStep.count({ where: { done: true } })).toBe(1)
    expect(
      await prisma.taskStep.count({ where: { done: false, task: { group: { template: true } } } }),
    ).toBe(2)
    expect(await prisma.task.count({ where: { due: { not: null } } })).toBe(4)
    expect(
      await prisma.task.count({ where: { due: { not: null }, group: { template: true } } }),
    ).toBe(0)
    // Events (rule 71): of a project and of a local group, one ahead and one without a day
    // each, and one that has passed, which no page shows.
    expect(await prisma.event.count({ where: { day: null } })).toBe(2)
    expect(await prisma.event.count({ where: { day: { lt: new Date(hubToday()) } } })).toBe(1)
    expect(
      await prisma.event.count({ where: { group: { kind: 'local_group' }, day: { not: null } } }),
    ).toBe(2)
    // Each member's own ticks on a task for everyone's steps (rule 8).
    expect(await prisma.taskStepTick.count()).toBe(4)
    // A task for everyone among tasks for people: Movie night's, which Laura did (the vault's
    // item "consider revamping projects so it's not project level quest vs collab but task level").
    expect(
      await prisma.taskProgress.count({ where: { task: { group: { slug: 'movie-night' } } } }),
    ).toBe(1)
    expect(await prisma.resourceSection.count()).toBe(3)
  })

  it('has roles in three teams, in every state a page shows one in (rule 53)', async () => {
    await seed()
    const roles = await prisma.role.findMany({
      orderBy: [{ group: { slug: 'asc' } }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        several: true,
        group: { select: { slug: true } },
        holders: {
          orderBy: { membership: { user: { name: 'asc' } } },
          select: { membership: { select: { trial: true, user: true } } },
        },
      },
    })
    const held = roles.map(({ name, group, holders }) => [
      group.slug,
      name,
      ...holders.map(({ membership }) => membership.user.email),
    ])
    // One that one person holds, who holds a second; one that two hold, the team's lead and a
    // trial team member, open to more people; two that are open; in a local group one whose
    // holder is outside the hub; and in a sub-team one that the parent's lead holds. The other
    // four teams have none.
    expect(held).toEqual([
      ['comms', 'Designer'],
      ['comms', 'Newsletter editor', emailOf('diane'), emailOf('laura')],
      ['comms', 'Press officer', emailOf('caleb')],
      ['comms', 'Social media manager'],
      ['comms', 'Video editor', emailOf('caleb')],
      ['madison', 'Meeting host', emailOf('ruth')],
      ['madison', 'Treasurer', emailOf('gloria')],
      ['social-media', 'Community manager', emailOf('diane')],
    ])
    const [, editor, press, , , , treasurer] = roles
    expect(editor.holders.map(({ membership }) => membership.trial)).toEqual([false, true])
    expect(roles.filter(({ several }) => several)).toEqual([editor])
    expect(treasurer.holders[0].membership.user.standing).toBe('invited')
    // Each at an address the walkthrough names.
    expect(press.id).toBe(roleId('comms', 'Press officer'))
    expect(press.id).toBe('comms-press-officer')
    expect(await prisma.group.count({ where: { roles: { some: {} } } })).toBe(3)
  })

  it('has conversations in the channels of teams and projects, each message by somebody who may write there', async () => {
    await seed()
    // And the message of somebody who deleted their account since (`DELETED`).
    expect(
      await prisma.message.count({ where: { conversation: { groupId: { not: null } } } }),
    ).toBe(MESSAGES.length + LINES.length + 1)
    const channels = new Set([...MESSAGES, ...LINES].map((message) => message.in))
    // And one whose emails somebody chose before anything was written there (Spec 16).
    const chosen = new Set([...channels, ...EMAIL_CHOICES.map((choice) => choice.in)])
    expect(await prisma.conversation.count({ where: { groupId: { not: null } } })).toBe(chosen.size)
    for (const slug of channels) {
      const { id } = await prisma.group.findUniqueOrThrow({ where: { slug } })
      const written = MESSAGES.filter((message) => message.in === slug)
      for (const key of new Set(written.map(({ by }) => by))) {
        // Rule 56: in it, or managing its group.
        const channel = await getChannel(await person(key), id)
        expect(channel, `${key} in ${slug}`).not.toBeNull()
        // In the order of the world, all of them in the past: what stands in the channel, and
        // in each thread its replies (the vault's project ",implement messaging in the hub",
        // Spec 8).
        const people = channel!.messages.filter(
          ({ line, byDeletedAccount }) => !line && !byDeletedAccount,
        )
        expect(people.map(({ text }) => text)).toEqual(
          written.filter(({ thread, also }) => !thread || also).map(({ text }) => text),
        )
        expect(channel!.messages.every(({ at }) => at.getTime() < Date.now())).toBe(true)
        for (const first of written.filter(({ key }) => key)) {
          const shown = people.find(({ text }) => text === first.text)!
          const thread = await getThread(await person(key), id, shown.id)
          expect(thread?.replies.map(({ text }) => text)).toEqual(
            written.filter(({ thread }) => thread === first.key).map(({ text }) => text),
          )
          expect(shown.task?.title ?? null).toBe(first.task ?? null)
        }
      }
    }
    // The hub's lines: somebody joined, a task was given and one done, and one is past its day,
    // which begins its thread in the channel (Spec 11).
    const movie = await prisma.group.findUniqueOrThrow({ where: { slug: 'movie-night' } })
    const lines = (await getChannel(await person('laura'), movie.id))!.messages.filter(
      ({ line }) => line,
    )
    expect(
      lines.map(({ line, task }) => [
        line?.kind,
        line && 'about' in line ? line.about.name : line?.people.join(),
        task?.title,
      ]),
    ).toEqual([
      ['joined', PEOPLE.priya.name, undefined],
      ['given', PEOPLE.laura.name, 'Design the poster'],
      ['done', PEOPLE.hannah.name, 'Pick the film and get the license to show it'],
      ['overdue', PEOPLE.laura.name, 'Book a room'],
    ])
    // What Hannah chose to be emailed (Spec 16), as the prototype's Dana: nothing else of a project.
    const hannahs = await listEmailSettings(await person('hannah'))
    expect(
      hannahs?.find(({ name }) => name === 'A talk for churches and civic clubs')?.email,
    ).toEqual({
      mentions: 'soon',
      rest: 'never',
    })
    const [overdue] = await prisma.message.findMany({ where: { line: 'overdue' } })
    const room = await prisma.task.findFirstOrThrow({
      where: { title: 'Book a room', groupId: movie.id },
    })
    expect(overdue).toMatchObject({ threadId: null, taskId: room.id, day: room.due })
    // Laura, some weeks in: two teams and four projects (not the team she waits on); the
    // rally's lead of the prototype is her in Movie night, which she created.
    const laura = await person('laura')
    const lauras = (await listConversations(laura))!
    const inGroups = (rows: typeof lauras.rows) =>
      rows.filter(({ kind }) => kind !== 'dm').map(({ name }) => name)
    expect(inGroups(lauras.rows).sort()).toEqual([
      'A talk for churches and civic clubs',
      'Asheville circle',
      'Comms team',
      'Meet your representative',
      'Movie night',
      'Newsletter',
    ])
    // Marcus, just accepted, and Renee, the admin, are in none; Renee wrote in one she manages.
    for (const key of ['marcus', 'renee'] as const) {
      const theirs = (await listConversations(await person(key)))!
      expect(inGroups(theirs.rows)).toEqual([])
    }
    const renee = await person('renee')
    expect(
      await prisma.message.count({
        where: { authorId: renee.id, conversation: { groupId: { not: null } } },
      }),
    ).toBe(1)
    // One message follows its author's own within minutes: it stands without their name.
    const inMovie = MESSAGES.filter((message) => message.in === 'movie-night')
    expect(inMovie.some(({ by }, index) => index > 0 && inMovie[index - 1].by === by)).toBe(true)
    // Mentions, `@channel` and reactions (Spec 9, 4.3; the prototype's Spec 10): Laura asks Hannah
    // by name in the Asheville group, and writes `@channel` in Movie night, as Renee does where
    // she manages; the reactions stand as the world has them.
    const asheville = await prisma.group.findUniqueOrThrow({ where: { slug: 'asheville' } })
    const asked = (await getChannel(laura, asheville.id))!.messages.at(-1)!
    expect(asked).toMatchObject({ mentions: [PEOPLE.hannah.name], atChannel: false })
    const everyone = await prisma.message.findMany({
      where: { atChannel: true },
      select: {
        author: { select: { email: true } },
        conversation: { select: { group: { select: { slug: true } } } },
      },
    })
    expect(
      everyone.map(({ author, conversation }) => [author?.email, conversation.group?.slug]).sort(),
    ).toEqual([
      [emailOf('laura'), 'movie-night'],
      [emailOf('renee'), 'meet-your-representative'],
    ])
    const reacted = MESSAGES.filter(({ reactions }) => reactions)
    expect(await prisma.reaction.count()).toBe(
      reacted.flatMap(({ reactions }) => Object.values(reactions!).flat()).length,
    )
    const film = (await getChannel(laura, movie.id))!.messages.find(({ text }) =>
      text.startsWith('License is done'),
    )
    expect(film?.reactions).toEqual([
      { emoji: '🙏', count: 2, mine: true, who: [PEOPLE.laura.name, PEOPLE.priya.name] },
    ])
  })

  it('sends the world’s files with their messages, and keeps none of a seeding before', async () => {
    const store = memoryStore()
    setFileStore(store)
    await seed()
    await seed()
    const files = await prisma.messageFile.findMany({
      select: { id: true, name: true, type: true, width: true, height: true, messageId: true },
    })
    expect(files.map(({ name }) => name).sort()).toEqual(
      MESSAGES.flatMap(({ files }) => files ?? []).sort(),
    )
    expect([...store.held.keys()].sort()).toEqual(files.map(({ id }) => id).sort())
    expect(files.find(({ name }) => name === 'The sign.jpg')).toMatchObject({
      type: 'image/jpeg',
      width: 900,
      height: 720,
    })
    expect(files.find(({ name }) => name.endsWith('.pdf'))).toMatchObject({ type: null })
  })

  it('has the prototype’s direct messages, and something unread of each kind for Hannah, its Dana', async () => {
    await seed()
    const pairs = new Set(DIRECT_MESSAGES.map(({ by, to }) => [by, to].sort().join(' ')))
    // And Hannah's with somebody who deleted their account since (`DELETED`).
    expect(await prisma.conversation.count({ where: { groupId: null } })).toBe(pairs.size + 1)
    for (const { by, to, text } of DIRECT_MESSAGES) {
      const dm = await getDm(await person(by), (await person(to)).id)
      expect(
        dm?.messages.map((message) => message.text),
        `${by} to ${to}`,
      ).toContain(text)
    }
    // Rule 57: theirs alone.
    expect(await getDm(await person('curtis'), (await person('hannah')).id)).toMatchObject({
      messages: [],
    })
    // Their cards (Spec 10): Isaac asks Laura about Movie night, and Renee answered Hannah's
    // question, the prototype's Dana's, in a DM.
    const isaac = await getDm(await person('laura'), (await person('isaac')).id)
    expect(isaac?.messages[0].card).toMatchObject({ kind: 'group', group: { name: 'Movie night' } })
    const answered = await getDm(await person('hannah'), (await person('renee')).id)
    expect(answered?.messages[0].card).toMatchObject({ kind: 'feedback', feedback: 'question' })
    expect(answered?.messages.slice(1).map(({ card }) => card)).toEqual([null])
    const hannah = (await listConversations(await person('hannah')))!
    const unread = Object.fromEntries(hannah.rows.map(({ name, unread }) => [name, unread]))
    // Each by name as she reads it (rule 6): she manages nothing, and Renee is an admin.
    expect(unread).toMatchObject({
      'Asheville circle': 2,
      'Movie night': 0,
      'Priya R.': 1,
      'Laura W.': 0,
      'Renee Calloway': 0,
      'Deleted account': 0,
    })
    // Her channels and her DMs in one, the newest first.
    expect(hannah.rows.map(({ name }) => name)).toEqual([
      'Priya R.',
      'Movie night',
      'Asheville circle',
      'Laura W.',
      'Deleted account',
      'Renee Calloway',
      'A talk for churches and civic clubs',
    ])
    // What somebody wrote who deleted their account since (M 6): in the Asheville group's channel
    // and in their DM with Hannah, under "Deleted account", with nothing else of them left.
    const gone = hannah.rows.find(({ deleted }) => deleted)!
    expect(await getDm(await person('hannah'), gone.id)).toMatchObject({
      other: { name: 'Deleted account', deleted: true },
      writes: false,
      messages: DELETED.dm.map(({ by, text }) => ({ text, byDeletedAccount: !by })),
    })
    const asheville = await prisma.group.findUniqueOrThrow({ where: { slug: DELETED.in } })
    const channel = (await getChannel(await person('hannah'), asheville.id))!
    expect(channel.messages.filter(({ byDeletedAccount }) => byDeletedAccount)).toMatchObject([
      { text: DELETED.text, author: null },
    ])
    expect(await prisma.user.count({ where: { name: DELETED.name } })).toBe(0)
    // Her threads: the poster's, with Priya's newest reply unread, then the film's, read.
    expect(hannah.threads.map(({ title, unread }) => [title, unread])).toEqual([
      ['Design the poster', 1],
      ['Pick the film and get the license to show it', 0],
    ])
  })

  it('has feedback of every kind, two resolved', async () => {
    await seed()
    const feedback = await prisma.feedback.findMany({
      include: {
        user: true,
        resolvedBy: true,
        replies: { include: { author: true } },
        answers: { include: { author: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
    expect(new Set(feedback.map(({ kind }) => kind))).toEqual(
      new Set(['question', 'problem', 'report', 'other', null]),
    )
    // Of every kind among what is open; and two an admin resolved (rule 18), one of them by
    // answering it in a DM (the messaging prototype's Uncertain choice 36).
    const open = feedback.filter(({ resolvedAt }) => !resolvedAt)
    expect(new Set(open.map(({ kind }) => kind)).size).toBe(5)
    expect(feedback.filter(({ resolvedAt }) => resolvedAt)).toMatchObject([
      { resolvedBy: { isAdmin: true } },
      { resolvedBy: { isAdmin: true }, user: { email: emailOf('hannah') } },
    ])
    // From someone whose application waits: the button is theirs too (Spec 6); an admin replied
    // to it by email, and the reply is kept with its text (the vault's item "let admins reply to
    // feedback by email from the hub", Spec 7). Hannah's the admin answered in a DM (Spec 8).
    const question = open.find(({ kind }) => kind === 'question')
    expect(question?.user.standing).toBe('applied')
    expect(question?.replies).toMatchObject([
      { text: expect.stringMatching(/^Hi Theo,\n\n.+\n\nRenee$/s), author: { isAdmin: true } },
    ])
    expect(feedback.flatMap(({ replies }) => replies)).toHaveLength(1)
    expect(feedback.filter(({ answers }) => answers.length > 0)).toMatchObject([
      { user: { email: emailOf('hannah') }, answers: [{ author: { isAdmin: true } }] },
    ])
  })

  it('has five announcements: two current, a task that Laura marked done and a bar, two past ones, a draft', async () => {
    await seed()
    const announcements = await prisma.announcement.findMany({
      orderBy: { id: 'asc' },
      include: { done: { include: { user: true } } },
    })
    expect(announcements.map(({ id }) => id)).toEqual([1, 2, 3, 4, 5])
    const [march, call, workshop, photographer, flyering] = announcements
    // Past by its last day, the march's; by an admin's Take down, the call's.
    expect(march).toMatchObject({ isTask: false, body: '', bar: true, takenDownAt: null })
    expect(march.showUntil!.getTime()).toBeLessThan(Date.now())
    expect(call.takenDownAt).not.toBeNull()
    expect(call.done.map(({ user }) => user.email).sort()).toEqual(
      [emailOf('curtis'), emailOf('laura')].sort(),
    )
    expect(workshop).toMatchObject({ isTask: true, takenDownAt: null, bar: false, showUntil: null })
    expect(workshop.title).toMatch(/^Bring a friend to the workshop on \w{3}, \w{3} \d+, 8 pm ET$/)
    expect(workshop.done.map(({ user }) => user.email)).toEqual([emailOf('laura')])
    expect(photographer).toMatchObject({ isTask: false, takenDownAt: null, bar: true })
    expect(photographer.showUntil!.getTime()).toBeGreaterThan(Date.now())
    expect(photographer.body).not.toBe('')
    // Each posted one as it was written; the last no one has posted.
    for (const posted of [march, call, workshop, photographer]) {
      expect(posted.postedAt).toEqual(posted.createdAt)
    }
    expect(flyering).toMatchObject({ isTask: true, postedAt: null, takenDownAt: null })
    // The next one an admin posts takes the next number.
    const next = await prisma.announcement.create({ data: { title: 'Next' } })
    expect(next.id).toBe(6)
  })

  it('has the welcome’s text for everyone, which names no admin, and no admin’s own version', async () => {
    await prisma.sharedWelcome.create({ data: { text: 'Changed in a walkthrough.' } })
    await seed()
    expect(await prisma.sharedWelcome.findMany()).toEqual([{ id: 1, text: WELCOME_FOR_EVERYONE }])
    expect(WELCOME_FOR_EVERYONE).toMatch(
      /^On behalf of the People for a Pause team, .*\n\nSpeak soon,$/s,
    )
    expect(await prisma.user.count({ where: { welcomeText: { not: null } } })).toBe(0)
  })
})
