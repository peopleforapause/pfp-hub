import type { Group, MembershipStatus, Prisma } from '@/generated/prisma/client'
import { AGREEMENT_VERSION } from '@/lib/agreement'
import { env } from '@/lib/env'
import { isProject, PROJECTS, TEAMS, type Joining } from '@/lib/kinds'
import type { Person } from './people'

/**
 * The access rules (the project ",create hub v2", Spec 6 to 11): rules 1 to 21 are those of
 * before v2, in v2's kinds (lib/kinds.ts; CLAUDE.md, The data, 2), and hold for whoever is in the
 * hub, which rule 22 says: wherever they say "anyone signed in", read "anyone in the hub", but
 * in 18 and 20, which hold for whoever is signed in, in the hub or not. A
 * function in this folder that takes a `Person` answers for that signed-in person and gives
 * them no more than these allow:
 *
 * 1. Anyone signed in reads the public content: a group's page texts, lead and size, and the
 *    questions its apply page asks; a project's tasks as 31 says.
 * 2. A person reads their own rows: their profile, their memberships with what they wrote
 *    when applying, their progress.
 * 3. A member reads what their group keeps for members: instructions, resources, the Discord
 *    channel, and who else is a member (not of a project nobody joins: 7; and whoever is
 *    accepted for a vacancy is a member of nothing). Who is in a team, everyone in the hub
 *    reads (40), and who is in a project, whoever opens it (31).
 * 4. A lead also reads every membership of their groups: the applications, whatever came of
 *    them, with what a lead reviews of each applicant.
 * 5. Admins read and manage everything; they alone have the one list of every application
 *    that waits, hub-wide.
 * 6. A profile is read by its owner, and of whoever is in the hub by everyone in the hub, who
 *    finds them in the map's lists of people, which stand where the People page stood (the
 *    project ",create hub v2", Spec 16; 54). Of whoever is not (someone
 *    invited, an application of before v2), as before v2: by anyone if it is a lead's, whom
 *    their group's page names; by the members of a team, or of a project joined by
 *    application, that the person is a member of; by the lead of a group they are in or applied
 *    to. A profile shows the teams the person is in, of those the reader may see (14). The email
 *    address reaches admins alone, and so does where somebody outside the hub stands (since
 *    2026-11-29) and how somebody else heard about us (since 2026-11-30), and a Discord name,
 *    which its person reads too (since 2026-11-30; before, whoever had connected Discord read it).
 *    A name is read whole by its person, by admins, and by whoever manages a group the person is
 *    in or applied to (4, 29, 39), and an admin's by everyone. Anybody else reads its first word
 *    and the initial of its last, "Jane D.", wherever the hub gives it, in the order of a list and
 *    in an email too, and so does what an @ writes into a message (59; since 2026-11-30, Simon's
 *    word in the vault's item "show volunteers only each other's first name and last initial"; of
 *    a lead, whose name everyone read whole before, since 2026-12-14, his word in "show team leads
 *    by first name and last initial on the hub too"; `namesFor` in data/profiles.ts).
 *
 * 7. Everyone signed in is a member of Get started (`enrolls`), without joining it and without
 *    a membership of their own, and nobody leaves it. Anyone signed in joins what is not
 *    joined by application at once, with one click, until it has ended: a project, a local
 *    community, a local group (since 2026-11-28). Everything else is joined by an application
 *    that its lead accepts, or by a direct link that leads to it (49). Being in Get started
 *    shows nobody to anybody, and being in a project anybody joins opens nobody's profile to
 *    those who are in it too; but a project's page lists its members who are in the hub (31),
 *    also where anybody joins it.
 * 8. A member of a project marks each of its tasks for everyone done for themselves alone, and
 *    not done again, and ticks its steps for themselves alone, and everyone those of Get
 *    started: nobody anybody else's, nobody one of a project they are not a member of, and
 *    nobody one of a project that has ended (since 2026-12-10, when a quest's steps became
 *    tasks for everyone: the vault's item "consider revamping projects so it's not project
 *    level quest vs collab but task level"; their steps since its round 2).
 * 9. A person changes their own profile, and of it only their name, ZIP code and the
 *    application's answers (lib/profile.ts): in the hub, and before it until the application
 *    is sent. What was sent they cannot change while it waits (23).
 * 10. The lead of a group and admins change what its pages show: its name, lines and texts,
 *     the questions its apply page asks, a project's tasks (45), with all a task has, and its
 *     events (71); admins alone those of Get started, as they alone manage it. Nobody else
 *     changes any of it, but a local community's members its description, resources and events
 *     (39, 71), and a lead nothing of a group that is not theirs. A project that follows a
 *     template (67) has the template's name, texts, photo and tasks, which nobody changes in it.
 * 11. Admins alone add a group to the hub, name or change its lead, change its page's address,
 *     hide it and show it again, and take it out of the hub; but whoever leads a team also adds
 *     its sub-teams and names their leads (76). What has a lead (a national team,
 *     a local group, a project joined by application: lib/kinds.ts, `hasLead`) is added with
 *     the admin who adds it as its lead, who is a member with that (since 2026-12-14; before,
 *     they could name another by their email, and a local group without one who had signed up
 *     was a local circle). A local circle they add has nobody in it (since 2026-11-30).
 *     Later they make one of its members its lead, and the one before stays a member (since
 *     2026-11-29; before, they named whoever had signed up, by their email); not in a template,
 *     which nobody is in (30). The new lead is emailed that they lead it, unless they made
 *     themselves its lead (since 2026-12-08). A project nobody joins (7) is there for everyone it enrolls:
 *     nobody adds it, hides it or takes it out.
 * 12. Anyone signed in applies to what is joined by application (a project, a national team, a
 *     vacancy), with a text or with their answers to its questions: not to one they lead, are
 *     in or wait on already, and not to a project that has ended, whose applications that wait
 *     are still decided (13). Whoever was rejected applies again. An application to lead a
 *     local group may also name a local community the person is a member of, which is kept
 *     with its answers (Spec 15).
 * 13. The lead of a group and admins decide its applications: accept or reject one that waits,
 *     and undo a decision, which makes it wait again. Admins alone decide those of a vacancy
 *     (those to lead a local group, in their one list) and of a group without a lead. A
 *     lead's own membership is nobody's to undo.
 * 14. A hidden group is left out of every list and page for whoever does not manage it, and
 *     takes no applications; a hidden one that anybody could join nobody joins. A hidden
 *     team's projects and sub-teams are hidden with it (76).
 * 15. Everyone in the hub connects Discord (Spec 17): links a Discord account to themselves,
 *     one that no other person has linked. The bot then gives them on the server the Discord
 *     roles of what they are a member of, of what carries one (lib/kinds.ts, `carriesDiscord`:
 *     of what has its role from before 2026-12-01, a team, a listed project that is no
 *     template), and only those of the hub's Discord roles (lib/discord.ts). Nobody else gets
 *     onto the server through the hub, nor a Discord role there: of whoever connected before
 *     v2, the bot gives those of what they are a member of to whoever is invited (24), whom a
 *     lead let in, and none to whoever has only signed up or applied, whom nobody let in (a
 *     member of a project anybody joins since before v2: `vetted`).
 * 16. Anyone in the hub reads the current announcements, and any announcement, current or past,
 *     by its address, and marks one that is a task done, or not done again, a mark nobody else
 *     reads; admins alone post one (which takes the current ones down, unless they keep them
 *     up), change it, take it down, read the list of them all, and read of a task how many
 *     marked it done, never who; and they alone read, change, post or delete a draft, which is
 *     no announcement for anybody else until it is posted (data/announcement.ts). Anyone
 *     signed in reads the Resources page (Spec 14.5), which admins alone change
 *     (data/resources.ts).
 * 17. An admin joins what is joined by application, but a vacancy, at once, without an
 *     application: a member from then on, like one whose application was accepted. Nobody
 *     else does, but by a direct link to a project (49).
 * 18. Anyone signed in, in the hub or before it (22), sends feedback, with its kind, up to five
 *     in 24 hours; admins alone read it, with who sent it (data/feedback.ts), count what is
 *     open, and mark it resolved, which sets it apart from what is open, with who resolved it,
 *     or open again, and answer it in a DM where its writer has messaging (62); where they do
 *     not, as `writesTo` has it, an admin replies to it by email, as themselves, and the hub
 *     keeps each reply, once its email went: who sent it, when, and what it said, which the
 *     admins read with the feedback (since 2026-11-30; the vault's item "let admins reply to
 *     feedback by email from the hub"). That an admin answered it in a DM, who and when, the
 *     admins who have messaging read there too, and nothing of what the DM says (57).
 * 19. The lead of a group and admins remove a member of a project or a team (of a local
 *     community, admins alone: 39): the membership ends as if there had been none, and whoever
 *     was removed may apply, or join, again. An admin removes anyone, themselves included;
 *     nobody removes the group's lead, who is a member while they lead it (11).
 * 20. A person deletes their own account, in the hub or not, and with it everything the hub
 *     has of them (data/deletion.ts) but what they wrote in Messages, which stays without their
 *     name (56, 57; M 6): not while they are an admin or lead a group, which someone else takes
 *     over first. Nobody deletes anyone else's in the hub; the team does, on request, with
 *     `npm run delete-person`, also with all they wrote.
 * 21. A person withdraws an application of theirs that waits, and leaves a project or a team
 *     they are a member of: not one they lead, which someone else leads first (11). The
 *     membership ends as if there had been none (19), with what they wrote, and nobody is
 *     emailed: that a member left is the hub's line in the channel, for its lead (61; since
 *     2026-12-08), which a removal is not. They may apply, or join, again. Nobody leaves a
 *     project nobody joins (7), and nobody but the person ends their application this way.
 *
 * Who is in the hub (data/hub.ts, data/direct-links.ts):
 *
 * 22. In the hub is whoever a human let in: a trial member or a member (`users.standing`), the
 *     two with the same rights. Rules 1 to 17, 19 and 21 hold for them alone. To everybody else,
 *     whoever has signed up, is invited, has applied, was rejected or was taken out, every
 *     function here that takes a `Person` gives nothing of any person, team or project and
 *     changes nothing, whatever else they are: a member of a group since before v2, its lead,
 *     an admin. Theirs are their own account (20), their own answers until they are sent (9),
 *     the feedback button (18), and the way in (23 to 25).
 * 23. Whoever has signed up applies to the hub, once the application's answers are on their
 *     row: it waits, and they are `applied` until it is decided. Admins alone read the
 *     applications, with all they say and the applicant's address, and decide them: Accept
 *     makes a trial member, Reject leaves them signed up, to apply again. A decision stands:
 *     whoever was let in by mistake is taken out (27). Admins read the past applications too,
 *     newest first, and how people heard about us, counted (since 2026-11-30). An application to the hub is accepted only with the welcome its admin
 *     sends, never by the one click that accepts a request to become a member (26). Admins
 *     alone read and change the welcome's text for everyone (since 2026-12-01), and each admin
 *     may use a version of their own, which nobody else reads or changes (since 2026-11-30;
 *     the vault's item "make the hub's acceptance email a personal welcome from the admin who
 *     accepted").
 * 24. Whoever is invited lets themselves in with one click, a trial member at once: at the
 *     switch, whoever a lead had accepted or who leads a group; later, whoever a lead or an
 *     admin accepts into a project or a team, or names its lead, while they are outside the
 *     hub (an application from before the switch). An Undo of that acceptance takes the
 *     invitation back, unless another acceptance or a group they lead still carries it.
 * 25. A direct link lets in, as a trial member, whoever opens it signed in or signs in with a
 *     link that carries its invitation, through its last day and until an admin ends it.
 *     Admins alone make one, read them with who came in through each, give one that has not
 *     been ended another last day (one whose last day has passed then lets in again), and end
 *     one, which stays ended. It leads
 *     on to a page the newcomer opens or to none: a team, or a project that takes people, and
 *     neither a template nor anything hidden, as that page stands when the link is opened. It
 *     turns away whoever an admin rejected or took out of the hub in the last 30 days, also
 *     once they have applied again: they get the application in its place, and are told
 *     nothing of the page it leads to. Into a project it also enrolls (49). An account may
 *     carry a link's invitation, set by hand and by no page (since 2026-12-07): while the
 *     person has only signed up and the link would let them in, every sign-in link mailed to
 *     them carries it, and leads on to their profile's form; but for one they ask for to
 *     delete their account, which lets nobody in.
 * 26. A trial member whose month is over, 30 days after they got in, asks to become a member.
 *     Admins alone decide it: Accept makes a member, Decline leaves a trial member, who may
 *     ask again.
 * 27. Admins alone take a person out of the hub: their memberships and applications end, they
 *     give back their place on each of their tasks that is not done (36), and they are signed
 *     up again, on record as rejected. Not an admin, and not who leads a group, which someone
 *     else leads first.
 * 28. What a rejected applicant wrote, their answers and what they wrote applying to a project
 *     or a team, is deleted 30 days after the rejection, with its record, unless they have
 *     applied again or got in since.
 *
 * Projects (data/projects.ts; Spec 12 and 14, P 14 to 16), tested in projects.test.ts:
 *
 * 29. A project is managed by its creator, by its team's lead, by the lead an admin named for
 *     it and by its managers, besides admins; one that follows a template (67) by admins
 *     alone, and its members list nobody as managing it (since 2026-12-15, Simon's ask): where 4, 10, 13 and 19 say "the lead of a group",
 *     read for a project "whoever manages it". Whoever manages a project makes a member of it
 *     a manager, but in a template, which nobody is in (30), and takes that back; a manager
 *     manages it while they are a member (since 2026-11-28), and is emailed that they were
 *     made one, unless they made themselves one (since 2026-12-08). What admins alone set stays
 *     theirs (11, 47). A new application to it is told to the first there is whom a human let
 *     in (`vetted`): its lead, its creator, its team's lead, else the admins. A creator who was
 *     taken out of the hub hears of none.
 * 30. What stands in a list: a project is among the national projects once it is listed and
 *     while it has not ended; once it has ended, among its own people's past projects, and if
 *     it is listed among the past projects that admins alone list (the project ",create hub
 *     v2", Spec 21.2). An unlisted project stands in no list but that of its own people
 *     (whoever is in it, waits on it, created or leads it, or has a task in it), and anyone in
 *     the hub who has its address opens it. A template shows to everyone in the hub, but a
 *     hidden one, which shows to whoever manages it alone (14), as anything hidden does (since
 *     2026-11-28; before, every template showed to whoever managed it alone). Whoever it shows
 *     to finds it on Resources, and "Create from template" offers it and copies it for them,
 *     a hidden one for whoever manages it too (since 2026-11-28). It stands in no other list,
 *     its creator's own included, and nobody is in it, joins it or applies to it: a project
 *     that somebody has a part in is made no template (47; since 2026-11-29; that morning,
 *     making one ended every membership of it, its creator's too, and its applications; from
 *     2026-11-28 on, whoever was in it kept a membership without part in it), and nobody
 *     takes, gives back or marks one of its tasks (since 2026-11-28). Its creator
 *     manages it still (29). Until 2026-12-04 a quest came with every local community, which
 *     showed to whoever was in one once it had steps: it is a template since (67).
 * 31. Whoever opens a project reads all of it: its tasks, each with its how-to and who does it,
 *     everyone (8) or whose it is (since 2026-12-04, any number of people), its steps, ticked
 *     or not (of a task for everyone their own ticks), and the day it is due (since
 *     2026-11-28); its events (71); its members who are in the hub (not
 *     of a project nobody joins: 7), with which of them manage it (29; since 2026-12-04; until
 *     2026-12-10 a collab's members, those outside the hub too, and a quest's to whoever had
 *     messaging: 62), and its resources. Its
 *     instructions, where each task's result is (36), its Discord channel and, of a team's
 *     project, its team's channel are its members'; the instructions and the results also
 *     whoever manages it. A template keeps nothing for members, which nobody reads there (30;
 *     since 2026-11-29), and expects and asks nothing of applicants, as nobody applies to it
 *     (since 2026-11-29): its instructions, expectations and questions stay stored, and count
 *     again once it is no template.
 * 32. A team's project is joined by the members of its team alone (7), with one click: its
 *     team is the way in, and nobody applies to it (63; since 2026-11-30, before which a
 *     team's project could be applied to as well, by its team's members alone).
 * 33. Anyone in the hub creates a project (until 2026-12-10 a quest or a collab), on its own
 *     or as a project of a team they are a member of and may see, from nothing or from a
 *     template that shows to them (30), whose time, resources and tasks, with their how-tos
 *     and who does them, it copies, a task with its steps, none ticked, and no due date (since
 *     2026-11-28). They are its creator and a member, and it is unlisted, joined with one
 *     click, and of one they ask to list (34) they pick how it is joined once listed (63). It
 *     is no template, from a template neither (47).
 * 34. The creator of a project outside a team asks to list it for everyone, when creating it
 *     or later (in its Manage, since 2026-11-29), and again after a refusal: the request waits
 *     for the admins.
 * 35. Whoever manages a project ends it, as done or cancelled: it is a past project, takes
 *     nobody, and nothing of it is deleted. Not a project nobody joins, and not a template.
 *     They reopen one that has ended: it runs again, with all it had.
 * 36. A member of a project claims a task for people (none for everyone: 8) that is not done
 *     while it has nobody, or any time where several people can claim it: they are among its
 *     people, who are equals (since
 *     2026-12-04; before, a task was one person's). Whoever has a task marks it done, for all its people, saying where its result
 *     is (since 2026-11-28), or not done again, while they are in the project, and gives their
 *     own place on it back while it is not done, which is free again (since 2026-11-28).
 *     Whoever has a task ticks its steps and unticks them while they are in the project, and so
 *     does whoever manages it (45); ticking marks nothing done (since 2026-11-28). Nobody claims
 *     a task that is theirs, or somebody else's that is for one person, and no task changes in
 *     a project that has ended.
 * 37. Gone since 2026-12-10 (round 2 of the vault's item "consider revamping projects so it's
 *     not project level quest vs collab but task level"): a task for everyone that asked for a
 *     report was marked done with one, an event was done no more once its day had passed, and
 *     the task whose button connected Discord was done by connecting. Tasks have none of that
 *     since, and an event is no task (71).
 * 38. When a membership ends (19, 21), whoever left gives back their place on each of their
 *     tasks there that is not done, and the tasks they had done stay theirs, as they are (36);
 *     with a team's, also their memberships and applications in the team's projects (32), and
 *     the roles they hold in it (53) or applied for (73).
 *
 * Teams (data/teams.ts; Spec 12, 14 and 15, P 17 to 19), tested in teams.test.ts:
 *
 * 39. A team is managed by its lead, besides admins, and a sub-team by its parent's lead too
 *     (76). A local community has no lead, and its
 *     creator no more say than its other members: each of them edits its description, its
 *     resources and its events (71) while it is not hidden, and nothing else of it; admins alone manage it (they
 *     remove a member and set all the rest). Once it is a local group, its lead manages it.
 * 40. Anyone in the hub reads a team's page: its description, its lead and size, its events
 *     (71), its projects (30), its roles (53), and who is in it, each by what they are there, of those who are in
 *     the hub; whoever is in the team or manages it also reads those who are not (6). Its
 *     resources and its Discord channel are its members' (3). A hidden team is as in 14.
 * 41. Whoever is accepted into a team from an application is a trial team member, until its
 *     lead makes them a team member; the two have the same rights. Whoever joins a local team
 *     with one click (a community, a local group: 7), a lead who is named and an admin who
 *     joins (17) are team members at once.
 * 42. Anyone in the hub creates a local community, also while in a local team (since
 *     2026-12-08): named after its town, placed at its town in the state they name (since
 *     2026-11-29), or at their own ZIP code where the Census knows no such town, joined with one
 *     click (7). They are its creator and a member.
 * 43. A member of a local community asks that it become a local group, naming one of its
 *     members, who is in the hub, to lead it, and saying what it has done: the request waits
 *     for the admins, one at a time, and is sent again after a refusal.
 *
 * Manage and the admins' one list (data/manage.ts, data/requests.ts; Spec 14.1, 14.3, 15, 18,
 * 19), tested in managing.test.ts:
 *
 * 44. Whoever manages a team makes a trial team member a team member (41). Nobody else does.
 * 45. Whoever manages a project changes its tasks while it runs: adds one, changes its title
 *     and its how-to and who does it: one person, several people (since 2026-12-04) or
 *     everyone (since 2026-12-10). Of a task for people they give it to members of the
 *     project, any number, or to nobody, which more than one makes one for several people,
 *     mark it done or not done and change where its result is (done needs none from them); of
 *     every task they write its steps and set the day it is due (of a task for everyone too
 *     since 2026-12-10), and tick the steps of a task for people; one made a task for everyone
 *     is nobody's and not done. They move it up and down among the tasks (since 2026-11-28),
 *     and remove it, with who has done it. A member still claims a task and marks their own
 *     (36, 8). Not in a project that follows a template (67): its tasks are the template's.
 * 46. Gone since 2026-12-10, with the reports of tasks for everyone (37): whoever managed a
 *     project read the reports its tasks got.
 * 47. Admins alone list a project for everyone and unlist it, give it its place among the
 *     recommended ones, and make it a template: never a team's project listed, none of these
 *     for a project nobody joins, and no template of a project that somebody has a part in: a
 *     member, an application that waits, a task that somebody has, done or not (30; since
 *     2026-11-29, when, that morning, making one ended its memberships and applications). Its
 *     Manage then says so, with how many, and nothing of what an admin set there is taken.
 *     A template they neither list nor recommend: what it had of both stays, and counts again
 *     once it is no template, and a request to list it that waits goes when it is made one
 *     (since 2026-11-29), and so do the applications it rejected. Admins alone also create a
 *     template, on Resources (since 2026-11-29): hidden, until they show it, and with nobody
 *     in it, its creator no member. They decide a request to list one (34): Accept lists it,
 *     joined as its creator picked (63), Decline leaves it as it
 *     is, to be asked again, and whoever asked is told. No decision of their one list is
 *     undone: a project that was listed is unlisted in its Manage, which makes it one that is
 *     joined with one click (63).
 * 48. Admins alone make a local community a local group: by accepting its application (43)
 *     with the lead it names, while that lead is in it and in the hub, or by making one of its
 *     members its lead in Manage (11). It is joined with one click as before, its members stay
 *     team members, and its lead manages it (39). Decline leaves it a community, to apply
 *     again; whoever sent it is told, and its new lead.
 *
 * A direct link into a project (data/direct-links.ts; Spec 8), tested in hub.test.ts:
 *
 * 49. A direct link that leads to a project makes a member of that project, at once, whoever
 *     it lets in (25) and whoever opens it in the hub already, or signs in there with a link
 *     that carries its invitation: also where others apply, and an application of theirs that
 *     waits is settled with that. Only while the link lets people in and the project takes
 *     people: into one that was hidden, made a template or ended since, it enrolls nobody,
 *     and leads to Projects. Only whoever is in the hub: nobody the link turns away; and of a
 *     team's project only whoever is in its team (32). An application to the project that was
 *     rejected stays rejected: they apply again, as anyone. A link to a team enrolls nobody:
 *     a team is joined on its page.
 *
 * 50. Gone since 2026-11-29 (Simon): it let in whoever answered the onboarding of before v2
 *     (`onboarded`) once their answers were complete. Nobody stood there any more, and the
 *     migration `nobody_onboarded` took the standing away.
 *
 * An admin adds a member to a team or a project (data/memberships.ts; since 2026-11-29, to a
 * project since 2026-12-04), tested in managing.test.ts:
 *
 * 51. Admins add someone who is in the hub to a team (a local group, a local circle or a
 *     national team) or a project, and whoever manages a project (29) to that project (since
 *     2026-12-04; before, admins alone), where it is not hidden (14) and takes people: not a
 *     project nobody joins (7), a template (30) or a project that has ended (35). They find them
 *     by name among whoever is in the hub and not in it, nor its lead, and of a team's project
 *     in its team (32): a member at once, of a team a team member, as a lead who is named is
 *     (41), also where others apply, where an application of theirs, waiting or rejected, is
 *     settled as accepted by whoever added them. They are emailed that they were added (since
 *     2026-11-29), unless they added themselves. Whoever is no admin adds nobody once they let
 *     50 people in (added them, or accepted their application) in 24 hours, as messaging limits
 *     the DMs one begins (M 14; since 2026-12-04).
 *
 * A team's invite link (data/teams.ts, lib/group-invite.ts; since 2026-11-29), tested in
 * teams.test.ts:
 *
 * 52. A team that is not hidden (a local group, a local circle or a national team)
 *     has its invite link: its address, with nothing secret in it, to send to anybody, which
 *     no page shows (since 2026-11-29: the hub's messaging is to send it; before, whoever was
 *     in the team, and every admin, had it beside its title). It lets nobody into the hub,
 *     and gives nothing the team's page does not. Whoever opens it is offered the team once
 *     they are in the hub, if its page offers them a way in (they have no part in it), with
 *     that way: they join it with one click (7), apply (12), or as an admin join at once
 *     (17), or not. Their browser keeps it for 30 days, one team at a time; joining the team,
 *     applying to it, or saying no, forgets it.
 *
 * A team's roles (data/teams.ts, data/manage.ts; since 2026-11-29; the vault's item "create a
 * role feature within Teams in the hub"), tested in teams.test.ts:
 *
 * 53. A team (a local group, a local circle or a national team) has roles, and a
 *     project none: a role is a responsibility by name, with a text that says all else of it,
 *     and its holders, any number of the team's members, its lead and its trial team members
 *     among them; one that nobody holds is open, and one open to more people (since
 *     2026-12-09) is open while others hold it too. Whoever reads a team's page (40) reads its
 *     roles, on its page and each on a page of its own, with who holds it; of its holders,
 *     those outside the hub show to the team's own people alone, as among its members.
 *     Whoever manages the team (39: its lead and admins; of a local community admins alone,
 *     whose members edit none of it) adds a role, changes its name, its text, who holds it,
 *     whether it is open to more people and how the team's members get it (73), and removes it,
 *     and gives it to members of the team alone. A role gives no rights,
 *     in the hub or on Discord. Whoever is given one is emailed (since 2026-12-08; before,
 *     nobody), unless they gave it to themselves; taking one emails nobody. Whatever ends a
 *     membership (13, 19, 20, 21, 27) ends that person's roles in the team (38): the role
 *     stays, open if nobody else holds it. A team's roles go with it (11).
 *
 * The map (data/map.ts, lib/map.ts; the vault's task "add a events and groups map"), tested in
 * map.test.ts:
 *
 * 54. Anyone in the hub reads how many members there are (whoever is in the hub): in all, and
 *     by their ZIP code in a state or DC per state, per congressional district, per town area
 *     (a town's, of several ZIP codes) and near a point (`NEARBY_MILES`: their own ZIP code, a
 *     town area's centre, a local group, an event); and an admin alone (since 2026-12-01; on
 *     2026-11-30 everyone in the hub) how many more are on the newsletter (whoever else has
 *     such a ZIP code, has confirmed their email address and has not unsubscribed; since
 *     2026-11-30, before which it said how many signed up, the members among them): in all,
 *     per state, per district and near a point, never per town area. Numbers, never
 *     who, and never per ZIP code: who is where the map says of the members alone, as the
 *     People page did (6), with their town, and their miles in steps of 5, from the reader's
 *     own ZIP code as from any other point, on a profile too (`personMiles` of lib/zip.ts), a
 *     list of them in the order of those miles; a local group stands at its town's point, or
 *     else at the centre of its town area, not at its ZIP code, which of an older one is its
 *     creator's; and nobody is told their district, which a ZIP code does not say.
 *
 * Messaging (data/messages.ts; the vault's project ",implement messaging in the hub", whose Spec
 * is "M N" here and in messaging's code), tested in messages.test.ts:
 *
 * 55. Messaging is for whoever is in the hub (22) and has it by its switch (M 3, 34; lib/env.ts,
 *     `MESSAGING`): off, nobody; some, the admins and the accounts that `MESSAGING_FOR` names by
 *     their addresses; everyone, everyone in the hub. To anybody else every function of
 *     data/messages.ts gives nothing and changes nothing, whatever else they are: a member of
 *     the group, its lead, an admin who is not in the hub. It is asked with every read and
 *     every write, and nobody counts as being in a conversation who has none.
 * 56. A team and a project that people are members of has a channel (M 4): no template, not the
 *     vacancy, not a project nobody joins. It is read and written in by whoever reads what its
 *     group keeps for members (3): its members, its lead, and whoever manages it (5, 29, 39),
 *     and by nobody else; a hidden group's (14) by whoever manages it alone. But a local
 *     circle's, which everyone in the hub reads too, from its page (62; since 2026-12-06,
 *     Simon's ask in the vault's item "let everyone in the hub read local circles' channels and
 *     say hello on joining one"): who is not in it only reads there, and joins it with one
 *     click (7) to write, react and follow a thread there; it stands in no list of theirs and
 *     counts and emails them nothing (61), and their own message there they still delete (58).
 *     It stands in the list of its group's members and of its lead (M 4.1), and in no list of
 *     whoever manages the group without being in it, who opens it at its address all the same
 *     (M 4.2). Whoever leaves the group or is removed is out at once; what they wrote stays,
 *     under their name, as it does of whoever is taken out of the hub (M 4.4). In the channel of
 *     a project that has ended nobody sends: it leaves the lists, and still opens (M 4.5). A
 *     channel goes with its group (11). What somebody wrote stays when they delete their
 *     account, under "Deleted account", without their name (20; M 6).
 * 57. A direct message (DM) is between two people (M 5): any two who have messaging (55), and
 *     two people have one, which begins with its first message. It is read by its two people
 *     and by nobody else: no function of data/ gives it to anybody else, an admin included, and
 *     no page shows it to anybody else. One thing of it the admins who have messaging read: that
 *     an admin answered a piece of feedback in one, who and when, never a word of it (18;
 *     `feedbackAnswers`). When one of them has no messaging any more (taken out
 *     of the hub, or the switch), the other still reads it and writes there no more, and nobody
 *     is offered a DM with someone who has none. When one of them deletes their account, the
 *     other reads what both wrote there, under "Deleted account", and writes no more; it goes
 *     once both are deleted (20; M 6).
 * 58. What is done to a message (the prototype's Spec 10 and 13; M 2.5, 4.3, 4.5): its author
 *     edits it where they write (56, 57), which marks it edited and mentions nobody anew, and
 *     deletes it where they read it; nobody else edits or deletes it, whoever manages the
 *     channel's group and an admin neither (since 2026-12-01): whoever administers the hub
 *     takes a message out with a command; in a project that has ended a message is deleted and
 *     nothing else. Whoever writes in a conversation reacts to its
 *     messages with the standard emoji, once each. A thread's first message that has replies
 *     leaves "Message deleted", with its replies; the hub's own lines are nobody's to change.
 * 59. A mention is of one person in the channel (M 9, 4.1), but its writer: picked from what the
 *     box offers after an @, which writes their name as everyone reads it (6), or written as @
 *     and a name that only one of them has, so read or the first, and fixed when the message is
 *     sent. `@channel` comes from whoever manages the channel's group alone
 *     (M 4.3), and from anybody else is plain text. A DM mentions nobody.
 * 60. A DM's message carries a card of what the DM was begun from (M 10), as the hub decides it
 *     from its address: a team or project whose page shows to its sender (14), or a piece of
 *     feedback of the other person's where the sender is an admin (18); only the first message
 *     sent after it, and none where the sender sent one with it there before.
 * 61. What somebody is emailed of messaging (M 16 to 19) is theirs to set alone: each line of
 *     each conversation in their list (56) and of each DM of theirs (57), in its head, on their
 *     profile, and on the page an email's link opens for them without signing in, which shows
 *     the conversations that email held and nothing else. An email holds what counts as unread
 *     for them by the line of their setting it falls under, and leaves with what of it they may
 *     read at that moment (55 to 57), as their pages show it; nobody else's email is read by
 *     anybody, and whoever has no messaging is emailed nothing. Every line of the hub's in a
 *     channel counts as unread for whom its applications are told (29: its lead; of a project
 *     without one its creator, else its team's lead; of one that follows a template (67)
 *     nobody), but what they did themselves: on
 *     "Everything else" where it does not mention them (since 2026-12-08).
 * 62. What messaging adds to the hub's other pages (M 31, 2.3, 34; since 2026-11-30) is for
 *     whoever has messaging (55), and nobody else's: with the switch off they are as they were.
 *     A team's or a project's page offers its channel to whoever reads it (56), and anyone else
 *     a DM with whom the page names, with its card (60): its lead, of a project without one its
 *     creator, else its team's lead, where that person has messaging. A task's discussion, and
 *     how many messages it has in a list of tasks, show to whoever opens its channel. Wherever
 *     a page names a person, it offers a DM with them where they have messaging and are not the
 *     reader, and an admin answers a piece of feedback in one where its writer has messaging
 *     (18): nobody is offered somebody to write to who has none (57). The tab's count stands on every page,
 *     as Messages counts it.
 *
 * How a project is joined (data/manage.ts; since 2026-11-30), tested in managing.test.ts:
 *
 * 63. How a project is joined follows from whom it is shared with (Simon's word of the
 *     evening of 2026-11-30 in the vault's item "let people join quest projects with one click
 *     instead of applying"; before, its creator picked it as they created it, and from that
 *     afternoon on whoever managed it changed it): a team's project through its team, with
 *     one click (32); one shared with only the people its creator invites with one click, by
 *     whoever they send it to (30); one listed for everyone as its creator picked when they
 *     asked to list it (33, 34; since 2026-12-10, before which a collab by application and a
 *     quest with one click), with one click where nobody picked, as it is listed (47), until
 *     whoever manages it picks the other way, which nobody else does. Not a template, which
 *     nobody joins (30), nor a project that nobody joins (7).
 *     Made joined with one click, a project listed for everyone has nothing waiting: the
 *     applications that wait are accepted by whoever picked it, as by hand (13), and each
 *     applicant is emailed; unlisted, it keeps them waiting, for whoever manages it to decide.
 *     Its questions stay stored whatever its way in, and the applications it had show in its
 *     Manage.
 *
 * The email of a team's new project (data/projects.ts; since 2026-12-01, Matilda's ask in the
 * vault's item "email members about new projects in the teams and groups they are part of"),
 * tested in projects.test.ts:
 *
 * 65. When somebody creates a project as one of their teams' (33: a national team, a local
 *     group or a local circle), whoever else is a member of that team and in the hub is emailed
 *     that it has a new project, once per project, ever, where the team is not hidden: not of a
 *     project that was a team's before 2026-12-01, not for an applicant who waits. Each sets
 *     for themselves whether such emails come, while they are in the hub: by the link at their
 *     foot, without signing in, and on their own profile while they are a member of a team that
 *     is not hidden. Nobody learns who else was emailed: each email is one's own.
 *
 * The volunteer agreement (data/agreement.ts; since 2026-12-04, as Simon and Matilda settled it
 * for the vault's item "have volunteers sign the volunteer agreement after approval"), tested in
 * agreement.test.ts:
 *
 * 66. Whoever is in the hub has signed the volunteer agreement's current version
 *     (`AGREEMENT_VERSION`, lib/agreement.ts) before any page of the hub opens to them, admins
 *     too: every page sends them to the agreement's own page until they have (lib/session.ts).
 *     One signs for oneself alone, by typing one's full name and confirming that one is 18 or
 *     older: whoever has signed up as one sends the application, whoever is in the hub on that
 *     page. Admins alone read who has signed which version, as whom and when, and who has not.
 *
 * The projects a new local circle or local group gets (data/manage.ts, data/projects.ts; since
 * 2026-12-04, Simon's word in the vault's item "give every new local circle a starter project on
 * local organizing"; a group's since 2026-12-15), tested in projects.test.ts and following.test.ts:
 *
 * 67. Admins alone pick, on Advanced, the templates that every new local community gets, and
 *     those that every new local group gets (since 2026-12-15, Simon's ask), of every template,
 *     hidden or not (until 2026-12-15 only of those that showed to everyone, and hiding one took
 *     it out): making one no template takes it out. A local community created after that gets
 *     a project of its own made from each of its templates, which follows it (since
 *     2026-12-15): the community's project, unlisted, without a creator, which only admins
 *     manage (29), with the template's name and description, time, resources, photo and tasks,
 *     which change as the template's change, every copy at once: a task added, changed, moved or
 *     removed there is so in each, which keeps what its own people did of it (who has it, done,
 *     the result, who has done it for themselves, the ticks of the steps whose lines stayed).
 *     Nobody changes them in the copy (10, 45, 74). A local group made after that, by an admin
 *     (11) or from a local community (48), gets a project of its own made from each of its
 *     templates, which follows nothing, and which its lead manages as any of its projects (29);
 *     the community's projects that followed a template then end as done and follow nothing any
 *     more. Each such project is its team's starter project: every member of the team is a
 *     member of it, whoever joins the team from then on too, at once, and nobody is emailed of it
 *     (65); whoever leaves the team leaves it (38). The communities that were there before, and
 *     the local groups, get one by hand alone, from whoever administers the hub (`npm run
 *     copy-template`; since 2026-12-07): of one template, hidden or not, each of them that is
 *     not hidden and has no project of its kind and name yet, made as for a new one of its kind.
 *     A template that goes leaves its copies their own projects, as they were, and their teams'
 *     starter projects still.
 *
 * Pictures in texts (data/pictures.ts; since 2026-12-07, Simon's ask), tested in
 * pictures.test.ts:
 *
 * 68. Whoever is in the hub adds a picture to a text of markdown they write ("Add a picture"
 *     beside its label): a JPEG, PNG or WebP of 1 MB at most, up to 50 in 24 hours, admins
 *     without a limit. It is stored as it was sent, at an address nobody guesses, and names
 *     nobody. Whoever is in the hub sees it by its address, nobody else; and a text shows no
 *     other image.
 *
 * Who lives near a local circle or a local group (data/teams.ts; since 2026-12-09, Simon's word
 * in the vault's items "let circle members invite the volunteers near them by message" and
 * "list hub members nearby on local groups too, for members only, and drop the email of a new
 * local group"), tested in teams.test.ts:
 *
 * 69. Whoever is in a local circle or a local group, or manages it (39), reads on its page
 *     (40) who else is in the hub with a ZIP code on the map within `NEARBY_MILES` of where it
 *     stands (as 54 places it and measures) and is not in it, nearest it first, as the map's lists of
 *     people show them (6, 54): by name, with their town and their miles in steps of 5, and
 *     "Message" where both have messaging (57), to invite them by hand, and where nobody is, that
 *     nobody is (since 2026-12-15, Simon's ask): the hub emails nobody
 *     of a local group established near them (until 2026-12-09 it did, once per group, as
 *     rule 64). Never the reader themself; nobody else reads it there, whom the map shows who
 *     lives near a place (54); nobody of a national team, nor of a team without a place.
 *
 * Files in messages (data/files.ts; since 2026-12-10, Simon's go in the vault's item "let people
 * send files in the hub's messages"), tested in files.test.ts:
 *
 * 70. Whoever has messaging (55) uploads a file to send with a message where files are on: 25 MB
 *     at most, no program or script, up to 250 MB and 100 files in 24 hours, admins without a
 *     limit. Until it is sent, only they open it; they send it, with a message or alone as one,
 *     where they write (56, 57), and only a file of their own that is not sent yet. Then whoever
 *     reads its message opens it, as they read it at that moment (56, 57), and nobody else; it
 *     goes with its message, and one not sent goes a day after its upload.
 *
 * The events of a project or a team (data/events.ts; since 2026-12-10, round 2 of the vault's
 * item "consider revamping projects so it's not project level quest vs collab but task level",
 * Spec 10, in place of a task for everyone that was an event), tested in events.test.ts:
 *
 * 71. Whoever edits a project's or a team's texts (10, 39: whoever manages it, and a local
 *     circle's members) adds events to it, changes them and removes them: each with its title,
 *     and a day, the time it starts as one line says it and a link where it has them. Not of a
 *     template, whose copies get none (30), nor of a project that has ended. Whoever opens its
 *     page reads its events whose day is today or ahead, the nearest first, and those without
 *     a day, which stand until they are removed (31, 40); one whose day has passed shows
 *     nowhere. A card of it says the day of its next event.
 *
 * The email of a new event (data/events.ts; since 2026-12-11, Simon's ask), tested in
 * events.test.ts:
 *
 * 72. When somebody adds an event to a project or a team (71), whoever else is a member of it
 *     and in the hub is emailed of it, once, where the group shows (14: not hidden, nor a
 *     project of a hidden team): not of an event that was changed, nor of one added before
 *     2026-12-11; not for an applicant who waits, and not in Get started, whose members have no
 *     membership (7). Each sets for themselves whether such emails come, while they are in the
 *     hub: by the link at their foot, without signing in, and on their own profile while they
 *     are a member of a team or a project that shows. Nobody learns who else was emailed: each
 *     email is one's own.
 *
 * How a team's members get its roles (data/roles.ts; since 2026-12-14, Matilda's ask and Simon's
 * word in the vault's item "let team members claim or apply for open roles on the hub"), tested in
 * roles.test.ts:
 *
 * 73. A member of a team (its lead, a team member, a trial team member) claims an open role of it
 *     (53) with one click: they hold it at once, and where two claim one that a single person is
 *     to hold, one of them does. Where whoever manages the team set it so, they apply for it
 *     instead, with a text or without; whoever manages the team claims it all the same, as they
 *     could give it to themselves. An application waits, one of a person's for a role at a time, until
 *     whoever manages the team, who reads it with what a lead reviews of an applicant (4), and
 *     admins in the one list of every application (5), accepts it, and its applicant holds the
 *     role, or rejects it; until its applicant withdraws it; or until they claim the role or
 *     are given it. Then nothing of it is kept but in history, and they may apply again. Whoever
 *     holds a role gives it back. Whoever is not in the team gets into it first (7, 12, 17); an
 *     application to the team that they began on a role's page says which role it was. Whoever
 *     reviews the team's applications (29) is emailed that one for a role came in, and its
 *     applicant what was decided; that somebody claimed a role or gave one back is the hub's line
 *     in the team's channel, for its lead (61), and no email of its own. Whatever ends a
 *     membership ends that person's applications for the team's roles (38).
 *
 * The photo across the head of a project's or a team's page (data/page-photos.ts; since
 * 2026-12-14, Simon's feedback and the vault's item "let whoever manages a hub project or team
 * give its page a photo"), tested in page-photos.test.ts:
 *
 * 74. Whoever edits a project's or a team's texts (10, 39: whoever manages it, and a local
 *     circle's members) gives its page a photo, replaces it and removes it: a JPEG, PNG or WebP
 *     of 1 MB at most, one at a time. It is stored as it was sent, at an address nobody guesses,
 *     new with each upload, and names nobody; one that is replaced or removed is deleted, and
 *     so is one whose group goes. Whoever may open the page sees it (14, 22), nobody else. A
 *     project made from a template starts with a copy of the template's (33, 67); one that
 *     follows a template has its photo, as it changes, and nobody changes it in the copy.
 *
 * The hub as a member sees it (lib/session.ts; the vault's item "let admins see the hub as a
 * member does", on Simon's feedback of 2026-12-14), tested in app/member-view.test.ts:
 *
 * 75. An admin sees the hub as a member, in one browser, from "See the hub as a member" on their
 *     own profile until "Back to admin" in the bar that every page then has: every rule holds
 *     for them there as for a member who is no admin (`asMember`), in what they read, open and
 *     change, and what they lead or manage stays theirs, as anybody's. It only takes rights
 *     away, and only from an admin: for anybody else it changes nothing and shows nothing. What
 *     they are to others stays as it was: whose name everyone reads whole (6), who is listed as
 *     an admin, whom the admins' emails and alerts reach; and so does what keeps an admin's
 *     account from deletion (20).
 *
 * Sub-teams (data/teams.ts, data/memberships.ts; since 2026-12-18, Matilda's ask and Simon's word
 * in the vault's item "let hub teams have sub-teams, one level deep"), tested in
 * sub-teams.test.ts:
 *
 * 76. A national team or a local group has sub-teams, one level deep: a sub-team is a team of
 *     its own (39 to 41, 52, 53, 65, 71 to 74) that is part of its parent, and has none itself;
 *     a local circle has none. Whoever leads the parent and admins add one, with its name and
 *     description, led by whoever added it, a member with that, until they make one of its
 *     members its lead, which they alone do of it besides admins (11). Whoever leads the parent
 *     manages its sub-teams as their own leads do (39), and their projects as a team's lead
 *     manages the team's (29), and so reads their channels (56). Each
 *     member of a sub-team is a member of its parent (the trigger `sub_team_parents`): whoever
 *     gets into a sub-team gets into its parent with it, a trial team member where they are one
 *     in the sub-team (41), where an application of theirs to the parent is settled. A member of
 *     the parent joins its sub-teams with one click; anybody else gets in as the parent is got
 *     into (7, 12, 17), on the sub-team's own page, whose applications its lead and its
 *     parent's decide (13). Whatever ends a membership of the parent ends those of its
 *     sub-teams with it (38), and nobody leaves the parent, nor is removed from it, while they
 *     lead one of them (19, 21). A hidden parent's sub-teams are hidden with it (14). A
 *     sub-team has no place, no map pin, no starter project (67), nobody nearby (69) and no
 *     Discord role. Teams lists it among the person's own teams alone, after its parent, whose
 *     card names its sub-teams; its parent's page lists those the reader may see, below its open
 *     roles, and says so where there are none. Whoever manages a project of the parent or of one
 *     of its sub-teams moves it to another of them (not a starter project, a template or a
 *     project that follows one), without an email: the project's members who are not in the
 *     team it moves to join that team with it, as one click would let them (32).
 *
 * A read that is not allowed returns null, exactly like a row that does not exist; a write
 * that is not allowed changes nothing. Functions without a `Person` serve what happens before
 * sign-in (the signup form, sign-in links).
 * Each rule has a test: 1 to 21 in rules.test.ts, the others where their heading says; a new
 * rule gets a line here and a test there.
 */

