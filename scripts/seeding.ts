// What `npm run seed` and `npm run local` put into the local database: the invented world of
// scripts/world.ts, in every table of v2, so that every state of every page can be looked at
// (the project ",create hub v2", Spec 22). `CAST` says whom to sign in as.
//
// For the local stack only (all of it is invented; none of it may reach production): it
// refuses a database that is not on this machine, and it replaces every project, team and
// vacancy of the one it is given, with their members and applications, and their channels with
// what was written in them, every request and direct link, the announcements and the pictures,
// the welcome's text for everyone and the Resources page; the seed's people go with what hangs
// on them, their feedback among it.
import { randomBytes, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { dropStored } from '@/data/files'
import { syncFollowers } from '@/data/manage'
import { noteSwitch } from '@/data/messages'
import { newPhotoId } from '@/data/page-photos'
import { prisma } from '@/data/prisma'
import { AGREEMENT_VERSION } from '@/lib/agreement'
import { COMMUNITY_QUESTION } from '@/lib/applications'
import { dayOfDate, hubToday } from '@/lib/days'
import { fileStore } from '@/lib/file-store'
import { imageType } from '@/lib/files'
import { eventDayLabel } from '@/lib/format'
import { slugOf } from '@/lib/manage'
import { picturePath } from '@/lib/pictures'
import { mentionsIn, saysChannel, type Mentionable } from '@/lib/messages'
import { INTERESTS } from '@/lib/profile'
import { stateOfZip } from '@/lib/zip'
import {
  DELETED,
  DIRECT_MESSAGES,
  LEADING,
  EMAIL_CHOICES,
  LINES,
  MESSAGES,
  OLD_VACANCY,
  PEOPLE,
  PROJECTS,
  READ,
  RESOURCE_SECTIONS,
  TEAMS,
  WELCOME_FOR_EVERYONE,
  type Event,
  type Message,
  type Person,
  type PersonKey,
} from './world'

export const DOMAIN = 'seed.example'

/** The address of one of the seed's people. */
export const emailOf = (key: PersonKey) => `${key}@${DOMAIN}`

/**
 * The id of one of the seed's roles, from its team's address and its name ("comms-press-officer"),
 * so that its page has an address the walkthrough can name; a role made in the hub has a uuid.
 */
export const roleId = (team: string, name: string) => `${team}-${slugOf(name)}`

/**
 * Whom to sign in as, and what their hub shows: the prototype's six states first, then what
 * it does not show (Spec 22). An item that adds a state adds its person here.
 */
export const CAST: readonly (readonly [string, PersonKey, string])[] = [
  ['new', 'olivia', 'has signed up on the website and not applied'],
  ['waiting', 'theo', 'has applied; the application waits'],
  [
    'accepted',
    'carmen',
    'just accepted; no local group or circle within 30 miles: her own view of the map offers "Start a local circle"',
  ],
  [
    'active',
    'laura',
    'some weeks in: created the Asheville local circle, trial team member of Comms, where she is Newsletter editor with Diane, may claim Designer and waits on Social media manager, waits on Community engagement, a project of her own that waits to be listed',
  ],
  ['month-end', 'hannah', 'as active, and her trial month is over'],
  ['accepted-nearby', 'marcus', 'just accepted; the Asheville local circle is 4 miles away'],
  [
    'direct-link',
    'isaac',
    'came in by a direct link, which put him into Meet your representative: his profile lacks the application’s answers',
  ],
  ['invited', 'gloria', 'was in the Madison group before the switch: one button lets her in'],
  [
    'let-in',
    'peter',
    'answered the onboarding before the switch, and was let in without applying, as everyone who had was on 2026-11-29: his profile lacks the interests, which "Tell us about yourself" asks for; a team member of the Greenville group, which he applied to then',
  ],
  [
    'rejected',
    'victor',
    'was rejected three days ago, and may apply again; a direct link gives him the application',
  ],
  ['requested', 'emily', 'her trial month is over, and her request to become a member waits'],
  [
    'member',
    'curtis',
    'a member: in the Asheville local circle, through Talk to friends, waits on T-shirts and stickers',
  ],
  [
    'sub-team-lead',
    'caleb',
    'leads Social media, a sub-team of the Comms team that Diane, its lead, is in too, where Hannah’s application waits; Press officer and Video editor of Comms',
  ],
  [
    'team-lead',
    'alicia',
    'leads the Community engagement team: two applications wait, Nadia is a trial team member, and it has no roles yet',
  ],
  [
    'group-lead',
    'walt',
    'leads the Greenville group, which Peter is in; his flyer for county fairs has ended',
  ],
  [
    'creator',
    'mei',
    'created T-shirts and stickers (two applications wait) and the Boise local circle, whose application to become a local group waits',
  ],
  [
    'manager',
    'priya',
    'a member, in the Asheville local circle: Laura made her a manager of its Movie night, which she manages as Laura does',
  ],
  [
    'no-zip',
    'joy',
    'a member without a ZIP code: the map asks her for one where "See what’s near you" stands, no dot says "You", and she is last in the list of people, of the whole US alone',
  ],
  [
    'admin',
    'renee',
    'an admin: in Applications waits one of every kind (to the hub, to become a member, to list a project, to become a local group, to lead one); three direct links; Advanced; New national team and New local circle or group on Teams; the roles of the Comms team and of the Madison group in their Manage; on the map, the rally at the Capitol is 2 miles from her',
  ],
]

const DAY = 86_400_000

/**
 * Since when a person of the world is a member of what they are in: since they got into the hub
 * (`acceptedAt`), so that all its channel holds counts for them (the vault's project
 * ",implement messaging in the hub", Spec 7), but what they have read (`READ`).
 */
const memberSince = (key: PersonKey) => ago((PEOPLE[key] as Person).days ?? 0)

/** The hub's day `offset` days from today, as a DATE. */
const day = (offset: number) => new Date(Date.parse(hubToday()) + offset * DAY)

/** `days` days ago, and an hour: whoever got in 30 days ago is past their month. */
const ago = (days: number) => new Date(Date.now() - days * DAY - 3_600_000)

/**
 * When a message of the world was written: so many days before today at that hour, by the
 * clock of the East in winter, or so many minutes ago.
 */
function written(at: Message['at'], now = new Date()): Date {
  if (typeof at === 'number') return new Date(now.getTime() - at * 60_000)
  const [days, clock] = at
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now)
  return new Date(Date.parse(`${today}T${clock}:00-05:00`) - days * DAY)
}

