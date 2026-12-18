import { readdirSync, readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createGroup, createMembership, createPerson, peopleOf, secondsAgo } from '@/test/factories'
import { historyNaming } from '@/test/history'
import { fileStore } from '@/lib/file-store'
import { added } from '@/lib/manage'
import { hasAnswers, type Answers } from '@/lib/profile'
import {
  changeAnnouncement,
  currentAnnouncements,
  draftAnnouncement,
  getAnnouncement,
  listAnnouncements,
  postAnnouncement,
  postDraft,
  removeDraft,
  setAnnouncementDone,
  takeDownAnnouncement,
} from './announcement'
import { listSignatures } from './agreement'
import { deleteOwnAccount, ownAccount } from './deletion'
import {
  changeLastDay,
  createLink,
  endLink,
  enterByLink,
  findOpenLink,
  isTurnedAway,
  listLinkPages,
  listLinks,
} from './direct-links'
import { canConnectDiscord, discordRolesOf, linkDiscord } from './discord'
import {
  addEvent,
  eventEmailsOf,
  newEventEmails,
  ownEventEmails,
  removeEvent,
  setEventEmails,
  updateEvent,
} from './events'
import {
  countOpenFeedback,
  feedbackToReply,
  listFeedback,
  noteReply,
  setFeedbackResolved,
} from './feedback'
import { addFile, getFile } from './files'
import { getGroup, listGroups } from './groups'
import { getPagePhoto, setPagePhoto } from './page-photos'
import { addPicture, getPicture } from './pictures'
import {
  acceptInvitation,
  applyToHub,
  canTakeOut,
  countHeardFrom,
  decideRequest,
  forgetRejected,
  getSharedWelcome,
  listPastApplications,
  listRequests,
  monthOver,
  requestMembership,
  setOwnWelcome,
  setSharedWelcome,
  takeOut,
  trialMonthOf,
} from './hub'
import {
  addGroup,
  addRole,
  addTask,
  getManaged,
  moveProject,
  moveTask,
  removeGroup,
  removeRole,
  removeTask,
  setJoining,
  setLead,
  updateContent,
  updateRole,
  updateSettings,
  updateTask,
} from './manage'
import {
  addMember,
  addsTo,
  admitAdmin,
  applyTo,
  decide,
  joinOpen,
  leave,
  listAddable,
  listApplications,
  listLeadApplications,
  listMembers,
  listOwnMemberships,
  listWaiting,
  makeTeamMember,
  removeMember,
  setManager,
  undoDecision,
} from './memberships'
import { getMap, nextOnlineEvent } from './map'
import {
  countUnread,
  deleteMessage,
  editMessage,
  feedbackAnswers,
  getChannel,
  getDiscussion,
  getDm,
  getEmailSettings,
  getThread,
  groupMessaging,
  listConversations,
  listEmailSettings,
  listTaskTalks,
  listWatched,
  markRead,
  noteDone,
  noteLeft,
  noteRole,
  noteTask,
  react,
  readEmail,
  sendDm,
  sendMessage,
  setEmailSetting,
} from './messages'
import { getPerson, markActive, noteOpened, type Person } from './people'
import { prisma } from './prisma'
import { getProfile, isNamedShort, listPeople, updateOwnProfile } from './profiles'
import { setOwnDone } from './progress'
import {
  addResource,
  addSection,
  getResources,
  moveResource,
  moveSection,
  removeResource,
  removeSection,
  renameSection,
  updateResource,
} from './resources'
import {
  claimTeamEmails,
  createProject,
  createTemplate,
  endProject,
  getProject,
  giveTaskBack,
  listStarterTemplates,
  listProjects,
  listTeamProjects,
  listEnrolling,
  listOwnTeams,
  listTemplates,
  ownProjectEmails,
  pickStarterTemplates,
  projectEmailsOf,
  reopenProject,
  requestListing,
  setProjectEmails,
  setTaskDone,
  takeTask,
  tickTaskStep,
} from './projects'
import { countAllWaiting, decideGroupRequest, listGroupRequests } from './requests'
import {
  applyForRole,
  claimRole,
  decideOnRole,
  giveRoleBack,
  listRoleApplications,
  withdrawFromRole,
} from './roles'
import { createSignInToken, redeemSignInToken } from './sign-in-links'
import {
  createCommunity,
  createSubTeam,
  getRole,
  getTeam,
  invitedTo,
  listNearby,
  listOwnCommunities,
  listTeams,
  requestLocalGroup,
} from './teams'

// One test per rule of who is in the hub (data/rules.ts, 22 to 28; the project ",create hub
// v2", Spec 6 to 11), on a small world: an admin; a member who leads a local group; and
// people at every standing outside the hub.

const DAY = 86_400_000
const ago = (days: number) => new Date(Date.now() - days * DAY)

const ANSWERS: Pick<
  Answers,
  | 'about'
  | 'whyAiRisk'
  | 'interests'
  | 'experience'
  | 'hours'
  | 'beenToEvent'
  | 'heardFrom'
  | 'heardFromOther'
> = {
  about: 'About me',
  whyAiRisk: 'Why I care',
  interests: ['flyering'],
  experience: 'None',
  hours: 'from_2_to_5',
  beenToEvent: false,
  heardFrom: ['dont_remember'],
  heardFromOther: null,
}

const fresh = async (person: Person) => (await getPerson(person.id))!
const request = (kind: 'hub' | 'member', person: Person) =>
  prisma.request.findUnique({ where: { kind_userId: { kind, userId: person.id } } })

let admin: Person, lead: Person, member: Person
let group: { id: string; slug: string }, open: { id: string; slug: string }
let forEveryoneId: string, taskId: string, ownTaskId: string
let announcementId: number
let draftId: number

beforeEach(async () => {
  admin = await createPerson({ name: 'Admin', isAdmin: true })
  lead = await createPerson({ name: 'Lead' })
  member = await createPerson({ name: 'Member', about: 'About the member' })
  group = await createGroup({
    kind: 'local_group',
    slug: 'iowa-city',
    name: 'Iowa City',
    leadId: lead.id,
    resources: 'For members',
  })
  open = await createGroup({ kind: 'project', byApplication: false, slug: 'calls', name: 'Calls' })
  const forEveryone = await prisma.task.create({
    data: { groupId: open.id, position: 1, title: 'Call', everyone: true },
  })
  forEveryoneId = forEveryone.id
  await createMembership(member.id, group.id, 'member', 'Let me in')
  await createMembership(lead.id, group.id, 'member')
})