type Led = Pick<Group, 'leadId'>

/**
 * What says who manages a group (rules 4, 29 and 39): its lead; of a project also its creator,
 * its team's lead and its managers, but of one that follows a template (67), admins alone; of a
 * sub-team also its parent's lead, and so of a sub-team's project too (76). A local community
 * has no lead: admins alone manage it.
 */
export type Managed = Pick<Group, 'kind' | 'leadId' | 'creatorId' | 'followsId'> & {
  team: (Led & { parent: Led | null }) | null
  parent: Led | null
  managers: { userId: string }[]
}

/** Rule 29: a manager of a project manages it while they are a member of it. */
const STILL_MEMBER = { membership: { status: 'member' } } satisfies Prisma.ManagerWhereInput

/** The same as what a query selects. */
export const MANAGED = {
  kind: true,
  leadId: true,
  creatorId: true,
  followsId: true,
  team: { select: { leadId: true, parent: { select: { leadId: true } } } },
  parent: { select: { leadId: true } },
  managers: { where: STILL_MEMBER, select: { userId: true } },
} satisfies Prisma.GroupSelect

/** Rule 22: whether the person is in the hub: a trial member or a member. */
export function inHub(person: Pick<Person, 'standing'>): boolean {
  return person.standing === 'trial' || person.standing === 'member'
}

