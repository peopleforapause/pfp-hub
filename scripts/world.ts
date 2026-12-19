// The seed's invented world (the project ",create hub v2", Spec 22): the prototype's, in the
// hub's own shapes, at its later moment: Laura is some weeks in, Marcus has just been
// accepted; with the people around them that the prototype shows in other states or not at
// all (`CAST` in scripts/seed.ts). Nobody here exists: names, texts and Discord names are
// made up. The towns and their ZIP codes are real, so that miles are, and chosen so that the
// states show what they should: the Asheville group (28801), a local circle, is 4 miles
// from Marcus (28806), and Carmen (87102) has no local group or circle within 50
// miles. They are also what the map shows (the vault's task "add a events and groups map"): 24
// members, 23 of them in 14 town areas of nine states and DC and one without a ZIP code (Joy);
// four more who signed up and are not in the hub; two local circles and two local
// groups; Dan and Rosa live in Boise, near its circle and not in it. Its events are those of the calendar's fixture (lib/luma.ts): Renee (20002) is 2
// miles from the rally at the Capitol.
import type { GroupKind, Hours } from '@/generated/prisma/client'
import type { HeardFrom, Interest } from '@/lib/profile'

// The resources that steps, projects and teams link: made up, like every link out of the hub.
const DOCS = {
  local_organizing: 'Local organizing: your first weeks',
  flyering: 'Flyering: where to stand and what to say',
  tabling: 'Running a table',
  signup_sheet: 'Sign-up sheet to print',
  first_event: 'Three first events and how to run them',
  movie_night: 'Movie night: films, licenses, a plan for the evening',
  news_stories: 'AI risk news, November',
  conversation_guide: 'Bringing up AI risk with people you know',
  meeting_guide: 'Meeting your representative',
  meeting_request: 'Meeting request to copy',
  handout: 'One-page handout for lawmakers',
  posting_guide: 'How we post',
  press_list: 'Reporters we have talked to',
  newsletter_plan: 'Newsletter: plan for the next three issues',
  blog_style: 'Blog posts: what we publish',
  comms_handbook: 'Comms team: who does what, and who signs off',
  asheville_notes: 'Asheville circle: meeting notes',
  print_shops: 'Print shops and prices',
} as const
type Doc = keyof typeof DOCS

/** Where a document is. */
const docUrl = (id: Doc) => `https://example.com/docs/${id.replaceAll('_', '-')}`

/** A document as a link in a text, by its title or by `text`. */
const doc = (id: Doc, text: string = DOCS[id]) => `[${text}](${docUrl(id)})`

/** Resources as the hub keeps them: markdown, a link to a line. */
export const docs = (...ids: Doc[]): string => ids.map((id) => `- ${doc(id)}`).join('\n')

export type Resource = { title: string; url: string; description?: string }

/** Documents as resources of the Resources page, by their titles. */
const asResources = (...ids: Doc[]): Resource[] =>
  ids.map((id) => ({ title: DOCS[id], url: docUrl(id) }))

/**
 * The Resources page (P 21): its sections of documents, a line on some, and its one tool.
 */
export const RESOURCE_SECTIONS: { name: string; resources: Resource[] }[] = [
  {
    name: 'Local organizing',
    resources: [
      {
        ...asResources('local_organizing')[0],
        description: 'Start here: the first four weeks of a group',
      },
      ...asResources('flyering', 'tabling', 'first_event', 'movie_night'),
    ],
  },
  {
    name: 'Lobbying',
    resources: asResources('meeting_guide', 'meeting_request', 'handout'),
  },
  { name: 'Talking about AI risk', resources: asResources('conversation_guide', 'news_stories') },
  // The tools have a section of their own below the templates, in code (README, Materials).
]

/**
 * The welcome's text for everyone (the vault's item `make the hub's acceptance email a personal
 * welcome from the admin who accepted`, Spec 9 and 12), as the migration `shared_welcome` wrote
 * it: each seeding writes it again, which a walkthrough's admin may have changed. Its paragraphs.
 */
export const WELCOME_FOR_EVERYONE = [
  'On behalf of the People for a Pause team, welcome. We’re glad to have you onboard. [A sentence about something they wrote in their application.]',
  "I'm here to help you and our other volunteers to play to their strengths and build a movement unlike anything the world has seen before, because we both know the occasion calls for it.",
  "So what now? Please explore our Volunteer Hub. You'll find resources, and projects and teams you can apply to join. Start with “Get started” on the Projects page for the first steps.",
  "We're committed to building this movement as fast as possible, so we're relying on the Hub to give you the interface you need with the community and the projects we're all working on together, but you can reach out to our team if you need anything; you can reply to this email or find me in the Hub. Our events are on our calendar: https://www.luma.com/pfp",
  "Some of us use AI tools; of course, you don't have to, and plenty of what needs doing can be done as well or better without them.",
  'I look forward to us playing our parts together to ensure humanity stays in control of AI.',
  'Speak soon,',
].join('\n\n')

export type Person = {
  name: string
  /** None: a member the core team added by hand, who is on no dot of the map and in no area but the US. */
  zip?: string
  /** Where they stand with the hub, and for whoever is in it the days since they got in. */
  standing: 'signed_up' | 'invited' | 'applied' | 'trial' | 'member'
  days?: number
  /** The application's answers: none for whoever has not applied. */
  hours?: Hours
  interests?: Interest[]
  about?: string
  why?: string
  experience?: string
  /** "Something else", below the interests. */
  other?: string
  event?: string
  /** How they heard about us, which the application asks, and the lines of "Other" and "Web search". */
  heard?: HeardFrom[]
  heardOther?: string
  heardSearch?: string
  /** Their Discord name, once they have connected: Get started's last step, which is optional. */
  discord?: string
  /** Days since their last visit signed in. */
  active?: number
  admin?: true
}