/** The whole database, row by row: what a write that is not allowed must leave as it is. */
async function snapshot(): Promise<string> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY tablename`
  const rows = []
  for (const { tablename } of tables) {
    rows.push(
      await prisma.$queryRawUnsafe(
        `SELECT to_jsonb(t)::text AS row FROM "${tablename}" t ORDER BY 1`,
      ),
    )
  }
  return JSON.stringify(rows)
}

describe('rule 22: only whoever is in the hub reads or changes anything of it', () => {
  // Every function of the data-access module that takes the signed-in person, each called as
  // someone who would be allowed everything if they were in the hub: an admin who leads the
  // group, is a member of it and of the open project. What each gives to nobody: null, false,
  // or an empty list.
  const calls: Record<string, (outsider: Person, other: Person) => unknown> = {
    listGroups: (person) => listGroups(person),
    getGroup: (person) => getGroup(person, group.slug),
    listOwnMemberships: (person) => listOwnMemberships(person),
    listMembers: (person) => listMembers(person, group.id),
    listApplications: (person) => listApplications(person, group.id),
    listWaiting: (person) => listWaiting(person),
    joinOpen: (person) => joinOpen(person, 'open-two'),
    admitAdmin: (person) => admitAdmin(person, 'by-application'),
    // Not the group they lead, which nobody applies to: one that is joined by application.
    applyTo: async (person) => {
      const other = await prisma.group.findUniqueOrThrow({ where: { slug: 'by-application' } })
      return applyTo(person, other.id, 'Please')
    },
    decide: async (person, other) => {
      const waiting = await createMembership(other.id, group.id, 'pending')
      return decide(person, waiting.id, 'member')
    },
    undoDecision: async (person) => {
      const mine = await prisma.membership.findFirstOrThrow({
        where: { userId: member.id, groupId: group.id },
      })
      return undoDecision(person, mine.id)
    },
    removeMember: (person) => removeMember(person, group.id, member.id),
    leave: (person) => leave(person, open.slug, 'member'),
    getProfile: (person) => getProfile(person, member.id),
    listPeople: (person) => listPeople(person),
    isNamedShort: (person) => isNamedShort(person),
    // The map of the whole US (rule 54).
    getMap: (person) => getMap(person, { kind: 'us' }),
    // Our next online event, the line below the title of Projects: the fixture's workshop.
    nextOnlineEvent: (person) => nextOnlineEvent(person),
    setOwnDone: (person) => setOwnDone(person, forEveryoneId, true),
    listFeedback: (person) => listFeedback(person),
    countOpenFeedback: (person) => countOpenFeedback(person),
    // The applicant's feedback, which has no messaging: answered by email.
    feedbackToReply: async (person) => {
      const sent = await prisma.feedback.findFirstOrThrow()
      return feedbackToReply(person, sent.id)
    },
    noteReply: async (person) => {
      const sent = await prisma.feedback.findFirstOrThrow()
      return noteReply(person, sent.id, '0b7e4a9e-2d1c-4f7a-9a51-3c6d2f1e8b40', 'Mine')
    },
    // The feedback the applicant sent: one to resolve.
    setFeedbackResolved: async (person) => {
      const sent = await prisma.feedback.findFirstOrThrow()
      return setFeedbackResolved(person, sent.id, true)
    },
    currentAnnouncements: (person) => currentAnnouncements(person, '2026-01-01'),
    listAnnouncements: (person) => listAnnouncements(person),
    getAnnouncement: (person) => getAnnouncement(person, announcementId),
    // The announcement is a task: one to mark done.
    setAnnouncementDone: (person) => setAnnouncementDone(person, announcementId, true),
    postAnnouncement: (person) =>
      postAnnouncement(person, {
        title: 'Mine',
        body: '',
        isTask: false,
        bar: false,
        showUntil: null,
      }),
    changeAnnouncement: (person) => changeAnnouncement(person, announcementId, { title: 'Mine' }),
    takeDownAnnouncement: (person) => takeDownAnnouncement(person, announcementId),
    draftAnnouncement: (person) =>
      draftAnnouncement(person, {
        title: 'Mine',
        body: '',
        isTask: false,
        bar: false,
        showUntil: null,
      }),
    // The draft: one to post, or to delete.
    postDraft: (person) => postDraft(person, draftId),
    removeDraft: (person) => removeDraft(person, draftId),
    getResources: (person) => getResources(person),
    addSection: (person) => addSection(person, 'Mine'),
    renameSection: async (person) => {
      const section = await prisma.resourceSection.findFirstOrThrow()
      return renameSection(person, section.id, 'Mine')
    },
    moveSection: async (person) => {
      const section = await prisma.resourceSection.findFirstOrThrow()
      return moveSection(person, section.id, 1)
    },
    removeSection: async (person) => {
      const section = await prisma.resourceSection.findFirstOrThrow()
      return removeSection(person, section.id)
    },
    addResource: async (person) => {
      const section = await prisma.resourceSection.findFirstOrThrow()
      return addResource(person, {
        sectionId: section.id,
        title: 'Mine',
        url: '/projects',
        description: '',
      })
    },
    updateResource: async (person) => {
      const resource = await prisma.resource.findFirstOrThrow()
      return updateResource(person, resource.id, { title: 'Mine' })
    },
    moveResource: async (person) => {
      const resource = await prisma.resource.findFirstOrThrow()
      return moveResource(person, resource.id, 1)
    },
    removeResource: async (person) => {
      const resource = await prisma.resource.findFirstOrThrow()
      return removeResource(person, resource.id)
    },
    canConnectDiscord: (person) => canConnectDiscord(person),
    linkDiscord: (person) => linkDiscord(person, '333333333333333333', 'me'),
    getManaged: (person) => getManaged(person, { id: group.id }),
    // A project of no team, which moves nowhere: the rule asks first (76).
    moveProject: (person) => moveProject(person, group.id, 'another-group'),
    updateContent: (person) => updateContent(person, group.id, { name: 'Mine now' }),
    // Their own project, which they created and are in (rule 63).
    setJoining: async (person) => {
      const theirs = await prisma.group.findUniqueOrThrow({ where: { slug: 'theirs' } })
      return setJoining(person, theirs.id, true)
    },
    addGroup: (person) => addGroup(person, added('project', true), { ...CONTENT, name: 'Mine' }),
    updateSettings: (person) => updateSettings(person, group.id, { hidden: true }),
    removeGroup: (person) => removeGroup(person, group.id),
    listRequests: (person) => listRequests(person),
    decideRequest: async (person, other) => {
      const waiting = await prisma.request.findFirstOrThrow({ where: { userId: other.id } })
      return decideRequest(person, waiting.id, 'accepted', 'hub')
    },
    listPastApplications: (person) => listPastApplications(person),
    countHeardFrom: (person) => countHeardFrom(person),
    getSharedWelcome: (person) => getSharedWelcome(person),
    setSharedWelcome: (person) => setSharedWelcome(person, 'Mine'),
    setOwnWelcome: (person) => setOwnWelcome(person, 'Mine'),
    canTakeOut: (person) => canTakeOut(person, member.id),
    takeOut: (person) => takeOut(person, member.id),
    requestMembership: (person) => requestMembership(person),
    trialMonthOf: (person) => trialMonthOf(person),
    markActive: (person) => markActive(person, '2026-01-01'),
    createLink: (person) =>
      createLink(person, { label: 'Mine', slug: null, lastDay: '2030-01-01' }),
    listLinks: (person) => listLinks(person),
    listLinkPages: (person) => listLinkPages(person),
    endLink: async (person) => {
      const link = await prisma.directLink.findFirstOrThrow()
      return endLink(person, link.id)
    },
    changeLastDay: async (person) => {
      const link = await prisma.directLink.findFirstOrThrow()
      return changeLastDay(person, link.id, '2099-12-31')
    },
    listProjects: async (person) =>
      Object.values(await listProjects(person))
        .flat()
        .filter(Boolean),
    listTeamProjects: (person) => listTeamProjects(person, group.slug),
    getProject: (person) => getProject(person, open.slug),
    listTemplates: (person) => listTemplates(person),
    listOwnTeams: (person) => listOwnTeams(person),
    createProject: (person) =>
      createProject(person, {
        name: 'Mine',
        description: '',
        list: true,
        byApplication: false,
        template: null,
        team: null,
      }),
    createTemplate: (person) =>
      createTemplate(person, {
        name: 'Mine',
        description: '',
        templateLine: '',
        resources: '',
      }),
    requestListing: (person) => requestListing(person, 'theirs'),
    endProject: (person) => endProject(person, 'theirs', 'done'),
    takeTask: (person) => takeTask(person, taskId),
    giveTaskBack: (person) => giveTaskBack(person, ownTaskId),
    setTaskDone: (person) => setTaskDone(person, ownTaskId, true, 'Here'),
    tickTaskStep: async (person) => {
      const step = await prisma.taskStep.findFirstOrThrow({ where: { taskId: ownTaskId } })
      return tickTaskStep(person, step.id, true)
    },
    listTeams: async (person) =>
      Object.values(await listTeams(person))
        .flat()
        .filter(Boolean),
    getTeam: (person) => getTeam(person, group.slug),
    // Refused to whoever is in a local community anyway: data/teams.test.ts has it for someone
    // outside the hub who is in none.
    createCommunity: (person) => createCommunity(person, { town: 'Mine', description: '' }),
    // A sub-team of the local group they lead (rule 76).
    createSubTeam: (person) => createSubTeam(person, group.slug, { name: 'Mine', description: '' }),
    requestLocalGroup: (person) => requestLocalGroup(person, 'their-community', person.id, 'Mine'),
    listOwnCommunities: (person) => listOwnCommunities(person),
    // A local group they are not in (rule 52).
    invitedTo: (person) => invitedTo(person, 'another-group'),
    // Who lives near a local circle (rule 69).
    listNearby: (person) => listNearby(person, 'a-circle'),
    // The email of a project they created as the group's to its members, and their own setting
    // of such emails (rule 65).
    claimTeamEmails: async (person) => {
      const made = await prisma.group.findUniqueOrThrow({ where: { slug: 'theirs-in-the-group' } })
      return claimTeamEmails(person, made.id)
    },
    projectEmailsOf: (person) => projectEmailsOf(person),
    ownProjectEmails: (person) => ownProjectEmails(person),
    setProjectEmails: (person) => setProjectEmails(person, false),
    // A role of the group they lead (rule 53), which they hold.
    getRole: (person) => getRole(person, group.slug, 'a-role'),
    addRole: (person) =>
      addRole(person, group.id, {
        name: 'Mine',
        description: '',
        holders: [person.id],
        several: false,
      }),
    updateRole: (person) => updateRole(person, 'a-role', { name: 'Mine', holders: [] }),
    removeRole: (person) => removeRole(person, 'a-role'),
    // What they do with the group's roles (rule 73): an open one, theirs, and one by application,
    // for which they and the member wait.
    claimRole: (person) => claimRole(person, 'an-open-role'),
    giveRoleBack: (person) => giveRoleBack(person, 'a-role'),
    applyForRole: (person) => applyForRole(person, 'another-waited-for-role', 'Mine'),
    withdrawFromRole: (person) => withdrawFromRole(person, 'a-waited-for-role'),
    listRoleApplications: (person) => listRoleApplications(person, group.id),
    decideOnRole: (person) => decideOnRole(person, 'an-application', true),
    // Manage and the admins' one list (rules 44 to 48, 51).
    makeTeamMember: (person) => makeTeamMember(person, group.id, member.id),
    // Someone in the hub who is not in it, the admin, to their own project, which they created
    // and would manage (rule 51, since 2026-12-04).
    addsTo: async (person) => {
      const theirs = await prisma.group.findUniqueOrThrow({ where: { slug: 'theirs' } })
      return addsTo(person, theirs.id)
    },
    listAddable: async (person) => {
      const theirs = await prisma.group.findUniqueOrThrow({ where: { slug: 'theirs' } })
      return listAddable(person, theirs.id, 'Admin')
    },
    addMember: async (person) => {
      const theirs = await prisma.group.findUniqueOrThrow({ where: { slug: 'theirs' } })
      return addMember(person, theirs.id, admin.id)
    },
    // A member of the group they lead: as an admin they would make them its lead.
    setLead: (person) => setLead(person, group.id, member.id),
    // A member of the project they are in, themselves: as an admin they would manage it.
    setManager: (person) => setManager(person, open.id, person.id, true),
    listLeadApplications: (person) => listLeadApplications(person),
    addTask: async (person) => {
      const theirs = await prisma.group.findUniqueOrThrow({ where: { slug: 'theirs' } })
      return addTask(person, theirs.id, { title: 'Mine', body: '', people: [person.id] })
    },
    updateTask: (person) => updateTask(person, taskId, { title: 'Mine', people: [person.id] }),
    removeTask: (person) => removeTask(person, taskId),
    moveTask: (person) => moveTask(person, ownTaskId, -1),
    // An event of their own project (rule 71).
    addEvent: async (person) => {
      const theirs = await prisma.group.findUniqueOrThrow({ where: { slug: 'theirs' } })
      return addEvent(person, theirs.id, {
        title: 'Mine',
        day: null,
        time: '',
        location: '',
        link: null,
      })
    },
    updateEvent: async (person) => {
      const event = await prisma.event.findFirstOrThrow()
      return updateEvent(person, event.id, { title: 'Mine' })
    },
    removeEvent: async (person) => {
      const event = await prisma.event.findFirstOrThrow()
      return removeEvent(person, event.id)
    },
    // Whom an event of their own project is emailed to, and their own setting of such emails
    // (rule 72).
    newEventEmails: async (person) => {
      const event = await prisma.event.findFirstOrThrow()
      return newEventEmails(person, event.id)
    },
    eventEmailsOf: (person) => eventEmailsOf(person),
    ownEventEmails: (person) => ownEventEmails(person),
    setEventEmails: (person) => setEventEmails(person, false),
    reopenProject: (person) => reopenProject(person, 'theirs-ended'),
    listEnrolling: (person) => listEnrolling(person),
    // The template, which shows to everyone: as an admin they would pick it for new local circles.
    listStarterTemplates: (person) => listStarterTemplates(person),
    pickStarterTemplates: (person) =>
      pickStarterTemplates(person, 'circles', { 'a-template': true }),
    countAllWaiting: (person) => countAllWaiting(person),
    listGroupRequests: (person) => listGroupRequests(person),
    decideGroupRequest: async (person) => {
      const waiting = await prisma.request.findFirstOrThrow({ where: { kind: 'listing' } })
      return decideGroupRequest(person, waiting.id, 'accepted')
    },
    // Messaging (rules 55 to 57): the channel of the group they lead and are a member of, in
    // which somebody wrote, and a DM with the applicant.
    listConversations: (person) => listConversations(person),
    getChannel: (person) => getChannel(person, group.id),
    sendMessage: (person) => sendMessage(person, group.id, 'Mine'),
    getDm: (person) => getDm(person, member.id),
    sendDm: (person) => sendDm(person, member.id, 'Mine'),
    markRead: async (person) => {
      const written = await prisma.message.findFirstOrThrow({ where: { text: 'Written' } })
      return markRead(person, written.id)
    },
    listWatched: (person) => listWatched(person, group.id),
    getThread: async (person) => {
      const written = await prisma.message.findFirstOrThrow({ where: { text: 'Written' } })
      return getThread(person, group.id, written.id)
    },
    // The hub's line of a task done, of their own task, which they mark done below.
    noteDone: (person) => noteDone(person, ownTaskId),
    // And another line of it, which tells the other person.
    noteTask: (person, other) => noteTask(person, ownTaskId, 'given', [other.id]),
    // And the lines that they left the group, and claimed a role of it.
    noteLeft: (person) => noteLeft(person, group.id),
    noteRole: (person) => noteRole(person, group.id, 'role_claimed', 'Host'),
    // What is done to a message (rule 58): their own in their DM, which they would edit and
    // delete, and the member's in the channel of the group they lead, which they would react to.
    editMessage: async (person) => {
      const theirs = await prisma.message.findFirstOrThrow({ where: { text: 'From me' } })
      return editMessage(person, theirs.id, 'Mine')
    },
    deleteMessage: async (person) => {
      const theirs = await prisma.message.findFirstOrThrow({ where: { text: 'From me' } })
      return deleteMessage(person, theirs.id)
    },
    react: async (person) => {
      const written = await prisma.message.findFirstOrThrow({ where: { text: 'Written' } })
      return react(person, written.id, '👍', true)
    },
    // What they are emailed (M 16 to 19): their settings, of their DM too, and their email.
    listEmailSettings: (person) => listEmailSettings(person),
    getEmailSettings: async (person) => {
      const dm = await prisma.conversation.findFirstOrThrow({ where: { groupId: null } })
      return getEmailSettings(person, [dm.id])
    },
    setEmailSetting: (person) => setEmailSetting(person, { channel: group.id }, 'rest', 'never'),
    readEmail: (person) => readEmail(person, 'their-email'),
    // What the hub's other pages show of it (rule 62): of the group they lead, of the collab they
    // created and of their task there, and the tab's count.
    groupMessaging: (person) => groupMessaging(person, group.id),
    listTaskTalks: async (person) => {
      const theirs = await prisma.group.findUniqueOrThrow({ where: { slug: 'theirs' } })
      return listTaskTalks(person, theirs.id)
    },
    getDiscussion: (person) => getDiscussion(person, ownTaskId),
    countUnread: (person) => countUnread(person),
    // Who answered the applicant's feedback in a DM (rules 18 and 62).
    feedbackAnswers: async (person) => {
      const sent = await prisma.feedback.findFirstOrThrow()
      return feedbackAnswers(person, [sent.id])
    },
    listSignatures: (person) => listSignatures(person),
    // A picture as "Add a picture" sends it, and the one that is there (rule 68).
    addPicture: (person) => addPicture(person, new Uint8Array([0xff, 0xd8, 0xff, 0xe0])),
    getPicture: (person) => getPicture(person, PICTURE_ID),
    // A photo for the page of the group they lead, and the one it has (rule 74).
    setPagePhoto: (person) => setPagePhoto(person, group.id, new Uint8Array([0xff, 0xd8, 0xff])),
    getPagePhoto: (person) => getPagePhoto(person, PICTURE_ID),
    // A file as a message's box uploads it, and their own that is not sent yet (rule 70).
    addFile: (person) => addFile(person, { name: 'Plan.pdf', bytes: new Uint8Array([1, 2, 3]) }),
    getFile: (person) => getFile(person, FILE_ID),
  }
  // What whoever is not in the hub has all the same: their own account (rule 20), their own
  // answers until they are sent (9), the feedback button (18), the way in (23 to 25), and the
  // note of a page they open, each with a test of its own.
  const theirs = [
    'noteOpened',
    'ownAccount',
    'deleteOwnAccount',
    'updateOwnProfile',
    'sendFeedback',
    'applyToHub',
    'acceptInvitation',
    'enterByLink',
    'isTurnedAway',
    // Whoever has signed up signs the volunteer agreement with the application (rule 66).
    'signAgreement',
  ]
  const PICTURE_ID = 'aPictureOfTheHub_12345'
  const FILE_ID = 'aFileOfTheOutsider_123'
  const CONTENT = { name: '', description: '' }
  const NOTHING = [null, false, undefined, 'taken']

  it.each(['signed_up', 'invited', 'applied'] as const)(
    'gives nothing to, and changes nothing for, whoever is %s: a lead, a member, an admin or not',
    async (standing) => {
      const outsider = await createPerson({
        standing,
        isAdmin: true,
        acceptedAt: ago(40),
        ...ANSWERS,
        interests: ['flyering'],
      })
      const other = await createPerson({ name: 'Applicant', standing: 'applied' })
      await prisma.request.create({ data: { kind: 'hub', userId: other.id } })
      await prisma.request.create({
        data: { kind: 'member', userId: member.id, status: 'accepted', decidedAt: new Date() },
      })
      await prisma.directLink.create({
        data: { token: 'a-link', label: 'A link', lastDay: new Date('2030-01-01') },
      })
      await prisma.group.update({ where: { id: group.id }, data: { leadId: outsider.id } })
      await createGroup({ kind: 'project', byApplication: false, slug: 'open-two' })
      await createGroup({ kind: 'local_group', byApplication: false, slug: 'another-group' })
      // A local circle with somebody in the hub near it (rule 69).
      await createGroup({
        kind: 'local_community',
        byApplication: false,
        slug: 'a-circle',
        zip: '28801',
      })
      await createPerson({ zip: '28806', state: 'NC' })
      await createGroup({ kind: 'project', byApplication: true, slug: 'by-application' })
      await createMembership(outsider.id, group.id, 'member')
      await createMembership(outsider.id, open.id, 'member')
      await prisma.role.create({
        data: {
          id: 'a-role',
          groupId: group.id,
          name: 'Host',
          holders: { create: { userId: outsider.id } },
        },
      })
      await prisma.role.createMany({
        data: [
          { id: 'an-open-role', groupId: group.id, name: 'Scout' },
          ...['a-waited-for-role', 'another-waited-for-role'].map((id) => ({
            ...{ id, groupId: group.id, name: 'Treasurer', byApplication: true },
          })),
        ],
      })
      await prisma.roleApplication.createMany({
        data: [
          { id: 'an-application', userId: member.id, text: 'Me' },
          { id: 'their-application', userId: outsider.id, text: 'Mine' },
        ].map((one) => ({ ...one, roleId: 'a-waited-for-role', groupId: group.id })),
      })
      announcementId = (
        await prisma.announcement.create({
          data: {
            title: 'For the hub',
            isTask: true,
            bar: true,
            showUntil: new Date('2030-01-01'),
          },
        })
      ).id
      draftId = (await prisma.announcement.create({ data: { title: 'Not yet', postedAt: null } }))
        .id
      await prisma.sharedWelcome.create({ data: { text: 'Welcome, from all of us.' } })
      await prisma.picture.create({
        data: { id: PICTURE_ID, bytes: new Uint8Array([0xff, 0xd8, 0xff]), type: 'image/jpeg' },
      })
      await prisma.pagePhoto.create({
        data: {
          id: PICTURE_ID,
          groupId: group.id,
          bytes: new Uint8Array([0xff, 0xd8, 0xff]),
          type: 'image/jpeg',
        },
      })
      const ref = await fileStore()!.put(FILE_ID, new Uint8Array([1, 2, 3]), 'application/pdf')
      await prisma.messageFile.create({
        data: { id: FILE_ID, uploaderId: outsider.id, name: 'Plan.pdf', size: 3, ref },
      })
      // What messaging acts on: a message in the channel of the group they lead, and their DM
      // with a member of the hub, with a message of each of the two.
      await prisma.conversation.create({
        data: { groupId: group.id, messages: { create: { authorId: member.id, text: 'Written' } } },
      })
      const [firstId, secondId] = [outsider.id, member.id].sort()
      await prisma.conversation.create({
        data: {
          firstId,
          secondId,
          messages: {
            create: [
              { authorId: member.id, text: 'To you' },
              { authorId: outsider.id, text: 'From me' },
            ],
          },
        },
      })
      // An email of theirs (M 17), holding the member's message to them.
      const toYou = await prisma.message.findFirstOrThrow({ where: { text: 'To you' } })
      await prisma.messageEmail.create({
        data: {
          id: 'their-email',
          userId: outsider.id,
          kind: 'soon',
          items: { create: { userId: outsider.id, messageId: toYou.id, line: 'mentions' } },
        },
      })
      await prisma.feedback.create({
        data: { userId: other.id, kind: 'problem', text: 'It broke', page: '/apply' },
      })
      // Two sections of the Resources page, the first with two resources: something to move.
      await prisma.resourceSection.create({
        data: {
          name: 'For the hub',
          position: 1,
          resources: {
            create: [
              { title: 'A guide', url: 'https://example.com/guide', position: 1 },
              { title: 'Another', url: '/projects', position: 2 },
            ],
          },
        },
      })
      await prisma.resourceSection.create({ data: { name: 'Another', position: 2 } })
      // A project the outsider created and is in, with an open task and one of their own, which
      // has a step; a template; and a local community they are in.
      const theirs = await createGroup({
        kind: 'project',
        byApplication: false,
        listed: false,
        slug: 'theirs',
        creatorId: outsider.id,
      })
      await createMembership(outsider.id, theirs.id, 'member')
      const tasks = await prisma.task.createManyAndReturn({
        data: [
          { groupId: theirs.id, position: 1, title: 'Open' },
          { groupId: theirs.id, position: 2, title: 'Theirs' },
        ],
      })
      taskId = tasks[0].id
      ownTaskId = tasks[1].id
      await prisma.taskPerson.create({ data: { taskId: ownTaskId, userId: outsider.id } })
      await prisma.taskStep.create({ data: { taskId: ownTaskId, position: 1, title: 'A step' } })
      await createGroup({ kind: 'project', template: true, slug: 'a-template' })
      // A project they created as the group's, of which its members were not emailed (rule 65).
      await createGroup({
        kind: 'project',
        byApplication: false,
        slug: 'theirs-in-the-group',
        teamId: group.id,
        creatorId: outsider.id,
      })
      const community = await createGroup({
        kind: 'local_community',
        byApplication: false,
        slug: 'their-community',
        creatorId: outsider.id,
      })
      await createMembership(outsider.id, community.id, 'member')
      // What Manage and the admins' list act on: a trial team member of the group they lead, an
      // event of their project, a project of theirs that has ended, a request to list their
      // project that waits, and their community's application, declined.
      await prisma.membership.updateMany({ where: { userId: member.id }, data: { trial: true } })
      await prisma.event.create({ data: { groupId: theirs.id, title: 'Weekly call' } })
      await createGroup({
        kind: 'project',
        listed: false,
        slug: 'theirs-ended',
        creatorId: outsider.id,
        ended: 'done',
      })
      await prisma.request.createMany({
        data: [
          { kind: 'listing', groupId: theirs.id, senderId: outsider.id },
          {
            kind: 'local_group',
            groupId: community.id,
            senderId: outsider.id,
            leadId: outsider.id,
            status: 'rejected',
            decidedAt: new Date(),
          },
        ],
      })

      for (const [name, call] of Object.entries(calls)) {
        const before = await snapshot()
        const answer = await call(outsider, other)
        const nothing = NOTHING.includes(answer as null) || (answer as unknown[]).length === 0
        expect(nothing, `${name} gave ${JSON.stringify(answer)}`).toBe(true)
        // `decide` and the like made a row to act on first: only what came after counts.
        const made = name === 'decide' ? 1 : 0
        expect(await prisma.membership.count({ where: { status: 'pending' } }), name).toBe(made)
        if (!made) expect(await snapshot(), `${name} changed something`).toBe(before)
        await prisma.membership.deleteMany({ where: { status: 'pending' } })
      }
    },
    // Every function of `data/` with a snapshot of the database after each: near 5 s on CI's
    // runner (2026-12-01), past vitest's default with each function added.
    20_000,
  )

  it('covers every function of the data-access module that takes the signed-in person', () => {
    const taking = /export (?:async )?function (\w+)\(\s*(?:person|viewer): Person\b/g
    const found = readdirSync('data')
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
      .flatMap((file) => [...readFileSync(`data/${file}`, 'utf8').matchAll(taking)])
      .map((match) => match[1])
    // The rules themselves ask no database: they read what they are given.
    const pure = [
      'canManage',
      'managedBy',
      'editsAsMember',
      'editedBy',
      'visibleTo',
      'joinableBy',
      'seesMemberContent',
      // Rules 56 and 57 as a filter on messages, which data/files.ts asks of a file's message.
      'messagesReadBy',
      // Rule 75: the person as the hub treats them while they see it as a member.
      'asMember',
    ]
    expect(found.length).toBeGreaterThan(40)
    expect(found.filter((name) => !pure.includes(name)).sort()).toEqual(
      [...Object.keys(calls), ...theirs].sort(),
    )
  })

  it('gives the same people all of it once they are in the hub', async () => {
    const trial = await createPerson({ standing: 'trial', isAdmin: true })
    expect((await listGroups(trial)).length).toBe(2)
    expect(await getProfile(trial, member.id)).not.toBeNull()
    expect(await listPeople(trial)).toHaveLength(4)
    expect(await getResources(trial)).toEqual([])
    expect(await listWaiting(trial)).toEqual([])
    expect(await listRequests(trial)).toEqual([])
    expect(await listPastApplications(trial)).toEqual([])
  })

  it('notes the day of a visit of whoever is in the hub', async () => {
    await markActive(member, '2026-11-19')
    expect((await fresh(member)).lastActiveOn?.toISOString().slice(0, 10)).toBe('2026-11-19')
  })

  it('notes the pages somebody opens, in the hub or on the way in, and no secret address', async () => {
    const applicant = await createPerson({ standing: 'applied' })
    await noteOpened(member, '/projects/town-halls/2')
    await noteOpened(applicant, '/apply')
    await noteOpened(member, '/join/uLq3mTn0c4Jx7yPz2aBd9eWf')
    await noteOpened(member, '/projects?browse=1')
    const noted = await prisma.pageView.findMany({ orderBy: { id: 'asc' } })
    expect(noted.map(({ userId, path }) => [userId, path])).toEqual([
      [member.id, '/projects/town-halls/2'],
      [applicant.id, '/apply'],
    ])
    expect(Date.now() - noted[0].at.getTime()).toBeLessThan(60_000)
    // A log itself: history has nothing of it.
    expect(await prisma.history.count({ where: { table: 'page_views' } })).toBe(0)
  })

  it('never fails a page for a note it cannot write, and deletes the notes with their person', async () => {
    const gone = await createPerson({ standing: 'trial' })
    await noteOpened(gone, '/projects')
    expect(await deleteOwnAccount(gone)).toBe(true)
    expect(await prisma.pageView.count()).toBe(0)
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(noteOpened(gone, '/projects')).resolves.toBeUndefined()
    expect(logged).toHaveBeenCalledWith('[page view] not noted', expect.anything())
    logged.mockRestore()
    expect(await prisma.pageView.count()).toBe(0)
  })

  it('leaves whoever is not in the hub their own account, to delete', async () => {
    const outsider = await createPerson({ standing: 'applied' })
    await prisma.request.create({ data: { kind: 'hub', userId: outsider.id } })
    expect(await ownAccount(outsider)).toMatchObject({ id: outsider.id, isAdmin: false })
    expect(await deleteOwnAccount(outsider)).toBe(true)
    expect(await getPerson(outsider.id)).toBeNull()
    expect(await prisma.request.count()).toBe(0)
  })
})

describe('rule 23: whoever has signed up applies to the hub, and admins decide', () => {
  let applicant: Person

  beforeEach(async () => {
    applicant = await createPerson({ name: 'Applicant', standing: 'signed_up' })
  })

  it('takes the answers before the application is sent, and nothing while it waits', async () => {
    const heard = { heardFrom: ['pauseai' as const], heardFromOther: null }
    await updateOwnProfile(applicant, {
      ...ANSWERS,
      interests: ['flyering'],
      ...heard,
      wantedWork: 'Calls',
    })
    expect(await fresh(applicant)).toMatchObject({ ...ANSWERS, ...heard, wantedWork: 'Calls' })
    expect(await applyToHub(applicant)).toBe(true)
    await updateOwnProfile(await fresh(applicant), { about: 'Changed', name: 'Somebody else' })
    expect(await fresh(applicant)).toMatchObject({ about: 'About me', name: 'Applicant' })
  })

  it('makes an application that waits, once every answer it requires is there', async () => {
    expect(await applyToHub(applicant)).toBe(false)
    // Every answer but the experience, which is optional (Spec 7); of how they heard about us
    // at least one, and with "Other" its line (Simon, 2026-11-30).
    const lacking: [string, Partial<Answers>][] = [
      ['about', { about: null }],
      ['whyAiRisk', { whyAiRisk: null }],
      ['interests', { interests: [] }],
      ['hours', { hours: null }],
      ['beenToEvent', { beenToEvent: null }],
      ['heardFrom', { heardFrom: [] }],
      ['the line of "Other"', { heardFrom: ['friend', 'other'], heardFromOther: null }],
    ]
    for (const [missing, change] of lacking) {
      const answers = { ...ANSWERS, ...change }
      await prisma.user.update({ where: { id: applicant.id }, data: answers })
      // The page asks `hasAnswers`, the write its own filter: the two say the same.
      expect(hasAnswers(answers), missing).toBe(false)
      expect(await applyToHub(applicant), missing).toBe(false)
    }
    await prisma.user.update({
      where: { id: applicant.id },
      data: { ...ANSWERS, experience: null, heardFrom: ['other'], heardFromOther: 'A newsletter' },
    })
    expect(hasAnswers(await fresh(applicant))).toBe(true)
    expect(await applyToHub(applicant)).toBe(true)
    expect((await fresh(applicant)).standing).toBe('applied')
    expect(await request('hub', applicant)).toMatchObject({
      status: 'pending',
      senderId: applicant.id,
    })
    // Sent, it is not sent again.
    expect(await applyToHub(await fresh(applicant))).toBe(false)
    expect(await prisma.request.count()).toBe(1)
  })

  it('shows the applications to admins alone, with all they say and the address', async () => {
    await prisma.user.update({ where: { id: applicant.id }, data: { ...ANSWERS } })
    await applyToHub(applicant)
    for (const person of [lead, member]) expect(await listRequests(person)).toBeNull()
    expect(await listRequests(admin)).toMatchObject([
      { kind: 'hub', user: { email: applicant.email, ...ANSWERS } },
    ])
  })

  it('lets an admin accept: a trial member from then on', async () => {
    await prisma.user.update({ where: { id: applicant.id }, data: { ...ANSWERS } })
    await applyToHub(applicant)
    const { id } = (await request('hub', applicant))!
    for (const person of [lead, member, await fresh(applicant)]) {
      expect(await decideRequest(person, id, 'accepted', 'hub')).toBeNull()
    }
    // Never by the one click that accepts a request to become a member: by its name alone, from
    // the page that sends the admin's welcome (the vault's item `make the hub's acceptance email
    // a personal welcome from the admin who accepted`, Spec 1, 2).
    expect(await decideRequest(admin, id, 'accepted')).toBeNull()
    expect(await decideRequest(admin, id, 'accepted', 'member')).toBeNull()
    expect((await fresh(applicant)).standing).toBe('applied')
    expect(await request('hub', applicant)).toMatchObject({ status: 'pending', decidedById: null })
    expect(await decideRequest(admin, id, 'accepted', 'hub')).toEqual({
      id,
      kind: 'hub',
      status: 'accepted',
      person: { id: applicant.id, email: applicant.email, name: 'Applicant' },
      decidedAt: (await request('hub', applicant))!.decidedAt,
    })
    const accepted = await fresh(applicant)
    expect(accepted.standing).toBe('trial')
    expect(Date.now() - accepted.acceptedAt!.getTime()).toBeLessThan(5000)
    expect(await request('hub', applicant)).toMatchObject({
      status: 'accepted',
      decidedById: admin.id,
    })
    // Decided, it is not decided again.
    expect(await decideRequest(admin, id, 'rejected')).toBeNull()
    expect((await fresh(applicant)).standing).toBe('trial')
    expect((await listGroups(accepted)).length).toBeGreaterThan(0)
  })

  it('lets an admin reject: signed up again, to apply again in the same row', async () => {
    await prisma.user.update({ where: { id: applicant.id }, data: { ...ANSWERS } })
    await applyToHub(applicant)
    const { id } = (await request('hub', applicant))!
    expect(await decideRequest(admin, id, 'rejected')).toMatchObject({ status: 'rejected' })
    expect((await fresh(applicant)).standing).toBe('signed_up')
    expect(await listGroups(await fresh(applicant))).toEqual([])
    const { decidedAt } = (await request('hub', applicant))!
    expect(await applyToHub(await fresh(applicant))).toBe(true)
    // It waits again, and keeps when and by whom it was rejected (rule 25: `turnedAway`).
    expect(await request('hub', applicant)).toMatchObject({
      id,
      status: 'pending',
      decidedAt,
      decidedById: admin.id,
    })
    expect((await fresh(applicant)).standing).toBe('applied')
    expect(await listRequests(admin)).toMatchObject([{ id }])
    expect(await listPastApplications(admin)).toEqual([])
  })

  it('lets admins alone read and change the welcome’s text for everyone, slots and all', async () => {
    const other = await createPerson({ name: 'Other admin', isAdmin: true })
    // Before any is written (the migration `shared_welcome` writes the first): an empty one.
    expect(await getSharedWelcome(admin)).toBe('')
    for (const person of [lead, member, await fresh(applicant)]) {
      expect(await getSharedWelcome(person)).toBeNull()
      expect(await setSharedWelcome(person, 'Mine')).toBe(false)
    }
    expect(await prisma.sharedWelcome.count()).toBe(0)
    expect(await setSharedWelcome(admin, 'Welcome, [a line about them].')).toBe(true)
    // One text, which every admin reads and any admin changes.
    expect(await getSharedWelcome(other)).toBe('Welcome, [a line about them].')
    expect(await setSharedWelcome(other, 'Welcome!')).toBe(true)
    expect(await getSharedWelcome(admin)).toBe('Welcome!')
    expect(await prisma.sharedWelcome.findMany()).toEqual([{ id: 1, text: 'Welcome!' }])
    // An admin outside the hub is none (rule 22).
    await prisma.user.update({ where: { id: other.id }, data: { standing: 'signed_up' } })
    expect(await getSharedWelcome(await fresh(other))).toBeNull()
    expect(await setSharedWelcome(await fresh(other), 'Mine')).toBe(false)
    expect(await getSharedWelcome(admin)).toBe('Welcome!')
  })

  it('lets each admin use a version of their own, which nobody else changes', async () => {
    const other = await createPerson({ name: 'Other admin', isAdmin: true })
    for (const person of [lead, member, await fresh(applicant)]) {
      expect(await setOwnWelcome(person, 'Mine')).toBe(false)
    }
    expect(await setOwnWelcome(admin, 'I’m Admin, [your role].')).toBe(true)
    expect((await fresh(admin)).welcomeText).toBe('I’m Admin, [your role].')
    expect((await fresh(other)).welcomeText).toBeNull()
    // Null turns it off: theirs is the text for everyone again.
    expect(await setOwnWelcome(await fresh(admin), null)).toBe(true)
    expect((await fresh(admin)).welcomeText).toBeNull()
    // An admin no more as the statement runs: nothing changes.
    const stale = await fresh(other)
    await prisma.user.update({ where: { id: other.id }, data: { isAdmin: false } })
    expect(await setOwnWelcome(stale, 'Mine')).toBe(false)
    expect((await fresh(other)).welcomeText).toBeNull()
  })

  it('takes a decision off the list: it stands among the past applications, newest first', async () => {
    await prisma.user.update({ where: { id: applicant.id }, data: { ...ANSWERS } })
    await applyToHub(applicant)
    const { id } = (await request('hub', applicant))!
    await decideRequest(admin, id, 'accepted', 'hub')
    // A second before the next decision (`secondsAgo`), which the list shows first.
    await prisma.request.update({ where: { id }, data: { decidedAt: secondsAgo(1) } })
    expect(await listRequests(admin)).toEqual([])
    const other = await createPerson({ name: 'Other', standing: 'applied', ...ANSWERS })
    const rejected = await prisma.request.create({ data: { kind: 'hub', userId: other.id } })
    await decideRequest(admin, rejected.id, 'rejected')
    for (const person of [lead, member, await fresh(applicant)]) {
      expect(await listPastApplications(person)).toBeNull()
    }
    // Read with all it says, what was decided, when and by whom; nothing undoes it.
    expect(await listPastApplications(admin)).toMatchObject([
      { status: 'rejected', decidedBy: { id: admin.id }, user: { name: 'Other', ...ANSWERS } },
      { status: 'accepted', decidedBy: { id: admin.id }, user: { email: applicant.email } },
    ])
    // One that waits, a request to become a member, and the applications nobody decided are not among them.
    await prisma.request.create({ data: { kind: 'member', userId: member.id, status: 'accepted' } })
    expect(await applyToHub(await fresh(other))).toBe(true)
    expect((await listPastApplications(admin))?.map(({ id }) => id)).toEqual([id])
  })

  it('counts for admins how people heard about us, with what "Other" and "Web search" say, newest first', async () => {
    const someone = await createPerson({
      name: 'Someone',
      heardFrom: ['friend', 'event', 'web_search'],
      heardFromSearch: 'pause ai',
    })
    // "Web search" with nothing below it is counted, and has no line.
    await createPerson({ name: 'Unsaid', heardFrom: ['web_search'] })
    const before = await createPerson({
      name: 'Before',
      standing: 'applied',
      heardFrom: ['friend', 'other'],
      heardFromOther: 'A flyer',
    })
    await prisma.request.create({
      data: { kind: 'hub', userId: before.id, createdAt: secondsAgo(2) },
    })
    await prisma.request.create({
      data: { kind: 'hub', userId: someone.id, createdAt: secondsAgo(1) },
    })
    const after = await createPerson({
      name: 'After',
      standing: 'applied',
      heardFrom: ['other'],
      heardFromOther: 'A podcast',
    })
    await prisma.request.create({ data: { kind: 'hub', userId: after.id } })
    // Through a direct link, which asks none of it.
    const link = await prisma.directLink.create({
      data: { token: 'counted', label: 'Workshop', lastDay: new Date('2030-01-01') },
    })
    await createPerson({ directLink: { connect: { id: link.id } } })
    for (const person of [lead, member, applicant]) {
      expect(await countHeardFrom(person)).toBeNull()
    }
    const counted = (await countHeardFrom(admin))!
    expect(counted.answered).toBe(4)
    expect(counted.byLink).toBe(1)
    // Every answer, in the application's order, how many picked it.
    expect(Object.fromEntries(counted.picked.map(({ key, count }) => [key, count]))).toEqual({
      friend: 2,
      event: 1,
      news: 0,
      social_media: 0,
      web_search: 2,
      student_group: 0,
      pauseai: 0,
      organization: 0,
      other: 2,
      dont_remember: 0,
    })
    expect(counted.other).toMatchObject([
      { id: after.id, name: 'After', text: 'A podcast' },
      { id: before.id, name: 'Before', text: 'A flyer' },
    ])
    expect(counted.searched).toEqual([
      { id: someone.id, name: 'Someone', text: 'pause ai', appliedAt: expect.any(Date) },
    ])
  })

  it('names whoever an admin took out among them, as rejected, until what they wrote goes', async () => {
    await prisma.user.update({ where: { id: applicant.id }, data: { ...ANSWERS } })
    await applyToHub(applicant)
    const { id } = (await request('hub', applicant))!
    await decideRequest(admin, id, 'accepted', 'hub')
    expect(await takeOut(admin, applicant.id)).toBe(true)
    expect(await listPastApplications(admin)).toMatchObject([{ id, status: 'rejected' }])
    await prisma.request.update({ where: { id }, data: { decidedAt: ago(31) } })
    await forgetRejected()
    expect(await listPastApplications(admin)).toEqual([])
  })
})