/** The same as a filter on people. */
export const IN_HUB = { standing: { in: ['trial', 'member'] } } satisfies Prisma.UserWhereInput

/**
 * Rule 24: whether the person's way in is the page that lets them in without an application
 * (`/join`): they are invited.
 */
export function entersWithoutApplying(person: Pick<Person, 'standing'>): boolean {
  return person.standing === 'invited'
}

/**
 * Rules 15 and 29: whether a human let the person in: they are in the hub, or invited (24),
 * whom a lead accepted. Not whoever has only signed up or applied, though they may be a
 * member of a project anybody joins since before v2, nor whoever was taken out since.
 */
export function vetted(person: Pick<Person, 'standing'>): boolean {
  return inHub(person) || person.standing === 'invited'
}

/** Rule 66: whether the person has signed the volunteer agreement's current version. */
export function hasSigned(person: Pick<Person, 'agreementVersion'>): boolean {
  return (person.agreementVersion ?? 0) >= AGREEMENT_VERSION
}

/** Rules 5 and 22: an admin who is in the hub, as every admin is (`npm run sign-in-link`). */
export function isAdmin(person: Pick<Person, 'standing' | 'isAdmin'>): boolean {
  return inHub(person) && person.isAdmin
}

/**
 * Rule 75: the signed-in person as the hub treats them while they see it as a member: without
 * the admin's flag, which every rule reads of them (`isAdmin`, `canManage`, `visibleTo`,
 * `hasMessaging`, …). Nothing else of them changes. lib/session.ts gives it to every page,
 * action and route; what other people read of them comes from the database, which it leaves
 * as it is.
 */