// In the hub: the prototype's people. `days` puts the trial members inside their first month
// but Hannah and Emily, whose month is over.
export const PEOPLE = {
  laura: {
    name: 'Laura Whitfield',
    zip: '28804',
    standing: 'trial',
    days: 19,
    hours: 'from_5_to_10',
    interests: ['local_group', 'events', 'writing', 'lawmakers'],
    discord: 'laura.whitfield',
    about: 'I teach high school biology in Asheville and coach the debate team. Two kids, one dog.',
    why: 'My students ask me what jobs will be left for them and I don’t have an answer. The people building this say themselves that it could go very badly, and they keep going.',
    experience: 'I’ve run school fundraisers and coached debate for nine years. Nothing political.',
    event: 'The welcome call in October',
    heard: ['pauseai'],
    active: 0,
  },
  marcus: {
    name: 'Marcus Ellery',
    zip: '28806',
    standing: 'trial',
    days: 0,
    hours: 'from_2_to_5',
    interests: ['flyering', 'local_group'],
    about: 'Electrician, 14 years in the trade. Moved to West Asheville in 2021.',
    why: 'I read the statement the AI scientists signed about extinction and couldn’t stop thinking about it.',
    experience: 'None. I’ve never done anything like this.',
    active: 0,
  },
  hannah: {
    name: 'Hannah Brandt',
    zip: '28787',
    standing: 'trial',
    days: 31,
    hours: 'from_1_to_2',
    interests: ['local_group', 'events', 'volunteers'],
    discord: 'hannahb_wnc',
    about: 'Retired nurse. I’ve run the volunteer schedule for my church’s food pantry for years.',
    why: 'My grandkids.',
    experience: 'Years of scheduling volunteers at the food pantry.',
    active: 2,
  },
  curtis: {
    name: 'Curtis Odom',
    zip: '28711',
    standing: 'member',
    days: 74,
    hours: 'from_2_to_5',
    interests: ['flyering', 'lawmakers'],
    discord: 'curtis.odom',
    about: 'I own a small HVAC business and served eight years in the Army.',
    why: 'Nobody voted for this. A few companies shouldn’t get to decide it for everybody else.',
    experience: 'I’ve called my congressman’s office a few times. That’s about it.',
    active: 1,
  },
  priya: {
    name: 'Priya Raman',
    zip: '28792',
    standing: 'member',
    days: 58,
    hours: 'from_2_to_5',
    interests: ['design', 'social_media', 'local_group'],
    discord: 'priya_r',
    about:
      'Freelance designer, mostly packaging and print. This is the first time I’ve volunteered for anything political.',
    why: 'I use these tools at work every day and see how fast they get better.',
    experience: 'Posters and packaging for clients. I ran a studio’s Instagram for a year.',
    active: 3,
  },
  walt: {
    name: 'Walt Hensley',
    zip: '29609',
    standing: 'member',
    days: 190,
    hours: 'from_5_to_10',
    interests: ['events', 'lawmakers', 'volunteers'],
    discord: 'walt_hensley',
    about: 'Retired machinist. The Greenville group’s monthly meeting is at my house.',
    why: 'I spent my working life around automation. This is a different thing, and Washington isn’t paying attention.',
    experience:
      'Union steward for twelve years, and I’ve run the group’s market table since spring.',
    active: 0,
  },
  tasha: {
    name: 'Tasha Greene',
    zip: '29650',
    standing: 'member',
    days: 150,
    hours: 'from_2_to_5',
    interests: ['flyering', 'volunteers'],
    discord: 'tasha.g',
    about:
      'Paralegal and mom of three. I keep the Greenville group’s sign-up sheets and send its emails.',
    why: 'I want my kids to grow up in a world where people are still in charge.',
    experience: 'I organized a school board petition in 2023.',
    active: 5,
  },
  diane: {
    name: 'Diane Kowalski',
    zip: '43215',
    standing: 'member',
    days: 210,
    hours: 'over_10',
    interests: ['writing', 'media', 'social_media'],
    discord: 'dianekowalski',
    about: 'Twenty years in newspapers, the last ten as an editor.',
    why: 'I watched tech hollow out my own industry while nobody stopped to think. This time far more is at stake than newspapers.',
    experience:
      'Twenty years of writing and editing, and I know how a newsroom decides what to cover.',
    active: 0,
  },
  rob: {
    name: 'Rob Mancini',
    zip: '22314',
    standing: 'member',
    days: 120,
    hours: 'over_10',
    interests: ['lawmakers', 'events'],
    discord: 'rob.mancini',
    about: 'Former Hill staffer, now a consultant.',
    why: 'I’ve sat on the other side of these meetings. An office that hears from ten constituents on one issue in a month starts to pay attention.',
    experience: 'Six years on a House member’s staff, two of them taking constituent meetings.',
    active: 9,
  },
  alicia: {
    name: 'Alicia Moreno',
    zip: '85281',
    standing: 'member',
    days: 200,
    hours: 'from_5_to_10',
    interests: ['volunteers', 'events'],
    discord: 'alicia_moreno',
    about: 'I manage volunteers at a food bank for a living and do the same here in the evenings.',
    why: 'My brother works in AI. What he tells me over dinner is why I’m here.',
    experience: 'Managing volunteers is my day job.',
    active: 1,
  },
  caleb: {
    name: 'Caleb Pike',
    zip: '37902',
    standing: 'member',
    days: 95,
    hours: 'from_2_to_5',
    interests: ['writing', 'video', 'social_media'],
    discord: 'calebpike',
    about: 'Journalism grad student. I write, and I cut short videos.',
    why: 'The researchers keep saying they’re worried, and almost nobody I know has heard them say it.',
    experience:
      'The student paper, a year at a local TV station, and a YouTube channel nobody watches.',
    active: 4,
  },
  mei: {
    name: 'Mei Zhao',
    zip: '83702',
    standing: 'member',
    days: 60,
    hours: 'from_2_to_5',
    interests: ['design', 'flyering'],
    discord: 'mei.zhao',
    about: 'Screen printer with my own shop. I made the first batch of stickers for our community.',
    why: 'A customer ordered shirts about AI risk last spring. I read up on it so I’d know what I was printing.',
    experience: 'I print for a living. I’ve never organized anything.',
    active: 6,
  },
  emily: {
    name: 'Emily Rourke',
    zip: '83706',
    standing: 'trial',
    days: 33,
    hours: 'from_1_to_2',
    interests: ['local_group', 'flyering'],
    discord: 'emily.rourke',
    about: 'Stay-at-home mom, used to teach middle school.',
    why: 'I heard a talk about it at my library and signed up that night.',
    experience: 'The PTA, and ten years in a classroom.',
    active: 12,
  },
  // In the hub near the Boise circle and not in it: its page's "Hub members nearby" (rule 69).
  dan: {
    name: 'Dan Okafor',
    zip: '83704',
    standing: 'member',
    days: 45,
    hours: 'from_2_to_5',
    interests: ['lawmakers', 'events'],
    about: 'Civil engineer at the county. I run the youth soccer league on weekends.',
    why: 'I build things that have to be safe before anyone uses them. Nobody asks that of AI.',
    active: 3,
  },
  rosa: {
    name: 'Rosa Delgado',
    zip: '83709',
    standing: 'trial',
    days: 6,
    hours: 'from_1_to_2',
    interests: ['flyering', 'social_media'],
    about: 'Nursing student at Boise State.',
    why: 'A friend sent me the statement the scientists signed.',
    active: 1,
  },
  greg: {
    name: 'Greg Sandoval',
    zip: '53703',
    standing: 'member',
    days: 230,
    hours: 'from_5_to_10',
    interests: ['local_group', 'events', 'lawmakers'],
    discord: 'greg_sandoval',
    about: 'Software developer. The Madison group started in my living room.',
    why: 'I work with these models. I don’t think anyone knows how to control what comes after them, the people building it included.',
    experience: 'I started the Madison group and have led it for a year.',
    active: 2,
  },
  ruth: {
    name: 'Ruth Lindqvist',
    zip: '53590',
    standing: 'member',
    days: 180,
    hours: 'from_1_to_2',
    interests: ['events', 'volunteers'],
    discord: 'ruth.lindqvist',
    about: 'Librarian. I keep the Madison group’s calendar and bring the coffee.',
    why: 'Patrons ask me about AI every week now, and most of what they’ve heard is advertising.',
    experience: 'I run the library’s event calendar.',
    active: 16,
  },
  darnell: {
    name: 'Darnell Whitaker',
    zip: '28202',
    standing: 'member',
    days: 85,
    hours: 'from_2_to_5',
    interests: ['lawmakers', 'events'],
    discord: 'pastor.darnell',
    about: 'Pastor of a small church. I’ve met with my congressman’s staff twice about AI.',
    why: 'We are stewards of what we’re given. Building something we can’t control is not stewardship.',
    experience:
      'Two meetings with my congressman’s staff, and thirty years of getting people to show up on Sunday.',
    active: 3,
  },
  nadia: {
    name: 'Nadia Haddad',
    zip: '37601',
    standing: 'trial',
    days: 12,
    hours: 'from_2_to_5',
    interests: ['volunteers', 'events'],
    discord: 'nadia_h',
    about: 'ER nurse on nights, so I’m mostly online at odd hours.',
    why: 'I’ve read enough to be worried and not enough to explain it well. I’d like to get better at that.',
    experience: 'None yet.',
    active: 0,
  },

  // Beyond the prototype's people: the states it shows with Laura before she was accepted, and
  // what it does not show (Spec 22).
  carmen: {
    name: 'Carmen Ortiz',
    zip: '87102',
    standing: 'trial',
    days: 0,
    hours: 'from_2_to_5',
    interests: ['lawmakers', 'writing'],
    about: 'I keep the books for three restaurants in Albuquerque.',
    why: 'My son studies computer science. He told me what his professors say when the door is closed.',
    experience: 'I wrote letters to the editor about the school budget, years ago.',
    heard: ['friend'],
    active: 0,
  },
  olivia: { name: 'Olivia Hartman', zip: '74103', standing: 'signed_up' },
  theo: {
    name: 'Theo Lindgren',
    zip: '55802',
    standing: 'applied',
    hours: 'from_2_to_5',
    interests: ['flyering', 'events'],
    about: 'I drive a delivery route out of Duluth and have my afternoons free.',
    why: 'A coworker showed me a video of one of these systems lying to its own testers.',
    experience: 'I put up posters for a union drive once.',
    event: 'The march in Minneapolis',
    heard: ['friend', 'event', 'web_search'],
    heardSearch: 'ai protest duluth',
  },
  victor: {
    name: 'Victor Hale',
    zip: '89101',
    standing: 'signed_up',
    hours: 'over_10',
    interests: ['social_media'],
    about: 'Crypto trader and podcaster.',
    why: 'AI is the biggest trade of the decade and I want to be early.',
    experience: 'Forty thousand followers.',
    heard: ['social_media', 'other'],
    heardOther: 'A trading forum',
  },
  isaac: { name: 'Isaac Brennan', zip: '29601', standing: 'trial', days: 2, active: 1 },
  gloria: {
    name: 'Gloria Simmons',
    zip: '53711',
    standing: 'invited',
    hours: 'from_1_to_2',
    about: 'Retired school secretary. I bake for the Madison group’s meetings.',
    why: 'I have six grandchildren.',
    other: 'Whatever the group needs. I’m good on the phone.',
  },
  // Answered the onboarding before the switch, and was let in without applying, as everyone
  // who had was on 2026-11-29: what that onboarding asked is his profile, not the interests.
  peter: {
    name: 'Peter Novak',
    zip: '29615',
    standing: 'trial',
    hours: 'from_2_to_5',
    about: 'Machine operator at the tire plant, on second shift.',
    why: 'I’ve watched robots take over half my line. This is the same thing for everybody at once.',
    other: 'Handing out flyers at the plant gate.',
  },
  // A member without a ZIP code, as whoever the core team added by hand has none: the map asks
  // her for one, and has her in the US's numbers and last in its list of people alone.
  joy: {
    name: 'Joy Pruitt',
    standing: 'member',
    days: 160,
    hours: 'from_2_to_5',
    interests: ['events', 'volunteers'],
    discord: 'joy.pruitt',
    about: 'Events coordinator at a hospital foundation. I helped plan the first DC protest.',
    why: 'I plan for a living, and nobody seems to have a plan for this.',
    experience: 'Twelve years of galas, fun runs and donor dinners.',
    active: 1,
  },
  renee: {
    name: 'Renee Calloway',
    zip: '20002',
    standing: 'member',
    days: 240,
    hours: 'over_10',
    interests: ['volunteers', 'events', 'local_group'],
    discord: 'renee.calloway',
    about: 'Organizing director at People for a Pause.',
    why: 'I organized for unions for fifteen years. This is the one fight I can’t imagine losing and going home.',
    experience: 'Fifteen years of organizing.',
    active: 0,
    admin: true,
  },
} as const satisfies Record<string, Person>