describe('rule 24: whoever is invited lets themselves in with one click', () => {
  it('makes whoever is invited a trial member, and nobody else', async () => {
    const invited = await createPerson({ standing: 'invited' })
    for (const standing of ['signed_up', 'applied'] as const) {
      const other = await createPerson({ standing })
      expect(await acceptInvitation(other)).toBe(false)
      expect((await fresh(other)).standing).toBe(standing)
    }
    expect(await acceptInvitation(invited)).toBe(true)
    const inside = await fresh(invited)
    expect(inside.standing).toBe('trial')
    expect(Date.now() - inside.acceptedAt!.getTime()).toBeLessThan(5000)
    // A member stays a member with the day they got in.
    expect(await acceptInvitation(member)).toBe(false)
    expect((await fresh(member)).standing).toBe('member')
  })

  it('invites whoever a lead accepts from outside the hub, their application to the hub settled', async () => {
    const signedUp = await createPerson({ standing: 'signed_up' })
    const applied = await createPerson({ standing: 'applied' })
    await prisma.request.create({ data: { kind: 'hub', userId: applied.id } })
    for (const person of [signedUp, applied]) {
      const waiting = await createMembership(person.id, group.id, 'pending', 'Since before v2')
      expect(await decide(lead, waiting.id, 'member')).not.toBeNull()
      expect((await fresh(person)).standing).toBe('invited')
    }
    expect(await prisma.request.count()).toBe(0)
    // Whoever is in the hub stays what they are; whoever is rejected is not invited.
    const trial = await createPerson({ standing: 'trial' })
    const refused = await createPerson({ standing: 'signed_up' })
    await decide(lead, (await createMembership(trial.id, group.id, 'pending')).id, 'member')
    await decide(lead, (await createMembership(refused.id, group.id, 'pending')).id, 'rejected')
    expect((await fresh(trial)).standing).toBe('trial')
    expect((await fresh(refused)).standing).toBe('signed_up')
  })

  it('invites nobody whom the core team accepts for the vacancy', async () => {
    const vacancy = await createGroup({ kind: 'vacancy', slug: 'start-a-local-group' })
    const person = await createPerson({ standing: 'signed_up' })
    const waiting = await createMembership(person.id, vacancy.id, 'pending')
    expect(await decide(admin, waiting.id, 'member')).not.toBeNull()
    expect((await fresh(person)).standing).toBe('signed_up')
  })

  it('invites a member from outside the hub whom an admin makes its lead', async () => {
    // A member since before v2, whom nobody has let in.
    const person = await createPerson({ standing: 'signed_up' })
    await createMembership(person.id, group.id, 'member')
    expect(await setLead(admin, group.id, person.id)).toBe(true)
    expect((await fresh(person)).standing).toBe('invited')
  })

  it('takes the invitation back with the Undo of the acceptance it stood on', async () => {
    const person = await createPerson({ standing: 'signed_up' })
    const first = await createMembership(person.id, group.id, 'pending')
    const second = await createGroup({ kind: 'national_team', slug: 'comms', leadId: lead.id })
    const other = await createMembership(person.id, second.id, 'pending')
    await decide(lead, first.id, 'member')
    await decide(lead, other.id, 'member')
    expect(await undoDecision(lead, first.id)).not.toBeNull()
    // The other acceptance still carries it.
    expect((await fresh(person)).standing).toBe('invited')
    expect(await undoDecision(lead, other.id)).not.toBeNull()
    expect((await fresh(person)).standing).toBe('signed_up')
    expect(await acceptInvitation(await fresh(person))).toBe(false)
    // An Undo changes nothing for whoever is in the hub.
    const mine = await prisma.membership.findFirstOrThrow({ where: { userId: member.id } })
    await undoDecision(lead, mine.id)
    expect((await fresh(member)).standing).toBe('member')
  })
})