export function asMember(person: Person): Person {
  return { ...person, isAdmin: false }
}

/**
 * Rule 55: whether the person has messaging: they are in the hub, and its switch (lib/env.ts)
 * stands at everyone, or at some and they are an admin or one of the accounts it names.
 */
export function hasMessaging(person: Pick<Person, 'standing' | 'isAdmin' | 'email'>): boolean {
  if (!inHub(person)) return false
  const { messaging } = env
  if (messaging === 'some') return person.isAdmin || env.messagingFor.includes(person.email)
  return messaging === 'everyone'
}

/**
 * Rules 57 and 62: whether the person writes to `other` in a DM, and is offered to: both have
 * messaging, and `other` is somebody else. "Message" beside a person, wherever a page names
 * them, asks it (M 34: nobody is offered somebody to write to who has no messaging).
 */
export function writesTo(
  person: Pick<Person, 'id' | 'standing' | 'isAdmin' | 'email'>,
  other: Pick<Person, 'id' | 'standing' | 'isAdmin' | 'email'>,
): boolean {
  return other.id !== person.id && hasMessaging(person) && hasMessaging(other)
}

/**
 * The same as a filter on people: nobody passes it while messaging is off. Of another position
 * of the switch than the one it stands at, where `position` and `named` say one (`noteSwitch`
 * in data/messages.ts: where it stood when the hub last started).
 */