export type PersonKey = keyof typeof PEOPLE

/**
 * A team's role (rule 53): its name, its text, who of the team's members holds it (none: it is
 * open), whether it is open to more people while held (`several`), and whether they apply for it,
 * where they would else claim it (`byApplication`; rule 73), with the applications that wait.
 */
export type Role = {
  name: string
  text: string
  holders?: readonly PersonKey[]
  several?: boolean
  byApplication?: boolean
  applied?: readonly (readonly [PersonKey, string])[]
}

/** A role's text under the four headings a new role's form starts with (lib/manage.ts). */
const roleText = (about: string, reportsTo: string, objectives: string, resources: string) =>
  [
    `## About the role\n\n${about}`,
    `## Reports to\n\n${reportsTo}`,
    `## Accountabilities and objectives\n\n${objectives}`,
    `## Resources and people to know\n\n${resources}`,
  ].join('\n\n')

export type Team = {
  slug: string
  name: string
  kind: Extract<GroupKind, 'local_community' | 'local_group' | 'national_team' | 'sub_team'>
  /** Of a sub-team, its parent's address, which stands before it here (rule 76). */
  parent?: string
  /** Its description: the first paragraph is the line on its card. */
  description: string
  /** A local team's town, and the ZIP code its miles are counted from. */
  place?: string
  zip?: string
  /** What its members read. */
  resources?: string
  /** Who created a community; who leads a group or a national team. Each is a member. */
  creator?: PersonKey
  lead?: PersonKey
  members: readonly PersonKey[]
  /** Accepted from an application, and not yet made team members (P 17.4). */
  trial?: readonly PersonKey[]
  /** Whose applications wait, each with what they wrote. */
  applied?: readonly (readonly [PersonKey, string])[]
  /** Its roles (rule 53); most teams have none. */
  roles?: readonly Role[]
  events?: readonly Event[]
  /** The photo across the head of its page (rule 74): a file of `public/photos`. */
  photo?: string
}

/**
 * An event of a project or a team (rule 71; since 2026-12-10): its title, its day by the days
 * from today (none: an event without a day, such as a weekly call; before today: one that has
 * passed, which no page shows), the time it starts as one line says it, where it is as one line
 * says it (since 2026-12-12), and its link.
 */
export type Event = {
  title: string
  inDays?: number
  time?: string
  location?: string
  link?: string
}

export const TEAMS: readonly Team[] = [
  {
    slug: 'asheville',
    name: 'Asheville circle',
    kind: 'local_community',
    description:
      'For anyone in or near Asheville. We’re four people so far and are planning our first movie night.',
    place: 'Asheville, NC',
    zip: '28801',
    resources: docs('asheville_notes', 'first_event'),
    creator: 'laura',
    members: ['laura', 'hannah', 'curtis', 'priya'],
  },
  {
    slug: 'greenville',
    name: 'Greenville for a Pause',
    kind: 'local_group',
    description:
      'We meet on the first Tuesday of the month and run a table at the Saturday market downtown.\n\n### What we do\n\nA table at the downtown market every Saturday morning, a meeting on the first Tuesday of the month at Walt’s house, and a visit to our representative’s district office every few months.\n\n### Who should join\n\nAnyone within reach of Greenville who can come to the meeting most months. Walt calls everyone who joins.',
    place: 'Greenville, SC',
    zip: '29609',
    lead: 'walt',
    // Peter applied before the switch, from outside the hub; his application waited until local
    // groups were joined with one click (2026-11-28), which made him a team member, a day before
    // he was let in.
    members: ['walt', 'tasha', 'peter'],
    // One ahead, one without a day, and one that has passed, which no page shows.
    events: [
      { title: 'Monthly meeting at Walt’s', inDays: 9, time: '7 pm ET' },
      {
        title: 'Saturday market table',
        time: 'Saturdays, 8 to 11 am',
        location: 'Saturday Market, Main Street',
        link: 'https://example.com/greenville-market',
      },
      { title: 'District office visit', inDays: -4, time: '2 pm ET' },
    ],
  },
  {
    slug: 'madison',
    name: 'Madison for a Pause',
    kind: 'local_group',
    description:
      'We meet once a month and visit our representatives’ district offices together.\n\n### What we do\n\nWe meet on the second Thursday of the month, and go to our representatives’ district offices in twos and threes.\n\n### Who should join\n\nPeople in or near Madison who can make the monthly meeting. You don’t need any experience.',
    place: 'Madison, WI',
    zip: '53703',
    lead: 'greg',
    // Gloria was accepted into the group before the switch: invited, and not yet in the hub.
    members: ['greg', 'ruth', 'gloria'],
    // One that somebody outside the hub holds, who shows to the group's own people alone.
    roles: [
      {
        name: 'Meeting host',
        text: 'Books the room at the library for the second Thursday, sends the reminder the week before, and opens the meeting.',
        holders: ['ruth'],
      },
      {
        name: 'Treasurer',
        text: 'Keeps the coffee fund and the receipts for what we print.',
        holders: ['gloria'],
      },
    ],
  },
  {
    slug: 'boise',
    name: 'Boise circle',
    kind: 'local_community',
    description:
      'Started in October. So far we’ve put up stickers around downtown, and we’re looking for a place to meet indoors this winter.',
    place: 'Boise, ID',
    zip: '83702',
    creator: 'mei',
    members: ['mei', 'emily'],
  },
  {
    slug: 'comms',
    name: 'Comms team',
    kind: 'national_team',
    // A video of PauseAI's own as a paragraph of its own, with a title, as "Add a video" writes it:
    // a player on the team's page (lib/videos.ts).
    description:
      'We write and publish what People for a Pause says in public: social media, the newsletter, blog posts and pitches to reporters.\n\n[The why and how of a pause](https://youtu.be/udDZDFlZW8U)\n\n### What we do\n\nA post on our accounts most days, the newsletter once a month, a blog post every few weeks, and answers to the reporters who write to us.\n\n### Who should apply\n\nPeople who write, edit, design or cut video and have two hours a week or more. You don’t need to have done it for a living. New team members start with short pieces that someone else edits.',
    resources: docs('comms_handbook', 'posting_guide'),
    photo: 'dc-banner-painting-wide.jpg',
    lead: 'diane',
    members: ['diane', 'caleb', 'laura'],
    trial: ['laura'],
    applied: [['priya', 'I’d like to design for the accounts. I can do two posts a week.']],
    // One that one person holds, and that person a second; one that two hold, the lead and a
    // trial team member, open to more people; two that are open, one of which members claim and
    // one by application, for which one waits.
    roles: [
      {
        name: 'Press officer',
        text: roleText(
          'Answers the reporters who write to us, and pitches our stories to local and national outlets.',
          'Diane, who leads the Comms team.',
          '- Every reporter gets an answer within a day.\n- One pitch a week to an outlet that has not covered us yet.\n- Nothing goes out in our name that Diane has not read.',
          `- ${doc('press_list')}\n- ${doc('comms_handbook')}\n- Whoever edits the newsletter, for what we are about to publish.`,
        ),
        holders: ['caleb'],
      },
      {
        name: 'Video editor',
        text: roleText(
          'Cuts the short videos for our accounts: clips from talks and protests, with captions.',
          'Diane.',
          '- Two clips a month, each under a minute.',
          `- ${doc('posting_guide')}`,
        ),
        holders: ['caleb'],
      },
      {
        name: 'Newsletter editor',
        text: roleText(
          'Plans each issue of the monthly newsletter, edits what comes in, and sends it.',
          'Diane.',
          '- An issue on the first Thursday of the month.\n- Each piece read by a second person before it goes out.',
          `- ${doc('newsletter_plan')}\n- The [Newsletter](/projects/newsletter) project, where each issue’s tasks are.`,
        ),
        holders: ['diane', 'laura'],
        several: true,
      },
      {
        name: 'Designer',
        text: roleText(
          'Makes the images for our posts and the newsletter’s header, in our colors and typefaces.',
          'Diane.',
          '- Two images a week for the accounts.',
          `- ${doc('posting_guide')}`,
        ),
      },
      {
        name: 'Social media manager',
        text: roleText(
          'Runs our accounts: a post most days, and answers to the people who write to them.',
          'Diane.',
          '- A post on each account most days.\n- Replies within a day.',
          `- ${doc('posting_guide')}\n- The Press officer, for anything a reporter asks there.`,
        ),
        byApplication: true,
        applied: [
          [
            'laura',
            'I run our school’s accounts and answer every parent who writes. I could post on weekday evenings.',
          ],
        ],
      },
    ],
  },
  // A sub-team of the Comms team (rule 76; since 2026-12-18): its lead Caleb, Diane, who leads
  // Comms and holds its one role, and one application, from Hannah, who is in neither; Laura is
  // in Comms and not in it.
  {
    slug: 'social-media',
    name: 'Social media',
    kind: 'sub_team',
    parent: 'comms',
    description:
      'We run our accounts: a post most days, short clips from talks and protests, and answers to everyone who writes to us.\n\n### Who should join\n\nPeople who like posting and can check the accounts on a few evenings a week. Caleb shows you how we write a post.',
    lead: 'caleb',
    members: ['caleb', 'diane'],
    roles: [
      {
        name: 'Community manager',
        text: roleText(
          'Answers everyone who comments on our posts or writes to our accounts.',
          'Caleb, who leads Social media.',
          '- Every comment and message answered within a day.',
          `- ${doc('posting_guide')}`,
        ),
        holders: ['diane'],
      },
    ],
    applied: [
      ['hannah', 'I post for my church’s accounts every week and could take two evenings.'],
    ],
    events: [{ title: 'Posting plan for the New York rally', inDays: 3, time: '7 pm ET' }],
  },
  {
    slug: 'community-engagement',
    name: 'Community engagement team',
    kind: 'national_team',
    description:
      'We welcome new volunteers, answer their questions and help local groups get going.\n\n### What we do\n\nWe host the weekly welcome call, answer questions on Discord and by email, and check in with new local groups in their first weeks.\n\n### Who should apply\n\nPeople who like talking to strangers and answer messages within a day. An hour or two a week is enough to start. If you’ve looked after volunteers, a club or a congregation, you know most of it already.',
    lead: 'alicia',
    members: ['alicia', 'tasha', 'nadia'],
    trial: ['nadia'],
    applied: [
      [
        'laura',
        'I started the Asheville group three weeks ago and would like to help others do the same.',
      ],
      ['hannah', 'I’ve scheduled volunteers for years. I could take the welcome emails.'],
    ],
  },
]