// Made-up ids, in Discord's shape: its links show with any DISCORD_* values.
let discordIds = 0
const discordId = (prefix: number) => `${prefix}${String(++discordIds).padStart(17, '0')}`

/** A team of the world by its address, by its name. */
function teamNamed(slug: string): string {
  const team = TEAMS.find((one) => one.slug === slug)
  if (!team) throw new Error(`No team at ${slug}`)
  return team.name
}

function personRow(key: PersonKey, person: Person) {
  const inHub = person.standing === 'trial' || person.standing === 'member'
  // Whoever is in the hub signed the volunteer agreement as they got in, and whoever applied
  // with the application (rule 66): not Gloria, who is invited, and signs once she is in.
  const signed = inHub || person.standing === 'applied'
  for (const interest of person.interests ?? []) {
    if (!Object.hasOwn(INTERESTS, interest)) throw new Error(`No interest ${interest}`)
  }
  return {
    email: emailOf(key),
    emailVerified: true,
    name: person.name,
    zip: person.zip,
    state: person.zip ? stateOfZip(person.zip) : null,
    source: 'seed',
    standing: person.standing,
    acceptedAt: inHub ? ago(person.days ?? 0) : null,
    about: person.about,
    whyAiRisk: person.why,
    interests: [...(person.interests ?? [])],
    wantedWork: person.other,
    experience: person.experience,
    hours: person.hours,
    // Asked by the application alone, as the interests are: whoever answered it said yes or no.
    beenToEvent: person.interests ? person.event !== undefined : null,
    whichEvent: person.event,
    heardFrom: [...(person.heard ?? [])],
    heardFromOther: person.heardOther,
    heardFromSearch: person.heardSearch,
    isAdmin: person.admin ?? false,
    discordUserId: person.discord ? discordId(2) : null,
    discordName: person.discord,
    lastActiveOn: person.active === undefined ? null : day(-person.active),
    agreementVersion: signed ? AGREEMENT_VERSION : null,
    agreementName: signed ? person.name : null,
    agreementSignedAt: signed ? ago(person.days ?? 0) : null,
  }
}

/**
 * The files that the world's messages send (`files` in MESSAGES; rule 70), by name: a photo of
 * the hub's own, which its message shows, at its size in pixels, and a handout, which downloads.
 */
const FILES: Record<string, () => Promise<{ bytes: Uint8Array; width?: number; height?: number }>> =
  {
    'The sign.jpg': async () => ({
      bytes: readFileSync(join(process.cwd(), 'public/photos/dc-banner-painting-narrow.jpg')),
      width: 900,
      height: 720,
    }),
    'Handout, December.pdf': async () => {
      const pdf = await PDFDocument.create()
      const page = pdf.addPage([612, 792])
      const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
      const regular = await pdf.embedFont(StandardFonts.Helvetica)
      page.drawText('People for a Pause', { x: 72, y: 690, size: 28, font: bold })
      page.drawText('For your meeting with your representative, December', {
        x: 72,
        y: 656,
        size: 14,
        font: regular,
      })
      return { bytes: await pdf.save() }
    },
  }