export function withMessaging(
  position: string = env.messaging,
  named: string[] = env.messagingFor,
): Prisma.UserWhereInput {
  if (position === 'everyone') return IN_HUB
  if (position !== 'some') return { id: { in: [] } }
  return { ...IN_HUB, OR: [{ isAdmin: true }, { email: { in: named } }] }
}

/**
 * Rules 14 and 76: a group that is not hidden, nor a project or a sub-team of a team that is,
 * nor a project of a sub-team of one.
 */
export const SHOWN = {
  hidden: false,
  NOT: [
    { team: { is: { hidden: true } } },
    { parent: { is: { hidden: true } } },
    { team: { is: { parent: { is: { hidden: true } } } } },
  ],
} satisfies Prisma.GroupWhereInput

/** Rule 22: a filter that no group passes: what there is for whoever is not in the hub. */
const NOTHING = { id: { in: [] } } satisfies Prisma.GroupWhereInput

/** What a project or a team is, of the kinds: everything but the vacancy. */
const JOINABLE = [...PROJECTS, ...TEAMS]

/**
 * Rules 3 and 6: the groups whose members see each other: a team, and a project joined by
 * application. Everyone is in Get started and joins a project that anybody joins alone, and
 * whoever is accepted for a vacancy is a member of nothing.
 */