/**
 * A project's task, with its how-to (Spec 14.1). A task for people: one that is done with where
 * its result is (the vault's project ",get protest project template live on the hub", Spec
 * 11); `who` has it, one person or several, in the order they got it, and several people can
 * claim it where it says `several` (rule 45). A task for everyone (`everyone`; until 2026-12-10
 * a quest's step, Spec 14.2), which each member does for themselves, its steps too (`tickedBy`;
 * since round 2 of the vault's item "consider revamping projects so it's not project level
 * quest vs collab but task level").
 */
export type Task = {
  title: string
  body?: string
  who?: PersonKey | readonly PersonKey[]
  several?: true
  done?: true
  result?: string
  /** Its steps, of which the first `ticked` are ticked. */
  steps?: readonly string[]
  ticked?: number
  /** The day it is due, so many days from today. */
  due?: number
  everyone?: true
  /** Of a task for everyone, how many of its first steps each of its members ticked. */
  tickedBy?: Partial<Record<PersonKey, number>>
}

export type Project = {
  slug: string
  name: string
  /** Its first paragraph is the line on its card. */
  description: string
  /** The time it takes. */
  time: string
  team?: string
  creator?: PersonKey
  /** A project by application, of before v2: its lead, named by an admin. */
  lead?: PersonKey
  byApplication?: true
  questions?: readonly string[]
  listed?: true
  /** Its place among the recommended projects. */
  recommended?: number
  template?: true
  /** A template's line on its card in Resources: what it is a template for. */
  templateLine?: string
  /** A template that every new local circle gets a project of (rule 67). */
  forNewCircles?: true
  /**
   * The template it follows, by its address, whose name, texts and tasks it takes, as the one
   * a local circle gets does (rule 67): what the entry says of them counts for nothing.
   */
  follows?: string
  ended?: 'done' | 'cancelled'
  enrolls?: 'everyone'
  hidden?: true
  resources?: string
  tasks?: readonly Task[]
  members?: readonly PersonKey[]
  /** Of its members, those whom whoever manages it made its managers (rule 29). */
  managers?: readonly PersonKey[]
  applied?: readonly (readonly [PersonKey, readonly string[]])[]
  /** Who has done which of its tasks for everyone, by their places among its tasks, from 0. */
  done?: Partial<Record<PersonKey, readonly number[]>>
  events?: readonly Event[]
  /** The photo across the head of its page (rule 74): a file of `public/photos`. */
  photo?: string
}

const LUMA = 'https://lu.ma/peopleforapause'