describe('rule 25: a direct link lets in whoever opens it signed in, until it ends', () => {
  const link = (data: { token: string; lastDay?: Date; endedAt?: Date; groupId?: string }) =>
    prisma.directLink.create({
      data: { label: 'A workshop', lastDay: new Date('2099-01-01'), ...data },
    })

  it('lets admins alone make, read and end one', async () => {
    const made = { label: 'Workshop', slug: group.slug, lastDay: '2099-01-01' }
    for (const person of [lead, member]) {
      expect(await createLink(person, made)).toBeNull()
      expect(await listLinks(person)).toBeNull()
    }
    const created = await createLink(admin, made)
    // A second before the next one (`secondsAgo`), which the list shows first.
    await prisma.directLink.update({
      where: { id: created!.id },
      data: { createdAt: secondsAgo(1) },
    })
    await createLink(admin, { label: 'No page', slug: 'no-such-page', lastDay: '2099-01-01' })
    const links = (await listLinks(admin))!
    expect(links).toMatchObject([
      { label: 'No page', group: null, state: 'open', people: [] },
      {
        label: 'Workshop',
        group: { slug: group.slug, leads: true },
        state: 'open',
        lastDay: '2099-01-01',
      },
    ])
    expect(links[0].token).not.toBe(links[1].token)
    expect(links[1].token.length).toBeGreaterThanOrEqual(22)
    for (const person of [lead, member]) expect(await endLink(person, created!.id)).toBe(false)
    expect(await endLink(admin, created!.id)).toBe(true)
    expect(await endLink(admin, created!.id)).toBe(false)
    expect((await listLinks(admin))![1]).toMatchObject({ state: 'ended' })
  })

  it('leads on to a team or a project that takes people, never to a page the newcomer may not open', async () => {
    const pages = {
      team: group,
      project: await createGroup({ kind: 'project', byApplication: false, slug: 'open-collab' }),
      template: await createGroup({ kind: 'project', template: true, slug: 'a-template' }),
      hidden: await createGroup({ kind: 'project', hidden: true, slug: 'a-hidden-quest' }),
      // A project of a hidden team is hidden with it (rule 14).
      ofHiddenTeam: await createGroup({
        kind: 'project',
        byApplication: false,
        slug: 'a-hidden-teams-collab',
        teamId: (await createGroup({ kind: 'national_team', hidden: true, slug: 'hidden-team' }))
          .id,
      }),
      ended: await createGroup({ kind: 'project', ended: 'done', slug: 'an-ended-collab' }),
      everyone: await createGroup({ kind: 'project', enrolls: 'everyone', slug: 'everyone-quest' }),
      vacancy: await createGroup({ kind: 'vacancy', slug: 'a-vacancy' }),
    }
    const offered = (await listLinkPages(admin))!.map(({ slug }) => slug)
    for (const [which, page] of Object.entries(pages)) {
      const leads = which === 'team' || which === 'project'
      expect(offered.includes(page.slug), which).toBe(leads)
      await createLink(admin, { label: which, slug: page.slug, lastDay: '2099-01-01' })
      const made = (await listLinks(admin))!.find(({ label }) => label === which)!
      expect(made.group?.slug ?? null, which).toBe(leads ? page.slug : null)
    }
    for (const person of [lead, member]) expect(await listLinkPages(person)).toBeNull()
  })

  it('lets in whoever opens it signed in, a trial member who came in through it', async () => {
    const { id } = await link({ token: 'open-link', groupId: group.id })
    expect(await findOpenLink('open-link')).toEqual({ id })
    for (const standing of ['signed_up', 'invited', 'applied'] as const) {
      const person = await createPerson({ standing })
      await prisma.request.create({ data: { kind: 'hub', userId: person.id } })
      expect(await enterByLink(person, 'open-link')).toEqual({
        to: { kind: 'local_group', slug: group.slug },
      })
      expect(await fresh(person)).toMatchObject({ standing: 'trial', directLinkId: id })
      // An application of theirs to the hub is settled with that.
      expect(await request('hub', person)).toBeNull()
    }
    expect((await listLinks(admin))![0].people).toHaveLength(3)
    // Whoever is in the hub is told where it leads, and stays as they are.
    expect(await enterByLink(member, 'open-link')).toEqual({
      to: { kind: 'local_group', slug: group.slug },
    })
    expect(await fresh(member)).toMatchObject({ standing: 'member', directLinkId: null })
    // A link to a team lets into the hub and nothing else: nobody became a member of the team.
    expect(await prisma.membership.count({ where: { groupId: group.id } })).toBe(2)
  })

  it('lets nobody in once it has ended, its last day has passed, or by a secret nobody made', async () => {
    await link({ token: 'ended', endedAt: new Date() })
    await link({ token: 'over', lastDay: new Date(Date.now() - 2 * DAY) })
    const person = await createPerson({ standing: 'signed_up' })
    for (const token of ['ended', 'over', 'never-made', '']) {
      expect(await findOpenLink(token)).toBeNull()
      expect(await enterByLink(person, token)).toBeNull()
    }
    expect((await fresh(person)).standing).toBe('signed_up')
    // Through its last day, a day of the hub's, it still does.
    await link({ token: 'today', lastDay: new Date(new Date().toISOString().slice(0, 10)) })
    expect(await enterByLink(person, 'today')).toEqual({ to: null })
  })

  it('lets admins alone give one that has not been ended another last day, at the same address', async () => {
    const day = (link: { id: string }) =>
      prisma.directLink.findUniqueOrThrow({ where: { id: link.id }, select: { lastDay: true } })
    const workshop = await link({ token: 'workshop' })
    for (const person of [lead, member]) {
      expect(await changeLastDay(person, workshop.id, '2030-01-01')).toBe(false)
    }
    expect(await day(workshop)).toEqual({ lastDay: new Date('2099-01-01') })
    // Sooner, or later.
    expect(await changeLastDay(admin, workshop.id, '2030-01-01')).toBe(true)
    expect(await day(workshop)).toEqual({ lastDay: new Date('2030-01-01') })
    // One whose last day has passed lets people in again, through the same secret.
    const over = await link({ token: 'over', lastDay: new Date(Date.now() - 2 * DAY) })
    const person = await createPerson({ standing: 'signed_up' })
    expect(await enterByLink(person, 'over')).toBeNull()
    expect(await changeLastDay(admin, over.id, '2099-12-31')).toBe(true)
    expect((await listLinks(admin))!.find(({ id }) => id === over.id)).toMatchObject({
      state: 'open',
      lastDay: '2099-12-31',
    })
    expect(await enterByLink(person, 'over')).toEqual({ to: null })
    expect(await fresh(person)).toMatchObject({ standing: 'trial', directLinkId: over.id })
    // One that an admin ended stays ended.
    const ended = await link({ token: 'ended', endedAt: new Date() })
    expect(await changeLastDay(admin, ended.id, '2099-12-31')).toBe(false)
    expect(await findOpenLink('ended')).toBeNull()
  })

  it('lets in whoever signs in with a link that carries its invitation, while it lets people in', async () => {
    const { id } = await link({ token: 'workshop' })
    const person = await createPerson({ standing: 'signed_up', emailVerified: false })
    const token = await createSignInToken(person.id, 60_000, id)
    expect(await redeemSignInToken(token)).toBe(person.id)
    expect(await fresh(person)).toMatchObject({
      standing: 'trial',
      directLinkId: id,
      emailVerified: true,
    })
    // Used up, it lets nobody in again; and a link without an invitation never does.
    const second = await createPerson({ standing: 'signed_up' })
    expect(await redeemSignInToken(token)).toBeNull()
    expect(await redeemSignInToken(await createSignInToken(second.id, 60_000))).toBe(second.id)
    expect((await fresh(second)).standing).toBe('signed_up')
    // Ended since the link was sent: it signs in, and lets nobody in.
    const late = await createSignInToken(second.id, 60_000, id)
    await endLink(admin, id)
    expect(await redeemSignInToken(late)).toBe(second.id)
    expect((await fresh(second)).standing).toBe('signed_up')
  })

  it('turns away whoever an admin rejected or took out in the last 30 days, also once they applied again', async () => {
    const { id } = await link({ token: 'forwarded', groupId: group.id })
    const rejectedOn = (person: Person, days: number) =>
      prisma.request.create({
        data: {
          kind: 'hub',
          userId: person.id,
          status: 'rejected',
          decidedAt: ago(days),
          decidedById: admin.id,
        },
      })
    // Rejected three days ago.
    const rejected = await createPerson({ standing: 'signed_up', ...ANSWERS })
    await rejectedOn(rejected, 3)
    // Taken out of the hub just now.
    const takenOut = await createPerson({ standing: 'trial', acceptedAt: ago(5) })
    expect(await takeOut(admin, takenOut.id)).toBe(true)
    // Rejected ten days ago, and applied again since: the application waits.
    const again = await createPerson({ standing: 'signed_up', ...ANSWERS })
    await rejectedOn(again, 10)
    expect(await applyToHub(again)).toBe(true)
    for (const [person, standing] of [
      [rejected, 'signed_up'],
      [await fresh(takenOut), 'signed_up'],
      [await fresh(again), 'applied'],
    ] as const) {
      expect(await isTurnedAway(person)).toBe(true)
      // Signed in, the link changes nothing for them, and says nothing of the page it leads to,
      // which is the hub's: its own page sends them to the application.
      expect(await enterByLink(person, 'forwarded')).toEqual({ to: null })
      // Signed out, the sign-in link that carries its invitation signs in, and lets nobody in.
      expect(await redeemSignInToken(await createSignInToken(person.id, 60_000, id))).toBe(
        person.id,
      )
      expect(await fresh(person)).toMatchObject({ standing, directLinkId: null })
    }
    expect((await listLinks(admin))![0].people).toEqual([])
    // Rejected 31 days ago (what they wrote is deleted within the hour): the link lets them in.
    const earlier = await createPerson({ standing: 'signed_up' })
    await rejectedOn(earlier, 31)
    expect(await isTurnedAway(earlier)).toBe(false)
    expect(await enterByLink(earlier, 'forwarded')).not.toBeNull()
    expect(await fresh(earlier)).toMatchObject({ standing: 'trial', directLinkId: id })
    // Nobody else is turned away: never rejected, or accepted; nor a trial member whose request
    // to become a member was declined, which is no rejection from the hub.
    const declined = await createPerson({ standing: 'trial', acceptedAt: ago(40) })
    await prisma.request.create({
      data: {
        kind: 'member',
        userId: declined.id,
        status: 'rejected',
        decidedAt: ago(1),
        decidedById: admin.id,
      },
    })
    for (const person of [member, declined, await createPerson({ standing: 'signed_up' })]) {
      expect(await isTurnedAway(person)).toBe(false)
    }
  })
})