/**
 * A file of `FILES` sent with the message `messageId` by its writer, uploaded at `at`: its bytes
 * in the store, which at localhost is a folder of this machine (lib/file-store.ts), as the hub
 * keeps them (data/files.ts).
 */
async function sendFile(messageId: string, uploaderId: string, name: string, at: Date) {
  const store = fileStore()
  if (!store) throw new Error('No file store: BETTER_AUTH_URL is not at localhost.')
  const { bytes, width = null, height = null } = await FILES[name]()
  const type = imageType(bytes)
  const id = randomBytes(16).toString('base64url')
  const ref = await store.put(id, bytes, type ?? 'application/octet-stream')
  await prisma.messageFile.create({
    data: {
      id,
      messageId,
      uploaderId,
      name,
      size: bytes.length,
      type: width && height ? type : null,
      width,
      height,
      ref,
      createdAt: at,
    },
  })
}

/** An event of the world as its row: its day so many days from today, or none. */
function eventRow(event: Event) {
  return {
    title: event.title,
    day: event.inDays === undefined ? null : day(event.inDays),
    time: event.time,
    location: event.location,
    link: event.link,
  }
}

/**
 * The photo across the head of a team's or a project's page (rule 74), of `public/photos`, as
 * its Manage would store it; none for none.
 */
function photoRow(file: string | undefined) {
  if (!file) return undefined
  const bytes = readFileSync(join(process.cwd(), 'public/photos', file))
  return { create: { id: newPhotoId(), bytes, type: 'image/jpeg' } }
}

/** The picture at the top of the newest announcement (rule 68): a photo of the hub's own. */
const PICTURE_ID = 'dcCrowdAtTheCapitol_01'

/**
 * The announcements (rule 16), at ids 1 to 5, which the walkthrough opens, and the sequence on
 * after them. Two are current, in every screenshot: a task, the workshop of Talk to friends,
 * which is ahead, with instructions, which Laura (`active`) marked done, a line on Projects until
 * it is taken down; and after it a message whose instructions have a picture at their top, no
 * task, the bar on every page until its last day, five days ahead. Before them a task that she
 * and Curtis (`member`) marked done, which an admin took down, and before that the marches', the
 * bar until their day, past since, whose title opens nothing. The last a draft, which only the
 * admins see. Each posted one was posted as it was written.
 */
async function seedAnnouncements(people: Record<PersonKey, string>) {
  await prisma.picture.create({
    data: {
      id: PICTURE_ID,
      bytes: readFileSync(join(process.cwd(), 'public/photos/dc-crowd-narrow.jpg')),
      type: 'image/jpeg',
    },
  })
  const talk = PROJECTS.find(({ slug }) => slug === 'talk-to-friends')?.events?.[0]
  if (talk?.inDays === undefined || !talk.link) {
    throw new Error('Talk to friends has no workshop to announce')
  }
  const done = (...keys: PersonKey[]) => ({
    create: keys.map((key) => ({ userId: people[key] })),
  })
  const announcements = [
    {
      title: 'March for an AI Treaty, Saturday: DC, New York, San Francisco',
      createdAt: ago(30),
      bar: true,
      showUntil: day(-26),
    },
    {
      title: 'Call your senators before Thursday’s hearing',
      body: 'The Senate holds a hearing on frontier AI on Thursday. Call both of your senators’ offices before then: it takes five minutes.\n\n1. Find their numbers on [senate.gov](https://www.senate.gov/senators/senators-contact.htm).\n2. Say your name, your town, and that you want them to support an international treaty on superintelligence.\n3. Mark this done, so that we know how many calls went in.',
      isTask: true,
      createdAt: ago(12),
      takenDownAt: ago(2),
      done: done('laura', 'curtis'),
    },
    {
      title: `Bring a friend to the workshop on ${eventDayLabel(dayOfDate(day(talk.inDays))!)}, 8 pm ET`,
      body: `How to bring up AI risk news with friends, with the people who do it every week.\n\n1. RSVP on Luma: ${talk.link}\n2. Send the link to one friend who would come.\n3. Mark this done.`,
      isTask: true,
      createdAt: ago(2),
      done: done('laura'),
    },
    {
      title: 'Volunteer needed: a photographer for the DC rally',
      body: `![Volunteers with their signs at our last protest in DC](${picturePath(PICTURE_ID)})\n\nSomeone to take photos at the DC rally, two hours at the Capitol. A phone is enough.\n\n1. Write to the rally’s team in Messages.\n2. They send you the list of shots we need.`,
      createdAt: ago(1),
      bar: true,
      showUntil: day(5),
    },
    {
      title: 'Flyering week: hand out 50 flyers near you',
      body: 'Pick a busy spot near you, a campus, a farmers’ market or a train station, and hand out 50 flyers in one week.\n\n1. Print the general flyer from Resources.\n2. Mark this done once they are out.',
      isTask: true,
      createdAt: ago(0),
      draft: true,
    },
  ]
  for (const [index, { draft, ...announcement }] of announcements.entries()) {
    const postedAt = draft ? null : announcement.createdAt
    await prisma.announcement.create({ data: { id: index + 1, ...announcement, postedAt } })
  }
  await prisma.$queryRaw`SELECT setval('announcements_id_seq', ${announcements.length})`
}