export const PROJECTS: readonly Project[] = [
  {
    slug: 'get-started',
    name: 'Get started',
    description: 'The first things to do in the hub.',
    time: 'About 1 hour',
    listed: true,
    enrolls: 'everyone',
    tasks: [
      // Each button's link stands at the end of its how-to, unless the how-to had it already,
      // as the migration tasks_one_format left those of production.
      {
        title: 'RSVP to an event',
        everyone: true,
        body: `Every week we meet new volunteers on a video call. You introduce yourself and say why you care, we tell you what People for a Pause does, and we take one action together. Workshops and local meetups are on the same calendar.\n\nPick a date on Luma and RSVP. If you’ve been to one of our events already, mark this done.\n\n[See our events](${LUMA})`,
      },
      {
        title: 'Get started with local organizing',
        everyone: true,
        body: '1. Open [Teams](/teams). “Get started with local organizing” stands on top, with the local groups and circles within 30 miles of you.\n2. Join one of them. If there is none, start a local circle: it takes a minute, and people who sign up near you will find it.',
      },
      {
        title: 'Find a project or a team',
        everyone: true,
        body: 'Look through [the national projects](/projects/browse) you can join. Some of a project’s tasks everyone does; others one of you, or a few, take on. The national teams are in [Teams](/teams): Comms and Community engagement.\n\nJoin a project or apply to a team, then mark this done.',
      },
      {
        title: 'Write to your members of Congress',
        everyone: true,
        body: '1. Open ControlAI’s tool and enter your address. It finds your representative and your two senators.\n2. It drafts the message for you. Add a sentence in your own words: personal messages count more.\n3. Sign and send. Their staff log your position and brief the lawmaker.\n\n[Open act.controlai.org](https://act.controlai.org/)',
      },
    ],
    // Everyone is in it. The members are through; of the trial members each as far as they are.
    done: {
      laura: [1, 2],
      hannah: [0, 1],
      emily: [0],
      nadia: [0, 2],
      isaac: [0],
      curtis: [0, 1, 2, 3],
      priya: [0, 1, 2, 3],
      walt: [0, 1, 2, 3],
      tasha: [0, 1, 2, 3],
      diane: [0, 1, 2, 3],
      rob: [0, 2, 3],
      alicia: [0, 1, 2, 3],
      caleb: [0, 2, 3],
      mei: [0, 1, 2, 3],
      greg: [0, 1, 2, 3],
      ruth: [0, 1, 3],
      darnell: [0, 2, 3],
      joy: [0, 1, 2, 3],
      renee: [0, 1, 2, 3],
    },
  },
  // The template that every local circle started from now on gets a project of (rule 67): the
  // circles of the world are older, and only Boise has one, as `npm run copy-template` gives it.
  {
    slug: 'template-local-organizing',
    name: 'Getting started with local organizing',
    description: 'What to do first in your local circle.',
    time: 'About 1 hour',
    template: true,
    templateLine: 'Template for a new local circle’s first weeks.',
    forNewCircles: true,
    tasks: [
      {
        title: 'Read the guide',
        everyone: true,
        body: `${doc('local_organizing', 'The guide')} says what a new local circle does in its first weeks, and in what order.`,
      },
      {
        title: 'Start your group chat',
        everyone: true,
        body: '1. Start a group chat where your people already are: WhatsApp, Signal, or email.\n2. Invite your friends, and the people near you on the [Map](/map).\n3. Put the chat’s link into your community’s resources, so that whoever joins finds it.',
      },
      {
        title: 'Create your first team project',
        everyone: true,
        body: '1. Open your community’s page in [Teams](/teams) and choose “Create team project”.\n2. Pick a template, like Flyering or Movie night. It brings the tasks and their how-tos.\n3. Split the tasks among you.',
      },
    ],
  },
  // Boise's, which follows that template (rule 67): its members are in it, and admins alone manage it.
  {
    slug: 'getting-started-boise',
    name: 'Getting started with local organizing',
    description: '',
    time: '',
    team: 'boise',
    follows: 'template-local-organizing',
    members: ['mei', 'emily'],
  },
  {
    slug: 'talk-to-friends',
    name: 'Talk to friends about AI risk news',
    description:
      'A workshop on bringing up AI risk with people you know, then three conversations.',
    time: '3 hours',
    listed: true,
    recommended: 1,
    tasks: [
      {
        title: 'Pick a news story',
        everyone: true,
        body: `1. Open ${doc('news_stories', 'this month’s list of stories')}.\n2. Pick one you could bring up at dinner, such as a new model or something a lab’s own researchers said.\n3. Read it, and write down in one sentence why it worries you.`,
      },
      {
        title: 'Talk to three friends',
        everyone: true,
        // A video's link typed alone on a line of a paragraph, without a title: a player there.
        body: `Think of three people you’ll see or call this week. Bring up your story with each, and ask what they make of it before you say what you think. ${doc('conversation_guide', 'The conversation guide')} has questions that help.\n\nNot sure how to put it? This is how we explain it:\nhttps://youtu.be/ZHxJwv4TdJo\n\nIf one of them wants to do something, send them our signup link.`,
      },
      {
        title: 'Report back',
        everyone: true,
        body: 'Tell us in the discussion below who you talked to and how they reacted. What people answered goes into the next workshop.',
      },
    ],
    members: ['curtis', 'tasha', 'ruth'],
    done: { curtis: [0, 1, 2], tasha: [0] },
    // The workshop that was its first task until the migration tasks_one_format.
    events: [
      {
        title: 'Workshop: bringing up AI risk news',
        inDays: 15,
        time: '8 pm ET',
        link: `${LUMA}/talk-to-friends`,
      },
    ],
  },
  {
    slug: 'meet-your-representative',
    name: 'Meet your representative',
    description: 'Ask for a meeting with your member of Congress or their staff, and go.',
    time: '4–6 hours over a few weeks',
    listed: true,
    recommended: 2,
    tasks: [
      {
        title: 'Read the resources',
        everyone: true,
        body: `1. Read ${doc('meeting_guide', 'the meeting guide')}. It covers who you’ll meet in a district office and what to ask for.\n2. Read ${doc('handout', 'the one-page handout')}, which you’ll leave behind.`,
      },
      {
        title: 'Ask for a meeting',
        everyone: true,
        body: `1. Find your representative on [house.gov](https://www.house.gov/representatives/find-your-representative), and their district office on their website.\n2. Send ${doc('meeting_request', 'the meeting request')}, as a constituent, with two or three dates.\n3. If nobody has answered after a week, call the office and ask for the scheduler.`,
      },
      {
        title: 'Go to the meeting',
        everyone: true,
        body: '1. Go with one or two other constituents if you can. The [Map](/map) shows who lives near you.\n2. Say who you are and why you care, then make the ask from the meeting guide.\n3. Leave the handout, and ask who in the office handles AI policy.',
      },
      {
        title: 'Report back',
        everyone: true,
        body: 'Tell us in the discussion below who you met, what they said, and what they asked you for. We log every meeting and follow up with the office.',
      },
    ],
    // Isaac came in by the direct link that leads here, and is in it with that (rule 49).
    members: ['laura', 'darnell', 'rob', 'greg', 'isaac'],
    done: { laura: [0, 1], darnell: [0, 1, 2, 3], rob: [0, 1, 2], greg: [0] },
  },
  // The Comms team's areas are its projects, and Social media is a sub-team of it, with its own.
  {
    slug: 'weekly-posts',
    name: 'Weekly posts',
    description: 'Posts for our accounts, every week.',
    time: '2–3 hours a week',
    team: 'social-media',
    creator: 'caleb',
    tasks: [
      {
        title: 'Answer the comments on Monday’s post',
        who: 'diane',
        done: true,
        result:
          'All answered. The two questions worth a post of their own are in the team’s channel.',
      },
      { title: 'Draft next week’s five posts', who: 'caleb' },
      {
        title: 'Cut a 30-second clip from the Senate hearing',
        body: '1. Find the moment a senator asks about superhuman AI in the hearing’s video.\n2. Cut 30 seconds around it, with captions: most people watch without sound.\n3. Post it in the team’s channel, where Diane looks at it before it goes out.',
      },
    ],
    members: ['diane', 'caleb'],
    resources: docs('posting_guide'),
  },
  {
    slug: 'media-outreach',
    name: 'Media outreach',
    description: 'Pitching reporters and answering their requests.',
    time: '2–3 hours a week',
    team: 'comms',
    creator: 'diane',
    tasks: [
      { title: 'Pitch the Greenville market table to the local paper', who: 'diane' },
      { title: 'List the tech and politics reporters at 20 regional papers' },
      { title: 'Write a press release that local groups can fill in' },
    ],
    members: ['diane'],
    resources: docs('press_list'),
  },
  {
    slug: 'newsletter',
    name: 'Newsletter',
    description: 'The monthly email to everyone who signed up.',
    time: '3–4 hours a month',
    team: 'comms',
    creator: 'diane',
    tasks: [
      {
        title: 'Send the November issue',
        who: 'diane',
        done: true,
        result: 'https://example.com/newsletter/november',
      },
      {
        title: 'Write the volunteer story for the December issue',
        who: 'laura',
        due: 6,
        body: `1. Ask a volunteer who did something for the first time this month, a table or a meeting with an office, for ten minutes on the phone.\n2. Write 300 words, in their words where you can, with a photo if they have one.\n3. ${doc('newsletter_plan', 'The plan for the next three issues')} says what else goes into December’s.`,
      },
      {
        title: 'Collect December’s events from the local groups',
        who: 'caleb',
        steps: ['Asheville', 'Greenville', 'Boise'],
        ticked: 1,
        due: 3,
      },
      {
        title: 'Proofread the December issue',
        body: 'The draft is in the team’s channel from December 5. Check names, dates and links, and say there when you are through.',
        several: true,
      },
    ],
    members: ['diane', 'caleb', 'laura'],
    resources: docs('newsletter_plan'),
  },
  {
    slug: 'blog-posts',
    name: 'Blog posts',
    description: 'Longer pieces for the website.',
    time: '4–5 hours a post',
    team: 'comms',
    creator: 'diane',
    tasks: [
      { title: 'Write up what three district offices told our volunteers', who: 'caleb' },
      { title: 'Find a volunteer to write about their first table' },
    ],
    members: ['caleb'],
    resources: docs('blog_style'),
  },
  // One project each of the Community engagement team, the Greenville group and the
  // Asheville group.
  {
    slug: 'welcome-calls',
    name: 'Welcome calls',
    description:
      'The weekly video call where new volunteers introduce themselves and take one action together.',
    time: '1–2 hours a week',
    team: 'community-engagement',
    creator: 'alicia',
    tasks: [
      { title: 'Host this week’s call', who: 'alicia' },
      { title: 'Write to everyone who came last week', who: 'nadia' },
      {
        title: 'Host the call on December 2',
        body: '1. Open the call at 7:55 pm ET; its link is in the team’s channel.\n2. Greet people as they come in, and ask each to say in a sentence who they are and why they came.\n3. Take one action together: everyone writes to their members of Congress, from Get started.',
      },
    ],
    members: ['alicia', 'nadia'],
  },
  {
    slug: 'saturday-market-table',
    name: 'Saturday market table',
    description: 'Our table at the downtown market, every Saturday morning.',
    time: '3 hours on a Saturday',
    team: 'greenville',
    creator: 'walt',
    tasks: [
      {
        title: 'Print 200 flyers',
        who: 'tasha',
        done: true,
        result: 'In the box with the sign, at Walt’s.',
      },
      { title: 'Staff the table on November 21', who: 'walt' },
      {
        title: 'Staff the table on November 28',
        body: 'From 8 to 11 am. Pick up the table, the sign and the flyers from Walt on Friday evening, and bring the sign-up sheet back to him.',
      },
    ],
    members: ['walt', 'tasha'],
    resources: docs('tabling', 'signup_sheet'),
  },
  {
    slug: 'movie-night',
    name: 'Movie night',
    description: 'A film and a talk afterwards, for people who haven’t heard of us yet.',
    time: 'One evening, and some planning',
    photo: 'dc-crowd-wide.jpg',
    team: 'asheville',
    creator: 'laura',
    tasks: [
      {
        title: 'Pick the film and get the license to show it',
        who: 'hannah',
        done: true,
        result:
          'The film and its license are in [our folder](https://example.com/folders/movie-night).',
      },
      {
        title: 'Book a room',
        who: 'laura',
        due: -5,
        body: `A library, a church hall or a café with a screen. Ask for 30 to 50 seats on an evening in the second half of the month, and whether you may bring snacks. ${doc('movie_night', 'The movie night guide')} lists what else to ask.`,
      },
      { title: 'Design the poster', who: 'priya' },
      {
        title: 'Put up 30 posters',
        body: 'Libraries, cafés, campus boards, laundromats. Ask before you put one up, and write down where, so that they come down after the evening.',
        who: ['laura'],
        several: true,
      },
      { title: 'Bring a projector and snacks' },
      // A task for everyone among tasks for people (the vault's item "consider revamping
      // projects so it's not project level quest vs collab but task level"), due like any.
      {
        title: 'Invite two friends',
        everyone: true,
        due: 8,
        body: 'Ask two people who haven’t heard of us yet to come along. Send them a photo of the poster: it says the rest.',
        steps: [
          'Pick two friends',
          'Send each a photo of the poster',
          'Tell them the day and the room',
        ],
        tickedBy: { laura: 3, hannah: 1 },
      },
    ],
    members: ['hannah', 'laura', 'priya'],
    managers: ['priya'],
    done: { laura: [5] },
    resources: docs('movie_night'),
    // The evening itself, and the call that plans it, which has no day.
    events: [
      { title: 'Movie night', inDays: 12, time: '7 pm ET', location: 'Pack Memorial Library' },
      {
        title: 'Planning call',
        time: 'Tuesdays, 8 pm ET',
        location: 'Online',
        link: 'https://example.com/calls/movie-night',
      },
    ],
  },
  // A volunteer's own: listed, joined by application, with questions; two applications wait.
  {
    slug: 't-shirts-and-stickers',
    name: 'T-shirts and stickers',
    description:
      'Design and order our first run of merch.\n\nLocal groups keep asking for shirts to wear at tables. We want three designs, a vote, and one order that every team can add to.',
    time: 'A few hours in all',
    creator: 'mei',
    byApplication: true,
    questions: [
      'What would you like to do in this project?',
      'Have you designed or ordered merch before?',
    ],
    listed: true,
    tasks: [
      {
        title: 'Get quotes from two print shops',
        who: 'mei',
        done: true,
        result: `Both quotes are in ${doc('print_shops', 'Print shops and prices')}.`,
      },
      { title: 'Draw three shirt designs to vote on', who: 'priya' },
      {
        title: 'Set up the order form',
        body: `One form for every local group: sizes, how many of each, and where to ship. ${doc('print_shops', 'Print shops and prices')} has what a shirt costs at each.`,
      },
    ],
    members: ['mei', 'priya'],
    applied: [
      [
        'curtis',
        ['Hand them out at the Asheville table.', 'No, but I’ve ordered shirts for my crew.'],
      ],
      [
        'tasha',
        ['Take the orders from the local groups.', 'I ordered the Greenville group’s banner.'],
      ],
    ],
    resources: docs('print_shops'),
  },
  // One that waits to be listed: only its creator and whoever has its address see it.
  {
    slug: 'a-talk-for-churches-and-civic-clubs',
    name: 'A talk for churches and civic clubs',
    description: 'Twenty minutes on AI risk that any of us can give at a church or a club lunch.',
    time: 'A few evenings',
    creator: 'laura',
    tasks: [
      {
        title: 'Write the first draft of the talk',
        who: 'laura',
        body: 'Twenty minutes for people who have never heard of AI risk: what the companies say they are building, why that worries us, and one thing anyone can do. Read it aloud once, and cut what you stumble over.',
      },
      { title: 'Ask a pastor and a Rotary chair what their people would ask', who: 'hannah' },
      { title: 'Make a one-page handout to leave behind' },
    ],
    members: ['laura', 'hannah'],
  },
  // Two that have ended.
  {
    slug: 'a-flyer-for-county-fairs',
    name: 'A flyer for county fairs',
    description: 'One page for fair booths, with room for a local group’s name and meeting time.',
    time: 'A few hours in all',
    creator: 'walt',
    listed: true,
    tasks: [
      {
        title: 'Write the text',
        who: 'tasha',
        done: true,
        result: 'https://example.com/docs/fair-flyer-text',
      },
      {
        title: 'Lay it out',
        who: 'priya',
        done: true,
        result: '[The flyer, ready to print](https://example.com/docs/fair-flyer)',
      },
      {
        title: 'Try it at the Greenville market',
        who: 'walt',
        done: true,
        result: '40 handed out, 6 signed up. What people asked is in the group chat.',
      },
    ],
    members: ['walt', 'tasha', 'priya'],
    ended: 'done',
  },
  {
    slug: 'senate-hearing-phone-bank',
    name: 'Senate hearing phone bank',
    description: 'Calls to the committee members’ offices in the week before the hearing.',
    time: 'An hour a week',
    creator: 'rob',
    byApplication: true,
    listed: true,
    tasks: [
      {
        title: 'Write the call script',
        who: 'rob',
        done: true,
        result: '[The call script](https://example.com/docs/call-script)',
      },
      { title: 'Collect the offices’ phone numbers', who: 'darnell' },
      { title: 'Find ten callers' },
    ],
    members: ['rob', 'darnell'],
    ended: 'cancelled',
  },
  // What "Create from template" copies (Spec 14.4): they stand in no list, and Resources has
  // them as cards for admins, each with its line.
  {
    slug: 'template-flyering',
    name: 'Flyering',
    description: 'An hour or two with flyers where people walk slowly.',
    time: 'An hour or two',
    template: true,
    templateLine: 'Template for a team’s first hour of flyering.',
    tasks: [
      {
        title: 'Pick a place and a time',
        body: 'Where people walk slowly and have a minute: a farmers market, a campus at lunch, outside a library. Saturday mornings work best.',
        steps: ['Walk past two places at the hour you would go', 'Pick one, and a Saturday'],
      },
      {
        title: 'Make the flyer and print 50',
        body: 'The flyer creator on [Resources](/resources) puts your team’s name and next meeting on our flyer. A print shop charges about 10 cents a page.',
      },
      {
        title: 'Hand them out',
        body: 'Two of you, for an hour. One sentence and a flyer: “We’re asking Congress to stop the race to superhuman AI.” Don’t argue, and thank everyone.',
      },
      {
        title: 'Write down what people asked',
        body: 'Right after, while you remember: the questions, what worked, how many flyers went. Post it in your team’s channel.',
      },
    ],
    resources: docs('flyering'),
  },
  {
    slug: 'template-tabling',
    name: 'Tabling',
    description: 'A table at a market, a library or a campus, with flyers and a sign-up sheet.',
    time: 'A morning',
    template: true,
    templateLine: 'Template for a table at a market, a library or a campus.',
    tasks: [
      {
        title: 'Ask for a spot',
        body: 'Markets and libraries have a form for it, a campus wants a student group to invite you. Ask two weeks ahead.',
      },
      {
        title: 'Print flyers and the sign-up sheet',
        body: `50 flyers from the flyer creator on [Resources](/resources), and ${doc('signup_sheet', 'the sign-up sheet')}.`,
      },
      { title: 'Bring a table and a sign' },
      {
        title: 'Staff the table',
        body: 'Two people at a time, in shifts of two hours. Ask passers-by one question: “Have you heard that AI companies want to build superhuman AI?”',
      },
      {
        title: 'Write to everyone on the sheet',
        body: 'Within two days: thank them, and invite them to your next meeting.',
      },
    ],
    resources: docs('tabling'),
  },
  {
    slug: 'template-movie-night',
    name: 'Movie night',
    description: 'A film and a talk afterwards, for people who haven’t heard of us yet.',
    time: 'One evening, and some planning',
    template: true,
    templateLine: 'Template for a film and a talk, for people new to us.',
    tasks: [
      {
        title: 'Pick the film and get the license to show it',
        body: `${doc('movie_night', 'The movie night guide')} lists films that start a good conversation, and where to get a license for a public showing.`,
      },
      {
        title: 'Book a room',
        body: 'A library, a church hall or a café with a screen. Ask for 30 to 50 seats, and whether you may bring snacks.',
      },
      { title: 'Design the poster' },
      {
        title: 'Put up 30 posters',
        body: 'Libraries, cafés, campus boards, laundromats. Ask before you put one up.',
      },
      { title: 'Bring a projector and snacks' },
    ],
    resources: docs('movie_night'),
  },
  // What is hidden stays hidden (Spec 13): a project that is not ready, for its lead and admins.
  {
    slug: 'campus-groups',
    name: 'Campus groups',
    description:
      'Start a People for a Pause group at your college: a table at the fair, a talk, a petition.',
    time: '2–3 hours a week, for a semester',
    lead: 'rob',
    byApplication: true,
    listed: true,
    hidden: true,
    members: ['rob'],
  },
]