describe('rule 49: a direct link that leads to a project enrolls in it', () => {
  const link = (token: string, groupId: string, data: { endedAt?: Date; lastDay?: Date } = {}) =>
    prisma.directLink.create({
      data: {
        token,
        groupId,
        label: 'A workshop',
        lastDay: new Date('2099-01-01'),
        createdById: admin.id,
        ...data,
      },
    })
  const membershipOf = (person: { id: string }, project: { id: string }) =>
    prisma.membership.findUnique({
      where: { userId_groupId: { userId: person.id, groupId: project.id } },
    })
  /** Both ways through a link: opened signed in, and by a sign-in link that carries its invitation. */
  const bothWays = async (person: Person, { id, token }: { id: string; token: string }) => {
    const opened = await enterByLink(person, token)
    await redeemSignInToken(await createSignInToken(person.id, 60_000, id))
    return opened
  }

  it('makes whoever it lets in a member of the project, also where others apply', async () => {
    const project = await createGroup({ slug: 'lobbying', leadId: lead.id, discordRoleId: 'role' })
    const to = { to: { kind: 'project', slug: 'lobbying' } }
    const { id } = await link('workshop', project.id)
    // Signed in, outside the hub: one click lets in, and into the project.
    for (const standing of ['signed_up', 'invited', 'applied'] as const) {
      const person = await createPerson({ standing, discordUserId: `discord-${standing}` })
      expect(await enterByLink(person, 'workshop')).toEqual(to)
      expect(await fresh(person)).toMatchObject({ standing: 'trial', directLinkId: id })
      // Where others apply it stands as an acceptance, by the admin who made the link.
      expect(await membershipOf(person, project)).toMatchObject({
        status: 'member',
        trial: false,
        decidedById: admin.id,
        decidedAt: expect.any(Date),
      })
      // Their Discord role of the project is wanted from then on (rule 15).
      expect((await discordRolesOf(person.id))?.wanted).toEqual(['role'])
    }
    // Signed out: the sign-in link that carries the invitation does both.
    const newcomer = await createPerson({ standing: 'signed_up', emailVerified: false })
    expect(await redeemSignInToken(await createSignInToken(newcomer.id, 60_000, id))).toBe(
      newcomer.id,
    )
    expect(await fresh(newcomer)).toMatchObject({ standing: 'trial', directLinkId: id })
    expect(await membershipOf(newcomer, project)).toMatchObject({ status: 'member' })
    // In the hub already: opening the link is enough, and nothing else of them changes.
    expect(await enterByLink(member, 'workshop')).toEqual(to)
    expect(await fresh(member)).toMatchObject({ standing: 'member', directLinkId: null })
    expect(await membershipOf(member, project)).toMatchObject({ status: 'member' })
    // An application of theirs that waits is settled with that, and keeps what they wrote.
    const applicant = await createPerson({ standing: 'trial' })
    await createMembership(applicant.id, project.id, 'pending', 'Let me lobby')
    expect(await enterByLink(applicant, 'workshop')).toEqual(to)
    expect(await membershipOf(applicant, project)).toMatchObject({
      status: 'member',
      applicationText: 'Let me lobby',
      decidedById: admin.id,
    })
    // Whoever is a member stays as they were: opened again, nothing changes.
    const before = await snapshot()
    for (const person of [member, applicant]) await enterByLink(person, 'workshop')
    await enterByLink(await fresh(newcomer), 'workshop')
    expect(await snapshot()).toBe(before)
  })

  it('joins a project that anybody joins as Join does, without a decision', async () => {
    await link('calls', open.id)
    const person = await createPerson({ standing: 'signed_up' })
    expect(await enterByLink(person, 'calls')).toEqual({ to: { kind: 'project', slug: 'calls' } })
    expect(await membershipOf(person, open)).toMatchObject({
      status: 'member',
      decidedAt: null,
      decidedById: null,
    })
  })

  it('enrolls nobody it does not let in, and nobody once it has ended', async () => {
    const project = await createGroup({ slug: 'lobbying' })
    const forwarded = await link('forwarded', project.id)
    // Whoever an admin rejected, or took out of the hub, in the last 30 days (rule 25).
    const rejected = await createPerson({ standing: 'signed_up' })
    await prisma.request.create({
      data: { kind: 'hub', userId: rejected.id, status: 'rejected', decidedAt: ago(3) },
    })
    const takenOut = await createPerson({ standing: 'trial', acceptedAt: ago(5) })
    expect(await takeOut(admin, takenOut.id)).toBe(true)
    for (const person of [rejected, await fresh(takenOut)]) {
      await bothWays(person, forwarded)
      expect((await fresh(person)).standing).toBe('signed_up')
    }
    // A link an admin ended, and one whose last day has passed: neither for a newcomer nor
    // for whoever is in the hub.
    const ended = await link('ended', project.id, { endedAt: new Date() })
    const over = await link('over', project.id, { lastDay: ago(2) })
    const signedUp = await createPerson({ standing: 'signed_up' })
    for (const person of [signedUp, member]) {
      for (const one of [ended, over]) expect(await bothWays(person, one)).toBeNull()
    }
    expect((await fresh(signedUp)).standing).toBe('signed_up')
    expect(await prisma.membership.count({ where: { groupId: project.id } })).toBe(0)
  })

  it('leaves an application that the project rejected as it is', async () => {
    const project = await createGroup({ slug: 'lobbying', leadId: lead.id })
    const workshop = await link('workshop', project.id)
    const applicant = await createPerson({ standing: 'trial' })
    await createMembership(applicant.id, project.id, 'pending', 'Let me lobby')
    const mine = (await membershipOf(applicant, project))!
    expect(await decide(lead, mine.id, 'rejected')).not.toBeNull()
    // The link still leads to the project's page, where they apply again.
    expect(await bothWays(applicant, workshop)).toEqual({
      to: { kind: 'project', slug: 'lobbying' },
    })
    expect(await membershipOf(applicant, project)).toMatchObject({
      status: 'rejected',
      decidedById: lead.id,
      applicationText: 'Let me lobby',
    })
    expect(await fresh(applicant)).toMatchObject({ standing: 'trial', directLinkId: null })
  })

  it('enrolls in no project that takes nobody any more, and leads to Projects then', async () => {
    const team = await createGroup({ kind: 'national_team', slug: 'comms' })
    const made = {
      hidden: await createGroup({ slug: 'hidden-since' }),
      template: await createGroup({ slug: 'template-since' }),
      ended: await createGroup({ slug: 'ended-since' }),
      ofHiddenTeam: await createGroup({ kind: 'project', slug: 'of-a-team', teamId: team.id }),
    }
    // Each was a page a link may lead to when its link was made.
    for (const [which, project] of Object.entries(made)) {
      await createLink(admin, { label: which, slug: project.slug, lastDay: '2099-01-01' })
    }
    const links = (await listLinks(admin))!
    expect(links.map(({ group }) => group?.slug).sort()).toEqual(
      Object.values(made)
        .map(({ slug }) => slug)
        .sort(),
    )
    expect(links.map(({ group }) => group?.leads)).toEqual([true, true, true, true])
    await prisma.group.update({ where: { id: made.hidden.id }, data: { hidden: true } })
    await prisma.group.update({ where: { id: made.template.id }, data: { template: true } })
    await prisma.group.update({ where: { id: made.ended.id }, data: { ended: 'cancelled' } })
    await prisma.group.update({ where: { id: team.id }, data: { hidden: true } })
    // The admins' list still names the page each was made for, and says that it leads there no more.
    expect(
      (await listLinks(admin))!.map(({ label, group }) => [label, group?.slug, group?.leads]),
    ).toEqual(links.map(({ label, group }) => [label, group?.slug, false]))
    for (const { id, token, label } of links) {
      // Both ways, for a newcomer and for whoever is in the hub: into the hub, and no further.
      const newcomer = await createPerson({ standing: 'signed_up' })
      const invited = await createPerson({ standing: 'signed_up' })
      expect(await enterByLink(newcomer, token), label).toEqual({ to: null })
      expect(await enterByLink(member, token), label).toEqual({ to: null })
      await redeemSignInToken(await createSignInToken(invited.id, 60_000, id))
      await redeemSignInToken(await createSignInToken(member.id, 60_000, id))
      for (const person of [newcomer, invited]) {
        expect(await fresh(person), label).toMatchObject({ standing: 'trial', directLinkId: id })
      }
    }
    // Nor by a link that was made for what no link may lead to: a quest nobody joins, a vacancy.
    const everyone = await createGroup({ enrolls: 'everyone', slug: 'everyone-quest' })
    const vacancy = await createGroup({ kind: 'vacancy', slug: 'a-vacancy' })
    for (const page of [everyone, vacancy]) {
      await link(page.slug, page.id)
      expect(await enterByLink(member, page.slug)).toEqual({ to: null })
    }
    const pages = [...Object.values(made), everyone, vacancy].map(({ id }) => id)
    expect(await prisma.membership.count({ where: { groupId: { in: pages } } })).toBe(0)
  })

  it('enrolls in a team’s project only whoever is in its team, and in no team', async () => {
    const team = await createGroup({ kind: 'national_team', slug: 'comms' })
    const project = await createGroup({ kind: 'project', slug: 'newsletter', teamId: team.id })
    const ofTeam = await link('newsletter', project.id)
    const toTeam = await link('comms', team.id)
    const inTeam = await createPerson({ standing: 'trial' })
    await createMembership(inTeam.id, team.id, 'member')
    // Whoever is not in the team is led to the project's page, which says how to get in (rule 32).
    const newcomer = await createPerson({ standing: 'signed_up' })
    for (const person of [newcomer, member]) {
      expect(await bothWays(person, ofTeam)).toEqual({
        to: { kind: 'project', slug: 'newsletter' },
      })
      expect(await membershipOf(person, project)).toBeNull()
    }
    expect(await bothWays(inTeam, ofTeam)).toEqual({ to: { kind: 'project', slug: 'newsletter' } })
    expect(await membershipOf(inTeam, project)).toMatchObject({ status: 'member' })
    // A link to a team leads to its page, where it is joined as by anyone.
    const other = await createPerson({ standing: 'signed_up' })
    for (const person of [other, member]) {
      expect(await bothWays(person, toTeam)).toEqual({
        to: { kind: 'national_team', slug: 'comms' },
      })
      expect(await membershipOf(person, team)).toBeNull()
    }
    expect((await fresh(other)).standing).toBe('trial')
  })
})

