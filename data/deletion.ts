import { deleteWritten } from './messages'
import type { Person } from './people'
import { prisma } from './prisma'

// Deleting a person, with everything the hub has of them but what they wrote in Messages,
// which stays without their name; lib/deletion.ts does the rest (MailerLite, Discord). Two
// ways: the person themselves, from their profile (rule 20), and the team on a request through
// the contact form, with `npm run delete-person`, also with all they wrote, which no signed-in
// person runs, so that no access rule applies: whoever runs it holds the database's address.

async function toDelete(where: { email: string } | { id: string }) {
  const user = await prisma.user.findUnique({
    where,
    select: {
      id: true,
      email: true,
      isAdmin: true,
      discordUserId: true,
      ledGroups: { select: { name: true }, orderBy: { name: 'asc' } },
      _count: {
        select: {
          memberships: true,
          progress: true,
          stepTicks: true,
          tasks: true,
          announcementsDone: true,
          sessions: true,
          signInLinks: true,
          feedback: true,
          messages: true,
          readMarks: true,
          threadReads: true,
          linesAbout: true,
          reactions: true,
          mentions: true,
          emailSettings: true,
          messageEmails: true,
          uploads: true,
        },
      },
    },
  })
  if (!user) return null
  // They hang on the memberships (rule 73), and go with them.
  const roleApplications = await prisma.roleApplication.count({ where: { userId: user.id } })
  return {
    id: user.id,
    email: user.email,
    isAdmin: user.isAdmin,
    discordUserId: user.discordUserId,
    leads: user.ledGroups.map(({ name }) => name),
    rows: {
      memberships: user._count.memberships,
      // Their applications for a team's roles, which wait (rule 73).
      roleApplications,
      // The tasks for everyone they did, and the steps of them they ticked (rule 8).
      tasksDone: user._count.progress,
      stepsTicked: user._count.stepTicks,
      // Their places on tasks (rule 36): a task of theirs that is not done is free to claim again.
      taskPlaces: user._count.tasks,
      // The announcements they marked done (rule 16).
      announcementsDone: user._count.announcementsDone,
      sessions: user._count.sessions,
      signInLinks: user._count.signInLinks,
      feedback: user._count.feedback,
      // What they wrote in Messages, in channels and in DMs: it stays, under "Deleted account",
      // unless they are deleted with it (`deletePersonRow`; the vault's project ",implement
      // messaging in the hub", Spec 6).
      messages: user._count.messages,
      readMarks: user._count.readMarks + user._count.threadReads,
      // The hub's lines that name them: that they joined, that they marked a task done, that a
      // task of theirs is past its day; this one stays without their name where it begins a
      // thread that somebody else answered (Spec 2.5, 6).
      hubLines: user._count.linesAbout,
      // Their reactions, and the messages that mention them (Spec 6, 9).
      reactions: user._count.reactions,
      mentions: user._count.mentions,
      // What they are emailed of messaging (Spec 16 to 19): their settings and the emails the
      // hub claimed for them, with what each held and the loop's mark of them.
      emailSettings: user._count.emailSettings,
      emails: user._count.messageEmails,
      // The files they uploaded (rule 70): those they sent stay with their messages, without
      // their name, or go with them; those they did not send go (the trigger
      // `files_of_deleted_account`), and the hub deletes their bytes in the store within the hour.
      files: user._count.uploads,
    },
  }
}

/** For the command: what the hub has of the person with this address (lower-cased by the caller); null: nobody. */
export function personToDelete(email: string) {
  return toDelete({ email })
}

/**
 * Rule 20: the same of the signed-in person's own account, for its page: whether they are an
 * admin, which groups they lead.
 */
export function ownAccount(person: Person) {
  return toDelete({ id: person.id })
}

/**
 * For the command: deletes the person's row, and with it (the schema's cascades) their
 * applications and memberships, with the roles they hold or applied for, the tasks for everyone they did and the steps of them they
 * ticked, their places on tasks, the announcements they
 * marked done, feedback with what an admin replied to it by email, sessions, sign-in links,
 * linked accounts, the pages they opened, how far they read in Messages, their reactions, the
 * mentions of them, what they set of its emails and the hub's lines that name them. What they
 * wrote in Messages stays where it stands, in channels and in DMs, without their name: a page shows it under "Deleted account" (the vault's project
 * ",implement messaging in the hub", Spec 6; the migration `deleted_accounts_keep_messages`). A
 * DM of theirs stays for its other person, and goes whole once that one is deleted too.
 * `withMessages`: all they wrote goes with them, as `deleteWritten` takes it (data/messages.ts:
 * on request, against a flood, the accounts of a check). A decision they made on someone's
 * application stays, without their name. What history has of them goes too, what their
 * messages said before an edit and what they deleted among it: the database does that for
 * whatever deletes the row (the migrations `history` and `deleted_accounts_keep_messages`).
 * False if the row was gone already.
 */
export async function deletePersonRow(id: string, withMessages = false): Promise<boolean> {
  if (!withMessages) {
    const { count } = await prisma.user.deleteMany({ where: { id } })
    return count > 0
  }
  // A flood within the limits is tens of thousands of messages, each recorded in history,
  // which the deletion's end searches through (README, Messaging, 12).
  return prisma.$transaction(
    async (tx) => {
      await deleteWritten(tx, id)
      const { count } = await tx.user.deleteMany({ where: { id } })
      return count > 0
    },
    { maxWait: 10_000, timeout: 300_000 },
  )
}

/**
 * Rule 20: deletes the signed-in person's own row as `deletePersonRow` does, what they wrote in
 * Messages staying, unless they are an admin or lead a group. False if it was not deleted.
 */
export async function deleteOwnAccount(person: Person): Promise<boolean> {
  const { count } = await prisma.user.deleteMany({
    where: { id: person.id, isAdmin: false, ledGroups: { none: {} } },
  })
  return count > 0
}