/**
 * A message in the channel of the team or project at `in` (the vault's project ",implement
 * messaging in the hub", Spec 29), by one of its people, or by somebody who manages it without
 * being in it. `at`: so many days ago, at that hour of the clock in the East; or, of what was
 * written today, so many minutes ago. Of a thread's first message, `key` names it to its replies,
 * and `task` is its project's task, by its title, whose discussion it begins (M 8); of a reply,
 * `thread` is that key, and `also` says that it was sent to the channel too. Whom it mentions is
 * its text's, as the hub reads it (M 9: @ and a name only one of the channel's people has), and
 * so is its `@channel`, which only whoever manages its group writes here (M 4.3); `reactions`,
 * who put which emoji on it, in that order; `files`, the files sent with it, by name, whose bytes
 * scripts/seeding.ts has (`FILES`; rule 70).
 */
export type Message = {
  in: string
  by: PersonKey
  at: readonly [days: number, clock: string] | number
  text: string
  key?: string
  task?: string
  thread?: string
  also?: true
  reactions?: Readonly<Record<string, readonly PersonKey[]>>
  files?: readonly string[]
}

// The conversations (Spec 29): the messaging prototype's, written onto the seed's own people
// and groups, which are not the prototype's. The Asheville group's channel stands for its
// Raleigh group's, Movie night's, a project of that group, for its rally's (Laura, who created
// it, for Keisha, who leads the rally; Hannah for Dana, a member of both; Marcus, just accepted
// and in no team, for Tom; Renee for Renee, the admin), and Meet your representative's, a
// project anybody joins, for its week of calls. Written as four people plan an evening: short
// and uneven. Each kind of thing a channel holds besides plain messages comes with the item that
// builds it, here and in scripts/seeding.ts. Movie night has two tasks' discussions, one of whose
// replies went to the channel too, as the prototype's rally has, and Laura's `@channel`, as its
// lead's; the Asheville group's newest asks Hannah by name, and a link stands in its oldest;
// Renee, the admin, writes `@channel` where she manages without being in it, with the handout as a
// file, and Walt sends a photo of his sign; some messages have reactions. The hub's lines are
// LINES, below.
export const MESSAGES: readonly Message[] = [
  // Movie night, the Asheville group's first event.
  {
    in: 'movie-night',
    by: 'hannah',
    at: [8, '19:42'],
    key: 'film',
    task: 'Pick the film and get the license to show it',
    text: 'Watched two of the films from the guide over the weekend. The documentary is the better one but it’s two hours. The other is 84 minutes and I think people will actually stay to talk after.',
  },
  {
    in: 'movie-night',
    by: 'laura',
    at: [8, '20:05'],
    thread: 'film',
    text: '84 minutes. On a weeknight nobody stays for a discussion after two hours',
  },
  {
    in: 'movie-night',
    by: 'hannah',
    at: [6, '10:12'],
    text: 'License is done, $115 for one public showing, good through January. The file and the receipt are in our folder.',
    reactions: { '🙏': ['laura', 'priya'] },
  },
  {
    in: 'movie-night',
    by: 'laura',
    at: [6, '10:30'],
    text: 'Thank you!! I’ll pay you back at the next meeting',
  },
  {
    in: 'movie-night',
    by: 'laura',
    at: [5, '16:48'],
    text: 'Rooms: the library’s community room is free but they close at 8. St. Mark’s has a hall with a screen for $40, open till 10.',
  },
  { in: 'movie-night', by: 'laura', at: [5, '16:49'], text: 'I lean St. Mark’s' },
  {
    in: 'movie-night',
    by: 'priya',
    at: [5, '17:20'],
    text: 'St. Mark’s. An 84 minute film that starts at 6:30 leaves no time to talk if we’re out by 8',
  },
  {
    in: 'movie-night',
    by: 'hannah',
    at: [5, '18:02'],
    text: 'I know the woman who books the hall at St. Mark’s, she’s at the food pantry on Thursdays. I’ll ask about a weeknight',
  },
  {
    in: 'movie-night',
    by: 'hannah',
    at: [3, '12:15'],
    text: 'She can give us the Thursday after next or the Tuesday after that. She needs to know by Friday.',
  },
  {
    in: 'movie-night',
    by: 'laura',
    at: [3, '12:40'],
    text: 'Thursday. I’ll call her tomorrow',
    reactions: { '👍': ['hannah', 'priya'] },
  },
  {
    in: 'movie-night',
    by: 'priya',
    at: [2, '21:07'],
    key: 'poster',
    task: 'Design the poster',
    text: 'First go at the poster is in the folder. Two versions, one with a still from the film and one with just type. Tell me which before I spend more time on either',
  },
  {
    in: 'movie-night',
    by: 'laura',
    at: [2, '21:30'],
    thread: 'poster',
    text: 'The type one. The still looks like a horror movie',
  },
  {
    in: 'movie-night',
    by: 'hannah',
    at: [1, '08:55'],
    thread: 'poster',
    text: 'Agree with Laura. Can the time be bigger? I couldn’t read it from across my kitchen',
  },
  {
    in: 'movie-night',
    by: 'priya',
    at: [1, '09:20'],
    thread: 'poster',
    also: true,
    text: 'ha, fair. Bigger time, and the address on its own line',
  },
  {
    in: 'movie-night',
    by: 'laura',
    at: 95,
    text: '@channel Talked to her, Thursday is ours if I drop off the $40 by Friday.\n\nWho can bring a projector? Mine died in June',
    reactions: { '🎉': ['priya', 'hannah'] },
  },
  {
    in: 'movie-night',
    by: 'hannah',
    at: 40,
    text: 'Curtis has one from his shop, I’ll ask him tonight',
  },

  // The Asheville group.
  {
    in: 'asheville',
    by: 'laura',
    at: [9, '20:10'],
    text: 'Notes from Tuesday are in the doc: https://docs.google.com/document/d/1mBq7Ashev1lle/edit\n\nShort version: movie night is our first event, and we meet again in two weeks at my place',
  },
  {
    in: 'asheville',
    by: 'curtis',
    at: [9, '20:31'],
    text: 'Can’t do Tuesdays in December, service calls run late. Any other night works',
  },
  { in: 'asheville', by: 'laura', at: [9, '20:40'], text: 'Wednesday then?' },
  {
    in: 'asheville',
    by: 'curtis',
    at: [9, '20:44'],
    text: 'Wednesday’s good',
    reactions: { '👍': ['laura', 'priya'] },
  },
  {
    in: 'asheville',
    by: 'priya',
    at: [4, '21:14'],
    text: 'The paper has a piece today on the data center they want to build out past the airport, with quotes from a bunch of neighbors. Worth writing to any of them?',
  },
  {
    in: 'asheville',
    by: 'hannah',
    at: [4, '21:40'],
    text: 'My neighbor is one of the people they quoted. I’ll ask her on Sunday',
  },
  {
    in: 'asheville',
    by: 'laura',
    at: [3, '09:05'],
    text: 'Yes, but careful how we put it. We’re asking for a pause on frontier AI, we aren’t the anti data center group',
  },
  { in: 'asheville', by: 'priya', at: [3, '09:20'], text: 'fair' },
  {
    in: 'asheville',
    by: 'curtis',
    at: [1, '17:26'],
    text: 'Gave the conversation guide to a customer today while his furnace warmed up. He asked when we meet',
  },
  {
    in: 'asheville',
    by: 'laura',
    at: 180,
    text: 'Tell him Wednesday at 7! @Hannah could you bring the sign-up sheet? I lost ours',
  },

  // Meet your representative, which anybody joins: Renee manages it without being in it.
  {
    in: 'meet-your-representative',
    by: 'renee',
    at: [10, '12:00'],
    text: '@channel The handout has a new version, with a line on the US–China talks. If you printed the old one it still works, the ask is the same.',
    reactions: { '👍': ['darnell', 'rob', 'laura'] },
    files: ['Handout, December.pdf'],
  },
  {
    in: 'meet-your-representative',
    by: 'darnell',
    at: [7, '14:22'],
    text: 'Met with the district director on Tuesday. They had heard of the statement and hadn’t read it. She asked for the handout by email, so bring a paper copy and send it too',
  },
  {
    in: 'meet-your-representative',
    by: 'rob',
    at: [7, '15:01'],
    text: 'Send it the same day. Staff file what’s in their inbox, the paper copy goes in a drawer',
  },
  {
    in: 'meet-your-representative',
    by: 'greg',
    at: [2, '18:30'],
    text: 'Our office in Madison keeps offering a phone call instead of a meeting. Take it or hold out?',
  },
  {
    in: 'meet-your-representative',
    by: 'rob',
    at: [2, '19:02'],
    text: 'Take it, then ask for the meeting at the end of the call. I said yes to a second ask more often than to a first',
  },
  {
    in: 'meet-your-representative',
    by: 'laura',
    at: [1, '16:10'],
    text: 'Sent my request yesterday with three dates. How long did you all wait before you called?',
  },
  {
    in: 'meet-your-representative',
    by: 'darnell',
    at: [1, '16:45'],
    text: 'A week, like the guide says. I called on day eight and had a date that afternoon',
  },

  // The Comms team and its newsletter.
  {
    in: 'comms',
    by: 'diane',
    at: [5, '09:10'],
    text: 'Next week’s posting schedule is in the handbook. Caleb has Monday to Wednesday, I have the rest',
  },
  {
    in: 'comms',
    by: 'caleb',
    at: [5, '09:40'],
    text: 'Got it. The hearing clip is cut, I’ll put it here before it goes out',
  },
  {
    in: 'comms',
    by: 'diane',
    at: [1, '11:05'],
    text: 'A reporter here in Columbus wants to talk to a volunteer who started a group this fall. Laura, would you? Ten minutes on the phone',
  },
  {
    in: 'comms',
    by: 'laura',
    at: [1, '12:30'],
    text: 'Sure. After 4 on weekdays, I teach until then',
  },
  {
    in: 'newsletter',
    by: 'diane',
    at: [4, '10:00'],
    text: 'The draft of the next issue goes up here next Friday. Laura has the volunteer story, Caleb the events',
  },
  {
    in: 'newsletter',
    by: 'caleb',
    at: [3, '15:12'],
    text: 'Asheville’s event is in. Still waiting on Greenville and Boise',
  },
  {
    in: 'newsletter',
    by: 'laura',
    at: [2, '20:45'],
    text: 'I’m talking to Walt in Greenville tomorrow for the volunteer story. He’s run their market table since spring',
  },

  // The Greenville group and its market table.
  {
    in: 'greenville',
    by: 'walt',
    at: [6, '07:50'],
    text: 'Table is on for Saturday, 8 to 11. I have the sign and the flyers. Who’s with me?',
    files: ['The sign.jpg'],
  },
  { in: 'greenville', by: 'tasha', at: [6, '08:15'], text: 'Me until 10, then it’s soccer' },
  {
    in: 'greenville',
    by: 'peter',
    at: [6, '15:02'],
    text: 'I can’t do Saturdays, second shift on Friday runs past midnight. I could hand out flyers at the plant gate if you give me a stack',
  },
  {
    in: 'greenville',
    by: 'walt',
    at: [6, '15:30'],
    text: 'Come by Thursday evening, I’ll have fifty for you',
  },
  {
    in: 'saturday-market-table',
    by: 'tasha',
    at: [2, '12:40'],
    text: 'Printed 200 flyers, they’re in the box with the sign at Walt’s',
  },
  {
    in: 'saturday-market-table',
    by: 'walt',
    at: [2, '13:05'],
    text: 'Thank you. Last Saturday we went through about forty',
  },
]