describe('rule 26: a trial member whose month is over asks to become a member', () => {
  it('counts the month from the day they got in: 30 days', async () => {
    const at = (days: number) => ({ standing: 'trial' as const, acceptedAt: ago(days) })
    expect(monthOver(at(29))).toBe(false)
    expect(monthOver(at(30))).toBe(true)
    expect(monthOver({ standing: 'member', acceptedAt: ago(90) })).toBe(false)
    expect(monthOver({ standing: 'trial', acceptedAt: null })).toBe(false)
  })

  it('takes the request of a trial member whose month is over, once', async () => {
    const early = await createPerson({ standing: 'trial', acceptedAt: ago(10) })
    const due = await createPerson({ standing: 'trial', acceptedAt: ago(31) })
    expect(await trialMonthOf(member)).toBeNull()
    expect(await trialMonthOf(early)).toBe('running')
    expect(await trialMonthOf(due)).toBe('over')
    for (const person of [early, member]) expect(await requestMembership(person)).toBe(false)
    expect(await requestMembership(due)).toBe(true)
    expect(await requestMembership(due)).toBe(false)
    expect(await trialMonthOf(due)).toBe('requested')
    expect(await prisma.request.count()).toBe(1)
    expect(await listRequests(admin)).toMatchObject([{ kind: 'member', user: { id: due.id } }])
  })

  it('lets an admin accept, who makes a member, or decline, after which they may ask again', async () => {
    const due = await createPerson({ standing: 'trial', acceptedAt: ago(31) })
    await requestMembership(due)
    const { id } = (await request('member', due))!
    for (const person of [lead, member, due]) {
      expect(await decideRequest(person, id, 'accepted')).toBeNull()
    }
    expect(await decideRequest(admin, id, 'rejected')).toMatchObject({
      kind: 'member',
      status: 'rejected',
    })
    expect((await fresh(due)).standing).toBe('trial')
    expect(await trialMonthOf(due)).toBe('over')
    expect(await requestMembership(due)).toBe(true)
    expect(await request('member', due)).toMatchObject({ id, status: 'pending', decidedAt: null })
    expect(await decideRequest(admin, id, 'accepted')).toMatchObject({ status: 'accepted' })
    expect((await fresh(due)).standing).toBe('member')
    // Decided, it leaves the admins' list and is not decided again.
    expect(await listRequests(admin)).toEqual([])
    expect(await decideRequest(admin, id, 'rejected')).toBeNull()
  })
})