export function shares({ kind, byApplication, enrolls }: Joining): boolean {
  if (enrolls !== null || kind === 'vacancy') return false
  return TEAMS.some((team) => team === kind) || byApplication
}

/** The same as a filter. */
export const SHARED = {
  enrolls: null,
  OR: [{ kind: { in: [...TEAMS] } }, { kind: { in: [...PROJECTS] }, byApplication: true }],
} satisfies Prisma.GroupWhereInput

/**
 * Rules 19 and 21: the groups whose members leave, or are removed: a project and a team.
 * Nobody leaves a project nobody joins (7), and whoever is accepted for a vacancy is a member of
 * nothing.
 */
export const LEAVABLE = {
  kind: { in: JOINABLE },
  enrolls: null,
} satisfies Prisma.GroupWhereInput

/**
 * Rules 10, 45, 67 and 74: a group whose name, texts, photo and tasks are its own, to change: not
 * a project that follows a template, whose are the template's.
 */
export const OWN_CONTENT = { followsId: null } satisfies Prisma.GroupWhereInput

/** Rule 7: the project everyone signed in is a member of, without a membership: Get started. */
export const FOR_EVERYONE = { enrolls: 'everyone' } satisfies Prisma.GroupWhereInput

/**
 * Rules 2 and 7: the person's own status in a group, from their membership, if any: in Get
 * started everyone is a member.
 */