/**
 * A line the hub wrote itself (the vault's project ",implement messaging in the hub", Spec 11)
 * in the channel of the team or project at `in`: that `by` joined it, or marked its task with
 * the title `task` done, or gave it to `to` (the vault's item "map the hub's triggers and
 * notifications as a flowchart", Decided changes, 1), or that the due day of its task `task`,
 * which `by` has, passed while it was not done, which begins the task's thread where it has
 * none; `at` as a message's.
 */
export type Line = { in: string; by: PersonKey; at: Message['at'] } & (
  | { line: 'joined' }
  | { line: 'done' | 'overdue'; task: string }
  | { line: 'given'; task: string; to: PersonKey }
)

// The prototype's rally has all three kinds: somebody joined, from their town, a task was done,
// and one is past its day (the prototype's "Pitch local press", here Laura's room, due five days
// ago and written the morning after, before what everyone read last there).
export const LINES: readonly Line[] = [
  { in: 'movie-night', line: 'joined', by: 'priya', at: [9, '18:20'] },
  {
    in: 'movie-night',
    line: 'given',
    by: 'laura',
    to: 'priya',
    at: [8, '19:05'],
    task: 'Design the poster',
  },
  {
    in: 'movie-night',
    line: 'done',
    by: 'hannah',
    at: [6, '10:11'],
    task: 'Pick the film and get the license to show it',
  },
  { in: 'movie-night', line: 'overdue', by: 'laura', at: [4, '08:00'], task: 'Book a room' },
]