describe('rule 27: admins alone take a person out of the hub', () => {
  it('ends their memberships, applications and request, and frees their places on tasks not done', async () => {
    const person = await createPerson({ standing: 'trial', acceptedAt: ago(31), about: 'Me' })
    const project = await createGroup({ kind: 'project', byApplication: false, slug: 'merch' })
    await createMembership(person.id, group.id, 'pending', 'Please')
    await createMembership(person.id, project.id, 'member')
    const tasks = await prisma.task.createManyAndReturn({
      data: [
        { groupId: project.id, position: 1, title: 'Open' },
        { groupId: project.id, position: 2, title: 'Done', done: true },
      ],
    })
    await prisma.taskPerson.createMany({
      data: tasks.map(({ id }) => ({ taskId: id, userId: person.id })),
    })
    await setOwnDone(await fresh(person), forEveryoneId, true)
    await requestMembership(person)
    for (const other of [lead, member, person]) {
      expect(await canTakeOut(other, person.id)).toBe(false)
      expect(await takeOut(other, person.id)).toBe(false)
    }
    expect(await canTakeOut(admin, person.id)).toBe(true)
    expect(await takeOut(admin, person.id)).toBe(true)
    expect(await fresh(person)).toMatchObject({
      standing: 'signed_up',
      acceptedAt: null,
      about: 'Me',
    })
    expect(await prisma.membership.count({ where: { userId: person.id } })).toBe(0)
    expect(await request('member', person)).toBeNull()
    expect(await peopleOf(tasks[0].id)).toEqual([])
    expect(await peopleOf(tasks[1].id)).toEqual([person.id])
    // On record as rejected, by the admin: what they wrote goes after 30 days (rule 28).
    expect(await request('hub', person)).toMatchObject({
      status: 'rejected',
      decidedById: admin.id,
    })
    expect(await getGroup(await fresh(person), group.slug)).toBeNull()
    // Out, there is nobody to take out.
    expect(await takeOut(admin, person.id)).toBe(false)
  })

  it('ends their Discord roles with their memberships: none is wanted for them any more', async () => {
    const person = await createPerson({ standing: 'trial', discordUserId: '444444444444444444' })
    await prisma.group.update({ where: { id: group.id }, data: { discordRoleId: 'role-1' } })
    await createMembership(person.id, group.id, 'member')
    expect(await discordRolesOf(person.id)).toMatchObject({ wanted: ['role-1'] })
    await takeOut(admin, person.id)
    // The bot takes away what is managed and not wanted (lib/discord.ts, `syncRoles`).
    expect(await discordRolesOf(person.id)).toEqual({
      discordUserId: '444444444444444444',
      wanted: [],
      managed: ['role-1'],
    })
  })

  it('takes out no admin and nobody who leads a group', async () => {
    const other = await createPerson({ isAdmin: true })
    for (const person of [other, lead]) {
      expect(await canTakeOut(admin, person.id)).toBe(false)
      expect(await takeOut(admin, person.id)).toBe(false)
      expect((await fresh(person)).standing).toBe('member')
    }
    expect(await prisma.membership.count({ where: { userId: lead.id } })).toBe(1)
  })
})