export function statusIn(
  group: Pick<Joining, 'enrolls'>,
  own: { status: MembershipStatus }[],
): MembershipStatus | null {
  if (group.enrolls === 'everyone') return 'member'
  return own[0]?.status ?? null
}

/**
 * Rules 4, 5, 10, 29, 39 and 76: an admin, the group's lead, of a sub-team its parent's lead,
 * and of a project its creator, its team's lead, of a sub-team's project its parent's lead, and
 * its managers. A local community, which has no lead, and a project that follows a template
 * (67), admins alone.
 */
export function canManage(person: Person, group: Managed): boolean {
  if (!inHub(person)) return false
  if (person.isAdmin || group.leadId === person.id) return true
  if (group.kind === 'sub_team') return group.parent?.leadId === person.id
  if (!isProject(group.kind) || group.followsId !== null) return false
  return (
    group.creatorId === person.id ||
    group.team?.leadId === person.id ||
    // Of a sub-team's project also its parent's lead (rule 76).
    group.team?.parent?.leadId === person.id ||
    group.managers.some(({ userId }) => userId === person.id)
  )
}

/**
 * The same as a filter: the groups the person manages. A write that carries it changes
 * nothing for anybody else, whatever happened between the page and the click.
 */
export function managedBy(person: Person): Prisma.GroupWhereInput {
  if (!inHub(person)) return NOTHING
  if (person.isAdmin) return {}
  return {
    // What follows a template, admins alone (rule 29); a team follows none.
    followsId: null,
    OR: [
      { leadId: person.id },
      { kind: { in: [...PROJECTS] }, creatorId: person.id },
      // Only a project has a team, and only a sub-team a parent (rule 76).
      { team: { leadId: person.id } },
      { parent: { leadId: person.id } },
      { team: { parent: { leadId: person.id } } },
      { kind: { in: [...PROJECTS] }, managers: { some: { userId: person.id, ...STILL_MEMBER } } },
    ],
  }
}