/**
 * What somebody chose to be emailed of a channel (the vault's project ",implement messaging in
 * the hub", Spec 16), where it is not the default: of the team or project at `in`, its `line`.
 */
export type EmailChoice = {
  by: PersonKey
  in: string
  line: 'mentions' | 'rest'
  frequency: 'soon' | 'daily' | 'never'
}

// As the prototype's Dana did with her national project, Hannah gets nothing else of one.
export const EMAIL_CHOICES: readonly EmailChoice[] = [
  { by: 'hannah', in: 'a-talk-for-churches-and-civic-clubs', line: 'rest', frequency: 'never' },
]

/**
 * A direct message (the vault's project ",implement messaging in the hub", Spec 5), by `by` to
 * `to`; `at` as a channel's message's. Its card (Spec 10): `about`, the team or project at that
 * address it asks about ("Ask a question"); or `answers`, the feedback of `to`'s that an admin
 * answers with it ("Reply in a DM"), sent an hour before and resolved by them as they answered.
 */
export type DirectMessage = {
  by: PersonKey
  to: PersonKey
  at: Message['at']
  text: string
  about?: string
  answers?: { kind: 'question' | 'problem' | 'other'; text: string; page: string }
}

// The prototype's DMs, on the seed's people as its channels are (MESSAGES): Hannah's with
// Laura, with Priya, whose question she has not read yet, and with Renee, who answered with
// "Reply in a DM" what she had asked the team; Laura's with Renee; and the question of Isaac,
// who is in no team nearby, about Movie night, from its "Ask a question", for the prototype's
// Jamal's about the rally.
export const DIRECT_MESSAGES: readonly DirectMessage[] = [
  {
    by: 'renee',
    to: 'hannah',
    at: [17, '11:15'],
    answers: {
      kind: 'question',
      text: 'Is it ok to post our events in local Facebook and Reddit groups, or is that spam? We have a town hall on the 21st and a few people asked how to spread the word. One of the groups here has 40,000 members, and I don’t want us to get banned or to look like we’re pushing ads. Is there a guide for this somewhere?',
      page: '/resources',
    },
    text: 'There is a guide, Social media basics, under Resources. Short version: post once, only in groups you’re actually in, and say who you are.',
  },
  { by: 'hannah', to: 'renee', at: [17, '11:18'], text: 'thank you!!' },
  {
    by: 'laura',
    to: 'renee',
    at: [3, '09:12'],
    text: 'Quick one: can PFP pay Priya back for the posters? $42 at the print shop',
  },
  {
    by: 'renee',
    to: 'laura',
    at: [3, '09:25'],
    text: 'Yes. Have her send me the receipt when she has it',
  },
  {
    by: 'laura',
    to: 'hannah',
    at: [3, '18:02'],
    text: 'hey, still ok to do the posting in local groups? no pressure if not',
  },
  {
    by: 'hannah',
    to: 'laura',
    at: [3, '18:30'],
    text: 'yes! Reddit and Nextdoor this weekend. I’m not on Facebook though',
  },
  { by: 'laura', to: 'hannah', at: [3, '18:33'], text: 'perfect, Curtis can do Facebook' },
  {
    by: 'isaac',
    to: 'laura',
    at: 70,
    about: 'movie-night',
    text: 'Hi, I’m in Greenville and might drive up for the movie night. Is it ok to bring my kids (8 and 11)? And is there parking near St. Mark’s?',
  },
  {
    by: 'priya',
    to: 'hannah',
    at: 25,
    text: 'also, do you have a really big piece of cardboard? I want to try the poster at full size first. could pick it up tomorrow',
  },
]

/**
 * How far one of the world's people has read a conversation (Spec 12), where that is not up to
 * their own newest message there, as for everybody else: up to the message written at `upTo`,
 * in the channel of the team or project at `in`, in its thread `thread` (a first message's
 * key), or in their DM `with` somebody.
 */
export type Read = { by: PersonKey; upTo: Message['at'] } & (
  { in: string; thread?: string } | { with: PersonKey }
)

/**
 * Somebody who wrote in the Asheville group's channel and to Hannah before moving away, and
 * deleted their account since (M 6; Simon, 2026-12-01: "messages stay. account says "deleted
 * account""): the seed makes them, writes what they wrote and Hannah's answer (`by`), and
 * deletes them as the hub does (scripts/seeding.ts), which leaves what they wrote under
 * "Deleted account" and nothing else of them. Nobody signs in as them.
 */
export const DELETED: {
  name: string
  in: string
  at: Message['at']
  text: string
  with: PersonKey
  dm: readonly { by?: PersonKey; at: Message['at']; text: string }[]
} = {
  name: 'Sam Pickett',
  in: 'asheville',
  at: [11, '19:30'],
  text: 'Sorry I missed Tuesday. I got a job in Charlotte and we move at the end of the month, so this is goodbye from me. Good luck with movie night!',
  with: 'hannah',
  dm: [
    { at: [11, '19:41'], text: 'Thank you for the pantry schedule. I’ll miss our Saturdays' },
    {
      by: 'hannah',
      at: [11, '20:15'],
      text: 'We’ll miss you too! Send us a picture of the new place',
    },
  ],
}

// Hannah, for the prototype's Dana: the Asheville group's two newest messages are unread, as
// Priya's DM is, whose question came after the last she wrote to anybody, and Priya's newest
// reply about the poster; Laura's answers she has read, about the film and in their DM. Laura,
// for its Keisha, has Isaac's question unread, and read Renee's answer, as Renee read Hannah's
// thanks.
export const READ: readonly Read[] = [
  { by: 'hannah', in: 'asheville', upTo: [3, '09:20'] },
  { by: 'hannah', in: 'movie-night', thread: 'film', upTo: [8, '20:05'] },
  { by: 'hannah', with: 'laura', upTo: [3, '18:33'] },
  { by: 'laura', with: 'renee', upTo: [3, '09:25'] },
  { by: 'renee', with: 'hannah', upTo: [17, '11:18'] },
]

/**
 * "Apply to lead a local group" (P 18): the vacancy "Start a local group" of before v2, named
 * as the prototype titles its page, with what leading takes and what its application asks. Two
 * applications wait: one from somebody in no local community, and one that names the
 * community its applicant is in (Spec 15).
 */
export const LEADING = {
  slug: 'start-a-local-group',
  name: 'Lead a local group',
  time: '10–15 hours a week',
  description:
    'Leading a local group is a lot of work: expect 10–15 hours a week. You recruit members, run the meetings and a public event every month, and meet with your representatives’ offices.\n\nYou won’t do it alone. Group leads have regular calls with the other leads, and get resources and media support from us. We interview every applicant.\n\nMost groups start as a local circle of three to five people. In your application, tell us where your group would be and who you could start with.',
  questions: [
    'Where would your group be based? (city, town or campus)',
    'Why do you want to lead a local group?',
    'What have you organized or led before? Events, campaigns, clubs, teams at work: anything counts.',
    'Do you know anyone nearby who might start the group with you?',
    'Leading a group takes 10–15 hours a week. Can you commit to that? Tell us about anything that might get in the way.',
    'A link to a public profile of yours, like LinkedIn or social media (optional)',
  ],
  applied: [
    [
      'darnell',
      [
        'Charlotte, around my church in the Plaza Midwood neighborhood.',
        'I already bring people together every week. Half my congregation has asked me about AI this year.',
        'A congregation of 140 for eleven years, and two meetings with my congressman’s staff.',
        'Three members of my church, and a professor at the university who came to our last talk.',
        'Yes. Sundays and Wednesday evenings are taken, the rest I can plan around.',
        '',
      ],
    ],
    [
      'priya',
      [
        'Asheville, with the group we already have.',
        'We’ve had our first movie night. I want us to do more: a table downtown every month, and a visit to our representative’s office.',
        'I ran a design studio of four people for three years.',
        'Laura, Hannah and Curtis, who are in the Asheville group with me.',
        'Yes, from January, when a big client project ends.',
        '',
      ],
      'asheville',
    ],
  ],
} as const satisfies {
  slug: string
  name: string
  time: string
  description: string
  questions: readonly string[]
  /** Who applied, their answers in the order of `questions`, and the community they named. */
  applied: readonly (
    readonly [PersonKey, readonly string[]] | readonly [PersonKey, readonly string[], string]
  )[]
}

/**
 * A vacancy of before v2 that the switch hid (Spec 13.4), with the application that waits in
 * it: the admins decide what becomes of it.
 */
export const OLD_VACANCY = {
  slug: 'media-outreach-lead',
  name: 'Media outreach lead',
  time: '10+ hours a week',
  description:
    'Pitch stories to journalists, write press releases for our events, and prepare our volunteers for interviews.',
  applied: [['diane', 'Twenty years in newspapers. I know who to call.']],
} as const