describe('rule 28: what a rejected applicant wrote is deleted after 30 days', () => {
  it('deletes their answers and their applications, with the record, and nobody else’s', async () => {
    const written = {
      ...ANSWERS,
      wantedWork: 'Calls',
      whichEvent: 'A march',
      heardFrom: ['friend', 'other', 'web_search'],
      heardFromOther: 'A newsletter',
      heardFromSearch: 'pause ai',
    }
    const make = async (standing: Person['standing'], decided: number, status = 'rejected') => {
      const person = await createPerson({ standing, ...written, interests: ['flyering'] })
      await prisma.request.create({
        data: {
          kind: 'hub',
          userId: person.id,
          status: status as 'rejected',
          decidedAt: status === 'pending' ? null : ago(decided),
        },
      })
      await createMembership(person.id, group.id, 'pending', 'Since before v2')
      return person
    }
    const old = await make('signed_up', 31)
    const recent = await make('signed_up', 29)
    const again = await make('applied', 31, 'pending')
    const inside = await make('trial', 31, 'accepted')
    // A member of an open quest since before v2 keeps the membership, without what it says.
    const joined = await prisma.membership.create({
      data: { userId: old.id, groupId: open.id, status: 'member', applicationText: 'Hello' },
    })

    expect(await forgetRejected()).toBe(1)
    expect(await fresh(old)).toMatchObject({
      about: null,
      whyAiRisk: null,
      interests: [],
      wantedWork: null,
      experience: null,
      hours: null,
      beenToEvent: null,
      whichEvent: null,
      heardFrom: [],
      heardFromOther: null,
      heardFromSearch: null,
      name: old.name,
      email: old.email,
    })
    expect(await prisma.membership.findMany({ where: { userId: old.id } })).toMatchObject([
      { id: joined.id, applicationText: null },
    ])
    expect(await request('hub', old)).toBeNull()
    for (const person of [recent, again, inside]) {
      expect(await fresh(person)).toMatchObject(written)
      expect(await prisma.membership.count({ where: { userId: person.id } })).toBe(1)
      expect(await request('hub', person)).not.toBeNull()
    }
    // Run again, it finds nobody: the record went with what was written.
    expect(await forgetRejected()).toBe(0)
    // A day later it is the turn of whoever was rejected 29 days ago.
    expect(await forgetRejected(new Date(Date.now() + 2 * DAY))).toBe(1)
    expect((await fresh(recent)).about).toBeNull()
  })

  it('deletes what whoever was taken out wrote, 30 days after', async () => {
    const person = await createPerson({ standing: 'trial', about: 'Me' })
    await takeOut(admin, person.id)
    expect(await forgetRejected(new Date(Date.now() + 29 * DAY))).toBe(0)
    expect(await forgetRejected(new Date(Date.now() + 31 * DAY))).toBe(1)
    expect((await fresh(person)).about).toBeNull()
  })

  it('forgets them in history too (the migration `history`), and the pages they opened, and nobody else’s', async () => {
    const person = await createPerson({ standing: 'trial' })
    const other = await createPerson({ standing: 'trial' })
    for (const { id } of [person, other]) await createMembership(id, group.id, 'member')
    for (const one of [person, other]) await noteOpened(one, '/projects')
    await takeOut(admin, person.id)
    expect(await historyNaming(person.id)).toBeGreaterThan(0)
    expect(await forgetRejected(new Date(Date.now() + 31 * DAY))).toBe(1)
    // Also of what the forgetting itself deleted: the record of the rejection.
    expect(await historyNaming(person.id)).toBe(0)
    expect(await historyNaming(other.id)).toBeGreaterThan(0)
    // And the pages they opened, nobody else's.
    expect(await prisma.pageView.findMany()).toMatchObject([{ userId: other.id }])
    // They are a person still, and what they do from here is history again.
    await prisma.user.update({ where: { id: person.id }, data: ANSWERS })
    expect(await applyToHub(await fresh(person))).toBe(true)
    expect(await historyNaming(person.id)).toBeGreaterThan(0)
  })
})