/**
 * Rule 39: whether the person edits a local community's description and resources as one of
 * its members, who do not manage it: one that is not hidden (14), with their own status in it.
 */
export function editsAsMember(
  person: Person,
  group: Pick<Group, 'kind' | 'hidden'>,
  membership: MembershipStatus | null,
): boolean {
  return (
    inHub(person) && group.kind === 'local_community' && !group.hidden && membership === 'member'
  )
}

/**
 * The same as a filter, with what the person manages: the groups whose texts they edit. A
 * write of anything but a community's description and resources carries `managedBy` instead.
 */
export function editedBy(person: Person): Prisma.GroupWhereInput {
  if (!inHub(person)) return NOTHING
  // Prisma passes nothing for an empty filter among others: an admin edits everything.
  if (person.isAdmin) return {}
  const ofMembers = {
    kind: 'local_community',
    hidden: false,
    memberships: { some: { userId: person.id, status: 'member' } },
  } satisfies Prisma.GroupWhereInput
  return { OR: [managedBy(person), ofMembers] }
}

/**
 * Rules 14, 22 and 30: the groups the person may see at all: every one they manage, and those
 * that are not hidden, a template too (since 2026-11-28), Get started among them. None for
 * whoever is not in the hub.
 */
export function visibleTo(person: Person): Prisma.GroupWhereInput {
  if (!inHub(person)) return NOTHING
  if (person.isAdmin) return {}
  return { OR: [SHOWN, managedBy(person)] }
}

/** Rule 32: the groups the person may get into, as far as a team decides it. */
export function joinableBy(person: Pick<Person, 'id'>): Prisma.GroupWhereInput {
  return {
    template: false,
    OR: [
      { teamId: null },
      { team: { memberships: { some: { userId: person.id, status: 'member' } } } },
    ],
  }
}

/** Rule 3: `membership` is the person's own status in the group, null if they have none. */
export function seesMemberContent(
  person: Person,
  group: Managed,
  membership: MembershipStatus | null,
): boolean {
  return inHub(person) && (membership === 'member' || canManage(person, group))
}