/** Replaces the local database's content with the invented world. */
export async function seed(): Promise<void> {
  const { hostname } = new URL(process.env.DATABASE_URL ?? '')
  if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
    throw new Error(`The seed is for the local stack only, not for the database at ${hostname}.`)
  }

  await prisma.request.deleteMany()
  await prisma.directLink.deleteMany()
  await prisma.group.deleteMany()
  await prisma.user.deleteMany({ where: { email: { endsWith: `@${DOMAIN}` } } })
  // The bytes of the files that went with them, from the folder they are in (lib/file-store.ts).
  await dropStored()
  // The hub's line that somebody joined is the database's, which writes it as messaging's switch
  // stood at the hub's last start (the trigger `joined` of the migration `threads_and_lines`):
  // while the world's memberships are written, it stands nowhere, and its channels have the
  // world's own lines (LINES); at the end, where it stands now, as the hub's next start would
  // note it.
  await prisma.messagingSwitch.deleteMany()

  await prisma.announcement.deleteMany()
  // Pictures name nobody and belong to no row: the seed's texts are all there is to show them.
  await prisma.picture.deleteMany()
  // The welcome's text for everyone, as its migration wrote it; the seed's admins use none of
  // their own.
  const welcome = { text: WELCOME_FOR_EVERYONE }
  await prisma.sharedWelcome.upsert({ where: { id: 1 }, create: welcome, update: welcome })
  await prisma.resourceSection.deleteMany()
  for (const [index, { name, resources }] of RESOURCE_SECTIONS.entries()) {
    await prisma.resourceSection.create({
      data: {
        name,
        position: index + 1,
        resources: {
          create: resources.map((resource, place) => ({ ...resource, position: place + 1 })),
        },
      },
    })
  }

  const people = {} as Record<PersonKey, string>
  for (const [key, person] of Object.entries(PEOPLE) as [PersonKey, Person][]) {
    const { id } = await prisma.user.create({ data: personRow(key, person) })
    people[key] = id
  }
  const admin = people.renee
  await seedAnnouncements(people)
  // Decided a day ago, by whoever reviews it.
  const decided = (by: string) => ({ decidedAt: ago(1), decidedById: by })

  const teams: Record<string, string> = {}
  for (const team of TEAMS) {
    // A local group and a local circle are joined with one click (since 2026-11-28), and a
    // sub-team as its parent is (rule 76).
    const parent = TEAMS.find((one) => one.slug === team.parent)
    const byApplication = (parent ?? team).kind === 'national_team'
    // A national team and a local group carry a Discord role and channel, as each from before
    // 2026-12-01 does (a local group from before 2026-11-24); a local circle and a sub-team have
    // none, as nothing made since (lib/kinds.ts).
    const discord = team.kind !== 'local_community' && team.kind !== 'sub_team'
    const reviewer = team.lead ? people[team.lead] : admin
    const { id } = await prisma.group.create({
      data: {
        kind: team.kind,
        name: team.name,
        slug: team.slug,
        byApplication,
        description: team.description,
        place: team.place,
        zip: team.zip,
        resources: team.resources,
        creatorId: team.creator && people[team.creator],
        leadId: team.lead && people[team.lead],
        events: { create: (team.events ?? []).map(eventRow) },
        photo: photoRow(team.photo),
        parentId: team.parent && teams[team.parent],
        discordChannelId: discord ? discordId(1) : null,
        discordRoleId: discord ? discordId(3) : null,
        memberships: {
          create: [
            ...team.members.map((key) => ({
              userId: people[key],
              status: 'member' as const,
              memberSince: memberSince(key),
              trial: team.trial?.includes(key) ?? false,
              // A local group is joined with one click, and a sub-team from its parent (rule 76); a
              // lead is a member without a decision.
              ...(byApplication && key !== team.lead && !parent ? decided(reviewer) : {}),
            })),
            ...(team.applied ?? []).map(([key, applicationText]) => ({
              userId: people[key],
              status: 'pending' as const,
              applicationText,
            })),
          ],
        },
      },
    })
    teams[team.slug] = id
    // Its roles (rule 53), each held by members of it, or open, with who applied for it (73).
    for (const role of team.roles ?? []) {
      await prisma.role.create({
        data: {
          id: roleId(team.slug, role.name),
          groupId: id,
          name: role.name,
          description: role.text,
          several: role.several ?? false,
          byApplication: role.byApplication ?? false,
          holders: { create: (role.holders ?? []).map((key) => ({ userId: people[key] })) },
          applications: {
            create: (role.applied ?? []).map(([key, text]) => ({ userId: people[key], text })),
          },
        },
      })
    }
  }

  const projects: Record<string, string> = {}
  for (const project of PROJECTS) {
    const { tasks = [], members = [], applied = [], questions = [] } = project
    // A listed project of no team carries a Discord role and channel, as each from before
    // 2026-12-01 does (lib/kinds.ts).
    const carries = project.listed && !project.team && !project.enrolls
    const reviewer = people[(project.lead ?? project.creator) as PersonKey] ?? admin
    const created = await prisma.group.create({
      data: {
        kind: 'project',
        name: project.name,
        slug: project.slug,
        byApplication: project.byApplication ?? false,
        enrolls: project.enrolls,
        teamId: project.team && teams[project.team],
        creatorId: project.creator && people[project.creator],
        leadId: project.lead && people[project.lead],
        description: project.description,
        commitment: project.time,
        questions: questions.join('\n'),
        resources: project.resources,
        listed: project.listed ?? false,
        recommended: project.recommended,
        template: project.template ?? false,
        templateLine: project.templateLine,
        forNewCircles: project.forNewCircles ?? false,
        ended: project.ended,
        hidden: project.hidden ?? false,
        // A team's was emailed to its team, as each on production was marked so (rule 65): only
        // one created in the hub emails anybody.
        teamEmailed: Boolean(project.team),
        discordChannelId: carries ? discordId(1) : null,
        discordRoleId: carries ? discordId(3) : null,
        events: { create: (project.events ?? []).map(eventRow) },
        photo: photoRow(project.photo),
        tasks: {
          create: tasks.map((task, index) => ({
            position: index + 1,
            title: task.title,
            body: task.body,
            everyone: task.everyone ?? false,
            people: {
              // In the order they got it, a second apart (`taskPeopleOrder`).
              create: [task.who ?? []].flat().map((key, place, all) => ({
                userId: people[key],
                createdAt: new Date(Date.now() - (all.length - place) * 1000),
              })),
            },
            several: task.several,
            done: task.done ?? false,
            result: task.result,
            due: task.due === undefined ? undefined : day(task.due),
            steps: {
              create: (task.steps ?? []).map((title, place) => ({
                position: place + 1,
                title,
                done: place < (task.ticked ?? 0),
                // Of a task for everyone, each member's own ticks.
                ticks: {
                  create: Object.entries(task.tickedBy ?? {})
                    .filter(([, ticked]) => place < (ticked ?? 0))
                    .map(([key]) => ({ userId: people[key as PersonKey] })),
                },
              })),
            },
          })),
        },
        memberships: {
          create: [
            ...members.map((key) => ({
              userId: people[key],
              status: 'member' as const,
              memberSince: memberSince(key),
              ...(project.byApplication && key !== project.lead && key !== project.creator
                ? decided(reviewer)
                : {}),
            })),
            ...applied.map(([key, answers]) => ({
              userId: people[key],
              status: 'pending' as const,
              applicationAnswers: questions.map((question, index) => ({
                question,
                answer: answers[index] ?? '',
              })),
            })),
          ],
        },
      },
      select: { id: true, tasks: { orderBy: { position: 'asc' }, select: { id: true } } },
    })
    projects[project.slug] = created.id
    await prisma.manager.createMany({
      data: (project.managers ?? []).map((key) => ({ userId: people[key], groupId: created.id })),
    })
    for (const [key, done] of Object.entries(project.done ?? {}) as [PersonKey, number[]][]) {
      await prisma.taskProgress.createMany({
        data: done.map((index) => ({ userId: people[key], taskId: created.tasks[index].id })),
      })
    }
  }

  // What follows a template takes its name, texts and tasks (rule 67), as Boise's project does,
  // its circle's starter project, which everyone who joins the circle is in.
  for (const { slug, follows } of PROJECTS) {
    if (!follows) continue
    await prisma.group.update({
      where: { id: projects[slug] },
      data: { followsId: projects[follows], starter: true },
    })
    await syncFollowers(projects[follows])
  }

  // The conversations (the vault's project ",implement messaging in the hub", Spec 29): what
  // was written in the channels of teams and projects, each in the order of the world, with its
  // threads and its tasks' discussions (Spec 8), whom it mentions and its `@channel` as the hub
  // reads them (Spec 9, 4.3), its reactions, and the hub's own lines (Spec 11), and in the DMs
  // (Spec 5), with their cards (Spec 10); and how far each person has read each, and each thread
  // (Spec 12): up to their own newest message there, but where `READ` says otherwise.
  const channels = { ...teams, ...projects }
  const conversations: Record<string, string> = {}
  for (const slug of new Set([...MESSAGES, ...LINES].map((message) => message.in))) {
    if (!channels[slug]) throw new Error(`No team or project at ${slug} to write in`)
    const { id } = await prisma.conversation.create({ data: { groupId: channels[slug] } })
    conversations[slug] = id
  }
  /** A task of a project of the world, by its title. */
  const taskOf = async (slug: string, title: string) =>
    (
      await prisma.task.findFirstOrThrow({
        where: { groupId: channels[slug], title },
        select: { id: true },
      })
    ).id
  // Who is in a channel (Spec 4.1): of its group's members and its lead, as data/messages.ts
  // has them, whom a message there mentions by name.
  const inChannel: Record<string, Mentionable[]> = {}
  const peopleIn = async (slug: string) =>
    (inChannel[slug] ??= await prisma.user.findMany({
      where: {
        OR: [
          { memberships: { some: { groupId: channels[slug], status: 'member' } } },
          { ledGroups: { some: { id: channels[slug] } } },
        ],
      },
      select: { id: true, name: true },
    }))
  // A thread's first message, by its key: its replies come after it.
  const firsts: Record<string, string> = {}
  for (const message of MESSAGES) {
    const { in: slug, by, at, text, key, task, thread, also } = message
    if (thread && !firsts[thread]) throw new Error(`No thread ${thread} before its reply`)
    const others = (await peopleIn(slug)).filter(({ id }) => id !== people[by])
    const { id } = await prisma.message.create({
      data: {
        conversationId: conversations[slug],
        authorId: people[by],
        text,
        createdAt: written(at),
        threadId: thread && firsts[thread],
        alsoInChannel: also === true,
        taskId: task && (await taskOf(slug, task)),
        // The world writes it only where its writer manages the group.
        atChannel: saysChannel(text),
        mentions: { create: mentionsIn(text, others).map((userId) => ({ userId })) },
        reactions: {
          create: Object.entries(message.reactions ?? {}).flatMap(([emoji, who], index) =>
            who.map((reactor, place) => ({
              userId: people[reactor],
              emoji,
              // In the order of the world, after the message.
              createdAt: new Date(written(at).getTime() + (index * 10 + place + 1) * 60_000),
            })),
          ),
        },
      },
    })
    if (key) firsts[key] = id
    const files = message.files ?? []
    for (const [place, name] of files.entries()) {
      await sendFile(id, people[by], name, new Date(written(at).getTime() - (files.length - place)))
    }
  }
  for (const line of LINES) {
    const task =
      line.line === 'joined'
        ? null
        : await prisma.task.findFirstOrThrow({
            where: { groupId: channels[line.in], title: line.task },
            select: { id: true, title: true, due: true },
          })
    await prisma.message.create({
      data: {
        conversationId: conversations[line.in],
        text: task?.title ?? '',
        createdAt: written(line.at),
        line: line.line,
        // Whom it names: who joined or did the task; of a task past its day, its person, as a
        // mention (`noteOverdue`); of one given, whom to, as a mention (`noteTask`).
        personId: line.line === 'overdue' ? undefined : people[line.by],
        mentions:
          line.line === 'overdue'
            ? { create: { userId: people[line.by] } }
            : line.line === 'given'
              ? { create: { userId: people[line.to] } }
              : undefined,
        taskId: task?.id,
        // The line of a task past its day names that day (Spec 11): the task's own.
        day: line.line === 'overdue' ? task?.due : undefined,
      },
    })
  }
  const pairOf = (one: PersonKey, other: PersonKey) => [one, other].sort().join(' ')
  for (const pair of new Set(DIRECT_MESSAGES.map(({ by, to }) => pairOf(by, to)))) {
    const [firstId, secondId] = pair
      .split(' ')
      .map((key) => people[key as PersonKey])
      .sort()
    const { id } = await prisma.conversation.create({ data: { firstId, secondId } })
    conversations[pair] = id
    for (const { by, to, at, text, about, answers } of DIRECT_MESSAGES.filter(
      (message) => pairOf(message.by, message.to) === pair,
    )) {
      // The feedback it answers, sent an hour before, and resolved as it was answered.
      const feedback =
        answers &&
        (await prisma.feedback.create({
          data: {
            ...answers,
            userId: people[to],
            createdAt: new Date(written(at).getTime() - 3_600_000),
            resolvedAt: written(at),
            resolvedById: people[by],
          },
        }))
      await prisma.message.create({
        data: {
          conversationId: id,
          authorId: people[by],
          text,
          createdAt: written(at),
          aboutGroupId: about && channels[about],
          aboutFeedbackId: feedback?.id,
        },
      })
    }
  }
  const marks = new Map<string, { userId: string; conversationId: string; upTo: Date }>()
  const mark = (key: PersonKey, conversation: string, upTo: Date) =>
    marks.set(`${key} ${conversation}`, {
      userId: people[key],
      conversationId: conversations[conversation],
      upTo,
    })
  const threadMarks = new Map<string, { userId: string; threadId: string; upTo: Date }>()
  const markThread = (key: PersonKey, thread: string, upTo: Date) =>
    threadMarks.set(`${key} ${thread}`, { userId: people[key], threadId: firsts[thread], upTo })
  for (const { in: slug, by, at, key, thread, also } of MESSAGES) {
    // What stands in the channel is read there, a reply in its thread.
    if (!thread || also) mark(by, slug, written(at))
    if (key ?? thread) markThread(by, (key ?? thread)!, written(at))
  }
  for (const { by, to, at } of DIRECT_MESSAGES) mark(by, pairOf(by, to), written(at))
  for (const read of READ) {
    if ('in' in read && read.thread) markThread(read.by, read.thread, written(read.upTo))
    else mark(read.by, 'in' in read ? read.in : pairOf(read.by, read.with), written(read.upTo))
  }
  await prisma.readMark.createMany({ data: [...marks.values()] })
  await prisma.threadRead.createMany({ data: [...threadMarks.values()] })
  // What somebody chose to be emailed of a channel (Spec 16): its row, made where it has none.
  for (const { by, in: slug, line, frequency } of EMAIL_CHOICES) {
    const { id } = await prisma.conversation.upsert({
      where: { groupId: channels[slug] },
      create: { groupId: channels[slug] },
      update: {},
    })
    await prisma.emailSetting.create({
      data: { userId: people[by], conversationId: id, line, frequency },
    })
  }

  // Somebody who wrote in the Asheville group's channel and to Hannah, and deleted their account
  // since (Spec 6, as Simon answered on 2026-12-01): made, written and deleted as the hub deletes,
  // which leaves what they wrote under "Deleted account" and nothing else of them.
  const deleted = await prisma.user.create({
    data: { name: DELETED.name, email: `deleted@${DOMAIN}`, standing: 'member' },
  })
  await prisma.membership.create({
    data: { userId: deleted.id, groupId: channels[DELETED.in], status: 'member' },
  })
  await prisma.message.create({
    data: {
      conversationId: conversations[DELETED.in],
      authorId: deleted.id,
      text: DELETED.text,
      createdAt: written(DELETED.at),
    },
  })
  const [first, second] = [deleted.id, people[DELETED.with]].sort()
  const goodbye = await prisma.conversation.create({ data: { firstId: first, secondId: second } })
  for (const { by, at, text } of DELETED.dm) {
    await prisma.message.create({
      data: {
        conversationId: goodbye.id,
        authorId: by ? people[by] : deleted.id,
        text,
        createdAt: written(at),
      },
    })
  }
  await prisma.readMark.create({
    data: {
      userId: people[DELETED.with],
      conversationId: goodbye.id,
      upTo: written(DELETED.dm.at(-1)!.at),
    },
  })
  await prisma.user.delete({ where: { id: deleted.id } })

  // "Apply to lead a local group", and a vacancy of before v2 that the switch hid.
  await prisma.group.create({
    data: {
      kind: 'vacancy',
      name: LEADING.name,
      slug: LEADING.slug,
      byApplication: true,
      description: LEADING.description,
      commitment: LEADING.time,
      questions: LEADING.questions.join('\n'),
      memberships: {
        create: LEADING.applied.map(([key, answers, community]) => ({
          userId: people[key],
          status: 'pending' as const,
          applicationAnswers: [
            ...LEADING.questions.map((question, index) => ({ question, answer: answers[index] })),
            // The local community it names, as the form keeps it (Spec 15).
            ...(community ? [{ question: COMMUNITY_QUESTION, answer: teamNamed(community) }] : []),
          ],
        })),
      },
    },
  })
  await prisma.group.create({
    data: {
      kind: 'vacancy',
      name: OLD_VACANCY.name,
      slug: OLD_VACANCY.slug,
      byApplication: true,
      hidden: true,
      description: OLD_VACANCY.description,
      commitment: OLD_VACANCY.time,
      memberships: {
        create: OLD_VACANCY.applied.map(([key, applicationText]) => ({
          userId: people[key],
          status: 'pending' as const,
          applicationText,
        })),
      },
    },
  })

  // What waits for the core team, one of each kind (Spec 19), and what was decided.
  const mine = (key: PersonKey) => ({ userId: people[key], senderId: people[key] })
  const accepted = (days: number) => ({
    status: 'accepted' as const,
    createdAt: ago(days + 1),
    decidedAt: ago(days),
    decidedById: admin,
  })
  const trial = (Object.entries(PEOPLE) as [PersonKey, Person][]).filter(
    // Whoever is in their first month applied, but for who came in by a direct link.
    ([, person]) => person.standing === 'trial' && person.about,
  )
  await prisma.request.createMany({
    data: [
      // Applications to the hub: one waits, one was rejected, the trial members' were accepted.
      { kind: 'hub', ...mine('theo'), createdAt: ago(1) },
      {
        kind: 'hub',
        ...mine('victor'),
        status: 'rejected',
        createdAt: ago(4),
        decidedAt: ago(3),
        decidedById: admin,
      },
      ...trial.map(([key, person]) => ({
        kind: 'hub' as const,
        ...mine(key),
        ...accepted(person.days ?? 0),
      })),
      // To become a member, after the trial month: one waits, one was accepted.
      { kind: 'member', ...mine('emily'), createdAt: ago(2) },
      { kind: 'member', ...mine('curtis'), ...accepted(44) },
      // To list a project for everyone, joined by application once it is (rule 63).
      {
        kind: 'listing',
        groupId: projects['a-talk-for-churches-and-civic-clubs'],
        senderId: people.laura,
        byApplication: true,
        createdAt: ago(3),
      },
      // A community's application to become a local group, naming who would lead.
      {
        kind: 'local_group',
        groupId: teams.boise,
        senderId: people.mei,
        leadId: people.mei,
        text: 'Two of us have met every other week since October. We put up 150 stickers downtown, and the library has offered us a room from January.',
        createdAt: ago(2),
      },
    ],
  })

  // Feedback (/feedback, for admins): one of each kind, one of them from an applicant, which the
  // admin replied to by email, with the reply's text kept (the vault's item "let admins reply to
  // feedback by email from the hub", Spec 7), one sent before the form asked its kind (Spec
  // 21.1), and one the admin resolved (rule 18); a report of somebody (since 2026-11-30:
  // messaging has no "Report" of its own), and all but the applicant's answered with "Reply in a
  // DM" where the admin has messaging.
  const question = await prisma.feedback.create({
    data: {
      userId: people.theo,
      kind: 'question',
      text: 'How long does the review usually take? I applied yesterday.',
      page: '/apply',
      createdAt: ago(0),
    },
  })
  await prisma.feedbackReply.create({
    data: {
      id: randomUUID(),
      feedbackId: question.id,
      authorId: admin,
      text: 'Hi Theo,\n\nUsually within a day. One of us reads every application, so on a weekend it can take a little longer.\n\nRenee',
    },
  })
  await prisma.feedback.createMany({
    data: [
      {
        userId: people.curtis,
        kind: 'problem',
        text: 'The flyer from Resources prints with its bottom line cut off on US Letter paper.',
        page: '/resources',
        createdAt: ago(1),
      },
      {
        userId: people.laura,
        kind: 'other',
        text: 'Could Movie night have a list of films that went over well with other groups?',
        page: '/projects/movie-night',
        createdAt: ago(2),
      },
      {
        userId: people.tasha,
        kind: 'report',
        text: 'Someone from another group keeps sending me links to his podcast. Five times since Friday, and I asked him to stop on Saturday.',
        page: '/messages',
        createdAt: ago(3),
      },
      {
        userId: people.walt,
        text: 'Where do I find the sign-up sheet for the county fair?',
        page: '/g/greenville',
        createdAt: ago(20),
      },
      {
        userId: people.laura,
        kind: 'problem',
        text: 'Mark done did nothing the first time I pressed it; the second time it worked.',
        page: '/projects/movie-night',
        createdAt: ago(4),
        resolvedAt: ago(3),
        resolvedById: admin,
      },
    ],
  })

  // Three direct links: one that lets people in, to a project's page, and through which
  // somebody came, who is in that project with it (scripts/world.ts); one an admin ended; one
  // whose last day has passed.
  const workshop = await prisma.directLink.create({
    data: {
      token: 'seed-lobbying-workshop',
      label: 'Lobbying workshop, November',
      groupId: projects['meet-your-representative'],
      lastDay: day(28),
      createdById: admin,
      createdAt: ago(2),
    },
  })
  await prisma.directLink.createMany({
    data: [
      {
        token: 'seed-volunteer-form',
        label: 'Old volunteer form',
        lastDay: day(10),
        endedAt: ago(1),
        createdById: admin,
        createdAt: ago(20),
      },
      {
        token: 'seed-info-session',
        label: 'Local groups info session',
        lastDay: day(-5),
        createdById: admin,
        createdAt: ago(35),
      },
    ],
  })
  await prisma.user.update({
    where: { id: people.isaac },
    data: { directLinkId: workshop.id },
  })
  // Messaging's switch, where it stands: from here on whoever joins something gets the hub's line.
  await noteSwitch()
}
