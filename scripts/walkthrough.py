#!/usr/bin/env python3
"""Walk through the hub in a browser as each of the seed's people, at desktop and phone width, and screenshot their
pages.

Usage: scripts/walkthrough.py [--dark] [url] [out_dir]
  --dark   in dark mode (the browser asks for it, as a device set to dark does); out_dir's default then ends in -dark
  url      default: BETTER_AUTH_URL of .env, else http://localhost:3000: the local stack (`npm run local`, `npm run dev`)
  out_dir  default: /tmp/pfp-hub-walkthrough (screenshots desktop-NN-state-page.png, phone-NN-state-page.png)

Run it from the repository's root, with the local stack up. It seeds the local database anew before each width
(`npm run seed`: never point it at anything else) and signs in as each of the seed's people (`CAST` in
scripts/seeding.ts) with a link from `npm run sign-in-link`.

This is what holds for any page (the project ",create hub v2", Spec 22): everyone can sign in; each of their pages
answers, has the hub's frame and the link to the privacy page, raises no console error and has no row of a list of
people that runs out of its cell; and each is
screenshotted, a page of the map on a desktop screenful by screenful, as someone scrolling sees it: its map stays in
place. An item that builds a page adds it to PAGES, for whoever has it, and what the page has to show to
`checks`. Whoever is in the hub has the frame's tabs on every page, and nobody else has (Spec 6); whoever is signed in
has the feedback button; every page has the switch between light and dark in its top bar, which is pressed once; a
sign-in link opens the application itself, signed out, where the application follows. Then `story` goes the way into the hub, saved
for real: applying, feedback from the waiting page, an admin's Accept, the invitation's one button, a direct link
signed in and signed out, and one that turns away whoever was rejected or taken out, the request at the end of the
trial month, the past applications, taking a person out. `people`
goes the map's people, profiles and Resources (Spec 14.5, 16; the map's Spec, People): the three filters, a profile from
the map's list and an admin's, Edit, with a name too long kept as typed, also without scripts, an admin's view of a profile, and an admin's Edit of Resources: a section, a
resource, moved. And `projects` goes through Projects (P 14 to 16): joining a project with one click, a task for everyone
marked done, the steps of one ticked by a member for herself, a task taken, which asks once to book the time for it, its steps ticked, which keeps what was typed
of its result, and done on its page with where its result is, and given back, with that to copy, an application with its creator's questions and its Withdraw,
Leave, a template's old addresses below /projects/, which lead below /templates/, a project created from a template by
"Use this template" on its page, its request to be listed, from "Share with" in its Manage, and "End
project", one listed for everyone from the start, and a team's, whose page says how many of the team were emailed of
it (rule 65). And `teams`
goes through Teams (P 17 to 19): the local circle nearby, joined with one click from Teams, and left; an
local circle created, a project of it from a template, and its application to become a local group; an
application to a national team, withdrawn and sent again; the application to lead a local group; a local group joined
with one click too; and a local group's old address; a local circle's member editing its texts in its Manage, and adding an event there. Last, `manage` goes through Manage and the admins'
screens (Spec 14.1, 15, 18, 19) as a project's creator, a team's lead and an admin: a project's tasks in their form, with
steps and a due date, a step ticked by whoever manages it, tasks moved up and down, an application accepted, a member made a
manager and taken back, "End project" and its way back; "Make team member" and Remove; a team's role added in its form and
given to two members, found beside them on the team's page and on its own, taken back from there, which makes it open,
and removed; the admins' one list with a
request to list a project, a local circle's application to become a local group and an application to lead
one, each decided there, none undone; a project recommended in its Manage, whose Save leads to its page; a local
circle's lead named; a national team and a local group added, and someone added to the national team by name; a task for everyone in its form, opened from the project's page, with a due date and steps;
an event added in Manage, shown on the project's page, refused with a day that has passed, and removed; and a project, whose first task is added from its page, made no template while its creator is in it,
which Admin says, then made one once she has left, hidden, whose Manage then has no members and nothing for members,
which Projects then lists no more, Resources lists as a card marked so, whose page has nobody in it, which the admin's
form offers marked so and a volunteer has nowhere, and given its line and shown again from there, which the volunteer
then has on Resources and in his form; and a template made by "Create a template" on Resources, hidden, with its first
task, which a volunteer neither sees nor makes. And
`journey` goes one volunteer the whole way through these parts, into a local circle of her own, a local group
then, and a direct link made
in its form. A local group's invite link is opened signed out, before acceptance (and offered once in) and in the
hub, where it is declined and then joined from the bar below the top bar; a national team's leads from that bar to its
application. Last, `the_map` goes over the map (the vault's task "add a events and groups map", Spec) with the mouse,
the finger and the keyboard: what the mouse says over a shape, a click that zooms and Back, "Skip the map" and where
the focus goes after a selection, the switch to the shading and back, a row of the panel, the map's crumbs and
"Zoom out", "Show more", the old address of People, a member without a ZIP code who adds one and joins the local group
nearby from the map, and the page without scripts. And `names`, which runs first, on the seed as it was written, holds
rule 6's names (since 2026-11-30): whoever manages nothing reads nobody else's last name but an admin's, and no Discord name
(`names_check`, which every page of theirs above meets too), a lead their group's members' whole, an admin everybody's.
Then `messages`, on the seed as it was written too, goes through Messages (the
vault's project ",implement messaging in the hub"): the list of one's channels and a channel with its messages, which
opens at its newest; a message sent, which stands in the channel while the page stays as it is; another person's page,
which shows it by itself, with what they had half typed still in their box; a channel that whoever manages its group
opens without being in it, one that nobody else opens, and one of a project that has ended; reading and sending
without scripts, a DM among it; and `direct`: what is unread, with its New line, read on one device and so on the
other, a DM answered, which the other's list shows by itself, a DM begun, the box's Enter, the message shown while it is
sent, what was typed kept across a reload and a failed send, and a time by the browser's own time zone; and `threads`:
Threads, a thread beside its channel or as a screen of its own, read, a reply also sent to the channel, which another's
Threads shows by itself, Reply on a message, a message linked to a task, which begins its thread or answers it, and the
same without scripts (`projects` checks the hub's own lines of the project it creates); and `announcements`: one
posted as a bar until a day, marked done from its page, its typo fixed, which keeps the mark, and taken down, and a
draft, posted, then taken down from the list; and, last, `files`: a photo and a flyer sent in a channel, a flyer alone in
a DM, who opens them and who does not. Fails (exit 1) on any of these. Needs Python Playwright with Chromium.
Then scripts/color_balance.py [out_dir] measures red and blue per screenful; look at the screenshots too. The hub follows
the device's light or dark mode until someone presses its switch: run it once with --dark as well.
"""

import json
import re
import subprocess
import sys
from urllib.parse import quote
from datetime import date, timedelta
from pathlib import Path

from playwright.sync_api import TimeoutError as PlaywrightTimeout
from playwright.sync_api import expect, sync_playwright

# A check waits 15 s before it fails, not Playwright's 5: other sessions' servers and tests share the machine.
expect.set_options(timeout=15_000)


def env_url():
    """The hub's address of this worktree's .env, where a second worktree has a port of its own."""
    env = Path(".env")
    found = re.search(r"^BETTER_AUTH_URL=(\S+)", env.read_text(), re.M) if env.exists() else None
    return found.group(1) if found else "http://localhost:3000"


DARK = "--dark" in sys.argv[1:]
ARGS = [arg for arg in sys.argv[1:] if arg != "--dark"]
URL = (ARGS[0] if ARGS else env_url()).rstrip("/")
OUT = Path(ARGS[1] if len(ARGS) > 1 else "/tmp/pfp-hub-walkthrough" + ("-dark" if DARK else ""))
SCHEME = dict(color_scheme="dark" if DARK else "light")
VIEWPORTS = {
    "desktop": dict(viewport={"width": 1440, "height": 900}, **SCHEME),
    "phone": dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, **SCHEME),
}

# Who is in the hub, of the states in `CAST`: they have the tabs. Everybody else has their way in, and nothing else.
OUTSIDE = {"new", "waiting", "invited", "rejected"}
# Who has signed up and not applied, of the states in `CAST`: a sign-in link opens the application (Spec 6), signed out.
APPLICANTS = {"new", "rejected"}

# The rally at the Capitol, one of the two events in person of the calendar's fixture (lib/luma-fixture.ics), which a
# local run has on whatever day it runs (lib/luma.ts): its view of the map is at its id.
RALLY_DC = "evt-jWZWY9w5JPHRVBe"

# The pages each of the seed's people opens, by their state in `CAST`; "*" is everyone's: `/` opens Projects for
# whoever is in the hub, and leads everybody else to their way in (the application, the waiting page, the page with
# the one button). Projects, Teams and Resources are v2's (P 14 to 21), and so are Manage and the admins' pages
# (Spec 14.1, 18, 19); the map stands where v2's People stood (the vault's task "add a events and groups map", Spec):
# the US in dots and shaded, a state, a district, and each kind of point (one's own with a local group nearby, without
# one and with an event nearby, a town area, a local group, an event), the people's filters and all of the people. The
# announcements (rule 16): a task marked done and one not, a past one, a message that is no task, a draft, and the
# admins' list and form.
PAGES = {
    "*": ["/"],
    "new": ["/me/delete"],
    "accepted": [
        "/map",
        "/map/you",
        "/map/nm",
        "/me",
        "/projects/browse",
        "/projects/get-started",
        "/projects/get-started/2",
        "/projects/talk-to-friends",
        "/projects/talk-to-friends/2",
        "/teams",
        "/teams/new",
        "/teams/local",
        "/teams/comms",
        "/teams/comms/roles/comms-press-officer",
        "/teams/comms/roles/comms-designer",
        "/teams/comms/apply",
        "/teams/comms/apply?role=comms-designer",
        "/teams/social-media",
        "/teams/social-media/apply",
        "/teams/madison",
        "/teams/lead",
        "/announcements/3",
    ],
    "accepted-nearby": [
        "/messages",
        "/projects/talk-to-friends/1",
        "/projects/movie-night",
        "/projects/movie-night/1",
        "/projects/movie-night/4",
        "/projects/movie-night/tasks",
        "/projects/meet-your-representative",
        "/teams",
        "/teams/asheville",
        "/teams/greenville",
        "/map/you",
        "/map/groups/asheville",
        "/map/nc-11",
    ],
    "active": [
        "/messages",
        "/me",
        "/me/edit",
        "/teams",
        "/map",
        "/map?people=58",
        "/map?shade=1",
        "/map/nc?shade=1",
        "/map/nc?interests=local_group&hours=from_2_to_5",
        "/map/nc?interests=events&interests=lawmakers",
        "/map/places/asheville-nc",
        "/resources",
        "/resources/comms-strategy",
        "/resources/materials",
        "/resources/qr",
        "/projects/get-started",
        "/projects/get-started/2",
        "/projects/get-started/3",
        "/templates/template-local-organizing",
        "/projects/meet-your-representative",
        "/projects/meet-your-representative/2",
        "/projects/meet-your-representative/4",
        "/projects/newsletter",
        "/projects/newsletter/2",
        "/projects/newsletter/3",
        "/projects/newsletter/4",
        "/projects/newsletter/tasks",
        "/projects/movie-night/1",
        "/projects/movie-night/2",
        "/projects/movie-night/6",
        "/projects/a-talk-for-churches-and-civic-clubs",
        "/manage/a-talk-for-churches-and-civic-clubs",
        "/projects/new",
        "/templates/template-movie-night",
        "/projects/new?template=template-movie-night",
        "/projects/senate-hearing-phone-bank",
        "/teams/local",
        "/teams/asheville",
        "/teams/asheville/new-project",
        "/teams/asheville/become-a-group",
        "/teams/comms",
        "/teams/comms/roles/comms-newsletter-editor",
        "/teams/comms/roles/comms-designer",
        "/teams/comms/roles/comms-social-media-manager",
        "/teams/social-media",
        "/teams/community-engagement",
        "/announcements/2",
        "/announcements/3",
        "/announcements/4",
    ],
    "month-end": [
        "/messages",
        "/projects/movie-night",
        "/projects/movie-night/3",
        "/projects/movie-night/4",
        "/projects/t-shirts-and-stickers",
        "/projects/t-shirts-and-stickers/apply",
        "/teams/asheville",
        "/manage/asheville",
    ],
    "member": [
        "/apply",
        "/projects/browse",
        "/projects/talk-to-friends",
        "/projects/talk-to-friends/3",
        "/projects/t-shirts-and-stickers",
        "/teams/greenville",
    ],
    "direct-link": ["/apply", "/me", "/teams", "/teams/greenville"],
    "sub-team-lead": [
        "/messages",
        "/teams",
        "/teams/comms",
        "/teams/social-media",
        "/manage/social-media",
    ],
    "team-lead": [
        "/teams",
        "/teams/community-engagement",
        "/manage/community-engagement",
        "/projects/welcome-calls",
        "/manage/welcome-calls",
    ],
    "creator": [
        "/projects/t-shirts-and-stickers",
        "/manage/t-shirts-and-stickers",
        "/projects/getting-started-boise",
        "/projects/getting-started-boise/1",
        "/teams",
        "/teams/boise",
        "/manage/boise",
    ],
    "group-lead": ["/messages", "/me", "/teams/greenville", "/manage/greenville"],
    "manager": [
        "/projects/movie-night",
        "/manage/movie-night",
        "/manage/movie-night/add-member?name=o",
        "/manage/movie-night/add-member?limit=1",
        "/projects/movie-night/tasks",
    ],
    "no-zip": ["/map"],
    "admin": [
        "/messages",
        "/map",
        "/map/you",
        f"/map/events/{RALLY_DC}",
        "/resources",
        "/resources/edit",
        "/resources/edit/resource",
        "/resources/edit/section",
        "/applications",
        "/applications/past",
        "/applications/welcome",
        "/applications/heard",
        "/applications/agreement",
        "/apply",
        "/direct-links",
        "/advanced",
        "/teams/new?kind=national_team",
        "/teams/new?kind=local_group",
        "/manage/get-started",
        "/manage/talk-to-friends",
        "/manage/a-talk-for-churches-and-civic-clubs",
        "/manage/template-flyering",
        "/manage/template-local-organizing",
        "/templates/template-local-organizing",
        "/manage/getting-started-boise",
        "/manage/boise",
        "/teams/comms",
        "/teams/comms/new-sub-team",
        "/manage/social-media",
        "/manage/comms",
        "/manage/comms/role",
        "/manage/comms/role?id=comms-newsletter-editor",
        "/manage/comms/add-member",
        "/manage/comms/add-member?name=a",
        "/manage/media-outreach/add-member?name=a",
        "/manage/start-a-local-group",
        "/projects/browse",
        "/projects/past",
        "/projects/campus-groups",
        "/templates/template-flyering",
        "/templates/template-flyering/1",
        "/templates/template-flyering/tasks",
        "/templates/new",
        "/teams",
        "/teams/greenville",
        "/teams/madison",
        "/teams/madison/roles/madison-treasurer",
        "/teams/lead",
        "/feedback",
        "/announcements",
        "/announcements/3",
        "/announcements/5",
        "/announcement",
        "/announcement?id=3",
        "/announcement?id=5",
    ],
}


# Where the channel of each team and project is, by its group's address: `run` fills it in from the seeding, since a
# channel's address holds its group's id (lib/links.ts, `channelPath`). And where a DM with each of the seed's people
# is, by the part of their address before the @, which holds their id (`dmPath`).
CHANNELS = {}
DMS = {}
# The page an email's link opens without signing in (messaging's Spec 19): of Hannah's, as the seed made it.
EMAIL_LINK = {}
# Each of the seed's people as rule 6 has them (since 2026-11-30): their id, address, name and Discord name, whether
# everyone reads their name whole (an admin's), and whether they manage a group, and so read more of others'.
NAMED = []

# The welcome's text for everyone, which an admin's Accept of an application to the hub loads, as the seed writes it
# (the vault's item "make the hub's acceptance email a personal welcome from the admin who accepted", Spec 9 and 12):
# Matilda's, with a slot, which names no admin; the hub adds the admin's first name on the line below it (Spec 11, 15).
FOR_EVERYONE = re.compile(
    r"^On behalf of the People for a Pause team, welcome\. We’re glad to have you onboard\. \[A sentence about something"
    r" they wrote in their application\.\]\n\n.* Our events are on our calendar: https://www\.luma\.com/pfp\n\n.*"
    r"\n\nSpeak soon,$",
    re.S,
)
# The welcome's subject (Spec 13 there).
WELCOME_SUBJECT = "You’re now a member of People for a Pause. Ready to get started?"

# What `/` shows to each state that the way in has something for: the test id that has to be there.
WAY_IN = {
    "new": "application",
    "rejected": "application",
    "waiting": "waiting-status",
    "invited": "join-hub",
    "direct-link": "answers-callout",
    "let-in": "answers-callout",
    "month-end": "month-end",
    "requested": "month-requested",
}


def checks(w, state, path):
    """What a page has to show beyond the frame: an item adds its own here, by state and page."""
    # Spec 6: the tabs for whoever is in the hub, and for nobody else; before acceptance, the way out at the foot. The
    # feedback button for whoever is signed in, in the hub or not.
    expect(w.tid("tabs")).to_have_count(0 if state in OUTSIDE else 1)
    expect(w.tid("feedback-button")).to_have_count(1)
    if state in OUTSIDE:
        expect(w.tid("me")).to_have_count(0)
        expect(w.tid("announcement")).to_have_count(0)
        if path == "/":
            expect(w.tid("sign-out")).to_be_visible()
            expect(w.tid("delete-account")).to_be_visible()
    if path == "/" and state in APPLICANTS:
        # Spec 7: the question on experience is optional, and reads so.
        expect(w.page.locator("[data-field=experience] label")).to_have_text(
            "What relevant experience do you have? (optional)"
        )
        expect(w.page.locator("[data-testid=experience][required]")).to_have_count(0)
        # How they heard about us needs an answer (Simon, 2026-11-30), and "I don’t remember" is one.
        expect(w.page.locator("fieldset:has([data-testid=heard]) > legend")).to_have_text("How did you hear about us?")
        expect(w.tid("heard").locator("label").last).to_have_text("I don’t remember")
        # Below the question, why it is asked (Matilda, 2026-12-09).
        expect(w.tid("heard-note")).to_have_text("This information helps people like you find their way to us.")
        # On a laptop its tags stand in three rows: two (Simon, 2026-11-30) until "Web search" came (2026-12-09), which
        # the ten tags' labels leave no room for.
        if w.width == "desktop":
            rows = w.tid("heard").locator("label").evaluate_all("tags => [...new Set(tags.map((tag) => tag.offsetTop))]")
            assert len(rows) == 3, f"How did you hear about us?: {len(rows)} rows of tags"
    if path in ("/teams/comms", "/projects/movie-night"):
        # Rule 74: the seed gives the Comms team and Movie night a photo, across the head of the page as Projects has
        # one, with the way back and Manage on it; decoration, which nobody describes.
        photo = w.tid("head-photo").locator("img")
        expect(photo).to_have_attribute("src", re.compile(r"^/api/page-photos/[A-Za-z0-9_-]{22}$"))
        expect(photo).to_have_attribute("alt", "")
        w.page.wait_for_function("img => img.complete && img.naturalWidth > 0", arg=photo.element_handle())
        expect(w.tid("head-photo").locator("..").get_by_test_id("back")).to_be_visible()
    if path in ("/teams/greenville", "/projects/talk-to-friends"):
        expect(w.tid("head-photo")).to_have_count(0)
    if path in ("/manage/comms", "/manage/movie-night"):
        # Rule 74: its photo at the top of the content, with the ways to replace and remove it.
        expect(w.tid("content").get_by_test_id("photo-field")).to_be_visible()
        expect(w.tid("photo-preview")).to_have_attribute("src", re.compile(r"^/api/page-photos/"))
        expect(w.tid("upload-photo")).to_have_text("Replace photo")
        expect(w.tid("remove-photo")).to_have_text("Remove photo")
    if path == "/me/delete":
        # Spec 6: deleting one's account keeps one on the newsletter, which has its own way out.
        expect(w.tid("delete-newsletter")).to_contain_text("You stay on our newsletter")
    if state == "admin" and path == "/feedback":
        # Spec 21.1: what kind each is, but on what was sent before the form asked; an applicant's among them, and a
        # report of somebody (M 31). What an admin resolved stands below, folded (rule 18): Hannah's question among it,
        # which Renee answered in a DM. "Reply in a DM" on each whose writer has messaging: not the applicant's (M 31.2).
        open_ = w.tid("open-feedback").get_by_test_id("feedback-item")
        expect(open_).to_have_count(5)
        expect(open_.get_by_test_id("feedback-kind")).to_have_text(
            ["Question", "Bug or problem", "Other feedback", "Report someone"]
        )
        expect(open_.first).to_contain_text("Theo Lindgren")
        expect(open_.get_by_test_id("resolve")).to_have_count(5)
        expect(open_.first.get_by_test_id("reply-in-dm")).to_have_count(0)
        expect(open_.get_by_test_id("reply-in-dm")).to_have_count(4)
        expect(open_.nth(1).get_by_test_id("reply-in-dm")).to_have_attribute(
            "href", re.compile("^" + re.escape(DMS["curtis"]) + r"\?feedback=")
        )
        # The vault's item "let admins reply to feedback by email from the hub", Spec 4: one way to reply each. Theo is
        # outside the hub, with no messaging, so his is answered by email, which Renee did; everyone else's in a DM, as
        # everyone in the hub has messaging on a local stack.
        expect(open_.first.get_by_test_id("reply-by-email")).to_have_attribute(
            "href", re.compile(r"^/feedback/reply\?id=")
        )
        expect(open_.get_by_test_id("reply-by-email")).to_have_count(1)
        resolved = w.tid("resolved-feedback").get_by_test_id("feedback-item")
        expect(resolved).to_have_count(2)
        expect(resolved.get_by_test_id("resolved-on")).to_contain_text(["by Renee Calloway", "by Renee Calloway"])
        for index in range(2):
            expect(resolved.nth(index)).to_be_hidden()
        # Spec 7 and 8 there: under what was written, each reply a line, who, how and on which day. Renee's to Theo by
        # email opens to what it said; her answer to Hannah's, among the resolved, was in a DM, and is its line alone.
        by_email = open_.first.get_by_test_id("reply")
        expect(by_email.locator("summary")).to_have_text(re.compile(r"^Renee Calloway replied by email \w{3} \d{1,2}$"))
        said = by_email.get_by_test_id("reply-text")
        expect(said).to_be_hidden()
        by_email.locator("summary").click()
        expect(said).to_be_visible()
        expect(said).to_have_text(re.compile(r"^Hi Theo,\s+Usually within a day\..*\s+Renee$", re.S))
        expect(open_.get_by_test_id("reply")).to_have_count(1)
        in_dm = resolved.filter(has_text="Facebook and Reddit").get_by_test_id("reply")
        expect(in_dm).to_have_text(re.compile(r"^Renee Calloway replied in a DM \w{3} \d{1,2}$"))
        expect(in_dm.locator("details")).to_have_count(0)
        expect(w.tid("reply")).to_have_count(2)
    if path == "/apply" and state in ("member", "admin"):
        # Whoever is in the hub with their answers, and every admin, finds the application as applicants see it, filled
        # in with their own answers, without the box to commit and with "Update profile" in place of Apply, which saves
        # them as their profile: nothing on it is disabled (Simon, 2026-12-01, in the vault's item "add how did you hear
        # about us after signup"; the day before, nothing was sent from it).
        expect(w.page.locator("h1")).to_have_text("Apply to join")
        expect(w.tid("back")).to_have_attribute("href", "/applications" if state == "admin" else "/")
        expect(w.tid("in-hub")).to_have_text("You’re already in the hub, so this form updates your profile.")
        expect(w.tid("edit-profile")).to_have_count(0)
        expect(w.page.locator("form:has([data-testid=about])")).to_have_count(1)
        expect(w.tid("about")).not_to_have_value("")
        expect(w.tid("commitment")).to_have_count(0)
        expect(w.tid("apply")).to_have_count(0)
        expect(w.tid("update-profile")).to_have_text("Update profile")
        expect(w.tid("application").locator(":disabled")).to_have_count(0)
        # Its questions as applicants have them: "Other" opens its line, and "Web search" its own (2026-12-09).
        for tag, line in (("Other", "heard-other"), ("Web search", "heard-search")):
            where = w.page.locator(f"input[name={line}]")
            expect(where).to_be_hidden()
            w.tid("heard").get_by_text(tag, exact=True).click()
            expect(where).to_be_visible()
    if path == "/" and state in WAY_IN:
        expect(w.tid(WAY_IN[state])).to_be_visible()
    if path == "/" and state == "rejected":
        # The application is filled in with what he sent, how he heard about us too, whose "Other" opens its line.
        expect(w.tid("heard").get_by_role("checkbox", name="Social media")).to_be_checked()
        expect(w.page.locator("input[name=heard-other]")).to_have_value("A trading forum")
    if path == "/" and state not in ("direct-link", "let-in", "invited", *OUTSIDE):
        expect(w.tid("answers-callout")).to_have_count(0)
    if state == "active" and path == "/":
        expect(w.tid("month-end")).to_have_count(0)
    # Messaging (rule 55): whoever is in the hub has the Messages tab, the last of five, on every page.
    expect(w.tid("tab-messages")).to_have_count(0 if state in OUTSIDE else 1)
    messages_checks(w, state, path)
    around_checks(w, state, path)
    projects_checks(w, state, path)
    announcements_checks(w, state, path)
    teams_checks(w, state, path)
    manage_checks(w, state, path)
    videos_checks(w, state, path)
    if state == "admin" and path == "/direct-links":
        # Since 2026-12-04: what a direct link is, at the top.
        expect(w.tid("direct-links-about")).to_contain_text("without applying")
        expect(w.tid("link")).to_have_count(3)
        expect(w.tid("end-link")).to_have_count(1)
        # Its last day, to change, beside each but the one an admin ended.
        expect(w.tid("last-day-form")).to_have_count(2)
        expect(w.tid("came-in")).to_contain_text("Isaac Brennan")
        # What each does now: the one that lets people in enrolls, the two that let nobody in name no page.
        expect(w.tid("link-does")).to_have_text(
            [re.compile(r"^enrolls in Meet your representative · through "), "Ended", "Its last day has passed"]
        )
    map_checks(w, state, path)
    if path == "/me":
        expect(w.tid("email")).to_have_count(0)
        if state == "group-lead":
            expect(w.tid("standing")).to_have_text("Member · Group lead")
            expect(w.tid("profile-teams")).to_contain_text("Local group · Lead")
        if state == "active":
            expect(w.tid("place")).to_have_text("Asheville, NC")
            expect(w.tid("standing")).to_have_text("Trial member")
            expect(w.tid("profile-teams")).to_contain_text("Comms team")
            expect(w.tid("profile-teams")).to_contain_text("Application sent")
            # Spec 12: what it is, a local circle (since 2026-12-01; before "Forming local group").
            expect(w.tid("profile-teams")).to_contain_text("Local circle · Team member")
        if state == "direct-link":
            expect(w.tid("profile-about")).to_have_count(0)
    if path == "/me/edit":
        # What members see of the name (Simon's feedback of 2026-12-12), for whoever is no admin.
        expect(w.tid("name-note")).to_contain_text("Please still enter your full name")
        # P 20: the application's questions, but not the one on events, nor how they heard about us (2026-11-30).
        expect(w.tid("interests")).to_be_visible()
        expect(w.tid("event")).to_have_count(0)
        expect(w.tid("heard")).to_have_count(0)
    if path == "/resources":
        # Its sections as cards, each resource a row that opens it; Edit for admins alone.
        expect(w.tid("resource-group").first).to_be_visible()
        expect(w.tid("resource").first.locator("a")).to_be_visible()
        expect(w.tid("edit-resources")).to_have_count(1 if state == "admin" else 0)
        # The project ",get protest project template live on the hub", Spec 14 and 14.1: everyone finds every
        # template here (since 2026-11-28; before, admins alone), each a small card with its line, which
        # opens its page, and admins Manage beside it.
        cards = w.tid("template")
        expect(cards.locator("h3")).to_have_text(
            ["Flyering", "Getting started with local organizing", "Movie night", "Tabling"]
        )
        expect(cards.first.get_by_test_id("template-line")).to_have_text("Template for a team’s first hour of flyering.")
        expect(cards.first.locator("h3 a")).to_have_attribute("href", "/templates/template-flyering")
        expect(cards.get_by_test_id("hidden")).to_have_count(0)
        # Smaller than a project's card: no description, no time.
        expect(cards.first).not_to_contain_text("An hour or two")
        if state == "admin":
            expect(cards.first.get_by_test_id("manage")).to_have_attribute("href", "/manage/template-flyering")
        else:
            expect(w.tid("templates").get_by_test_id("manage")).to_have_count(0)
        # Below them, "Create a template" for admins alone (rule 47; since 2026-11-29).
        expect(w.tid("create-template")).to_have_count(1 if state == "admin" else 0)
        if state == "admin":
            expect(w.tid("create-template")).to_have_attribute("href", "/templates/new")
        # README, Materials: below the templates the tools, written in code, a small card each that opens its page.
        tools = w.tid("tools").get_by_test_id("tool")
        expect(tools.locator("h3")).to_have_text(["Materials maker", "QR code generator"])
        expect(tools.first.locator("h3 a")).to_have_attribute("href", "/resources/materials")
        expect(tools.nth(1).locator("h3 a")).to_have_attribute("href", "/resources/qr")
    if path == "/templates/new":
        # "Create a template" (since 2026-11-29): what "Create a project" asks first, then the line on what it is a
        # template for and its resources; nothing of a template to copy, joining, sharing or a team. Under the tab
        # Resources, whose templates Cancel and the crumb lead back to.
        expect(w.tid("create-template-form")).to_be_visible()
        expect(w.page.locator("input[name=name]")).to_be_visible()
        expect(w.tid("description")).to_be_visible()
        expect(w.page.locator("input[name=templateLine]")).to_be_visible()
        expect(w.tid("resources")).to_be_visible()
        for absent in ("template", "join", "questions", "share"):
            expect(w.tid(absent)).to_have_count(0)
        expect(w.tid("create")).to_have_text("Create template")
        expect(w.tid("cancel")).to_have_attribute("href", "/resources#templates")
        expect(w.tid("back")).to_have_attribute("href", "/resources#templates")
    if path == "/resources/edit":
        expect(w.tid("manage-section").first).to_be_visible()
        expect(w.tid("add-section")).to_be_visible()
    if path == "/resources/edit/resource":
        expect(w.tid("resource-form")).to_be_visible()
    if path == "/resources/edit/section":
        expect(w.tid("section-form")).to_be_visible()
    if path == "/resources/materials":
        # README, Materials: a design drawn in the browser, its checks and its download, and the credit PauseAI's
        # license asks for; the business card waits for an email, and is shot with it alone (the organisation's
        # card) and with a name and a phone number (both sides in the page's colors).
        expect(w.tid("tab-resources")).to_have_attribute("aria-current", "page")
        expect(w.tid("preview")).to_be_visible()
        expect(w.tid("checks").first).to_contain_text("No problems found.")
        expect(w.tid("download-png")).to_be_enabled()
        expect(w.tid("credit")).to_contain_text("Harry Turnbull")
        w.page.get_by_text("Business cards", exact=True).click()
        expect(w.tid("card-connect")).to_be_visible()
        expect(w.tid("download-card-pdf")).to_be_disabled()
        w.page.fill("#card-email", "hello@example.org")
        expect(w.tid("download-card-pdf")).to_be_enabled()
        w.shot(f"{state}-resources-materials-card-org")
        w.page.fill("#card-firstName", "Jordan")
        w.page.fill("#card-phone", "+1 (828) 555-0142")
        w.shot(f"{state}-resources-materials-cards")
        w.page.get_by_text("Single image", exact=True).click()
    if path == "/resources/qr":
        expect(w.tid("tab-resources")).to_have_attribute("aria-current", "page")
        expect(w.tid("qr-preview")).to_be_visible()
        expect(w.tid("download-qr-png")).to_be_enabled()
        expect(w.tid("credit")).to_contain_text("Harry Turnbull")
    if path == "/resources/comms-strategy":
        # README, People and Resources, 7: Matilda's file under the tab Resources, its own top bar hidden, and its
        # frame as tall as the file, so that the page scrolls as one.
        expect(w.tid("tab-resources")).to_have_attribute("aria-current", "page")
        file = w.page.frame_locator("[data-testid=file-frame]")
        expect(file.get_by_role("button", name="Expand all")).to_be_visible()
        expect(file.locator(".p4p-bar")).to_be_hidden()
        frame = next(f for f in w.page.frames if f.url.endswith("/resources/comms-strategy/file"))
        frame.wait_for_function(
            "Math.abs(innerHeight - Math.ceil(document.body.getBoundingClientRect().height)) <= 1"
        )


def names_check(w, email):
    """Rule 6 (since 2026-11-30): whoever manages nothing reads nobody else's last name, but an admin's,
    and nobody's Discord name but their own: neither in what the page shows nor in what it hands its scripts, which
    `content` holds too (the RSC payload of each client component's props)."""
    me = next((person for person in NAMED if person["email"] == email), None)
    if not me or me["whole"] or me["manages"]:
        return
    html = w.page.content()
    for person in NAMED:
        if person is me:
            continue
        if not person["whole"]:
            last = person["name"].split()[-1]
            assert not re.search(rf"\b{re.escape(last)}\b", html), f"{w.page.url} gives {email} {person['name']}"
        if person["discord"]:
            assert person["discord"] not in html, f"{w.page.url} gives {email} the Discord name {person['discord']}"


# What answers for a video's player (lib/videos.ts) when somebody presses Play: the walkthrough asks no site of videos
# for anything.
PLAYER_STAND_IN = "<!doctype html><title>Player</title><body></body>"


def videos_checks(w, state, path):
    """Videos in texts (the vault's item "let project and team leads add an onboarding video to their hub page", Spec 1
    to 3): a link to one alone on its line is a card, which loads nothing of the video's site before Play."""
    if path == "/teams/comms":
        # In the team's description, with its title, and the service's name.
        expect(w.tid("video")).to_have_count(1)
        expect(w.tid("video-title")).to_have_text("Play: The why and how of a pause")
        expect(w.tid("video-service")).to_have_text("YouTube")
        expect(w.page.locator("iframe")).to_have_count(0)
    if state == "accepted" and path == "/projects/talk-to-friends/2":
        # A link without a title, alone on its line in a task's how-to: the line before it stays a paragraph of its own.
        expect(w.tid("video-title")).to_have_count(0)
        expect(w.tid("video-service")).to_have_text("Play: YouTube")
        expect(w.page.locator(".prose p", has_text="This is how we explain it:")).to_have_text(
            "Not sure how to put it? This is how we explain it:"
        )
        expect(w.page.locator("iframe")).to_have_count(0)
        # Play loads YouTube's player from youtube-nocookie.com in the card's place, started, in a sandbox, with the
        # focus, and asks for it with the hub's origin as its referrer, which YouTube needs.
        asked = []

        def stand_in(route):
            asked.append(route.request.header_value("referer"))
            route.fulfill(status=200, content_type="text/html", body=PLAYER_STAND_IN)

        w.page.route("https://www.youtube-nocookie.com/**", stand_in)
        w.tid("video").click()
        player = w.tid("video-player")
        expect(player).to_have_attribute("src", "https://www.youtube-nocookie.com/embed/ZHxJwv4TdJo?autoplay=1&rel=0")
        expect(player).to_have_attribute(
            "sandbox", "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
        )
        expect(player).to_have_attribute("allow", "autoplay; fullscreen; picture-in-picture; encrypted-media")
        expect(player).to_be_focused()
        expect(w.tid("video")).to_have_count(0)
        w.page.wait_for_function("() => document.querySelector('iframe')?.contentDocument === null")
        assert asked == [URL + "/"], f"the player was asked for with the referrer {asked}"
        w.page.unroute("https://www.youtube-nocookie.com/**")
        w.goto(path)
    if state == "team-lead" and path == "/manage/community-engagement":
        # "Add a video" beside "Add a picture": the link, and a title (optional), into the text as a paragraph of its
        # own, at the top while nobody put the cursor in it, written as the video's own link. Enter adds; another
        # link is refused.
        field = w.page.locator("[data-field=description]")
        text = field.locator("textarea")
        before = text.input_value()
        field.get_by_test_id("add-video").click()
        link = field.get_by_test_id("video-link")
        expect(link).to_be_focused()
        link.fill("https://drive.google.com/file/d/1AbCdEfGh/view")
        link.press("Enter")
        expect(field.get_by_test_id("video-notice")).to_have_text(
            "Not added: that’s no link to a video on YouTube, Loom or Vimeo."
        )
        link.fill("www.loom.com/share/e5b8c04bca094dd8a5507925ab887002?sid=0f136068")
        field.get_by_test_id("video-title-field").fill("How we run a [welcome] call")
        field.get_by_test_id("video-add").click()
        expect(field.get_by_test_id("video-form")).to_have_count(0)
        added = "[How we run a \\[welcome\\] call](https://www.loom.com/share/e5b8c04bca094dd8a5507925ab887002)"
        expect(text).to_have_value(f"{added}\n\n{before}")
        expect(w.page).to_have_url(URL + path)


def messages_checks(w, state, path):
    """Messages (the vault's project ",implement messaging in the hub", Spec 23; rules 56 and 57), as the seed's people
    meet it: the one list of their conversations, their teams', their projects' and their DMs', the newest first (the
    vault's item "sort the hub's messages list by recency instead of by kind"), each with what it is and its newest
    message, and the unread ones with their count, which the tab adds up (M 7, 12)."""
    if path != "/messages":
        return
    expect(w.tid("tab-messages")).to_have_attribute("aria-current", "page")
    expect(w.page.locator("h1")).to_have_text("Messages")
    rows = w.tid("row")
    names = w.tid("row-name")
    counts = w.tid("row-count")
    if state == "active":
        # Laura: two teams and four projects, not the project she waits on, nor a team she applied to; and her DMs with
        # Isaac, whose question she has not read, with Hannah and with Renee. What she has not read stands no higher for
        # it, and the project nobody has written in yet stands last.
        expect(names).to_have_text(
            [
                "Movie night",
                "Isaac B.",
                "Asheville circle",
                "Meet your representative",
                "Comms team",
                "Newsletter",
                "Hannah Brandt",
                "Renee Calloway",
                "A talk for churches and civic clubs",
            ]
        )
        expect(w.tid("row-kind")).to_have_text(
            ["Project", "DM", "Team", "Project", "Team", "Project", "DM", "DM", "Project"]
        )
        expect(rows.nth(0)).to_have_attribute("href", CHANNELS["movie-night"])
        expect(rows.nth(1)).to_have_attribute("href", DMS["isaac"])
        expect(rows.nth(1).get_by_test_id("row-line")).to_have_text(
            re.compile(r"^Isaac: Hi, I’m in Greenville")
        )
        expect(rows.nth(6).get_by_test_id("row-line")).to_have_text("You: perfect, Curtis can do Facebook")
        expect(rows.nth(8).get_by_test_id("row-line")).to_have_count(0)
        # Threads at the top (the prototype's Spec 9): the poster's has Hannah's and Priya's newest replies unread.
        expect(w.tid("row-threads").get_by_test_id("row-count")).to_have_text("1")
        expect(counts).to_have_text(["1", "1", "1", "1"])
        expect(w.tid("unread-count")).to_have_text("4")
    if state == "month-end":
        # Hannah, the prototype's Dana: the Asheville group's two newest messages and Priya's question are unread.
        expect(names).to_have_text(
            [
                "Priya R.",
                "Movie night",
                "Asheville circle",
                "Laura W.",
                "Deleted account",
                "Renee Calloway",
                "A talk for churches and civic clubs",
            ]
        )
        expect(rows.nth(0).get_by_test_id("row-count")).to_have_text("1")
        expect(rows.nth(0).get_by_test_id("row-line")).to_have_text(re.compile(r"^Priya: also, do you have"))
        expect(rows.nth(2).get_by_test_id("row-count")).to_have_text("2")
        # Somebody who deleted their account since (M 6): what both wrote stays, theirs under "Deleted account".
        expect(rows.nth(4).get_by_test_id("row-line")).to_have_text(re.compile(r"^You: We’ll miss you too"))
        expect(rows.nth(5).get_by_test_id("row-line")).to_have_text("You: thank you!!")
        # And Priya's newest reply about the poster, in a thread she wrote in (the prototype's Uncertain choice 2).
        expect(w.tid("row-threads").get_by_test_id("row-count")).to_have_text("1")
        expect(w.tid("unread-count")).to_have_text("3")
    if state == "group-lead":
        # Walt: the group he leads and its project; not his project that has ended (M 4.5).
        expect(names).to_have_text(["Saturday market table", "Greenville for a Pause"])
        expect(w.tid("unread-count")).to_have_count(0)
        expect(w.tid("row-threads")).to_have_count(0)
    if state in ("accepted-nearby", "admin"):
        # In no team or project: what gets them a channel, also once they have a DM (the prototype's Uncertain
        # choice 27). An admin opens every channel, and has those in their list that they are in (M 4.2).
        expect(w.tid("empty")).to_contain_text("No channels yet")
        expect(w.tid("empty").get_by_role("link", name="Find a project")).to_have_attribute("href", "/projects")
        expect(w.tid("empty").get_by_role("link", name="Find a local group")).to_have_attribute("href", "/teams")
    if state == "accepted-nearby":
        expect(rows).to_have_count(0)
        expect(w.tid("placeholder")).to_have_count(0)
    elif state == "admin":
        # Renee: her DMs with Laura and Hannah, below what gets her a channel.
        expect(names).to_have_text(["Laura Whitfield", "Hannah Brandt"])
        expect(w.tid("row-kind")).to_have_text(["DM", "DM"])
        expect(counts).to_have_count(0)
    if state != "accepted-nearby":
        if w.width == "desktop":
            # Beside the list, until one is picked.
            expect(w.tid("placeholder")).to_have_text("Pick a conversation")
        else:
            expect(w.tid("placeholder")).to_be_hidden()
    # No box to write in on this page: the feedback button stands on it, in the bottom right corner as on every page.
    expect(w.tid("composer")).to_have_count(0)
    expect(w.tid("feedback-button")).to_be_visible()
    button = w.tid("feedback-button").bounding_box()
    assert button["x"] > w.page.viewport_size["width"] - 100, "the feedback button is not at the right of Messages"
    # The page fills the window and scrolls within itself.
    assert w.page.evaluate("document.documentElement.scrollHeight <= innerHeight"), "Messages is taller than the window"


def around_checks(w, state, path):
    """The pages around Messages (the vault's project ",implement messaging in the hub", Spec 31 and 2.3; its prototype's
    Spec 14 to 18, screens 13 to 27), as the seed's people meet them: "Open channel" and "Ask a question" on a team's and
    a project's page, a list of tasks with how many messages each discussion has, a task's discussion at its page's foot,
    "Message" beside a person, a project's members, "Ask the PFP team", and the tab's count on every page."""
    if state not in OUTSIDE:
        # Whoever has messaging, everyone here: "Help & feedback", the speech bubble being Messages' (Uncertain choice 35).
        expect(w.tid("feedback-button")).to_have_accessible_name("Help & feedback")
    of = lambda slug: CHANNELS[slug].rsplit("/", 1)[1]
    if state == "month-end" and path == "/projects/movie-night":
        # Hannah, a member: "Open channel", the page's action; on each task whose discussion has messages how many, of
        # the poster's, which she wrote in, Priya's newest reply new; "Message" beside the two others; the tab's count,
        # as Messages has it.
        expect(w.tid("open-channel")).to_have_attribute("href", CHANNELS["movie-night"])
        expect(w.tid("ask")).to_have_count(0)
        expect(w.tid("task-messages")).to_have_text(["2", "1", "4"])
        expect(w.tid("task-new")).to_have_text(["1 new"])
        expect(w.tid("members").get_by_test_id("message-person")).to_have_count(2)
        expect(w.tid("unread-count")).to_have_text("3")
        # "Claim" on each task she can claim (the vault's item "let several people claim one hub task and replace Open
        # with a Claim button"): the posters, which Laura has and several people can claim, and the projector, unclaimed.
        expect(w.tid("claim")).to_have_count(2)
        expect(w.tid("task-facts")).to_have_text(
            [
                "You · Done",
                re.compile("^Laura W. · Due "),
                "Priya R.",
                "Laura W. · Several people can claim it",
                "Unclaimed",
                re.compile("^Everyone · Due "),
            ]
        )
    if state == "month-end" and path == "/projects/movie-night/4":
        # A task that several people can claim, which Laura has: she claims a place on it too.
        expect(w.tid("task-people")).to_have_text("Laura W.")
        expect(w.tid("several")).to_have_text("Several people can claim it")
        expect(w.tid("claim-task")).to_have_text("Claim this task")
    if state == "accepted-nearby" and path == "/projects/movie-night":
        # Marcus, in no team: the way in, and "Ask a question", the DM with Laura, who started it, with its card (M 10).
        expect(w.tid("ask")).to_have_attribute("href", f"{DMS['laura']}?about={of('movie-night')}")
        expect(w.tid("open-channel")).to_have_count(0)
        expect(w.tid("task-count")).to_have_count(0)
        expect(w.tid("members").get_by_test_id("message-person")).to_have_count(3)
    if state == "month-end" and path == "/projects/movie-night/3":
        # The poster's task: its discussion at the foot, closed until it is opened, with how many messages it has and how
        # many of them she has not read; the tab's count leaves out what the page shows itself.
        expect(w.tid("discussion-count")).to_have_text("Discussion (4)")
        expect(w.tid("discussion-new")).to_have_text("1 new")
        expect(w.tid("discussion").get_by_test_id("message").first).to_be_hidden()
        expect(w.tid("unread-count")).to_have_text("2")
        # Closed, nothing of it stood on her screen: it is read no further (M 12), also after a while.
        w.page.wait_for_timeout(1500)
        w.goto(path)
        expect(w.tid("discussion-new")).to_have_text("1 new")
    if state == "accepted-nearby" and path in ("/projects/movie-night/1", "/projects/movie-night/4"):
        # Whoever is not in its channel has no discussion (Uncertain choice 15).
        expect(w.tid("discussion")).to_have_count(0)
    if state == "accepted-nearby" and path == "/projects/meet-your-representative":
        # A project's members who are in the hub, also where anybody joins it (M 2.3), with "Message" beside each.
        expect(w.tid("members").locator("li")).to_have_count(5)
        expect(w.tid("members").get_by_test_id("message-person")).to_have_count(5)
    if state == "month-end" and path == "/teams/asheville":
        expect(w.tid("open-channel")).to_have_attribute("href", CHANNELS["asheville"])
        expect(w.tid("members").get_by_test_id("message-person")).to_have_count(3)
        # Rule 69 (since 2026-12-09): a local circle's members are "Circle members", and below them whoever else in the
        # hub lives within 30 miles, with "Message": Marcus.
        expect(w.tid("members").locator("h2")).to_have_text("Circle members")
        expect(w.tid("nearby").locator("h2")).to_have_text("Hub members nearby")
        expect(w.tid("nearby").locator("li")).to_have_text(["MEMarcus E. · Asheville, NC · 5 mi"])
        expect(w.tid("nearby").get_by_test_id("message-person")).to_have_attribute("href", DMS["marcus"])
    if state == "accepted-nearby" and path == "/teams/asheville":
        # A local circle has no lead: nobody to ask (M 31.1). Its channel everyone in the hub reads (rule 56; since
        # 2026-12-06): "Open channel" beside Join, blue.
        expect(w.tid("join")).to_be_visible()
        expect(w.tid("ask")).to_have_count(0)
        expect(w.tid("open-channel")).to_have_attribute("href", CHANNELS["asheville"])
        # He is not in it: no "Hub members nearby", which its own people alone see (rule 69); and no "Events" while it
        # has none, which its members add.
        expect(w.tid("nearby")).to_have_count(0)
        expect(w.tid("events")).to_have_count(0)
    if state == "group-lead" and path == "/teams/greenville":
        # Rule 69 (since 2026-12-09): a local group's own people see, below its "Group members", whoever else in the hub
        # lives within 30 miles, with "Message": Isaac.
        expect(w.tid("members").locator("h2")).to_have_text("Group members")
        # Rule 76: a local group has sub-teams too, which its lead creates.
        expect(w.tid("sub-teams").get_by_test_id("create-sub-team")).to_be_visible()
        expect(w.tid("nearby").locator("h2")).to_have_text("Hub members nearby")
        expect(w.tid("nearby").locator("li")).to_have_text(["IBIsaac B. · Greenville, SC · 5 mi"])
        expect(w.tid("nearby").get_by_test_id("message-person")).to_have_count(1)
    if state == "accepted-nearby" and path == "/teams/greenville":
        # A local group: Join, and "Ask a question" of Walt, its lead (the prototype's screen 19); its members are
        # "Group members", and to him, who is not in it, nobody nearby is listed (rule 69).
        expect(w.tid("join")).to_be_visible()
        expect(w.tid("members").locator("h2")).to_have_text("Group members")
        expect(w.tid("nearby")).to_have_count(0)
        expect(w.tid("ask")).to_have_attribute("href", f"{DMS['walt']}?about={of('greenville')}")
    if state == "accepted-nearby" and path == "/map/you":
        # The map's list of people, where People stood: "Message" beside each but himself (the prototype's screen 22).
        people = w.tid("map-people").get_by_test_id("map-person")
        expect(people.first.get_by_test_id("message-person")).to_have_count(0)
        expect(people.nth(1).get_by_test_id("message-person")).to_have_attribute("href", DMS["laura"])
    if state == "accepted-nearby" and path == "/messages":
        # In no team or project: "Ask the PFP team" below what gets him a channel (the prototype's screen 13).
        expect(w.tid("empty")).to_contain_text("A question about anything?")
        expect(w.tid("ask-team")).to_have_text("Ask the PFP team")


# North Carolina's people as Laura reads them with Organizing events and Meeting lawmakers picked, and those of the
# two each has (map_checks).
CLOSE_MATCHES = ["Laura Whitfield", "Darnell W.", "Hannah Brandt", "Curtis O."]
CLOSE_MATCH_PICKS = [
    "Organizing events · Meeting lawmakers",
    "Organizing events · Meeting lawmakers",
    "Organizing events",
    "Meeting lawmakers",
]

# So many miles, as the map's panel says them: "1,650 mi".
MILES = re.compile(r"([\d,]+) mi\b")

# The parts of the map's panel that are there, by their test ids, in the order they stand in.
PANEL_PARTS = """(panel) => {
    const parts = ['your-town', 'point-card', 'counts', 'newsletter', 'near-you', 'add-zip', 'map-groups-list',
        'map-nothing', 'map-events-list', 'map-people', 'map-below', 'map-towns-list']
    return [...panel.querySelectorAll('[data-testid]')].map((part) => part.dataset.testid)
        .filter((id) => parts.includes(id))
}"""


def map_checks(w, state, path):
    """The map (the vault's task "add a events and groups map", Spec), as the seed's people meet it: what stands on the
    map and in its panel, in the panel's order, for each kind of view. The seed has 24 members, Joy without a ZIP code
    among them, in 14 town areas, four people who signed up and are not in the hub, four local groups, and the
    fixture's three events, two of them in person."""
    if not path.startswith("/map"):
        return
    view, shaded = path.split("?")[0], "shade=1" in path
    chart, panel, title = w.tid("map"), w.tid("map-panel"), w.page.locator("#map-title")

    def marks(kind):
        return chart.locator(f"[data-testid^={kind}-]")

    def numbers(*pairs):
        """The panel's large numbers, each with what it counts below it."""
        expect(w.tid("counts").locator("dd")).to_have_text([str(number) for number, _ in pairs])
        expect(w.tid("counts").locator("dt")).to_have_text([counted for _, counted in pairs])

    def parts(*expected):
        found = panel.evaluate(PANEL_PARTS)
        assert found == list(expected), f"{path}: the panel has {found}"

    # Rule 54: how many more are on the newsletter, below the members, for an admin alone (since 2026-12-01).
    newsletter = ("newsletter",) if state == "admin" else ()
    expect(w.tid("newsletter")).to_have_count(len(newsletter))

    # Tabs and pages: under the tab Map, where People stood, and the feedback button is its mark alone.
    expect(w.tid("tab-map")).to_have_attribute("aria-current", "page")
    expect(w.tid("feedback-button")).to_have_text("")
    # People by name, never an email address.
    expect(w.page.get_by_text("@seed.example")).to_have_count(0)
    # The map, 3 and 4: every local group and every event in person, in every view; a dot for each town area with a
    # member, and with the shading the viewer's own alone.
    expect(marks("group")).to_have_count(4)
    expect(marks("event")).to_have_count(2)
    expect(marks("dot")).to_have_count((0 if state == "no-zip" else 1) if shaded else 14)
    # "You" is the viewer's own dot, which opens their own view; whoever has no ZIP code has none.
    own = chart.locator("[data-testid^=dot-].is-you")
    if state == "no-zip":
        expect(own).to_have_count(0)
        expect(w.tid("you-mark")).to_have_count(0)
    else:
        expect(own).to_have_attribute("href", re.compile(r"^/map/you(\?|$)"))
        expect(own).to_have_attribute("aria-label", re.compile(r"^You: .+: \d+ members?$"))
        expect(w.tid("you-mark")).to_have_count(1)
    # The map, 6: the ring of 30 miles in a point's view alone.
    point = view.startswith(("/map/you", "/map/places/", "/map/groups/", "/map/events/"))
    expect(w.tid("ring")).to_have_count(1 if point else 0)
    # The crumbs (Simon, 2026-11-30): at the map's top left in every view but the US's, which lies in none: the views
    # this one lies in, each a link, then its own name as the panel's title says it. The panel has none.
    crumbs = w.tid("crumbs")
    expect(panel.get_by_test_id("crumbs")).to_have_count(0)
    if view == "/map":
        expect(crumbs).to_have_count(0)
    else:
        expect(crumbs.locator("[aria-current=page]")).to_have_text(title.inner_text())
        box, corner = crumbs.bounding_box(), chart.bounding_box()
        assert abs(box["x"] - corner["x"] - 12) < 2 and abs(box["y"] - corner["y"] - 12) < 2, f"{path}: crumbs at {box}"
    # "Zoom out" (Matilda, 2026-12-09) at the map's top right, in every view but the US's: one view up, where the last
    # crumb leads, with the query; it covers neither the crumbs nor the feedback button.
    zoom_out = w.tid("zoom-out")
    if view == "/map":
        expect(zoom_out).to_have_count(0)
    else:
        expect(zoom_out).to_have_text("Zoom out")
        expect(zoom_out).to_have_attribute("href", crumbs.locator("a").last.get_attribute("href"))
        out = zoom_out.bounding_box()
        assert abs(corner["x"] + corner["width"] - out["x"] - out["width"] - 12) < 2, f"{path}: Zoom out at {out}"
        for name, other in (("crumbs", box), ("feedback button", w.tid("feedback-button").bounding_box())):
            apart = (out["x"] + out["width"] <= other["x"] or other["x"] + other["width"] <= out["x"]
                     or out["y"] + out["height"] <= other["y"] or other["y"] + other["height"] <= out["y"])
            assert apart, f"{path}: Zoom out covers the {name}"
    # The map, 4: the switch, and with the shading the legend's scale with the value at each end.
    expect(w.tid("shade-toggle" if shaded else "show-dots")).to_have_attribute("aria-current", "true")
    expect(w.tid("shade-scale")).to_have_count(1 if shaded else 0)
    if shaded:
        expect(w.tid("shade-scale")).to_have_text("050+members per million residents")
    # Access and privacy, 4: a person's miles in steps of 5, and never under 5.
    rows = w.tid("map-person")
    for row in rows.all_inner_texts():
        for miles in MILES.findall(row):
            assert int(miles.replace(",", "")) % 5 == 0 and miles != "0", f"{path}: {row!r}"

    if view == "/map":
        # The panel, the US: its numbers, with how many more are on the newsletter below, smaller, for an admin (the
        # four who are not in the hub; of the local teams the two local groups alone, since 2026-12-01); one row to the
        # viewer's own view, or to their ZIP code; the local groups and circles, each with Join or what
        # the viewer is in it; the events, the online one too; the people; the states by members.
        expect(title).to_have_text("United States")
        parts("counts", *newsletter, "add-zip" if state == "no-zip" else "near-you", "map-groups-list",
              "map-events-list", "map-people", "map-below")  # fmt: skip
        numbers((24, "members"), (2, "local groups"))
        if newsletter:
            expect(w.tid("newsletter")).to_have_text("4 more on our newsletter")
        expect(marks("state")).to_have_count(51)
        expect(marks("district")).to_have_count(0)
        groups, events = w.tid("map-group"), w.tid("map-event")
        expect(groups).to_have_count(4)
        expect(events).to_have_count(3)
        expect(events.first).to_contain_text("Online")
        expect(events.first.get_by_test_id("rsvp")).to_have_text("RSVP on Luma")
        expect(events.first.get_by_test_id("rsvp")).to_have_attribute("href", re.compile(r"^https://luma\.com/"))
        expect(w.tid("create-community")).to_have_count(0)
        states = w.tid("map-below").get_by_test_id("map-area")
        expect(w.tid("map-below").locator("h2")).to_have_text("States")
        expect(states.first).to_have_text("North CarolinaMembers: 6")
        carried = "?shade=1" if shaded else ""
        # People, 1 and 2: the viewer first, marked, also without a ZIP code (since 2026-12-01).
        expect(rows.first.get_by_test_id("you-row")).to_have_text("You")
        if state == "no-zip":
            # Without a ZIP code: asked for one, nothing is so many miles from her, and every group has Join.
            expect(w.tid("add-zip")).to_have_attribute("href", "/me/edit")
            expect(panel).not_to_have_text(MILES)
            expect(groups.get_by_test_id("join")).to_have_count(4)
        else:
            expect(w.tid("near-you")).to_have_text("See what’s near you")
            expect(w.tid("near-you")).to_have_attribute("href", "/map/you" + carried)
        if "people=" in path:
            # People, 1, 2 and 4: every member, nearest first, whoever has no ZIP code last; an admin is "Admin" in
            # place of "Member", and a team's lead says what kind of team they lead (Spec 16).
            expect(rows).to_have_count(24)
            expect(w.tid("show-more")).to_have_count(0)
            expect(rows.first).to_contain_text("Laura Whitfield")
            expect(rows.last).to_contain_text("Joy P.")
            expect(rows.last).not_to_have_text(MILES)
            far = [int(miles.replace(",", "")) for row in rows.all_inner_texts() for miles in MILES.findall(row)]
            assert len(far) == 22 and far == sorted(far), far

            def stamp(name):
                return rows.filter(has_text=name).get_by_test_id("standing")

            expect(stamp("Renee Calloway")).to_have_text("Admin")
            expect(stamp("Walt H.")).to_have_text("Member · Group lead")
            expect(stamp("Diane K.")).to_have_text("Member · Team lead")
            expect(stamp("Curtis O.")).to_have_text("Member")
        else:
            expect(rows).to_have_count(8)
            expect(w.tid("show-more")).to_have_text("Show 16 more")
            expect(w.tid("show-more")).to_have_attribute("href", "/map?" + ("shade=1&" if shaded else "") + "people=58")
        if state == "active":
            # Nearest her first: the group she is in says so, in place of Join. Its miles are from Asheville's Census
            # point, 5.1 from her ZIP code in North Asheville (4.3 from its town area's centre, where it stood until
            # 2026-12-09).
            expect(groups.first).to_contain_text("Asheville circle")
            expect(groups.first).to_contain_text("Local circle · Asheville, NC · 5 mi from you · 4 members")
            expect(groups.first.get_by_test_id("badge")).to_have_text("Team member")
            expect(groups.get_by_test_id("join")).to_have_count(3)
        if state == "admin":
            expect(events.last).to_contain_text("United States Capitol · 2 mi from you")
        if shaded:
            # A state with members is filled, by its members per million residents, which its link says too; one
            # without stays plain land.
            expect(chart.get_by_test_id("state-NC").locator("path")).to_have_attribute("style", re.compile("color-mix"))
            expect(chart.get_by_test_id("state-NC")).to_have_attribute("aria-label", "North Carolina: 6 members · 0.54 per million")
            expect(chart.get_by_test_id("state-TX").locator("path")).not_to_have_attribute("style", re.compile("."))
            expect(chart.get_by_test_id("state-NC")).to_have_attribute("href", "/map/nc?shade=1")
    if view == "/map/nm":
        # The panel, a state: its name, the same numbers, then what is there: here one member.
        expect(title).to_have_text("New Mexico")
        parts("counts", *newsletter, "map-nothing", "map-people", "map-below", "map-towns-list")
        expect(w.tid("crumbs").locator("a")).to_have_text(["United States"])
        numbers((1, "member"), (0, "local groups"))
        expect(w.tid("map-nothing")).to_have_text("No local groups, circles or events here yet.")
        expect(marks("district")).to_have_count(3)
        expect(w.tid("map-below").locator("h2")).to_have_text("Districts")
        expect(w.tid("map-below").get_by_test_id("map-area").first).to_have_text("NM-1Members: 1")
        expect(w.tid("map-areas-empty")).to_have_text("No members yet: NM-2, NM-3")
        expect(w.tid("map-towns-list").get_by_test_id("map-area")).to_have_text(["AlbuquerqueMembers: 1"])
    if view == "/map/nc":
        expect(title).to_have_text("North Carolina")
        parts("counts", *newsletter, "map-groups-list", "map-nothing", "map-people", "map-below",
              "map-towns-list")  # fmt: skip
        # Its stat counts local groups alone; Asheville is a local circle (since 2026-12-01).
        numbers((6, "members"), (0, "local groups"))
        expect(w.tid("map-nothing")).to_have_text("No events here yet.")
        expect(marks("district")).to_have_count(14)
        if shaded:
            # The state's districts are shaded too, and every link of the page keeps the shading.
            expect(rows).to_have_count(6)
            expect(chart.get_by_test_id("district-NC-11").locator("path")).to_have_attribute("style", re.compile("color-mix"))
            expect(chart.get_by_test_id("district-NC-1").locator("path")).not_to_have_attribute("style", re.compile("."))
            # The views, 1: a neighbour is faded by its lines alone, so that its fill is its share, as in the US's view.
            expect(chart.get_by_test_id("state-SC").locator("path")).to_have_attribute("style", re.compile("color-mix"))
            expect(chart.get_by_test_id("state-SC").locator("path")).to_have_css("fill-opacity", "1")
            expect(w.tid("crumbs").locator("a")).to_have_attribute("href", "/map?shade=1")
        elif "interests=events" in path:
            # People, 3, close matches (the vault's item "show close matches in the map's people filter"): of two
            # interests picked, whoever has either, those with both first, nearest first among as many, Laura first
            # among those with both as her own list has her; each row with a line of those of the two they have.
            # Marcus and Priya have neither.
            expect(rows.get_by_test_id("map-person-name")).to_have_text(CLOSE_MATCHES)
            expect(rows.get_by_test_id("picks")).to_have_text(CLOSE_MATCH_PICKS)
            expect(w.tid("filter-interests").locator("input:checked")).to_have_count(2)
            expect(w.tid("crumbs").locator("a")).to_have_attribute("href", "/map?interests=events&interests=lawmakers")
        else:
            # People, 3: whoever has the interest picked, and at least the hours; both stay in the address, in the
            # form and on every link of the page. With one interest picked no row says it again.
            expect(rows.get_by_test_id("map-person-name")).to_have_text(["Laura Whitfield", "Marcus E.", "Priya Raman"])
            expect(rows.get_by_test_id("picks")).to_have_count(0)
            expect(w.tid("filter-hours")).to_have_value("from_2_to_5")
            expect(w.tid("filter-interests").locator("input:checked")).to_have_value("local_group")
            expect(w.tid("crumbs").locator("a")).to_have_attribute("href", "/map?interests=local_group&hours=from_2_to_5")
            expect(chart.get_by_test_id("state-SC").locator("path")).to_have_css("fill-opacity", "0.6")
    if view == "/map/nc-11":
        # A district: no areas below it, and no towns.
        expect(title).to_have_text("NC-11")
        parts("counts", *newsletter, "map-groups-list", "map-nothing", "map-people")
        expect(w.tid("crumbs").locator("a")).to_have_text(["United States", "North Carolina"])
        numbers((5, "members"), (0, "local groups"))
        expect(w.tid("map-group").get_by_test_id("join")).to_have_count(1)
        expect(chart.get_by_test_id("district-NC-11")).to_have_attribute("aria-current", "page")
    if view == "/map/you":
        # The panel, a point, the viewer's own: "Near you" and the town, the members within 30 miles, the local
        # groups and local circles there first, and where there is none "Start a local circle", here alone; the
        # events within 30 miles, or the nearest one, marked.
        expect(title).to_have_text("Near you")
        parts("your-town", "counts", *newsletter, "map-groups-list", "map-events-list", "map-people",
              "map-towns-list")  # fmt: skip
        expect(rows.first).to_contain_text("You")
        expect(rows.first).not_to_have_text(MILES)
        if state == "accepted":
            expect(w.tid("your-town")).to_have_text("Albuquerque, NM")
            numbers((1, "member within 30 miles"))
            expect(w.tid("none-nearby")).to_have_text("No local group or circle within 30 miles.")
            expect(w.tid("create-community")).to_have_text("Start a local circle")
            expect(w.tid("create-community")).to_have_attribute("href", "/teams/new")
            expect(w.tid("nearest-event")).to_have_text("None within 30 miles. Nearest:")
            expect(w.tid("map-event")).to_have_count(1)
        if state == "accepted-nearby":
            expect(w.tid("your-town")).to_have_text("Asheville, NC")
            # Walt, 47 miles off in Greenville, was near until 2026-12-08, when near became 30 miles (50 before).
            numbers((5, "members within 30 miles"))
            expect(w.tid("map-group")).to_have_count(1)
            expect(w.tid("map-group")).to_contain_text("Asheville circle")
            expect(w.tid("map-group")).to_contain_text("Local circle · Asheville, NC")
            expect(w.tid("map-group").get_by_test_id("join")).to_have_count(1)
            expect(w.tid("create-community")).to_have_count(0)
            expect(rows).to_have_count(5)
            expect(w.tid("map-towns-list").get_by_test_id("map-area").first).to_have_text("Hendersonville, NCMembers: 3")
        if state == "admin":
            # The rally at the Capitol is within 30 miles of her: listed, not as the nearest one.
            expect(w.tid("nearest-event")).to_have_count(0)
            expect(w.tid("map-event")).to_have_count(1)
            expect(w.tid("map-event")).to_contain_text("United States Capitol · 2 mi from you")
            expect(w.tid("create-community")).to_be_visible()
    if view == "/map/places/asheville-nc":
        # A town area: its town and state; miles are from its centre here, the viewer's own too.
        expect(title).to_have_text("Asheville, NC")
        parts("counts", *newsletter, "map-groups-list", "map-events-list", "map-people", "map-towns-list")
        expect(w.tid("crumbs").locator("a")).to_have_text(["United States", "North Carolina"])
        numbers((5, "members within 30 miles"))
        expect(chart.get_by_test_id("dot-asheville-nc")).to_have_attribute("aria-current", "page")
        expect(w.tid("map-group").get_by_test_id("badge")).to_have_text("Team member")
        expect(rows.first).to_contain_text("Asheville, NC · 5 mi")
        expect(panel).not_to_contain_text("from you")
        expect(w.tid("create-community")).to_have_count(0)
    if view == "/map/groups/asheville":
        # A local team: its name, which opens its page, Local circle or Local group, town, members, the first line of
        # its description, Join; then the other groups within 30 miles.
        expect(w.tid("group-page")).to_have_text("Asheville circle")
        expect(w.tid("group-page")).to_have_attribute("href", "/teams/asheville")
        parts("point-card", "counts", *newsletter, "map-groups-list", "map-events-list", "map-people",
              "map-towns-list")  # fmt: skip
        card = w.tid("point-card")
        expect(card).to_contain_text("Local circle · Asheville, NC")
        expect(card).to_contain_text("4 members")
        expect(card).to_contain_text("For anyone in or near Asheville.")
        expect(card.get_by_test_id("join")).to_have_text("Join")
        expect(w.tid("none-nearby")).to_have_text("No other local group or circle within 30 miles.")
        expect(chart.get_by_test_id("group-asheville")).to_have_attribute("aria-current", "page")
    if view.startswith("/map/events/"):
        # An event: title, day and time, venue, "RSVP on Luma"; then the other events within 30 miles, or the
        # nearest one.
        expect(title).to_have_text("Rally to Ban Recursive Self-Improvement")
        parts("point-card", "counts", *newsletter, "map-groups-list", "map-events-list", "map-people",
              "map-towns-list")  # fmt: skip
        expect(w.tid("crumbs").locator("a")).to_have_text(["United States", "Washington, DC"])
        card = w.tid("point-card")
        expect(card).to_contain_text("United States Capitol, Washington, DC 20004 · 2 mi from you")
        expect(card.get_by_test_id("rsvp")).to_have_text("RSVP on Luma")
        expect(card.get_by_test_id("rsvp")).to_have_attribute("href", re.compile(r"^https://luma\.com/"))
        expect(card.get_by_test_id("rsvp")).to_have_attribute("target", "_blank")
        numbers((2, "members within 30 miles"))
        expect(w.tid("none-nearby")).to_have_text("No local group or circle within 30 miles.")
        expect(w.tid("nearest-event")).to_be_visible()
        expect(w.tid("map-event")).to_contain_text("Rally to ban RSI - New York")
        expect(chart.get_by_test_id(f"event-{RALLY_DC}")).to_have_attribute("aria-current", "page")


def projects_checks(w, state, path):
    """Projects and its pages (P 14 to 16; Spec 14.2 to 14.4, 21.2, 21.3), as the seed's people meet them."""
    yours = w.tid("yours")
    if path == "/" and state not in OUTSIDE:
        # P 14.1: everyone is in Get started from the first minute; a team's own project stands on its team's page.
        expect(yours.get_by_test_id("card-get-started")).to_be_visible()
        expect(w.tid("join").get_by_test_id("card-movie-night")).to_have_count(0)
        expect(w.tid("create")).to_be_visible()
        # Spec 21.2: the title alone, no greeting above it; the page of all past projects is the admins'.
        expect(w.tid("page-head")).not_to_contain_text("Hi ")
        expect(w.tid("past")).to_have_count(1 if state == "admin" else 0)
    if path == "/" and state == "group-lead":
        # Spec 21.2: below one's projects, small, one's own that have ended.
        expect(w.tid("yours-past")).to_contain_text("A flyer for county fairs · Done")
    if path == "/" and state == "active":
        expect(w.tid("yours-past")).to_have_count(0)
    if path == "/" and state in ("accepted", "accepted-nearby"):
        expect(yours.locator("article")).to_have_count(1)
        expect(yours.get_by_test_id("card-get-started")).to_contain_text("Start here")
        expect(yours.get_by_test_id("card-get-started").get_by_test_id("card-task")).to_have_text(
            "Your task: RSVP to an event"
        )
        # P 14.2: the two recommended ones, in their order.
        expect(w.tid("join").locator("h3")).to_have_text(
            ["Talk to friends about AI risk news", "Meet your representative"]
        )
        # A card says the day of its project's next event (rule 71).
        expect(w.tid("join").get_by_test_id("next-event")).to_have_count(1)
        expect(w.tid("card-talk-to-friends").get_by_test_id("next-event")).to_have_text(re.compile("^Next event: "))
    if path == "/" and state == "active":
        # A team's project of hers; her own, which waits.
        expect(yours.get_by_test_id("card-newsletter")).to_contain_text("Your task: Write the volunteer story")
        expect(yours.get_by_test_id("card-a-talk-for-churches-and-civic-clubs")).to_contain_text("Waiting for approval")
        expect(yours.get_by_test_id("card-social-media")).to_have_count(0)
    if path == "/" and state == "member":
        expect(yours.get_by_test_id("card-t-shirts-and-stickers")).to_contain_text("Application sent")
    if path == "/" and state == "creator":
        expect(yours.get_by_test_id("card-t-shirts-and-stickers").get_by_test_id("waiting")).to_have_text("2 to review")
    if path == "/projects/browse":
        # Every listed project that runs; no team's, no unlisted one, no template, none that has ended.
        for absent in ("newsletter", "a-talk-for-churches-and-civic-clubs", "template-flyering", "get-started"):
            expect(w.tid(f"card-{absent}")).to_have_count(0)
        expect(w.tid("card-a-flyer-for-county-fairs")).to_have_count(0)
        expect(w.tid("card-t-shirts-and-stickers")).to_be_visible()
        expect(w.tid("card-campus-groups")).to_have_count(1 if state == "admin" else 0)
    if path == "/projects/past":
        # Every past project listed for everyone, for admins (Spec 21.2).
        expect(w.tid("card-a-flyer-for-county-fairs")).to_contain_text("Done")
        expect(w.tid("card-senate-hearing-phone-bank")).to_contain_text("Cancelled")
        expect(w.tid("page-head")).to_have_text("Past projects")
    if state == "accepted" and path == "/projects/talk-to-friends":
        expect(w.tid("join")).to_be_visible()
        expect(w.tid("tasks").locator("li")).to_have_count(3)
        expect(w.tid("add-task")).to_have_count(0)
        # Its workshop, an event (rule 71; since 2026-12-10 no task): its day and time, and its link to RSVP.
        expect(w.tid("event")).to_have_count(1)
        expect(w.tid("event-when")).to_have_text(re.compile(" · 8 pm ET$"))
        expect(w.tid("event-link")).to_have_attribute("href", "https://lu.ma/peopleforapause/talk-to-friends")
    if state == "accepted-nearby" and path == "/projects/talk-to-friends/1":
        # Anyone reads a task for everyone before joining: its how-to, and no Mark done.
        expect(w.tid("how-to")).to_contain_text("this month’s list of stories")
        expect(w.tid("mark-done")).to_have_count(0)
    if state == "accepted-nearby" and path == "/projects/movie-night":
        # P 15.3: a team's project is joined from within the team; all of it can be read before. Its link back leads
        # to its team (Spec 21.3).
        expect(w.tid("join-team")).to_have_attribute("href", "/teams/asheville")
        expect(w.tid("join")).to_have_count(0)
        expect(w.tid("tasks").locator("li")).to_have_count(6)
        # A task for everyone among the tasks for people (the vault's item "consider revamping projects so it's not
        # project level quest vs collab but task level"): "Everyone", due like any, and nothing to claim.
        expect(w.tid("task-everyone")).to_contain_text("Invite two friends")
        expect(w.tid("task-everyone").get_by_test_id("task-facts")).to_have_text(re.compile("^Everyone · Due "))
        expect(w.tid("task-everyone").get_by_test_id("claim")).to_have_count(0)
        expect(w.tid("back")).to_have_attribute("href", "/teams/asheville")
        expect(w.tid("back")).to_have_text("Asheville circle")
        # Its events, which whoever reads its page sees (rule 71): the one with a day, then the call that has none;
        # each says where it is (since 2026-12-12).
        expect(w.tid("event")).to_have_count(2)
        expect(w.tid("event-when")).to_have_text([re.compile(" · 7 pm ET$"), "Tuesdays, 8 pm ET"])
        expect(w.tid("event-where")).to_have_text(["Pack Memorial Library", "Online"])
        expect(w.tid("event-link")).to_have_attribute("href", "https://example.com/calls/movie-night")
    if state == "accepted-nearby" and path == "/projects/movie-night/1":
        # A task that is done: where its result is is for the project's members and whoever manages it alone.
        expect(w.tid("page-head")).to_contain_text("Done")
        expect(w.tid("task-result")).to_have_count(0)
    if state == "accepted-nearby" and path == "/projects/movie-night/4":
        # A task's page, to whoever may open its project: its how-to, and nobody claims it from outside.
        expect(w.tid("page-head")).to_contain_text("Task 4 of 6")
        expect(w.tid("task-people")).to_have_text("Laura W.")
        expect(w.tid("how-to")).to_contain_text("Ask before you put one up")
        expect(w.tid("claim-task")).to_have_count(0)
    if state == "active" and path == "/projects/get-started":
        # Spec 14.2: the two tasks she did, for her alone, and the two she has not, which stand out (since 2026-12-10).
        expect(w.tid("task-done")).to_have_count(2)
        expect(w.tid("task-everyone").locator("a")).to_have_text(["RSVP to an event", "Write to your members of Congress"])
        expect(w.tid("join")).to_have_count(0)
        expect(w.tid("leave")).to_have_count(0)
    if state == "accepted" and path == "/projects/get-started/2":
        # A task's link to a page of the hub, in its how-to (since 2026-12-10, when its button went).
        expect(w.tid("how-to").get_by_role("link", name="Teams")).to_have_attribute("href", "/teams")
        expect(w.tid("mark-done")).to_be_visible()
    if state == "active" and path == "/projects/get-started/3":
        # Spec 21.3: done, for her alone, on its line with Undo, and the next task below.
        expect(w.tid("done")).to_have_text("You did this")
        expect(w.tid("undo")).to_be_visible()
        expect(w.tid("next-task")).to_contain_text("RSVP to an event")
    if state == "active" and path == "/projects/meet-your-representative/2":
        # Spec 14.2: a task's links stand in its how-to.
        expect(w.tid("how-to").get_by_role("link", name="house.gov")).to_have_attribute(
            "href", "https://www.house.gov/representatives/find-your-representative"
        )
        expect(w.tid("resources")).to_have_count(0)
    if state == "active" and path == "/projects/meet-your-representative/4":
        # What a member has to tell, she tells in the task's discussion (since 2026-12-10, when reports went).
        expect(w.tid("how-to")).to_contain_text("Tell us in the discussion below")
        expect(w.tid("mark-done")).to_have_text("Mark done")
    if state == "active" and path == "/projects/newsletter":
        expect(w.tid("team")).to_have_text("Comms team")
        expect(w.tid("back")).to_have_attribute("href", "/teams/comms")
        # Spec 21.3: each task opens its own page, where it is claimed and marked; the parts in this order.
        expect(w.tid("tasks").locator("li a")).to_have_count(4)
        expect(w.tid("tasks").locator("li").nth(1)).to_contain_text("You")
        expect(w.tid("tasks").locator("li").nth(3).get_by_test_id("task-facts")).to_have_text(
            "Unclaimed · Several people can claim it"
        )
        expect(w.tid("claim")).to_have_count(1)
        expect(w.tid("members").locator("li")).to_have_count(3)
        expect(w.tid("manage")).to_have_count(0)
        expect(w.tid("add-task")).to_have_count(0)
        expect(w.tid("list-mark-done")).to_have_count(0)
        parts = "[data-testid=about], [data-testid=instructions], [data-testid=tasks], [data-testid=resources], [data-testid=members]"
        order = w.page.locator(parts).evaluate_all("parts => parts.map((part) => part.dataset.testid)")
        assert order == ["about", "tasks", "resources", "members"], order
        # A task's line says the day it is due, while it is not done (Spec 18 of the vault's project ",get protest
        # project template live on the hub").
        lines = w.tid("tasks").locator("li")
        expect(lines.nth(1)).to_contain_text("You · Due ")
        expect(lines.nth(2)).to_contain_text("Due ")
        expect(lines.first).not_to_contain_text("Due ")
    if state == "active" and path == "/projects/movie-night/6":
        # A task for everyone that she did (the vault's item "consider revamping projects so it's not project level
        # quest vs collab but task level"): "You did this", for her alone, with Undo; nobody claims it.
        expect(w.tid("page-head")).to_contain_text("Task 6 of 6")
        expect(w.tid("task-people")).to_have_text("Everyone")
        expect(w.tid("done")).to_have_text("You did this")
        expect(w.tid("undo")).to_be_visible()
        expect(w.tid("claim-task")).to_have_count(0)
        # The day it is due, as any task's, and its steps, all three of which she ticked (since 2026-12-10).
        expect(w.tid("due")).to_contain_text("Due ")
        expect(w.tid("task-step-done")).to_have_count(3)
    if state == "active" and path == "/projects/newsletter/2":
        # Her own task's page: its how-to, the day it is due, and Mark done with where its result is.
        expect(w.tid("page-head")).to_contain_text("Task 2 of 4")
        expect(w.tid("task-people")).to_have_text("You")
        expect(w.tid("due")).to_contain_text("Due ")
        expect(w.tid("how-to")).to_contain_text("300 words")
        expect(w.tid("task-steps")).to_have_count(0)
        expect(w.tid("result")).to_have_value("")
        expect(w.tid("mark-done")).to_be_visible()
        expect(w.tid("edit")).to_have_count(0)
    if state == "active" and path == "/projects/newsletter/3":
        # Another member's task with its steps (Spec 17 there): she reads them, ticked or not, and ticks none.
        expect(w.tid("task-step-done")).to_have_text("Asheville")
        expect(w.tid("task-step")).to_have_text(["Greenville", "Boise"])
        expect(w.tid("tick")).to_have_count(0)
        expect(w.tid("due")).to_contain_text("Due ")
    if state == "active" and path == "/projects/movie-night/1":
        # Another member's task that is done: where its result is, with its link (Spec 11 of the vault's project
        # ",get protest project template live on the hub").
        expect(w.tid("task-result").get_by_role("link", name="our folder")).to_have_attribute(
            "href", "https://example.com/folders/movie-night"
        )
        expect(w.tid("task-actions")).to_have_count(0)
    if state == "active" and path == "/projects/newsletter/4":
        expect(w.tid("task-people")).to_have_text("Unclaimed")
        expect(w.tid("claim-task")).to_be_visible()
    if state == "active" and path == "/projects/movie-night/2":
        # A team's project of hers: she manages none of it, and the order of a project's page holds for a team's.
        expect(w.tid("how-to")).to_contain_text("movie night guide")
        expect(w.tid("mark-done")).to_be_visible()
        expect(w.tid("back")).to_have_text("Movie night")
    if state == "active" and path == "/projects/a-talk-for-churches-and-civic-clubs":
        # Spec 14.3: its creator's page gives its address to copy, and says that it waits; she manages and ends it.
        expect(w.tid("waits-for-approval")).to_be_visible()
        w.tid("invite").locator("summary").click()
        expect(w.tid("invite-link")).to_have_value(URL + path)
        expect(w.tid("manage")).to_be_visible()
        expect(w.tid("end")).to_be_visible()
        expect(w.tid("list")).to_have_count(0)
    if state == "active" and path == "/projects/new":
        # Spec 14.4: picking a template fills the form in, replacing what was written, which the form says.
        expect(w.tid("template-note")).to_have_text("Picking one replaces what you’ve written.")
        expect(w.tid("use-template")).to_have_count(0)
        # Each template (the project ",get protest project template live on the hub", Spec 14).
        expect(w.tid("template").locator("option")).to_have_text(
            ["No template", "Flyering", "Getting started with local organizing", "Movie night", "Tabling"]
        )
        # Shared with only the people she invites, unless she picks everyone (which needs approval) or one of her
        # teams, not one she waits on (the project ",get protest project template live on the hub", Spec 14.7).
        expect(w.tid("share")).to_have_value("private")
        expect(w.tid("share").locator("option")).to_have_text(
            ["Only the people you invite", "Everyone (needs approval)", "Asheville circle", "Comms team"]
        )
        expect(w.tid("share").locator("optgroup")).to_have_attribute("label", "Your teams")
        expect(w.tid("listed")).to_have_count(0)
        # How it is joined follows from whom it is shared with (rule 63): shared with everyone, the form asks it, with
        # one click picked, for once it is listed (since 2026-12-10); nothing of questions.
        expect(w.tid("joining")).to_be_hidden()
        w.tid("share").select_option("listed")
        expect(w.tid("joining")).to_be_visible()
        expect(w.page.locator("input[name=join][value=open]")).to_be_checked()
        expect(w.page.locator("textarea[name=questions]")).to_have_count(0)
        w.page.locator("input[name=name]").fill("Our own name")
        w.tid("template").select_option("template-movie-night")
        # Below the list, the line of the template that is picked (Spec 14.8 there).
        expect(w.tid("template-brings").get_by_test_id("template-line")).to_have_text(
            "Template for a film and a talk, for people new to us."
        )
        expect(w.tid("template-brings").locator("li")).to_have_count(6)
        # Its resources folded, which open below their title.
        resources = w.tid("template-resources")
        expect(resources).not_to_have_attribute("open", "")
        expect(resources.locator("a").first).to_be_hidden()
        resources.locator("summary").click()
        expect(resources.locator("a").first).to_be_visible()
        resources.locator("summary").click()
        expect(w.page.locator("input[name=name]")).to_have_value("Movie night")
        expect(w.tid("description")).to_have_value(re.compile("A film and a talk"))
        w.tid("template").select_option("")
        expect(w.tid("template-brings")).to_have_count(0)
        # Picked again, for the screenshot.
        w.tid("template").select_option("template-movie-night")
    if state == "active" and path == "/projects/senate-hearing-phone-bank":
        # P 15.5: a past project still opens, with its tasks and members, and takes nobody.
        expect(w.tid("page-head")).to_contain_text("Cancelled")
        expect(w.tid("tasks").locator("li")).to_have_count(3)
        expect(w.tid("apply")).to_have_count(0)
    if state == "active" and path == "/templates/template-movie-night":
        # The project ",get protest project template live on the hub", Spec 14.4, 14.5: everyone in the hub reads a
        # template's page, which nobody joins, and starts a project from it. Its pages are below /templates/, under
        # Resources, which lists it (since 2026-11-28).
        expect(w.tid("use-template")).to_have_attribute("href", "/projects/new?template=template-movie-night")
        for absent in ("join", "leave", "manage", "members", "invite"):
            expect(w.tid(absent)).to_have_count(0)
        expect(w.tid("tasks").locator("li")).to_have_count(5)
        expect(w.tid("instructions")).to_have_count(0)
        expect(w.tid("back")).to_have_attribute("href", "/resources#templates")
        expect(w.tid("back")).to_have_text("Templates")
        expect(w.tid("tab-resources")).to_have_attribute("aria-current", "page")
        # A template's tasks are nobody's and not done: each with its number, and no status (since 2026-11-28).
        expect(w.tid("tasks").locator("li span.grid")).to_have_text(["1", "2", "3", "4", "5"])
        expect(w.tid("tasks")).not_to_contain_text("Unclaimed")
        expect(w.tid("claim")).to_have_count(0)
        expect(w.tid("tasks").locator("li").first.get_by_role("link")).to_have_attribute(
            "href", "/templates/template-movie-night/1"
        )
    if state == "active" and path == "/projects/new?template=template-movie-night":
        # "Use this template": the form with it picked, filled in; on her own teams' list.
        expect(w.tid("template")).to_have_value("template-movie-night")
        expect(w.page.locator("input[name=name]")).to_have_value("Movie night")
        expect(w.tid("description")).to_have_value(re.compile("A film and a talk"))
        expect(w.tid("template-brings").get_by_test_id("template-line")).to_be_visible()
        expect(w.tid("share")).to_have_value("private")
    if state == "month-end" and path == "/projects/t-shirts-and-stickers":
        expect(w.tid("apply")).to_have_attribute("href", "/projects/t-shirts-and-stickers/apply")
    if state == "month-end" and path == "/projects/t-shirts-and-stickers/apply":
        expect(w.tid("answer")).to_have_count(2)
    if state == "member" and path == "/projects/talk-to-friends/3":
        # A task for everyone that he did, for him alone, with Undo (since 2026-12-10 without a report).
        expect(w.tid("done")).to_have_text("You did this")
        expect(w.tid("undo")).to_be_visible()
    if state == "member" and path == "/projects/t-shirts-and-stickers":
        expect(w.tid("pending")).to_contain_text("Mei usually reviews")
        expect(w.tid("withdraw")).to_be_visible()
    if state == "creator" and path == "/projects/t-shirts-and-stickers":
        expect(w.tid("manage").get_by_test_id("waiting")).to_have_text("2")
        # Spec 14.1: whoever manages a project adds to it from its page too, below the list.
        expect(w.tid("add-task")).to_have_attribute("href", "/manage/t-shirts-and-stickers/task?from=page")
        # And marks a task done from the list, each that is not done (the vault's item "add a Mark as done button to the
        # task list of a hub project").
        expect(w.tid("list-mark-done")).to_have_count(2)
    if state == "creator" and path == "/manage/t-shirts-and-stickers":
        # Spec 14.1: a project's creator manages it.
        expect(w.tid("accept")).to_have_count(2)
    if state == "team-lead" and path == "/projects/welcome-calls":
        expect(w.tid("manage")).to_be_visible()
        expect(w.tid("add-task")).to_be_visible()
    if state == "admin" and path == "/templates/template-flyering":
        # Spec 14.4: a template stands in no list and takes nobody; an admin opens it from Resources, and has its
        # Manage beside "Use this template".
        expect(w.tid("join")).to_have_count(0)
        expect(w.tid("use-template")).to_have_attribute("href", "/projects/new?template=template-flyering")
        expect(w.tid("manage")).to_be_visible()
        expect(w.tid("add-task")).to_be_visible()
    if state == "admin" and path == "/projects/campus-groups":
        # A project without tasks: whoever manages it has "Add a task" where they would stand. Nor events: "Events"
        # stands all the same, with its line and "Add an event" (since 2026-12-11, Simon).
        expect(w.tid("tasks").locator("li")).to_have_count(0)
        expect(w.tid("add-task")).to_have_attribute("href", "/manage/campus-groups/task?from=page")
        expect(w.tid("no-events")).to_have_text("No events yet. Add your calls, meetups and Luma events.")
        expect(w.tid("add-event")).to_have_attribute("href", "/manage/campus-groups/event?from=page")
    if state == "manager" and path == "/projects/movie-night":
        # A manager manages the project as its creator does: Manage, and "Add a task" below its tasks (Spec 20 of the
        # vault's project ",get protest project template live on the hub").
        expect(w.tid("manage")).to_have_attribute("href", "/manage/movie-night")
        expect(w.tid("add-task")).to_be_visible()
        # Its task for everyone, which she has not done, stands out, without Mark done in the list (since 2026-12-10).
        expect(w.tid("task-everyone")).to_contain_text("Invite two friends")
        expect(w.tid("task-everyone").get_by_test_id("list-mark-done")).to_have_count(0)
        # Its events, between what it is and its tasks (rule 71; since 2026-12-10).
        parts = "[data-testid=about], [data-testid=events], [data-testid=tasks], [data-testid=resources], [data-testid=members]"
        order = w.page.locator(parts).evaluate_all("parts => parts.map((part) => part.dataset.testid)")
        assert order == ["about", "events", "tasks", "resources", "members"], order
        # Who manages it comes first among its members, named so: its creator and its manager (since 2026-12-04, when
        # "Started by" below the title went).
        members = w.tid("members").locator("li")
        expect(members).to_have_text(
            [
                re.compile("Laura Whitfield · manager$"),
                re.compile("Priya Raman · manager$"),
                re.compile("Hannah Brandt$"),
            ]
        )
        expect(w.page.get_by_text("Started by")).to_have_count(0)
        # Below the tasks, the way to all of them on one page (Spec 19 there).
        expect(w.tid("all-tasks")).to_have_attribute("href", "/projects/movie-night/tasks")
    if path == "/projects/movie-night/tasks":
        # Every task in full, in the list's order, each opening its page, to read: no button. Where a result is, the
        # project's members and whoever manages it alone read (Spec 19 there).
        tasks = w.tid("all-tasks-task")
        expect(tasks).to_have_count(6)
        expect(tasks.first.locator("h2 a")).to_have_attribute("href", "/projects/movie-night/1")
        expect(tasks.nth(1)).to_contain_text("Book a room")
        expect(tasks.nth(1)).to_contain_text("movie night guide")
        expect(tasks.nth(3)).to_contain_text("Laura")
        expect(tasks.nth(4)).to_contain_text("Unclaimed")
        expect(tasks.nth(5)).to_contain_text("Everyone")
        expect(w.tid("task-result")).to_have_count(1 if state == "manager" else 0)
        expect(w.page.locator("main button, main form")).to_have_count(0)
    if state == "active" and path == "/projects/newsletter/tasks":
        # A task's steps, ticked or not, and the day it is due, to read.
        expect(w.tid("all-tasks-task")).to_have_count(4)
        expect(w.tid("task-step-done")).to_have_text("Asheville")
        expect(w.tid("task-step")).to_have_text(["Greenville", "Boise"])
        expect(w.tid("tick")).to_have_count(0)
        expect(w.tid("all-tasks-task").nth(1)).to_contain_text("You · Due ")
        expect(w.tid("task-result")).to_have_count(1)
    if state == "admin" and path == "/templates/template-flyering/tasks":
        # A template has the page too, without whose a task is, done or ticked (since 2026-11-28).
        expect(w.tid("all-tasks-task")).to_have_count(4)
        expect(w.tid("back")).to_have_attribute("href", "/templates/template-flyering")
        expect(w.tid("all-tasks")).not_to_contain_text("Unclaimed")
        expect(w.tid("all-tasks-task").first.locator("h2 a")).to_have_attribute("href", "/templates/template-flyering/1")
        expect(w.tid("task-step")).to_have_count(2)
        expect(w.tid("all-tasks").locator("[data-testid=task-step] span.rounded-full")).to_have_count(0)
    if state == "admin" and path == "/templates/template-flyering/1":
        # A template's task: its how-to and its steps, nothing of whose it is, done or ticked, nothing to do but Edit.
        expect(w.tid("how-to")).to_be_visible()
        for absent in ("task-people", "due", "task-actions", "tick", "task-step-done", "task-result"):
            expect(w.tid(absent)).to_have_count(0)
        expect(w.tid("task-step")).to_have_count(2)
        expect(w.tid("task-steps").locator("span.rounded-full")).to_have_count(0)
        expect(w.tid("edit")).to_be_visible()
        expect(w.tid("back")).to_have_attribute("href", "/templates/template-flyering")
        expect(w.tid("tab-resources")).to_have_attribute("aria-current", "page")


def announcements_checks(w, state, path):
    """The announcements (rule 16), on the seed as it was written: the two current ones, the task that Laura marked
    done, a line on Projects above the next online event's, which ends in the whole calendar, and a message with
    instructions, the bar on every page until its last day; the admins' list of all of them, a draft first; an
    announcement's page, with Mark done or Undo of a task, and a draft's, the admins' alone; the admins' form."""
    if path == "/" and state not in OUTSIDE:
        lines = w.tid("announcement-line")
        expect(lines).to_have_count(1)
        expect(lines.get_by_test_id("announcement-title")).to_have_attribute("href", "/announcements/3")
        expect(lines.get_by_test_id("announcement-title")).to_contain_text("Bring a friend to the workshop on")
        expect(lines.get_by_test_id("announcement-done")).to_have_count(1 if state == "active" else 0)
        bar = w.tid("announcement")
        expect(bar).to_have_count(1)
        expect(bar.get_by_test_id("announcement-title")).to_have_attribute("href", "/announcements/4")
        expect(bar.get_by_test_id("announcement-title")).to_contain_text("Volunteer needed: a photographer")
        expect(w.tid("past-announcements")).to_have_count(0)
        expect(w.tid("edit-announcement")).to_have_count(2 if state == "admin" else 0)
        expect(w.tid("all-events")).to_have_attribute("href", "https://luma.com/pfp")
        expect(w.tid("all-events")).to_have_attribute("target", "_blank")
    if path == "/announcements":
        # The admins' alone: the drafts, the current ones, then the past ones, each the newest first; one with neither
        # instructions nor a task opens nothing, but a draft. Of each where it stands and until when, or when it
        # ended; Edit of a draft and of a current one, Take down of a current one. Of a task, an admin reads how many
        # marked it done, and nobody who.
        items = w.tid("announcements").locator("li")
        expect(items).to_have_count(5)
        for index, number in enumerate((5, 4, 3, 2, 1)):
            expect(items.nth(index)).to_have_attribute("data-testid", f"announcement-{number}")
        expect(w.tid("announcement-5")).to_contain_text("Draft")
        expect(w.tid("announcement-4")).to_contain_text("Current")
        expect(w.tid("announcement-4").get_by_test_id("where")).to_contain_text("Bar on every page until")
        expect(w.tid("announcement-3")).to_contain_text("Current")
        expect(w.tid("announcement-3").get_by_test_id("where")).to_have_text("On Projects")
        expect(w.tid("announcement-2")).not_to_contain_text("Current")
        expect(w.tid("announcement-2").get_by_test_id("where")).to_contain_text("Ended")
        expect(w.tid("announcement-1").locator("a")).to_have_count(0)
        expect(w.tid("announcements").get_by_test_id("edit")).to_have_count(3)
        expect(w.tid("announcements").get_by_test_id("take-down")).to_have_count(2)
        expect(w.tid("done-count")).to_have_text(["1 marked done", "2 marked done"])
        expect(w.tid("new")).to_have_count(1)
        expect(w.page.get_by_text("Curtis")).to_have_count(0)
    if path.startswith("/announcements/"):
        # The way back: the list for admins, Projects for anybody else, who has no list.
        admin = state == "admin"
        draft = path == "/announcements/5"
        expect(w.tid("back")).to_have_attribute("href", "/announcements" if admin else "/projects")
        expect(w.tid("tab-projects")).to_have_attribute("aria-current", "page")
        expect(w.tid("edit")).to_have_count(1 if admin else 0)
        current = path in ("/announcements/3", "/announcements/4")
        expect(w.tid("take-down")).to_have_count(1 if admin and current else 0)
        task = path != "/announcements/4" and not draft
        done = task and state == "active"
        expect(w.tid("undo")).to_have_count(1 if done else 0)
        expect(w.tid("mark-done")).to_have_count(1 if task and not done else 0)
    if path == "/announcements/5":
        # A draft: the admins' look at it before it is posted, without Mark done.
        expect(w.tid("page-head")).to_contain_text("Draft")
        expect(w.tid("page-head")).to_contain_text("Saved")
        expect(w.tid("instructions")).to_contain_text("hand out 50 flyers")
        expect(w.tid("done-count")).to_have_count(0)
    if path == "/announcements/4":
        expect(w.tid("page-head")).to_contain_text("Announcement")
        expect(w.tid("instructions")).to_contain_text("Write to the rally")
        # The picture at the top of its instructions (rule 68), the hub's own, loaded for whoever is in the hub.
        picture = w.tid("instructions").locator("img")
        expect(picture).to_have_attribute("src", re.compile(r"^/api/pictures/[A-Za-z0-9_-]{22}$"))
        picture.scroll_into_view_if_needed()
        w.page.wait_for_function("img => img.complete && img.naturalWidth > 0", arg=picture.element_handle())
        expect(w.tid("announcement-actions")).to_have_count(0)
    if path == "/announcements/3":
        expect(w.tid("page-head")).to_contain_text("Announcement")
        expect(w.tid("instructions")).to_contain_text("RSVP on Luma")
        expect(w.tid("done-count")).to_have_text("1 person marked it done" if state == "admin" else [])
    if path == "/announcements/2":
        expect(w.tid("page-head")).to_contain_text("Past announcement")
    if state == "admin" and path == "/announcement?id=3":
        expect(w.page.locator("input[name=title]")).to_have_value(re.compile("^Bring a friend to the workshop on"))
        # Beside the label of its instructions, which are markdown (rule 68).
        expect(w.tid("add-picture")).to_have_text("Add a picture")
        expect(w.tid("is-task")).to_be_checked()
        expect(w.tid("bar")).not_to_be_checked()
        expect(w.page.locator("input[name=showUntil]")).to_have_value("")
        expect(w.tid("save")).to_have_text("Save")
        expect(w.tid("save-draft")).to_have_count(0)
        expect(w.tid("take-down")).to_be_visible()
        expect(w.tid("delete")).to_have_count(0)
    if state == "admin" and path == "/announcement?id=5":
        # A draft: posted, or saved as a draft again, or deleted below its form.
        expect(w.page.locator("input[name=title]")).to_have_value("Flyering week: hand out 50 flyers near you")
        expect(w.tid("save")).to_have_text("Post")
        expect(w.tid("save-draft")).to_have_text("Save draft")
        expect(w.tid("take-down")).to_have_count(0)
        expect(w.tid("delete")).to_be_visible()
    if state == "admin" and path == "/announcement":
        # Posted, a new one stands beside the current ones: no box takes them down.
        expect(w.page.locator("input[name=title]")).to_have_value("")
        expect(w.tid("save")).to_have_text("Post")
        expect(w.tid("save-draft")).to_have_text("Save draft")
        expect(w.tid("bar")).not_to_be_checked()
        expect(w.tid("take-down")).to_have_count(0)
        expect(w.tid("delete")).to_have_count(0)


# What a role's page has somebody do with it (rule 73; since 2026-12-14): one of these at most.
ROLE_ACTS = {"claim-role", "apply-for-role", "withdraw", "give-role-back", "apply", "join"}


def teams_checks(w, state, path):
    """Teams and its pages (P 17 to 19; Spec 14.8, 15, 21.2), as the seed's people meet them."""
    if path == "/" and state not in OUTSIDE:
        # Spec 21.2: no local group near you on Projects; Teams has it at its top.
        expect(w.tid("nearby")).to_have_count(0)
    if path == "/teams" and state == "direct-link":
        # The local group nearby, joined with one click as a local circle is (since 2026-11-28).
        near = w.tid("local").get_by_test_id("nearby").first
        expect(near).to_contain_text("Greenville for a Pause")
        expect(near.get_by_test_id("stamp")).to_have_text("Local group")
        expect(near.get_by_test_id("status")).to_have_count(0)
        expect(near.get_by_test_id("join")).to_be_visible()
        expect(near.get_by_test_id("apply")).to_have_count(0)
    if path == "/teams":
        local = w.tid("local")
        # P 18: the title alone, without a chip above it; "All local groups and circles" in blue (Spec
        # 21.7).
        expect(w.tid("page-head").locator("p")).to_have_count(0)
        expect(w.tid("lead")).to_have_attribute("href", "/teams/lead")
        expect(w.tid("all-local")).to_have_text("All local groups and circles")
        expect(w.tid("all-local")).to_have_class(re.compile("text-blue"))
        if state in ("accepted", "team-lead"):
            # P 18: in no local group, and none within 30 miles: creating one is the main button.
            expect(local.locator("h2")).to_have_text("Get started with local organizing")
            expect(local.get_by_test_id("none-nearby")).to_contain_text(
                "No local group or circle within 30 miles."
            )
            expect(local.get_by_test_id("create-community")).to_have_attribute("href", "/teams/new")
            expect(local.get_by_test_id("create-community")).to_have_text("Start a local circle")
        if state == "accepted":
            expect(w.tid("yours")).to_have_count(0)
            expect(w.tid("national").locator("article")).to_have_count(2)
        if state == "team-lead":
            # Her own team stands among hers, with the applications that wait, and not among those to join.
            expect(w.tid("yours").get_by_test_id("card-community-engagement")).to_contain_text("Lead")
            expect(w.tid("yours").get_by_test_id("waiting")).to_have_text("2 to review")
            expect(w.tid("national").locator("article")).to_have_count(1)
        if state == "accepted-nearby":
            # The teams within 30 miles, nearest first, each with its way in; the nearest's is the main button.
            # Greenville, 47 miles off, was among them until 2026-12-08 (50 miles before).
            expect(local.get_by_test_id("nearby-team")).to_have_text(["Asheville circle"])
            expect(local.get_by_test_id("nearby").first).to_contain_text("4 mi from you · 4 members")
            # Spec 12: each by its kind, and no status beside it (since 2026-12-01; before, both "Local group", with
            # "Forming" or "Established").
            expect(local.get_by_test_id("nearby").get_by_test_id("stamp")).to_have_text(["Local circle"])
            expect(local.get_by_test_id("nearby").get_by_test_id("status")).to_have_count(0)
            expect(local.get_by_test_id("nearby").get_by_test_id("join")).to_have_count(1)
            expect(local.get_by_test_id("nearby").get_by_test_id("apply")).to_have_count(0)
            # Below them, beside "All local groups and circles", the small way to start one's own.
            expect(local.get_by_test_id("create-community")).to_have_text("Start a local circle")
            expect(local.get_by_test_id("create-community")).to_have_attribute("href", "/teams/new")
        if state == "active":
            # P 18: your teams, each with what you are there; whoever is in a local group may start another local
            # circle, by the small link beside "All local groups and circles" (Simon, 2026-12-08).
            yours = w.tid("yours")
            expect(yours.get_by_test_id("card-asheville")).to_contain_text("Team member")
            expect(yours.get_by_test_id("card-asheville").get_by_test_id("stamp")).to_have_text("Local circle")
            expect(yours.get_by_test_id("card-comms")).to_contain_text("Trial team member")
            expect(yours.get_by_test_id("card-comms").get_by_test_id("status")).to_have_count(0)
            expect(yours.get_by_test_id("card-community-engagement")).to_contain_text("Application sent")
            expect(local.locator("h2")).to_have_text("Join a local group or circle")
            expect(local.get_by_test_id("none-nearby")).to_have_text("No other local group or circle within 30 miles.")
            expect(local.get_by_test_id("create-community")).to_have_text("Start a local circle")
            expect(local.get_by_test_id("create-community")).to_have_attribute("href", "/teams/new")
            expect(w.tid("national")).to_have_count(0)
        if state == "creator":
            expect(w.tid("yours").get_by_test_id("card-boise")).to_contain_text("Boise, ID")
        # Beside the title, for admins alone, the forms that add a team (since 2026-11-30; before, on "Add to the hub").
        kinds = ("national_team", "local_group")
        if state == "admin":
            for kind, label in zip(kinds, ("New national team", "New local circle or group")):
                button = w.tid("page-head").get_by_test_id(f"add-{kind}")
                expect(button).to_have_attribute("href", f"/teams/new?kind={kind}")
                expect(button).to_have_text(label)
        else:
            for kind in kinds:
                expect(w.tid(f"add-{kind}")).to_have_count(0)
    if path == "/teams/local":
        # Every local group and local circle, nearest first, each with its kind and its miles.
        expect(w.tid("page-head")).to_have_text("All local groups and circles")
        expect(w.page.locator("article")).to_have_count(4)
        stamps = w.page.locator("article").get_by_test_id("stamp")
        expect(stamps.filter(has_text="Local circle")).to_have_count(2)
        expect(stamps.filter(has_text="Local group")).to_have_count(2)
        if state == "active":
            expect(w.page.locator("article").first).to_contain_text("Asheville circle")
            expect(w.page.locator("article").first).to_contain_text("Team member")
        # A team's card says the day of its next event (rule 71): Greenville's alone has one.
        expect(w.page.locator("article").get_by_test_id("next-event")).to_have_count(1)
        expect(w.tid("card-greenville").get_by_test_id("next-event")).to_have_text(re.compile("^Next event: "))
    # Rule 76: Social media, a sub-team of the Comms team, which Caleb leads and Diane, Comms' lead, is in; Laura is in
    # Comms and not in it, Carmen in neither.
    if path == "/teams" and state == "accepted":
        # Not among the teams to join: the card of its parent names it.
        expect(w.tid("card-social-media")).to_have_count(0)
        expect(w.tid("national").get_by_test_id("card-comms")).to_contain_text("Social media")
    if path == "/teams" and state == "sub-team-lead":
        # Among his own teams, right after its parent, named with it.
        yours = w.tid("yours").locator("article")
        expect(yours.locator("h3")).to_have_text(["Comms team", "Comms team › Social media"])
        expect(w.tid("card-social-media").get_by_test_id("stamp")).to_have_text("Sub-team")
        expect(w.tid("card-social-media")).to_contain_text("Lead")
        expect(w.tid("card-social-media").get_by_test_id("waiting")).to_have_text("1 to review")
    if path == "/teams/comms" and state in ("accepted", "active", "sub-team-lead", "admin"):
        # Its sub-teams below its open roles (Simon, 2026-12-18), each a team's card without its kind, by its own name.
        sub_teams = w.tid("sub-teams")
        expect(sub_teams.locator("h2")).to_have_text("Sub-teams")
        expect(sub_teams.locator("article h3")).to_have_text(["Social media"])
        expect(sub_teams.get_by_test_id("stamp")).to_have_count(0)
        expect(sub_teams).to_contain_text("Led by Caleb")
        order = w.page.locator("main section").evaluate_all("parts => parts.map((part) => part.dataset.testid)")
        assert order.index("sub-teams") == order.index("open-roles") + 1, order
        assert order.index("members") == order.index("sub-teams") + 1, order
        # Its lead and admins add one, in Sub-teams.
        if state == "admin":
            expect(sub_teams.get_by_test_id("create-sub-team")).to_have_attribute("href", "/teams/comms/new-sub-team")
            expect(sub_teams.get_by_test_id("create-sub-team")).to_have_text("Create sub-team")
        else:
            expect(w.tid("create-sub-team")).to_have_count(0)
        if state == "sub-team-lead":
            # He leads one of its sub-teams: he hands it over before he leaves Comms.
            expect(sub_teams.get_by_test_id("card-social-media")).to_contain_text("Lead")
            w.tid("leave").locator("summary").click()
            expect(w.tid("leave-lead")).to_contain_text("You lead Social media.")
    if path == "/teams/social-media":
        # Part of the Comms team where another team says its kind, which its link back leads to too.
        expect(w.tid("parent")).to_have_text("Comms team")
        expect(w.tid("parent")).to_have_attribute("href", "/teams/comms")
        expect(w.tid("back")).to_have_attribute("href", "/teams/comms")
        expect(w.tid("back")).to_have_text(re.compile("Comms team"))
        expect(w.tid("sub-teams")).to_have_count(0)
        expect(w.tid("create-sub-team")).to_have_count(0)
        expect(w.tid("projects").locator("h3")).to_have_text(["Weekly posts"])
        if state == "accepted":
            # Whoever is not in Comms applies here, once, as to Comms.
            expect(w.tid("apply")).to_have_attribute("href", "/teams/social-media/apply")
            expect(w.tid("join")).to_have_count(0)
        if state == "active":
            # A member of Comms joins with one click.
            expect(w.tid("join")).to_be_visible()
            expect(w.tid("apply")).to_have_count(0)
        if state == "sub-team-lead":
            expect(w.tid("page-head")).to_contain_text("Lead")
            expect(w.tid("manage").get_by_test_id("waiting")).to_have_text("1")
    if state == "admin" and path == "/teams/comms/new-sub-team":
        expect(w.tid("page-head")).to_have_text("Create sub-team")
        expect(w.tid("back")).to_have_attribute("href", "/teams/comms")
        expect(w.page.locator("input[name=parent]")).to_have_value("comms")
    if state == "accepted" and path == "/teams/new":
        # Spec 14.8, P 18: the town is the person's own, behind it the rest of the name that follows from it:
        # "Albuquerque for a Pause" (since 2026-11-28; P has "People for a Pause Albuquerque").
        expect(w.page.locator("input[name=town]")).to_have_value("Albuquerque")
        expect(w.tid("community-form")).to_contain_text("circle")
        expect(w.tid("community-form")).not_to_contain_text("People for a Pause")
        # Since 2026-11-29 its state too, the person's own: the group stands at its town's middle (lib/places.ts).
        expect(w.tid("state")).to_have_value("NM")
    if state == "accepted" and path == "/teams/comms":
        # P 19: whoever is not in it reads what it does and who is in it, and has the way in; nothing of its members'.
        expect(w.tid("apply")).to_have_attribute("href", "/teams/comms/apply")
        expect(w.tid("about")).to_contain_text("Who should apply")
        expect(w.tid("projects").locator("article")).to_have_count(3)
        # Rule 53: the open roles stand below the projects and above the members, each a card that opens its page: those
        # nobody holds, and one shown as open while held, with who holds it; each member's roles follow their name and
        # what they are there, by name, each a link to its page. The lead first, then by role, the trial team member
        # with the lead, who holds the same (the vault's item "let hub team members be sorted by role"); below them, under
        # its name, the people of its sub-team, each with what they are there: Diane, who leads Comms, is a member of it
        # and holds its role (rule 76).
        members = w.tid("members").locator("li")
        expect(members).to_have_text(
            [
                re.compile("Diane K. · lead · Newsletter editor$"),
                re.compile("Laura W. · trial team member · Newsletter editor$"),
                re.compile("Caleb P. · Press officer, Video editor$"),
                re.compile("Caleb P. · lead$"),
                re.compile("Diane K. · Community manager$"),
            ]
        )
        expect(members.get_by_test_id("role").nth(2)).to_have_attribute(
            "href", "/teams/comms/roles/comms-press-officer"
        )
        expect(members.get_by_test_id("role").nth(4)).to_have_attribute(
            "href", "/teams/social-media/roles/social-media-community-manager"
        )
        sub_team = w.tid("sub-team-members")
        expect(sub_team.get_by_test_id("sub-team-name")).to_have_text(["Social media"])
        expect(sub_team.get_by_test_id("sub-team-name")).to_have_attribute("href", "/teams/social-media")
        expect(sub_team.locator("li")).to_have_count(2)
        open_roles = w.tid("open-roles").get_by_test_id("role")
        expect(open_roles.locator("h3")).to_have_text(["Designer", "Newsletter editor", "Social media manager"])
        expect(open_roles.locator("p")).to_have_text(["Diane K., Laura W."])
        expect(open_roles.nth(1).locator("p")).to_have_text("Diane K., Laura W.")
        expect(w.tid("open-roles").locator("h3 a").first).to_have_attribute("href", "/teams/comms/roles/comms-designer")
        # Each has a button that opens its page too and says what one does there (rule 73; since 2026-12-14): for whoever
        # is not in the team, its way in.
        view = open_roles.get_by_test_id("view-role")
        expect(view).to_have_text(["View & apply"] * 3)
        expect(view.first).to_have_attribute("href", "/teams/comms/roles/comms-designer")
        expect(view.first).to_have_accessible_name("View & apply: Designer")
        expect(w.page.locator("h2")).to_have_text(["Projects", "Open roles", "Sub-teams", "Members"])
        for members_only in ("resources", "create-project", "leave", "manage"):
            expect(w.tid(members_only)).to_have_count(0)
    if state == "accepted" and path == "/teams/comms/roles/comms-press-officer":
        # Rule 53: a role's page, under Teams, its crumb its team: its name, "Role" as its first fact, who holds it,
        # each opening their profile, and its text. Whoever does not manage the team has nothing to do there.
        expect(w.tid("back")).to_have_attribute("href", "/teams/comms")
        expect(w.tid("back")).to_have_text("Comms team")
        expect(w.tid("page-head").locator("h1")).to_have_text("Press officer")
        expect(w.tid("page-head").locator("li").first).to_have_text("Role")
        expect(w.tid("holders")).to_have_text("Caleb P.")
        expect(w.tid("holders").locator("a")).to_have_attribute("href", re.compile(r"^/people/[0-9a-f-]+$"))
        expect(w.tid("role-text").locator("h3")).to_have_text(
            ["About the role", "Reports to", "Accountabilities and objectives", "Resources and people to know"]
        )
        expect(w.tid("edit")).to_have_count(0)
        for act in ROLE_ACTS:
            expect(w.tid(act)).to_have_count(0)
    if state == "accepted" and path == "/teams/comms/roles/comms-designer":
        # One that nobody holds. Rule 73 (since 2026-12-14): whoever is not in its team gets into the team first, by the
        # way its page offers, whose application says which role it is for.
        expect(w.tid("holders")).to_have_text("Open")
        expect(w.tid("holders").locator("a")).to_have_count(0)
        expect(w.tid("apply")).to_have_text("Apply to join the team")
        expect(w.tid("apply")).to_have_attribute("href", "/teams/comms/apply?role=comms-designer")
        for act in ROLE_ACTS - {"apply"}:
            expect(w.tid(act)).to_have_count(0)
    if state == "active" and path == "/teams/comms/roles/comms-newsletter-editor":
        # One that several hold, by name, and shown as open all the same. Whoever holds it reads so beside its name, and
        # gives it back at the foot (rule 73); it gives no rights.
        expect(w.tid("holders").locator("a")).to_have_text(["Diane K.", "Laura Whitfield"])
        expect(w.tid("holders")).to_have_text("Diane K., Laura Whitfield · Open")
        expect(w.tid("edit")).to_have_count(0)
        expect(w.tid("page-head")).to_contain_text("Your role")
        expect(w.tid("give-role-back").locator("summary")).to_have_text("Give this role back")
        for act in ROLE_ACTS - {"give-role-back"}:
            expect(w.tid(act)).to_have_count(0)
    if state == "active" and path == "/teams/comms/roles/comms-designer":
        # Rule 73: a member of the team, on trial too, claims one that is open.
        expect(w.tid("claim-role")).to_have_text("Claim this role")
        for act in ROLE_ACTS - {"claim-role"}:
            expect(w.tid(act)).to_have_count(0)
    if state == "active" and path == "/teams/comms/roles/comms-social-media-manager":
        # Or has applied for one that is by application, which its facts say: who decides, and Withdraw.
        expect(w.tid("holders")).to_have_text("Open, by application")
        expect(w.tid("page-head")).to_contain_text("Application sent")
        expect(w.tid("pending")).to_contain_text("Diane usually reviews")
        for act in ROLE_ACTS - {"withdraw"}:
            expect(w.tid(act)).to_have_count(0)
    if path == "/teams/madison":
        # Rules 40 and 53: whoever is outside the hub (Gloria, invited) shows to the group's own people and to
        # whoever manages it alone, and so does the role she holds: to anyone else it stands nowhere, not among the
        # open ones either.
        members = w.tid("members").locator("li")
        if state == "accepted":
            expect(members).to_have_text(
                [re.compile("Greg S. · lead$"), re.compile("Ruth L. · Meeting host$")]
            )
            expect(w.tid("open-roles")).to_have_count(0)
            expect(w.page.get_by_text("Treasurer")).to_have_count(0)
        if state == "admin":
            expect(members).to_have_text(
                [
                    re.compile("Greg Sandoval · lead$"),
                    re.compile("Ruth Lindqvist · Meeting host$"),
                    re.compile("Gloria Simmons · Treasurer$"),
                ]
            )
            # Rule 69: to whoever manages it, where nobody else in the hub lives near it, that nobody does.
            expect(w.tid("no-nearby")).to_have_text("No hub members within 30 miles who aren’t in the group yet.")
    if state == "creator" and path == "/projects/getting-started-boise":
        # Rule 67 (since 2026-12-15): Boise's project follows its template. Everyone in the circle is in it, and nobody
        # manages it but admins: no Manage, no "Add a task", nobody listed as its manager.
        expect(w.tid("members").locator("li")).to_have_count(2)
        expect(w.tid("members")).not_to_contain_text("manager")
        expect(w.tid("manage")).to_have_count(0)
        expect(w.tid("add-task")).to_have_count(0)
    if state == "creator" and path == "/projects/getting-started-boise/1":
        expect(w.tid("edit")).to_have_count(0)
    if state == "admin" and path == "/manage/getting-started-boise":
        # Its texts and tasks are the template's, changed there: its Manage says so, and offers none of them.
        expect(w.tid("follows")).to_have_text(
            "This project follows the template Getting started with local organizing. Its texts and tasks change there."
        )
        expect(w.tid("follows").get_by_role("link")).to_have_attribute("href", "/manage/template-local-organizing")
        expect(w.tid("manage-tasks")).to_have_count(0)
        expect(w.tid("make-manager")).to_have_count(0)
        expect(w.tid("sharing")).to_have_count(0)
    if state == "admin" and path in ("/manage/template-local-organizing", "/templates/template-local-organizing"):
        # Rule 67 (since 2026-12-15, Simon's ask): whoever edits the template is told that every circle's copy follows it.
        expect(w.tid("starter-circles")).to_have_text(
            "Every local circle gets this project, and every circle’s copy follows this template: what you change here"
            " changes in the 1 circle that has it."
        )
        expect(w.tid("starter-groups")).to_have_count(0)
    if state == "active" and path == "/templates/template-local-organizing":
        expect(w.tid("starter")).to_have_count(0)
    if state == "admin" and path == "/teams/madison/roles/madison-treasurer":
        # Whoever manages the team has Edit, the role's form in Manage, which leads back here.
        expect(w.tid("holders")).to_have_text("Gloria Simmons")
        expect(w.tid("edit")).to_have_attribute("href", "/manage/madison/role?id=madison-treasurer&from=page")
    if state == "accepted" and path == "/teams/comms/apply":
        # P 17.4: a team's application asks one question.
        expect(w.tid("application-text")).to_be_visible()
        expect(w.tid("commit")).to_have_count(0)
        expect(w.tid("for-role")).to_have_count(0)
    if state == "accepted" and path == "/teams/comms/apply?role=comms-designer":
        # The same, begun on the page of one of its roles, which it takes along (rule 73).
        expect(w.tid("application-text")).to_be_visible()
        expect(w.tid("for-role")).to_have_text("For the role “Designer”")
    if path == "/teams/lead" and state == "accepted":
        # Spec 13.4: the application that was "Start a local group", titled with the name its Manage sets.
        expect(w.tid("page-head")).to_contain_text("Lead a local group")
        expect(w.tid("about")).to_contain_text("Leading a local group is a lot of work")
        expect(w.tid("answer")).to_have_count(6)
        # In no local community: nothing to name (Spec 15).
        expect(w.tid("community")).to_have_count(0)
        expect(w.tid("manage")).to_have_count(0)
    if path == "/teams/lead" and state == "admin":
        expect(w.tid("manage").get_by_test_id("waiting")).to_have_text("2")
    if state == "accepted-nearby" and path == "/teams/asheville":
        expect(w.tid("join")).to_be_visible()
        expect(w.tid("place")).to_have_text("Asheville, NC · 4 mi from you")
        expect(w.tid("size")).to_have_text("4 members")
        expect(w.tid("card-movie-night")).to_be_visible()
        expect(w.tid("become-group")).to_have_count(0)
    if state == "active" and path == "/teams/asheville":
        # Rule 76: a local circle has no sub-teams.
        expect(w.tid("sub-teams")).to_have_count(0)
        # P 19: for a member the description is folded, and she creates a team project below its projects (Spec
        # 21.4); each member edits the local circle's texts in its Manage, its
        # creator no more than the others (Spec 14.1), and any member applies for it to become a local group.
        expect(w.tid("page-head")).to_contain_text("Team member")
        # Spec 12: what it is, and nothing beside its name of how far it is (since 2026-12-01).
        expect(w.tid("page-head").locator("li").first).to_have_text("Local circle")
        expect(w.tid("page-head").get_by_test_id("status")).to_have_count(0)
        expect(w.tid("page-head").get_by_test_id("create-project")).to_have_count(0)
        expect(w.tid("about").locator("summary")).to_have_text("About Asheville circle")
        expect(w.tid("resources")).to_contain_text("meeting notes")
        expect(w.tid("projects").locator("h3")).to_have_text(["Movie night"])
        expect(w.tid("projects").get_by_test_id("create-project")).to_have_attribute(
            "href", "/teams/asheville/new-project"
        )
        expect(w.tid("members").locator("li")).to_have_count(4)
        expect(w.tid("manage")).to_be_visible()
        expect(w.tid("become-group")).to_have_attribute("href", "/teams/asheville/become-a-group")
        expect(w.tid("become-group")).to_have_text("Apply to become a local group")
        expect(w.tid("leave")).to_be_visible()
        # Spec 17.3: a local circle has no Discord channel, and its page shows nothing of Discord, where Discord is on
        # (the four DISCORD_* set) also to whoever has connected it, as she has.
        expect(w.tid("discord")).to_have_count(0)
    if state == "active" and path == "/teams/asheville/new-project":
        # The form of "Create a project", with its templates; a team's project is never listed: the team is picked
        # and fixed (the project ",get protest project template live on the hub", Spec 14.7), and sent with the form.
        w.tid("template").select_option("template-flyering")
        expect(w.tid("template-brings").locator("li")).to_have_count(5)
        expect(w.page.locator("input[name=name]")).to_have_value("Flyering")
        expect(w.tid("share")).to_be_disabled()
        expect(w.tid("share").locator("option")).to_have_text(["Asheville circle"])
        expect(w.page.locator("input[type=hidden][name=share]")).to_have_value("team:asheville")
    if state == "active" and path == "/teams/asheville/become-a-group":
        expect(w.tid("page-head")).to_have_text("Become a local group")
        expect(w.tid("lead").locator("label")).to_have_count(4)
    if state == "active" and path == "/teams/comms":
        # P 17.4: a trial team member has a team member's rights.
        expect(w.tid("page-head")).to_contain_text("Trial team member")
        expect(w.tid("resources")).to_be_visible()
        expect(w.tid("create-project")).to_be_visible()
        expect(w.tid("card-newsletter")).to_contain_text("Your task")
        expect(w.tid("manage")).to_have_count(0)
        # Rule 73: on each open role's card what she does there; of the one she holds and the one she waits for, that.
        cards = w.tid("open-roles").get_by_test_id("role")
        expect(cards.get_by_test_id("view-role")).to_have_text(["View & claim"])
        expect(cards.nth(0).get_by_test_id("view-role")).to_have_accessible_name("View & claim: Designer")
        expect(cards.get_by_test_id("badge")).to_have_text(["Your role", "Application sent"])
        expect(cards.nth(1)).to_contain_text("Your role")
    if state == "active" and path == "/teams/community-engagement":
        # Rule 76: a national team without sub-teams says so, and offers none to create to whoever does not lead it.
        expect(w.tid("sub-teams").locator("h2")).to_have_text("Sub-teams")
        expect(w.tid("no-sub-teams")).to_have_text("No sub-teams yet.")
        expect(w.tid("create-sub-team")).to_have_count(0)
        expect(w.tid("page-head")).to_contain_text("Application sent")
        expect(w.tid("pending")).to_contain_text("Alicia usually reviews")
        expect(w.tid("withdraw")).to_be_visible()
        expect(w.tid("apply")).to_have_count(0)
        expect(w.tid("resources")).to_have_count(0)
    if state == "member" and path == "/teams/greenville":
        # A team without roles: nothing of them on its page.
        expect(w.tid("role")).to_have_count(0)
        expect(w.tid("open-roles")).to_have_count(0)
        expect(w.tid("page-head").locator("li").first).to_have_text("Local group")
        expect(w.tid("lead")).to_have_text("Walt H.")
        expect(w.tid("join")).to_be_visible()
        expect(w.tid("apply")).to_have_count(0)
        # Its events, to whoever reads its page (rule 71): the one with a day first, then the one without; the visit
        # whose day has passed nowhere.
        expect(w.tid("event")).to_have_count(2)
        expect(w.tid("event").first).to_contain_text("Monthly meeting at Walt’s")
        expect(w.tid("event-when")).to_have_text([re.compile(" · 7 pm ET$"), "Saturdays, 8 to 11 am"])
        expect(w.tid("event-where")).to_have_text(["Saturday Market, Main Street"])
        expect(w.tid("event-link")).to_have_attribute("href", "https://example.com/greenville-market")
        expect(w.tid("events")).not_to_contain_text("District office visit")
    if state == "team-lead" and path == "/teams/community-engagement":
        # Rule 76: its lead creates its first sub-team in the Sub-teams that has none yet.
        expect(w.tid("no-sub-teams")).to_have_text("No sub-teams yet.")
        expect(w.tid("sub-teams").get_by_test_id("create-sub-team")).to_have_attribute(
            "href", "/teams/community-engagement/new-sub-team"
        )
        expect(w.tid("page-head")).to_contain_text("Lead")
        expect(w.tid("manage").get_by_test_id("waiting")).to_have_text("2")
        w.tid("leave").locator("summary").click()
        expect(w.tid("leave-lead")).to_be_visible()
    if state == "creator" and path == "/teams/boise":
        # Spec 15: the local circle's application to become a local group waits for the admins.
        expect(w.tid("becoming")).to_have_text("Your circle’s application to become a local group is in.")
        expect(w.tid("become-group")).to_have_count(0)
        expect(w.tid("manage")).to_be_visible()
        # Rule 69: Dan and Rosa, in the hub in Boise and not in the circle, nearest first, then by name.
        expect(w.tid("nearby").locator("li")).to_have_text(["DODan O. · Boise, ID · 5 mi", "RDRosa D. · Boise, ID · 5 mi"])
        expect(w.tid("nearby").get_by_test_id("message-person")).to_have_count(2)
    if state in ("creator", "month-end") and path in ("/manage/boise", "/manage/asheville"):
        # Spec 14.1: a community has no lead; each member, its creator too, edits its description and resources,
        # and nothing else: no name, town or ZIP code, no members to remove, no Admin.
        expect(w.page.locator("textarea[name=description]")).to_be_visible()
        expect(w.page.locator("textarea[name=resources]")).to_be_visible()
        for absent in ("input[name=name]", "input[name=place]", "input[name=zip]"):
            expect(w.page.locator(absent)).to_have_count(0)
        # Nor its roles (rule 53), which admins alone change of a local circle.
        for absent in ("manage-members", "remove-member", "manage-roles", "admin"):
            expect(w.tid(absent)).to_have_count(0)
    if state == "month-end" and path == "/teams/asheville":
        expect(w.tid("manage")).to_be_visible()
        expect(w.tid("manage").get_by_test_id("waiting")).to_have_count(0)
        # Each member adds its events (rule 71): "Events" stands without one, with "Add an event" (since 2026-12-11).
        expect(w.tid("no-events")).to_be_visible()
        expect(w.tid("add-event")).to_have_attribute("href", "/manage/asheville/event?from=page")
    if state == "group-lead" and path == "/teams/greenville" and w.tid("discord").count():
        # Spec 17.3, where Discord is on: a local group keeps the channel it has from before, and has no other.
        expect(w.tid("discord").locator("p")).to_have_text(["Greenville for a Pause on Discord"])
    if state == "admin" and path == "/teams/greenville":
        # An admin joins a local group as anyone does, with one click. No page shows its invite link (rule 52; since
        # 2026-11-29).
        expect(w.tid("join")).to_be_visible()
        expect(w.tid("apply")).to_have_count(0)
        expect(w.tid("invite")).to_have_count(0)


def manage_checks(w, state, path):
    """Manage and the admins' screens (Spec 14.1, 15, 18, 19), as the seed's lead, creator and admin meet them."""
    if path == "/manage/social-media":
        # Rule 76: a sub-team's Manage, as any team's: Hannah's application waits, for its lead, for Comms' lead and for
        # admins; its lead is named by Comms' lead and admins, not by its own lead.
        expect(w.tid("applications")).to_contain_text("Hannah")
        if state == "sub-team-lead":
            expect(w.tid("make-lead")).to_have_count(0)
            expect(w.tid("admin")).to_have_count(0)
        if state == "admin":
            expect(w.tid("manage-member").filter(has_text="Diane").get_by_test_id("make-lead")).to_have_count(1)
    if state == "admin" and path == "/":
        # Spec 19: the count of all that waits: ten applications, one of them for a team's role (rule 73) and one to a
        # sub-team (rule 76), and one request of each of the four kinds.
        expect(w.tid("applications-link").get_by_test_id("waiting")).to_have_text("14")
        # Rule 18: the count of the feedback that is open.
        expect(w.tid("feedback-link").get_by_test_id("waiting")).to_have_text("5")
        # Since 2026-12-04: every announcement, and "Advanced" (until then "Add to the hub").
        expect(w.tid("announcements-link")).to_have_attribute("href", "/announcements")
        expect(w.tid("advanced-link")).to_have_attribute("href", "/advanced")
    if state == "admin" and path == "/applications":
        # Spec 19: first what waits for the core team, each decided here; then the rest, by what was applied to.
        expect(w.page.locator("h2")).to_have_text(
            [
                "To the hub",
                "To become a member",
                "To list a project",
                "To become a local group",
                "To lead a local group",
                "To projects and teams",
            ]
        )
        # Nothing decided stands here, and nothing is undone: the past applications to the hub are a page of their own.
        expect(w.tid("past-applications")).to_have_attribute("href", "/applications/past")
        expect(w.tid("decided")).to_have_count(0)
        expect(w.tid("hub-application")).to_have_count(1)
        expect(w.tid("hub-application")).to_contain_text(
            "Someone I know · A protest or event · Web search for “ai protest duluth”"
        )
        expect(w.tid("member-request")).to_have_count(1)
        expect(w.tid("listing-request")).to_contain_text("A talk for churches and civic clubs")
        expect(w.tid("listing-request")).to_contain_text("by Laura Whitfield")
        group = w.tid("local-group-request")
        expect(group).to_contain_text("Boise circle")
        expect(group.get_by_test_id("lead")).to_have_text("Mei Zhao")
        expect(group).to_contain_text("150 stickers")
        expect(group.get_by_test_id("accept")).to_be_visible()
        lead = w.tid("lead-application").filter(has_text="Darnell Whitaker")
        expect(lead).to_contain_text("Plaza Midwood")
        expect(lead.get_by_test_id("accept")).to_be_visible()
        # Spec 15: the local circle an applicant named, with the application.
        named = w.tid("lead-application").filter(has_text="Priya Raman")
        expect(named).to_contain_text("Your local circle")
        expect(named).to_contain_text("Asheville circle")
        expect(lead).not_to_contain_text("Your local circle")
        # No local group among what waits: anyone joins one with one click (since 2026-11-28).
        expect(w.tid("waiting-in").filter(has_text="for a Pause")).to_have_count(0)
        # The applications to lead a local group stand in their own part, the other vacancy's with the rest.
        expect(w.tid("waiting-in")).to_have_count(5)
        expect(w.tid("group-applications")).not_to_contain_text("Lead a local group")
        # The vault's item "make the hub's acceptance email a personal welcome from the admin who accepted", Spec 2, 9
        # and 10: an application to the hub's Accept opens the page of the welcome it sends, its Reject is one click,
        # and beside the title is the way to the welcome's texts.
        hub = w.tid("hub-application")
        expect(hub.get_by_test_id("accept")).to_have_attribute("href", re.compile(r"^/applications/accept\?id="))
        expect(hub.get_by_test_id("accept-form")).to_have_count(0)
        expect(hub.get_by_test_id("reject-form")).to_have_count(1)
        expect(w.tid("member-request").get_by_test_id("accept-form")).to_have_count(1)
        expect(w.tid("welcome-email")).to_have_attribute("href", "/applications/welcome")
        expect(w.tid("welcome-email")).to_have_text("Welcome email")
        expect(w.tid("heard-about-us")).to_have_attribute("href", "/applications/heard")
        expect(w.tid("agreement-signed")).to_have_attribute("href", "/applications/agreement")
        expect(w.tid("application-form")).to_have_attribute("href", "/apply")
    if state == "admin" and path == "/applications/agreement":
        # Who has signed the volunteer agreement (rule 66): of the seed, everyone in the hub, as they got in.
        expect(w.tid("signed-count")).to_have_text(re.compile(r"^(\d+) of \1 in the hub signed version 1$"))
        expect(w.tid("everyone-signed")).to_be_visible()
        expect(w.tid("signed-person").filter(has_text="Renee")).to_contain_text("As “Renee")
    if state == "admin" and path == "/applications/heard":
        # How people heard about us, for admins (the vault's item "add how did you hear about us after signup",
        # 2026-11-30): the seed's four who answered, each answer counted in the application's order, what "Web search"
        # was for and what "Other" says (2026-12-09) with who wrote it, and the one who came in through a direct link,
        # which asks none of it.
        expect(w.tid("answered")).to_have_text("4 people answered")
        expect(w.tid("by-link")).to_have_text("1 came in through a direct link")
        expect(w.tid("by-link")).to_have_attribute("href", "/direct-links")
        expect(w.tid("heard-count")).to_have_text(
            [
                "Someone I know2",
                "A protest or event1",
                "News, a podcast or a video0",
                "Social media1",
                "Web search1",
                "A student group0",
                "PauseAI1",
                "Another organization0",
                "Other1",
                "I don’t remember0",
            ]
        )
        other = w.tid("heard-other-answer")
        expect(other).to_have_count(1)
        expect(other).to_contain_text("A trading forum")
        victor = other.get_by_role("link", name="Victor Hale")
        expect(victor).to_have_attribute("href", re.compile(r"^/people/[\w-]+$"))
        expect(other).to_contain_text("applied")
        searched = w.tid("heard-search-answer")
        expect(searched).to_have_count(1)
        expect(searched).to_contain_text("ai protest duluth")
        expect(searched.get_by_role("link", name="Theo Lindgren")).to_have_count(1)
    if state == "admin" and path == "/applications/welcome":
        # Spec 9 to 15 there: the text for everyone in one field, as the email goes: from People for a Pause, replies to
        # her, its subject, the hub's greeting above the field and her first name below it, which are no part of the
        # text, and below them the button and the line on the trial month; her own version off, as by default.
        expect(w.tid("page-head").locator("h1")).to_have_text("Welcome email")
        expect(w.tid("email-from")).to_have_text("People for a Pause <hello@peopleforapause.net>")
        expect(w.tid("email-reply-to")).to_have_text("renee@seed.example")
        expect(w.tid("email-subject")).to_have_text(WELCOME_SUBJECT)
        shared = w.tid("welcome-shared")
        expect(shared.locator("legend")).to_have_text("Text for everyone")
        expect(shared.get_by_test_id("greeting")).to_have_text("Hi <first name>,")
        expect(shared.get_by_test_id("email-text")).to_have_value(FOR_EVERYONE)
        expect(shared.get_by_test_id("signed")).to_have_text("Renee")
        expect(w.tid("welcome-own")).to_have_count(0)
        expect(w.tid("own-on")).to_have_text("Use your own version")
        expect(w.tid("email-button")).to_have_text("Open the volunteer hub")
        expect(w.tid("trial-line")).to_have_text(re.compile("^You start as a trial member, and after your first month"))
    if state == "admin" and path == "/applications/past":
        # Spec 19: the past applications to the hub, newest first, to read: what was decided, when, by whom.
        expect(w.tid("past-application").first).to_be_visible()
        victor = w.tid("past-application").filter(has_text="Victor Hale")
        expect(victor.get_by_test_id("past-decision")).to_contain_text("Rejected")
        expect(victor.get_by_test_id("past-decision")).to_contain_text("by Renee")
        expect(w.tid("past-application").filter(has_text="Laura Whitfield")).to_contain_text("Accepted")
        victor.locator("summary").click()
        expect(victor.get_by_test_id("past-written")).to_contain_text("Why AI risk")
        expect(victor.get_by_test_id("past-written")).to_contain_text("Social media · A trading forum")
        for absent in ("accept", "reject", "undo-request"):
            expect(w.tid(absent)).to_have_count(0)
    if state == "admin" and path == "/advanced":
        # Spec 18: "Advanced" (until 2026-12-04 "Add to the hub", at /manage, which had the announcements too): the direct
        # links, with a line on what one is. And the projects everyone is in; the templates stand on
        # Resources (the project ",get protest project template live on the hub", Spec 14), and the team forms
        # beside the title of Teams (since 2026-11-30).
        for kind in ("national_team", "local_group"):
            expect(w.tid(f"add-{kind}")).to_have_count(0)
        expect(w.tid("page-head").locator("h1")).to_have_text("Advanced")
        expect(w.tid("direct-links-link")).to_be_visible()
        expect(w.tid("direct-links-line")).to_contain_text("without applying")
        expect(w.tid("announcement-link")).to_have_count(0)
        expect(w.tid("templates")).to_have_count(0)
        expect(w.tid("enrolls").locator("span.font-bold")).to_have_text(["Get started"])
        # Rule 67 (since 2026-12-04): the templates that show to everyone, each with its box, ticked where every new
        # local circle gets a project of it: in the seed, the one on local organizing.
        rows = w.tid("circle-template")
        expect(rows.locator("span.font-bold")).to_have_text(
            ["Flyering", "Getting started with local organizing", "Movie night", "Tabling"]
        )
        for row, ticked in zip(rows.all(), [False, True, False, False]):
            expect(row.get_by_test_id("circle-template-box")).to_be_checked(checked=ticked)
        expect(w.tid("circle-templates-saved")).to_have_count(0)
        expect(w.tid("save-circle-templates")).to_have_text("Save")
    if state == "admin" and path == "/teams/new?kind=local_group":
        # Spec 15, 18: one form adds a local circle or a local group, which it picks first, a local circle picked
        # (since 2026-12-14); no lead's email: a lead is made beside a member in Manage.
        expect(w.tid("page-head").locator("h1")).to_have_text("New local circle or group")
        expect(w.tid("back")).to_have_attribute("href", "/teams")
        expect(w.tid("page-head").get_by_test_id("status")).to_have_count(0)
        expect(w.tid("kind").locator("label")).to_have_text(["Local circle", "Local group"])
        expect(w.page.locator("input[name=kind][value=local_community]")).to_be_checked()
        expect(w.page.locator("input[name=leadEmail]")).to_have_count(0)
        expect(w.tid("create")).to_have_text("Create")
        expect(w.page.locator("input[name=zip]")).to_be_visible()
        expect(w.page.locator("input[name=commitment]")).to_have_count(0)
        # Spec 17.3: a local group gets no Discord channel, also where Discord is on.
        expect(w.page.locator("input[name=discordChannel]")).to_have_count(0)
    if state == "admin" and path == "/teams/new?kind=national_team":
        # Its lead is the admin who adds it, until she makes a member lead (since 2026-12-14: no lead's email).
        expect(w.page.locator("input[name=leadEmail]")).to_have_count(0)
        expect(w.tid("kind")).to_have_count(0)
        expect(w.page.locator("input[name=zip]")).to_have_count(0)
        expect(w.page.locator("textarea[name=questions]")).to_be_visible()
    if state == "admin" and path == "/manage/talk-to-friends":
        # Spec 14.1: its tasks, and its events (rule 71; since 2026-12-10); what admins set of a project. In the order
        # of its page (since 2026-12-11, Simon): what it is, its events, what members get, its tasks, its resources,
        # its members; right below what it is, who it is shared with and how it is joined, under "Sharing".
        order = w.page.locator("form > section").evaluate_all("parts => parts.map((part) => part.dataset.testid)")
        shown = [
            "content",
            "sharing",
            "manage-events",
            "for-members",
            "manage-tasks",
            "manage-resources",
            "manage-members",
        ]
        assert [part for part in order if part in shown] == shown, order
        expect(w.tid("manage-task")).to_have_count(3)
        expect(w.tid("manage-event")).to_have_text([re.compile("^Workshop: bringing up AI risk news")])
        expect(w.tid("add-event")).to_be_visible()
        # Who it is shared with, under "Sharing", as "Create a project" says it; an admin's choice holds at once
        # (since 2026-11-29, in place of the box "Listed for everyone" in Admin).
        expect(w.tid("sharing").get_by_role("heading")).to_have_text("Sharing")
        expect(w.tid("sharing").get_by_test_id("share")).to_have_value("listed")
        expect(w.tid("sharing").get_by_test_id("joining")).to_be_visible()
        expect(w.tid("share").locator("option")).to_have_text(["Only the people you invite", "Everyone"])
        expect(w.tid("listed")).to_have_count(0)
        # Below it, while it says "Everyone", how it is joined (rule 63; since 2026-11-30): this one with one click.
        expect(w.tid("joining")).to_be_visible()
        expect(w.page.locator("input[name=join][value=open]")).to_be_checked()
        expect(w.page.locator("textarea[name=questions]")).to_be_hidden()
        w.tid("share").select_option("private")
        expect(w.tid("joining")).to_be_hidden()
        w.tid("share").select_option("listed")
        expect(w.page.locator("input[name=recommended]")).to_have_value("1")
        expect(w.tid("template")).not_to_be_checked()
        expect(w.tid("end")).to_be_visible()
        # Rule 51: admins add someone who is in the hub to a project too (since 2026-12-04).
        expect(w.tid("add-member")).to_be_visible()
    if state == "admin" and path == "/manage/a-talk-for-churches-and-civic-clubs":
        # Its creator's request waits; to an admin it is unlisted, which they change at once.
        expect(w.tid("share")).to_have_value("private")
        expect(w.tid("share")).to_be_enabled()
        # Unlisted, it is joined with one click: "Joining" shows once "Everyone" is picked, as its creator asked to
        # list it, by application, with its questions (rule 63; since 2026-12-10).
        expect(w.tid("joining")).to_be_hidden()
        w.tid("share").select_option("listed")
        expect(w.tid("joining")).to_be_visible()
        expect(w.page.locator("input[name=join][value=application]")).to_be_checked()
        expect(w.page.locator("textarea[name=questions]")).to_be_visible()
        w.tid("share").select_option("private")
        expect(w.tid("manage-task")).to_have_count(3)
        # Rule 11: beside Remove, what goes with a project.
        expect(w.tid("remove-what")).to_have_text(
            "A talk for churches and civic clubs, with 3 tasks and 2 members. It can’t be undone."
        )
    if state == "admin" and path == "/manage/template-flyering":
        # Spec 14.4: a template is a project an admin marked Template; nobody ends it. Everyone finds it on Resources,
        # and it stands in no list: nothing of listing or sharing (since 2026-11-29).
        expect(w.tid("template")).to_be_checked()
        for absent in ("sharing", "share", "listed"):
            expect(w.tid(absent)).to_have_count(0)
        expect(w.page.locator("input[name=recommended]")).to_have_count(0)
        expect(w.tid("manage-task")).to_have_count(4)
        expect(w.tid("manage-end")).to_have_count(0)
        # Nobody is in it, and it keeps nothing for members: no members, no "For members" (since 2026-11-29).
        for absent in ("manage-members", "for-members", "applications", "manage-events"):
            expect(w.tid(absent)).to_have_count(0)
        expect(w.page.locator("textarea[name=instructions]")).to_have_count(0)
    if state == "admin" and path == "/manage/get-started":
        # A project nobody joins: its content and tasks; never listed anew, a template, hidden, ended or removed.
        expect(w.tid("manage-task")).to_have_count(4)
        for absent in ("sharing", "share", "listed", "template", "hide", "manage-end", "remove", "manage-members"):
            expect(w.tid(absent)).to_have_count(0)
    if state == "admin" and path == "/manage/comms/add-member":
        expect(w.tid("find-member").locator("input[name=name]")).to_have_value("")
        expect(w.tid("addable")).to_have_count(0)
        expect(w.tid("nobody-found")).to_have_count(0)
    if state == "admin" and path == "/manage/comms/add-member?name=a":
        # Rule 51: by name, whoever is in the hub and not in the team: not its members (its lead, its trial team member),
        # and nobody outside the hub.
        expect(w.tid("find-member").locator("input[name=name]")).to_have_value("a")
        expect(w.tid("addable-person").filter(has_text="Carmen Ortiz")).to_have_count(1)
        for absent in ("Diane", "Caleb", "Laura", "Olivia", "Gloria", "Victor"):
            expect(w.tid("addable-person").filter(has_text=absent)).to_have_count(0)
    if state == "admin" and path == "/manage/media-outreach/add-member?name=a":
        # Rule 51 (since 2026-12-04): of a team's project, whoever is in its team and not in it, and nobody else.
        expect(w.tid("addable-person")).to_have_text([re.compile("Caleb Pike"), re.compile("Laura Whitfield")])
    if state == "manager" and path == "/manage/movie-night/add-member?limit=1":
        # Rule 51 (since 2026-12-04): whoever is no admin and let 50 people in within 24 hours adds nobody more that day.
        expect(w.tid("limit")).to_have_text("Not added: too many people added today. Try again tomorrow.")
    if state == "manager" and path == "/manage/movie-night/add-member?name=o":
        # Rule 51 (since 2026-12-04): a team's project's manager finds whoever is in its team and not in it, as an
        # admin does: of the Asheville circle, Curtis alone, by his name as she reads it (rule 6), with his miles from
        # her, not his town.
        expect(w.tid("addable-person")).to_have_text([re.compile(r"Curtis O\. · \d+ mi from you")])
    if state == "admin" and path == "/manage/start-a-local-group":
        # The vacancy behind "Apply to lead a local group": what its page says and asks; its address stays.
        expect(w.page.locator("textarea[name=questions]")).to_be_visible()
        expect(w.page.locator("input[name=slug]")).to_be_hidden()
        expect(w.page.locator("input[name=commitment]")).to_have_count(0)
    if state == "admin" and path == "/manage/boise":
        # Spec 15: making a member of a local circle its lead makes it a local group, which the line beside the button
        # says (since 2026-11-29: "Make lead" beside each member, in place of the lead's email in Admin).
        expect(w.page.locator("input[name=leadEmail]")).to_have_count(0)
        # Since 2026-12-14 (Simon: "it should be very clear"), once above the members, and before the button.
        expect(w.tid("circle-becomes")).to_have_text("This circle becomes a local group once you make a member its lead.")
        expect(w.tid("make-lead")).to_have_count(2)
        mei = w.tid("manage-member").filter(has_text="Mei Zhao")
        mei.get_by_test_id("make-lead").locator("summary").click()
        expect(mei.get_by_test_id("make-lead").locator("p, button")).to_have_text(
            ["Boise circle becomes the local group Boise for a Pause.", "Make Mei Zhao lead"]
        )
    if state == "admin" and path == "/manage/comms":
        # Rule 51: admins add someone who is in the hub to a team, from below its members.
        expect(w.tid("add-member")).to_be_visible()
        # Rule 11 (since 2026-11-29): "Make lead" beside each member but its lead, and no lead's email in Admin.
        expect(w.tid("manage-member").filter(has_text="Diane").get_by_test_id("make-lead")).to_have_count(0)
        expect(w.tid("manage-member").filter(has_text="Caleb").get_by_test_id("make-lead")).to_have_count(1)
        expect(w.tid("circle-becomes")).to_have_count(0)
        expect(w.page.locator("input[name=leadEmail]")).to_have_count(0)
        # Rule 11: beside Remove, what goes with a team: how many of each, and its projects by name, which go with it.
        # Its roles among it (rule 53).
        w.tid("remove").locator("summary").click()
        expect(w.tid("remove-what")).to_have_text(
            "Comms team, with 3 members, 2 applications, 5 roles, 4 projects, and 1 sub-team: “Blog posts”,"
            " “Media outreach”, “Newsletter”, “Weekly posts”, “Social media”. It can’t be undone."
        )
        # Manage in the order of its page (since 2026-12-11, Simon): what everyone reads, its events, what members get,
        # its roles, its members. Rule 53: its roles by name, each with who holds it, and "Open" where it shows as an
        # open role all the same, or "Open" alone; each line opens the role's form, and "Add a role" a new one's.
        order = w.page.locator("form > section").evaluate_all("parts => parts.map((part) => part.dataset.testid)")
        assert order[:6] == [
            "applications",
            "content",
            "manage-events",
            "for-members",
            "manage-roles",
            "manage-members",
        ], order
        # Below the application to get into the team, the one for a role of it, with the role (rule 73).
        waiting = w.tid("applications").get_by_test_id("application")
        expect(waiting).to_have_text([re.compile("^Priya Raman"), re.compile("^Laura Whitfield")])
        expect(waiting.nth(0).get_by_test_id("for-role")).to_have_count(0)
        expect(waiting.nth(1).get_by_test_id("for-role")).to_have_text("Social media manager")
        expect(waiting.nth(1)).to_contain_text("For the role Social media manager · North Carolina")
        expect(waiting.nth(1).get_by_test_id("application-text")).to_contain_text("I run our school’s accounts")
        roles = w.tid("manage-roles").get_by_test_id("manage-role")
        expect(roles.get_by_test_id("open-role")).to_have_text(
            ["Designer", "Newsletter editor", "Press officer", "Social media manager", "Video editor"]
        )
        expect(roles.get_by_test_id("role-facts")).to_have_text(
            ["Open", "Diane Kowalski, Laura Whitfield · Open", "Caleb Pike", "Open, by application", "Caleb Pike"]
        )
        expect(w.tid("add-role")).to_have_text("Add a role")
    if state == "admin" and path == "/manage/comms/role":
        # A new role's form: its text starts with the four things a role says, a heading each; a box for each of the
        # team's members, its lead first, then by name, a trial team member marked. Nothing to remove yet.
        expect(w.tid("page-head")).to_contain_text("New role")
        expect(w.page.locator("input[name=name]")).to_have_value("")
        expect(w.tid("role-description")).to_have_value(
            "## About the role\n\n\n## Reports to\n\n\n## Accountabilities and objectives\n\n\n"
            "## Resources and people to know"
        )
        # How the team's members get it (rule 73): a new one they claim.
        expect(w.tid("role-form").locator("legend")).to_have_text(["How people get it", "Held by"])
        expect(w.tid("role-get").locator("label")).to_have_text(["Team members can claim it", "By application"])
        expect(w.tid("role-get").get_by_label("Team members can claim it")).to_be_checked()
        expect(w.tid("role-holders").locator("label")).to_have_text(
            ["Diane Kowalski · lead", "Caleb Pike", "Laura Whitfield · trial team member"]
        )
        expect(w.tid("role-holders").locator("input:checked")).to_have_count(0)
        expect(w.tid("role-several")).not_to_be_checked()
        expect(w.tid("remove")).to_have_count(0)
    if state == "admin" and path == "/manage/comms/role?id=comms-newsletter-editor":
        # One that exists: shown as open while held, its holders ticked, and Remove, which can't be undone.
        expect(w.tid("page-head")).to_contain_text("Newsletter editor")
        expect(w.tid("role-several")).to_be_checked()
        expect(w.tid("role-form").get_by_label("Show as an open role even if someone already holds it")).to_be_checked()
        expect(w.tid("back")).to_have_attribute("href", "/manage/comms#roles")
        expect(w.tid("role-holders").locator("label").filter(has=w.page.locator("input:checked"))).to_have_text(
            ["Diane Kowalski · lead", "Laura Whitfield · trial team member"]
        )
        w.tid("remove").locator("summary").click()
        expect(w.tid("remove-what")).to_have_text("“Newsletter editor”. It can’t be undone.")
    if state == "creator" and path == "/manage/boise":
        expect(w.tid("admin")).to_have_count(0)
    if state == "team-lead" and path == "/manage/community-engagement":
        # Spec 14.1: beside a team's trial team member, "Make team member".
        trial = w.tid("manage-member").filter(has_text="Nadia Haddad")
        expect(trial.get_by_test_id("member-trial")).to_be_visible()
        expect(trial.get_by_test_id("make-member")).to_be_visible()
        expect(w.tid("make-member")).to_have_count(1)
        expect(w.tid("accept")).to_have_count(2)
        expect(w.page.locator("input[name=place]")).to_have_count(0)
        # Rule 51: a team's lead adds nobody to the team; admins alone do. Nor do they make another lead (rule 11).
        expect(w.tid("add-member")).to_have_count(0)
        expect(w.tid("make-lead")).to_have_count(0)
        # Rule 53: a team's lead has its roles; this team has none yet.
        expect(w.tid("manage-roles").get_by_test_id("add-role")).to_be_visible()
        expect(w.tid("manage-role")).to_have_count(0)
    if state == "team-lead" and path == "/manage/welcome-calls":
        # A team's project is managed by its team's lead: its tasks, each with whose it is, each opening its form. It is
        # shared with its team, which stands fixed (since 2026-11-29).
        expect(w.tid("share")).to_be_disabled()
        expect(w.tid("share").locator("option")).to_have_text(["Community engagement team"])
        # Joined through its team, with one click: nothing of joining (rule 63; since 2026-11-30).
        expect(w.tid("joining")).to_have_count(0)
        expect(w.tid("manage-task")).to_have_count(3)
        expect(w.tid("task-facts")).to_have_text(["Alicia Moreno", "Nadia Haddad", "Unclaimed"])
        expect(w.tid("add-task")).to_be_visible()
        expect(w.tid("admin")).to_have_count(0)
    if state == "creator" and path == "/manage/t-shirts-and-stickers":
        # Spec 14.5: each field that takes markdown says so beside its label (description, expectations, resources,
        # instructions), and none of the others; its line shows on hover, and on a phone on a tap, which focuses it.
        expect(w.tid("markdown-hint")).to_have_count(4)
        expect(w.page.locator("[data-field=questions]").get_by_test_id("markdown-hint")).to_have_count(0)
        expect(w.tid("markdown-basics").first).to_be_hidden()
        if w.width == "desktop":
            w.tid("markdown-hint").first.hover()
        else:
            w.tid("markdown-hint").first.tap()
        expect(w.tid("markdown-basics").first).to_be_visible()
        expect(w.tid("manage-task")).to_have_count(3)
        expect(w.tid("task-facts").first).to_have_text("Mei Zhao · Done")
        expect(w.tid("end")).to_be_visible()
        # Listed: its creator reads that it is shared with everyone, and changes it no more (rule 47).
        expect(w.tid("share")).to_be_disabled()
        expect(w.tid("share").locator("option")).to_have_text(["Everyone"])
        expect(w.tid("listed")).to_have_count(0)
        # Below it, how it is joined, theirs to pick: by application, with its questions; "Anyone can join" says that
        # it accepts the two who wait (rule 63; since 2026-11-30).
        expect(w.tid("joining")).to_be_visible()
        expect(w.page.locator("input[name=join][value=application]")).to_be_checked()
        expect(w.tid("join")).to_contain_text("Anyone can join (accepts 2 waiting applications)")
        expect(w.page.locator("textarea[name=questions]")).to_be_visible()
    if state == "active" and path == "/manage/a-talk-for-churches-and-civic-clubs":
        # Its creator's request to list it waits: "Share with" says so, fixed (since 2026-11-29).
        expect(w.tid("share")).to_be_disabled()
        expect(w.tid("share").locator("option")).to_have_text(["Everyone (needs approval)"])
        expect(w.tid("admin")).to_have_count(0)
        # Unlisted until then, it is joined with one click: nothing of joining (rule 63; since 2026-11-30).
        expect(w.tid("joining")).to_have_count(0)
    if state == "group-lead" and path == "/manage/greenville":
        expect(w.tid("add-role")).to_be_visible()
        expect(w.page.locator("input[name=place]")).to_have_value("Greenville, SC")
        expect(w.page.locator("input[name=zip]")).to_have_value("29609")
    if state == "manager" and path == "/manage/movie-night":
        # A manager's Manage is its creator's, without Admin: beside a member "Make manager", beside a manager "Remove
        # as manager", and neither beside its creator (Spec 20 of the vault's project ",get protest project template
        # live on the hub").
        members = w.tid("manage-member")
        expect(members.filter(has_text="Priya Raman").get_by_test_id("member-manager")).to_be_visible()
        expect(members.filter(has_text="Priya Raman").get_by_test_id("take-back-manager")).to_be_visible()
        expect(members.filter(has_text="Hannah Brandt").get_by_test_id("make-manager")).to_be_visible()
        expect(members.filter(has_text="Laura Whitfield").get_by_test_id("make-manager")).to_have_count(0)
        expect(w.tid("make-manager")).to_have_count(1)
        # Its creator is named a manager too, as she manages it (since 2026-12-04).
        expect(members.filter(has_text="Laura Whitfield").get_by_test_id("member-manager")).to_be_visible()
        expect(w.tid("admin")).to_have_count(0)
        # Rule 51 (since 2026-12-04): whoever manages a project adds people to it, as admins do.
        expect(w.tid("add-member")).to_be_visible()
        # A team's project: shared with its team, fixed.
        expect(w.tid("share")).to_be_disabled()
        expect(w.tid("share").locator("option")).to_have_text(["Asheville circle"])
    if path in ("/manage/movie-night", "/manage/talk-to-friends"):
        # A project's tasks above its resources, as on its page (Spec 21 there).
        parts = "[data-testid=content], [data-testid=for-members], [data-testid=manage-tasks], [data-testid=manage-resources]"
        order = w.page.locator(parts).evaluate_all("parts => parts.map((part) => part.dataset.testid)")
        assert order == ["content", "for-members", "manage-tasks", "manage-resources"], order


def npm(*args):
    return subprocess.run(["npm", "run", "-s", *args], capture_output=True, text=True, check=True).stdout.strip()


# A page that is loaded shows before React has hydrated it: in development up to half a second after `goto` returns.
# Hydrating a <textarea>, React sets its text again (`initTextarea` in React 19's stable build, which Next 16 ships):
# what was typed into it before is lost, and a selection made in it before collapses to its start, so that what is
# typed next goes in front of the old text. Playwright's `fill` selects, then types: Manage's description stood twice
# in its field, and was saved so. A browser acts on a loaded page once React has each of its fields, buttons and links
# (not the hidden fields React adds to a form of a server action, which it never takes over).
HYDRATED = """() => [...document.querySelectorAll('input:not([type=hidden]), textarea, select, button, a')]
    .every((element) => Object.keys(element).some((key) => key.startsWith('__reactFiber')))"""


# Whether the switch between light and dark stands left of the profile's initials in the top bar, both shown (Spec 21.1).
SWITCH_LEFT_OF_INITIALS = """() => {
    const shown = (selector) => {
        const box = document.querySelector(selector)?.getBoundingClientRect()
        return box && box.width > 0 ? box : null
    }
    const left = shown('header [data-testid=theme-switch]'), initials = shown('[data-testid=me]')
    return Boolean(left && initials && left.x < initials.x)
}"""


# The rows of a list of people whose name, role or "Message" stands outside the row's cell (`PersonList`): there it
# runs into the next row.
OUTSIDE_THEIR_CELL = """() => [...document.querySelectorAll('[data-testid=person-list] > li')].filter((row) => {
    const cell = row.getBoundingClientRect()
    return [...row.querySelectorAll('*')].some((part) => [...part.getClientRects()].some(
        (box) => box.width > 0 && (box.left < cell.left - 0.5 || box.right > cell.right + 0.5)))
}).map((row) => row.innerText)"""


def hydrated(page):
    """Waits until React has hydrated the page `page` loaded (`HYDRATED`)."""
    page.wait_for_function(HYDRATED)


class Walk:
    """One person's browser at one width."""

    def __init__(self, browser, width, options, shots, errors):
        self.width = width
        self.context = browser.new_context(**options)
        # Signed out until it signs in, also against `npm run local`, which signs in every other browser at once
        # (lib/local-sign-in.ts).
        self.context.add_cookies([{"name": "local-sign-in", "value": "off", "url": URL}])
        self.page = self.context.new_page()
        self.shots = shots
        self.page.on("console", lambda msg: errors.append(f"console: {msg.text}") if msg.type == "error" else None)
        self.page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))

    def tid(self, test_id):
        return self.page.get_by_test_id(test_id)

    def goto(self, path):
        response = self.page.goto(URL + path)
        assert response and response.ok, f"{path} answered {response.status if response else 'nothing'}"
        hydrated(self.page)

    def sign_in(self, email, state=None):
        """Signs in with a fresh link. Whoever has signed up and not applied finds the application on its landing (Spec
        6), signed out (Simon, 2026-12-04): nothing there needs a session. Apply there would apply, so they sign in with
        the link of their account's deletion, which has the address and "Sign in", as everyone else's link has. `state`,
        one of the seed's as it stands: which of the two the landing is, screenshotted for "new" and "active"."""

        def link(more=""):
            printed = npm("sign-in-link", "--", email)
            return printed[printed.index("/sign-in/link") :] + more

        self.goto(link())
        if state:
            expect(self.tid("application")).to_have_count(1 if state in APPLICANTS else 0)
        if self.tid("application").count():
            expect(self.tid("page-head")).to_contain_text("Apply to join")
            for needs_session in ("sign-out", "delete-account", "feedback-button"):
                expect(self.tid(needs_session)).to_have_count(0)
            if state == "new":
                self.shot("new-sign-in-link")
            self.goto(link("&next=%2Fme%2Fdelete"))
        expect(self.page.get_by_text(email)).to_be_visible()
        expect(self.tid("page-head")).to_contain_text("Sign in")
        if state == "active":
            self.shot("active-sign-in-link")
        self.tid("sign-in").click()
        expect(self.page).not_to_have_url(re.compile("/sign-in"))
        expect(self.tid("home")).to_be_visible()

    def shot(self, label, blur=True):
        """A screenshot of the page; `blur`: no field keeps the focus (False: what a focused field shows stays)."""
        self.shots[0] += 1
        # Every page links the privacy page at its foot, and has the switch between light and dark in its top bar, left
        # of the profile's initials where there are any (Spec 21.1).
        expect(self.tid("footer-privacy")).to_have_attribute("href", "https://peopleforapause.net/privacy/")
        expect(self.page.locator("header").get_by_test_id("theme-switch")).to_be_visible()
        expect(self.page.locator("footer").get_by_test_id("theme-switch")).to_have_count(0)
        if self.tid("me").count():
            # Both measured at once, until both show: a page that a Save renders anew at the same address swaps its top
            # bar meanwhile.
            try:
                self.page.wait_for_function(SWITCH_LEFT_OF_INITIALS, timeout=15_000)
            except PlaywrightTimeout:
                raise AssertionError("the switch is not left of the initials")
        outside = self.page.evaluate(OUTSIDE_THEIR_CELL)
        assert not outside, f"rows of a list of people run out of their cell: {outside}"
        # No field keeps the focus: its blue frame is no part of the page's colors.
        self.page.evaluate(f"{'document.activeElement?.blur(); ' if blur else ''}window.scrollTo(0, 0)")
        self.page.wait_for_timeout(200)
        name = f"{self.width}-{self.shots[0]:03d}-{label}"
        if self.width == "desktop" and self.tid("map").count():
            # The map stays in place on a desktop while the page scrolls its panel past it, which a picture of the
            # whole page does not show: a screenful each, every half screen down, as someone scrolling sees it, and as
            # scripts/color_balance.py cuts a whole page.
            screen = self.page.viewport_size["height"]
            last = max(self.page.evaluate("document.documentElement.scrollHeight") - screen, 0)
            tops = list(range(0, last + 1, screen // 2))
            if tops[-1] < last:
                tops.append(last)
            for part, top in enumerate(tops, 1):
                self.page.evaluate(f"window.scrollTo(0, {top})")
                self.page.wait_for_timeout(100)
                self.page.screenshot(path=OUT / f"{name}-{part}.png")
            self.page.evaluate("window.scrollTo(0, 0)")
            return
        self.page.screenshot(path=OUT / f"{name}.png", full_page=True)

    def close(self):
        self.context.close()


def at_its_end(walk):
    """Whether a conversation's pane stands at its newest message: its last one is in view."""
    last = walk.tid("message").last
    expect(last).to_be_in_viewport()


def page_photos(browser, width, options, shots, errors, emails):
    """The photo across the head of a team's page (rule 74): Alicia, who leads the Community engagement team, uploads
    one in its Manage, a photo of 2400 by 743 that the browser draws anew, which shows there before it is saved and on
    the page once it is; a newcomer finds it there; she replaces it with another, at a new address, the first one
    deleted, and removes that, which leaves the page as it was."""
    alicia = Walk(browser, width, options, shots, errors)
    alicia.sign_in(emails["team-lead"])
    alicia.goto("/manage/community-engagement")
    expect(alicia.tid("upload-photo")).to_have_text("Upload a photo")
    expect(alicia.tid("remove-photo")).to_have_count(0)
    with alicia.page.expect_file_chooser() as chooser:
        alicia.tid("upload-photo").click()
    chooser.value.set_files("public/photos/dc-banner-painting-wide.jpg")
    expect(alicia.page.locator("canvas[data-testid=photo-preview]")).to_be_visible()
    expect(alicia.tid("upload-photo")).to_have_text("Replace photo")
    alicia.tid("photo-field").scroll_into_view_if_needed()
    alicia.shot("team-lead-manage-photo-picked")
    alicia.tid("save").click()
    expect(alicia.page).to_have_url(URL + "/teams/community-engagement")
    hydrated(alicia.page)
    first = alicia.tid("head-photo").locator("img").get_attribute("src")
    served = alicia.context.request.get(URL + first)
    assert served.status == 200 and served.headers["content-type"] in ("image/webp", "image/jpeg"), "not served"
    assert served.body() != Path("public/photos/dc-banner-painting-wide.jpg").read_bytes(), "not drawn anew"
    alicia.shot("team-lead-team-photo")

    # Whoever opens the page sees it: a newcomer, as anyone in the hub.
    newcomer = Walk(browser, width, options, shots, errors)
    newcomer.sign_in(emails["accepted"])
    newcomer.goto("/teams/community-engagement")
    expect(newcomer.tid("head-photo").locator("img")).to_have_attribute("src", first)
    expect(newcomer.tid("head-photo").locator("img")).to_have_attribute("alt", "")
    newcomer.shot("accepted-team-photo")

    # Replaced: a new address, and the one before is gone.
    alicia.goto("/manage/community-engagement")
    expect(alicia.tid("photo-preview")).to_have_attribute("src", first)
    with alicia.page.expect_file_chooser() as chooser:
        alicia.tid("upload-photo").click()
    chooser.value.set_files("public/photos/dc-crowd-narrow.jpg")
    expect(alicia.page.locator("canvas[data-testid=photo-preview]")).to_be_visible()
    alicia.tid("save").click()
    expect(alicia.page).to_have_url(URL + "/teams/community-engagement")
    second = alicia.tid("head-photo").locator("img").get_attribute("src")
    assert second != first, "a photo that replaced another kept its address"
    assert alicia.context.request.get(URL + first).status == 404, "a photo that was replaced is still served"

    # Removed: the page is as it was without one.
    alicia.goto("/manage/community-engagement")
    alicia.tid("remove-photo").click()
    expect(alicia.page).to_have_url(URL + "/manage/community-engagement#photo")
    expect(alicia.tid("photo-preview")).to_have_count(0)
    expect(alicia.tid("upload-photo")).to_have_text("Upload a photo")
    assert alicia.context.request.get(URL + second).status == 404, "a photo that was removed is still served"
    newcomer.goto("/teams/community-engagement")
    expect(newcomer.tid("head-photo")).to_have_count(0)
    alicia.close()
    newcomer.close()


FLYER = {
    "name": "Flyer.pdf",
    "mimeType": "application/pdf",
    "buffer": b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
}


def files(browser, width, options, shots, errors, emails):
    """Files in messages (rule 70; the vault's item "let people send files in the hub's messages"), on the seed as the
    parts before left it: in Movie night Laura attaches a photo, a flyer and a program, which the box refuses, and sends
    the two with a line: the photo shows, drawn anew, and the flyer is a card. Then the flyer alone in her DM with
    Hannah, which her list says by its name. Hannah sees the photo and downloads the flyer; Walt, in neither, opens
    neither, and has the seed's photo of his sign in his group's channel. Without scripts nothing is attached."""
    photo = Path("public/photos/dc-crowd-narrow.jpg").read_bytes()
    laura = Walk(browser, width, options, shots, errors)
    laura.sign_in(emails["active"])
    laura.goto(CHANNELS["movie-night"])
    laura.tid("composer-plus").locator("summary").click()
    expect(laura.tid("attach-file")).to_have_text("Attach a file")
    laura.shot("active-messages-attach-menu")
    with laura.page.expect_file_chooser() as chooser:
        laura.tid("attach-file").click()
    chooser.value.set_files(
        [
            {"name": "Crowd at the Capitol.jpg", "mimeType": "image/jpeg", "buffer": photo},
            FLYER,
            {"name": "setup.exe", "mimeType": "application/x-msdownload", "buffer": b"MZ"},
        ]
    )
    expect(laura.tid("attach-notice")).to_have_text("Not attached: setup.exe is a program or a script.")
    uploaded = laura.page.locator("[data-testid=attachment][data-uploaded=true]")
    expect(uploaded).to_have_count(2)
    expect(uploaded.nth(0)).to_contain_text("Crowd at the Capitol.jpg")
    expect(uploaded.nth(1)).to_contain_text("Flyer.pdf")
    laura.shot("active-messages-attached")
    laura.tid("composer-text").fill("Photos from DC for the poster, and the flyer")
    laura.tid("send").click()
    sent = laura.tid("message").filter(has_text="Photos from DC for the poster")
    picture = sent.get_by_test_id("message-picture")
    expect(picture.locator("img")).to_have_attribute("alt", "Crowd at the Capitol.jpg")
    expect(sent.get_by_test_id("message-file")).to_contain_text("Flyer.pdf")
    expect(laura.tid("attachment")).to_have_count(0)
    expect(picture.locator("img")).to_have_js_property("complete", True)
    assert picture.locator("img").evaluate("img => img.naturalWidth") == 900, "the photo is not shown whole"
    links = [picture.get_attribute("href"), sent.get_by_test_id("message-file").get_attribute("href")]
    served = laura.context.request.get(URL + links[0])
    assert served.status == 200 and served.headers["content-type"] == "image/jpeg", "the photo is not served"
    assert served.headers["content-security-policy"] == "default-src 'none'; sandbox", "a file runs in the hub"
    assert served.body()[:2] == b"\xff\xd8" and served.body() != photo, "the photo was not drawn anew"
    laura.shot("active-messages-files")

    # A message of a file alone, which a list says by its name.
    laura.goto(DMS["hannah"])
    laura.tid("attach-input").set_input_files([FLYER])
    expect(laura.page.locator("[data-testid=attachment][data-uploaded=true]")).to_have_count(1)
    laura.tid("send").click()
    alone = laura.tid("message").last.get_by_test_id("message-file")
    expect(alone).to_contain_text("Flyer.pdf")
    links.append(alone.get_attribute("href"))
    laura.goto("/messages")
    expect(laura.tid("row").filter(has_text="Hannah Brandt").get_by_test_id("row-line")).to_have_text(
        "You: 📎 Flyer.pdf"
    )
    laura.close()

    hannah = Walk(browser, width, options, shots, errors)
    hannah.sign_in(emails["month-end"])
    hannah.goto(CHANNELS["movie-night"])
    sent = hannah.tid("message").filter(has_text="Photos from DC for the poster")
    expect(sent.get_by_test_id("message-picture").locator("img")).to_have_js_property("complete", True)
    with hannah.page.expect_download() as download:
        sent.get_by_test_id("message-file").click()
    assert download.value.suggested_filename == "Flyer.pdf", "the flyer downloads under another name"
    hannah.close()

    walt = Walk(browser, width, options, shots, errors)
    walt.sign_in(emails["group-lead"])
    for link in links:
        assert walt.context.request.get(URL + link).status == 404, f"{link} opens for somebody who does not read it"
    walt.goto(CHANNELS["greenville"])
    sign = walt.tid("message").filter(has_text="Table is on for Saturday").get_by_test_id("message-picture")
    expect(sign.locator("img")).to_have_attribute("alt", "The sign.jpg")
    expect(sign.locator("img")).to_have_js_property("complete", True)
    walt.shot("group-lead-messages-picture")
    walt.close()

    plain = Walk(browser, width, {**options, "java_script_enabled": False}, shots, errors)
    link = npm("sign-in-link", "--", emails["active"])
    plain.page.goto(URL + link[link.index("/sign-in/link") :])
    plain.tid("sign-in").click()
    plain.page.goto(URL + CHANNELS["movie-night"])
    expect(plain.tid("message").filter(has_text="Photos from DC").get_by_test_id("message-picture")).to_have_count(1)
    expect(plain.tid("attach-file")).to_have_count(0)
    plain.close()


def deleted_account(browser, width, options, shots, errors, emails):
    """What somebody wrote who deleted their account since (the vault's project ",implement messaging in the hub",
    Spec 6, as Simon answered on 2026-12-01: "messages stay. account says "deleted account""; `DELETED` of the seed):
    their goodbye in the Asheville group's channel and their DM with Hannah, under "Deleted account", which she reads
    there and writes in no more; and the page that deletes an account, which says that one's messages stay."""
    hannah = Walk(browser, width, options, shots, errors)
    hannah.sign_in(emails["month-end"])
    hannah.goto("/messages")
    hannah.tid("row").filter(has=hannah.tid("row-name").get_by_text("Deleted account", exact=True)).click()
    expect(hannah.page).to_have_url(re.compile(r"/messages/dm/[\w-]+$"))
    hydrated(hannah.page)
    expect(hannah.tid("dm-name")).to_have_text("Deleted account")
    expect(hannah.tid("dm-name")).not_to_have_attribute("href", re.compile(r"."))
    expect(hannah.tid("notify")).to_have_count(0)
    expect(hannah.tid("message-text")).to_have_text(
        [re.compile(r"^Thank you for the pantry schedule"), re.compile(r"^We’ll miss you too")]
    )
    expect(hannah.tid("author").first).to_have_text("Deleted account")
    expect(hannah.tid("dm-closed")).to_have_text("You can no longer write here.")
    expect(hannah.tid("composer")).to_have_count(0)
    hannah.shot("month-end-messages-deleted-account-dm")
    hannah.goto(CHANNELS["asheville"])
    goodbye = hannah.tid("message").filter(has=hannah.page.get_by_text("so this is goodbye from me"))
    goodbye.scroll_into_view_if_needed()
    expect(goodbye.get_by_test_id("author")).to_have_text("Deleted account")
    expect(goodbye.get_by_test_id("message-deleted")).to_have_count(0)
    hannah.shot("month-end-messages-deleted-account-channel")
    hannah.goto("/me/delete")
    expect(hannah.tid("delete-messages")).to_have_text(
        "Your messages stay where you wrote them, under “Deleted account”. Delete any you want gone first."
    )
    hannah.shot("month-end-me-delete")
    hannah.close()


def back_links(browser, width, options, shots, errors, emails):
    """The link back above a page's head leads where one came from (lib/back.ts): from Projects to an announcement's
    form and back; the form, once saved, back where it was opened from; from the announcement's page through its form,
    which leads back to that page and leaves it its own way back; and from outside the hub (an email's link, a
    bookmark), to the page's own parent."""
    renee = Walk(browser, width, options, shots, errors)
    renee.sign_in(emails["admin"])
    renee.goto("/projects")
    line = renee.tid("announcement-line").filter(has=renee.page.locator("a[href='/announcements/3']"))
    line.get_by_test_id("edit-announcement").click()
    expect(renee.page).to_have_url(URL + "/announcement?id=3")
    hydrated(renee.page)
    expect(renee.tid("back")).to_have_attribute("href", "/projects")
    expect(renee.tid("back")).to_have_text("Projects")
    renee.shot("admin-back-to-projects")
    renee.tid("back").click()
    expect(renee.page).to_have_url(URL + "/projects")
    hydrated(renee.page)

    line.get_by_test_id("edit-announcement").click()
    hydrated(renee.page)
    renee.tid("save").click()
    expect(renee.page).to_have_url(URL + "/projects")
    hydrated(renee.page)

    line.get_by_test_id("announcement-title").click()
    expect(renee.page).to_have_url(URL + "/announcements/3")
    hydrated(renee.page)
    expect(renee.tid("back")).to_have_attribute("href", "/projects")
    renee.tid("edit").click()
    hydrated(renee.page)
    expect(renee.tid("back")).to_have_attribute("href", "/announcements/3")
    renee.tid("save").click()
    expect(renee.page).to_have_url(URL + "/announcements/3")
    expect(renee.tid("back")).to_have_attribute("href", "/projects")
    expect(renee.tid("back")).to_have_text("Projects")

    renee.goto("/announcements/3")
    expect(renee.tid("back")).to_have_attribute("href", "/announcements")
    expect(renee.tid("back")).to_have_text("Announcements")
    renee.close()


def announcements(browser, width, options, shots, errors, emails):
    """An announcement (rule 16) posted beside the two current ones as a bar on every page until a last day: a line of
    the bar above the seed's, while the workshop stays a line on Projects; marked done from its page; its typo fixed,
    which keeps the mark; taken down from its form, which leaves the others. Then one saved as a draft, which nobody
    but the admins sees, posted from its form: a line on Projects with neither instructions nor a task, which opens
    nothing; taken down from the list."""
    renee = Walk(browser, width, options, shots, errors)
    renee.sign_in(emails["admin"])
    renee.goto("/announcements")
    renee.tid("new").click()
    expect(renee.page).to_have_url(URL + "/announcement")
    hydrated(renee.page)
    renee.page.locator("input[name=title]").fill("Sign the open leter to your senators")
    renee.tid("announcement-body").fill("Sign it before Friday: https://example.org/letter")
    renee.tid("is-task").check()
    renee.tid("bar").check()
    renee.page.locator("input[name=showUntil]").fill((date.today() + timedelta(days=3)).isoformat())
    renee.shot("admin-announcement-new")
    renee.tid("save").click()
    expect(renee.page).to_have_url(URL + "/announcements/6")
    expect(renee.tid("page-head")).to_contain_text("Sign the open leter to your senators")
    expect(renee.tid("done-count")).to_have_text("0 people marked it done")
    renee.goto("/")
    expect(renee.tid("announcement-line")).to_have_count(1)
    bar = renee.tid("announcement")
    expect(bar).to_have_count(2)
    expect(bar.nth(0).get_by_test_id("announcement-title")).to_have_attribute("href", "/announcements/6")
    expect(renee.tid("announcement-bar").get_by_test_id("edit-announcement").nth(0)).to_have_attribute(
        "href", "/announcement?id=6"
    )
    renee.shot("admin-announcement-bar")

    laura = Walk(browser, width, options, shots, errors)
    laura.sign_in(emails["active"])
    laura.goto("/teams")
    laura.tid("announcement").nth(0).get_by_test_id("announcement-title").click()
    expect(laura.page).to_have_url(URL + "/announcements/6")
    hydrated(laura.page)
    laura.tid("mark-done").click()
    expect(laura.tid("undo")).to_be_visible()
    laura.shot("active-announcement-done")
    laura.goto("/")
    expect(laura.tid("announcement").nth(0).get_by_test_id("announcement-done")).to_be_visible()
    expect(laura.tid("edit-announcement")).to_have_count(0)
    laura.shot("active-announcement-bar-done")

    # A typo fixed keeps who marked it done, and its form leads back where it was opened from (lib/back.ts); Take down
    # then leaves the others.
    renee.tid("announcement-bar").get_by_test_id("edit-announcement").nth(0).click()
    hydrated(renee.page)
    renee.page.locator("input[name=title]").fill("Sign the open letter to your senators")
    renee.tid("save").click()
    expect(renee.page).to_have_url(URL + "/projects")
    title = renee.tid("announcement").nth(0).get_by_test_id("announcement-title")
    expect(title).to_contain_text("Sign the open letter to your senators")
    title.click()
    expect(renee.page).to_have_url(URL + "/announcements/6")
    hydrated(renee.page)
    expect(renee.tid("page-head")).to_contain_text("Sign the open letter to your senators")
    expect(renee.tid("done-count")).to_have_text("1 person marked it done")
    renee.tid("edit").click()
    hydrated(renee.page)
    renee.tid("take-down").click()
    expect(renee.page).to_have_url(URL + "/announcements")
    expect(renee.tid("announcement-6")).not_to_contain_text("Current")
    expect(renee.tid("announcement-6").get_by_test_id("where")).to_contain_text("Ended")
    expect(renee.tid("announcement-4")).to_contain_text("Current")
    expect(renee.tid("announcement")).to_have_count(1)
    renee.goto("/")
    expect(renee.tid("announcement-line")).to_have_count(1)
    expect(renee.tid("announcement")).to_have_count(1)
    laura.goto("/announcements/6")
    expect(laura.tid("page-head")).to_contain_text("Past announcement")
    expect(laura.tid("undo")).to_be_visible()

    # Saved as a draft, one shows to nobody but the admins; posted from its form, it is a line on Projects beside the
    # others, whose title opens nothing; taken down from the list, it leaves them.
    renee.goto("/announcement")
    hydrated(renee.page)
    renee.page.locator("input[name=title]").fill("Thank you, everyone who came to the rallies")
    renee.tid("save-draft").click()
    expect(renee.page).to_have_url(URL + "/announcements/7")
    expect(renee.tid("page-head")).to_contain_text("Draft")
    renee.shot("admin-announcement-draft")
    # Asked without the page, whose console would report the 404.
    assert laura.context.request.get(URL + "/announcements/7").status == 404
    laura.goto("/")
    expect(laura.tid("announcement-line")).to_have_count(1)
    renee.tid("edit").click()
    hydrated(renee.page)
    renee.tid("save").click()
    expect(renee.page).to_have_url(URL + "/announcements/7")
    expect(renee.tid("page-head")).to_contain_text("Announcement")
    renee.goto("/")
    line = renee.tid("announcement-line")
    expect(line).to_have_count(2)
    expect(line.nth(0).get_by_test_id("announcement-title")).to_have_text("Thank you, everyone who came to the rallies")
    expect(line.nth(0).locator("a[data-testid=announcement-title]")).to_have_count(0)
    renee.shot("admin-announcement-plain")
    laura.goto("/")
    expect(laura.tid("announcement-line")).to_have_count(2)
    renee.goto("/announcements")
    hydrated(renee.page)
    item = renee.tid("announcement-7")
    item.get_by_test_id("take-down").locator("summary").click()
    renee.shot("admin-announcement-take-down")
    item.get_by_test_id("take-down-confirm").click()
    expect(renee.page).to_have_url(URL + "/announcements")
    expect(renee.tid("announcement-7")).not_to_contain_text("Current")
    laura.goto("/")
    expect(laura.tid("announcement-line")).to_have_count(1)
    # The list is the admins' (asked without the page, whose console would report the 404).
    assert laura.context.request.get(URL + "/announcements").status == 404
    laura.close()
    renee.close()


def messages(browser, width, options, shots, errors, emails):
    """Messages (the vault's project ",implement messaging in the hub", whose Spec is "M N"; rules 55 and 56), on the
    seed as it was written: a channel with its messages, sending, the signal, who opens what, and the pages without
    scripts."""
    desktop = width == "desktop"
    movie = CHANNELS["movie-night"]

    # Laura, who created Movie night: its channel from her list, at its group's id (M 23), with its messages in the
    # order written, the newest in view, a line above each day, and the box.
    laura = Walk(browser, width, options, shots, errors)
    laura.sign_in(emails["active"])
    laura.goto("/messages")
    laura.tid("row").filter(has=laura.tid("row-name").get_by_text("Movie night", exact=True)).click()
    expect(laura.page).to_have_url(URL + movie)
    hydrated(laura.page)
    expect(laura.tid("tab-messages")).to_have_attribute("aria-current", "page")
    expect(laura.tid("channel-name")).to_have_text("Movie night")
    expect(laura.tid("channel-name")).to_have_attribute("href", "/projects/movie-night")
    expect(laura.tid("channel-line")).to_have_text("Project · 3 members")
    # What stands in it (the prototype's Spec 7): of its 16 messages, the threads' replies but one also sent there.
    expect(laura.tid("message")).to_have_count(13)
    expect(laura.tid("message-text").first).to_contain_text("Watched two of the films from the guide")
    expect(laura.tid("message-text").last).to_have_text("Curtis has one from his shop, I’ll ask him tonight")
    at_its_end(laura)
    expect(laura.tid("day-line").last).to_have_text(re.compile("Today|Yesterday"))
    # Who wrote it opens their profile, which leads back here, one's own at /me; a message that follows its author's own
    # has no name.
    authors = laura.tid("author")
    expect(authors.first).to_have_text("Hannah Brandt")
    expect(authors.first).to_have_attribute(
        "href", re.compile(rf"^/people/[\w-]+\?back={re.escape(quote(movie, safe=''))}$")
    )
    expect(authors.filter(has_text="Laura Whitfield").first).to_have_attribute("href", "/me")
    expect(authors).to_have_count(12)
    # A text keeps its line breaks.
    assert "\n" in laura.tid("message-text").filter(has_text="Who can bring a projector").inner_text()
    if desktop:
        # The list stays beside it, its row marked.
        expect(laura.tid("row").filter(has=laura.tid("row-name").get_by_text("Movie night", exact=True))).to_have_attribute("aria-current", "page")
        expect(laura.tid("back")).to_be_hidden()
        # The feedback button in the bottom right corner, clear of the box and its Send (Simon, 2026-12-09).
        button, send = laura.tid("feedback-button").bounding_box(), laura.tid("send").bounding_box()
        assert button["x"] > laura.page.viewport_size["width"] - 100, "the feedback button is not at the right"
        assert button["x"] >= send["x"] + send["width"], "the feedback button covers Send"
    else:
        # A screen of its own: no list, the way back to it, and no feedback button over the box.
        expect(laura.tid("conversation-list")).to_be_hidden()
        expect(laura.tid("back")).to_have_attribute("href", "/messages")
        expect(laura.tid("feedback-button")).to_be_hidden()
    assert laura.page.evaluate("document.documentElement.scrollHeight <= innerHeight"), "the channel is taller than the window"
    laura.shot("active-messages-channel")

    # Hannah, a member of it, has it open too, with half a message typed.
    hannah = Walk(browser, width, options, shots, errors)
    hannah.sign_in(emails["month-end"])
    hannah.goto(movie)
    expect(hannah.tid("message")).to_have_count(13)
    hannah.tid("composer-text").fill("I can bring the")

    # M 22: Laura sends: her message stands in the channel, the box is empty, and the page stayed as it was.
    laura.tid("composer-text").fill("Popcorn is on me.\nAnyone allergic to anything?")
    laura.tid("send").click()
    expect(laura.tid("message")).to_have_count(14)
    expect(laura.tid("message-text").last).to_have_text("Popcorn is on me.\nAnyone allergic to anything?")
    expect(laura.tid("composer-text")).to_have_value("")
    expect(laura.page).to_have_url(URL + movie)
    at_its_end(laura)
    # M 24: Hannah's page shows it by itself, and keeps what she had typed.
    expect(hannah.tid("message")).to_have_count(14, timeout=10_000)
    expect(hannah.tid("message-text").last).to_have_text("Popcorn is on me.\nAnyone allergic to anything?")
    expect(hannah.tid("composer-text")).to_have_value("I can bring the")
    at_its_end(hannah)
    hannah.tid("composer-text").fill("I can bring the lemonade")
    hannah.tid("send").click()
    expect(laura.tid("message-text").last).to_have_text("I can bring the lemonade", timeout=10_000)
    expect(laura.tid("author").last).to_have_text("Hannah Brandt")
    # Only spaces: nothing is sent.
    hannah.tid("composer-text").fill("   ")
    hannah.tid("send").click()
    hannah.page.wait_for_timeout(500)
    expect(hannah.tid("message")).to_have_count(15)
    hannah.shot("month-end-messages-channel")
    hannah.close()
    laura.close()

    # Rule 56: Renee, an admin, is in no channel; she opens the Greenville group's at its address, reads and writes
    # there, and it stays out of her list (M 4.2).
    admin = Walk(browser, width, options, shots, errors)
    admin.sign_in(emails["admin"])
    admin.goto(CHANNELS["greenville"])
    expect(admin.tid("channel-line")).to_have_text("Team · 3 members")
    expect(admin.tid("message")).to_have_count(4)
    admin.tid("composer-text").fill("The new flyers are at the print shop from Thursday.")
    admin.tid("send").click()
    expect(admin.tid("message")).to_have_count(5)
    expect(admin.tid("author").last).to_have_text("Renee Calloway")
    expect(admin.tid("row-name")).to_have_text(["Laura Whitfield", "Hannah Brandt"])
    # Nothing in it counts for her: no New line, and nothing it holds is marked read (M 4.2).
    expect(admin.tid("new-line")).to_have_count(0)
    admin.shot("admin-messages-channel")
    # A template, a vacancy and a project nobody joins have none (asked without the page, whose console would report
    # the 404).
    for slug in ("template-flyering", "start-a-local-group", "get-started"):
        assert admin.context.request.get(URL + CHANNELS[slug]).status == 404, f"{slug} has a channel"
    admin.close()

    # Walt, who leads that group, finds her message in its channel. His project that has ended is in no list of his;
    # it opens at its address, and takes no message (M 4.5).
    walt = Walk(browser, width, options, shots, errors)
    walt.sign_in(emails["group-lead"])
    walt.goto(CHANNELS["greenville"])
    expect(walt.tid("message-text").last).to_have_text("The new flyers are at the print shop from Thursday.")
    walt.goto(CHANNELS["a-flyer-for-county-fairs"])
    expect(walt.tid("channel-name")).to_have_text("A flyer for county fairs")
    expect(walt.tid("channel-ended")).to_have_text("This project has ended.")
    expect(walt.tid("composer")).to_have_count(0)
    walt.shot("group-lead-messages-ended")
    # A local circle's, which he is not in, he reads, as everyone in the hub does (rule 56; since 2026-12-06): no box,
    # Join where it stood, no reactions.
    walt.goto(CHANNELS["asheville"])
    expect(walt.tid("channel-line")).to_have_text("Team · 4 members · Everyone in the hub can read it")
    expect(walt.tid("message").first).to_be_visible()
    expect(walt.tid("composer")).to_have_count(0)
    expect(walt.tid("join-to-write")).to_contain_text("Join Asheville circle to write here.")
    expect(walt.tid("add-reaction")).to_have_count(0)
    expect(walt.page.locator("form[data-testid=reactions]")).to_have_count(0)
    walt.shot("group-lead-messages-circle-reader")
    # Not his: the Madison group's, a local group he is not in.
    assert walt.context.request.get(URL + CHANNELS["madison"]).status == 404, "a channel opened for somebody who is not in it"
    walt.close()

    # M 22: without scripts the pages show, and the box sends: Priya, a manager of Movie night.
    plain = Walk(browser, width, {**options, "java_script_enabled": False}, shots, errors)
    link = npm("sign-in-link", "--", emails["manager"])
    plain.page.goto(URL + link[link.index("/sign-in/link") :])
    plain.tid("sign-in").click()
    plain.page.goto(URL + "/messages")
    expect(plain.tid("row-name")).to_have_text(
        ["Movie night", "Hannah Brandt", "Asheville circle", "T-shirts and stickers"]
    )
    plain.tid("row").filter(has=plain.tid("row-name").get_by_text("Movie night", exact=True)).click()
    expect(plain.page).to_have_url(URL + movie)
    expect(plain.tid("message")).to_have_count(15)
    at_its_end(plain)
    plain.tid("composer-text").fill("Poster is at the printer.")
    plain.tid("send").click()
    expect(plain.page).to_have_url(URL + movie)
    expect(plain.tid("message")).to_have_count(16)
    expect(plain.tid("message-text").last).to_have_text("Poster is at the printer.")
    expect(plain.tid("composer-text")).to_have_value("")
    at_its_end(plain)
    # A DM, from her list, and a first one, which begins it (M 5).
    plain.page.goto(URL + "/messages")
    plain.tid("row").filter(has=plain.tid("row-name").get_by_text("Hannah Brandt", exact=True)).click()
    expect(plain.page).to_have_url(URL + DMS["hannah"])
    plain.tid("composer-text").fill("I’ll pick up the cardboard at 5.")
    plain.tid("send").click()
    expect(plain.page).to_have_url(URL + DMS["hannah"])
    expect(plain.tid("message-text").last).to_have_text("I’ll pick up the cardboard at 5.")
    plain.page.goto(URL + DMS["curtis"])
    expect(plain.tid("dm-start")).to_contain_text("Curtis O.")
    plain.tid("composer-text").fill("Do you still have the projector from your shop?")
    plain.tid("send").click()
    expect(plain.page).to_have_url(URL + DMS["curtis"])
    expect(plain.tid("message-text")).to_have_text(["Do you still have the projector from your shop?"])
    plain.page.goto(URL + "/messages")
    expect(plain.tid("row-name")).to_have_text(
        ["Curtis O.", "Hannah Brandt", "Movie night", "Asheville circle", "T-shirts and stickers"]
    )
    plain.close()

    direct(browser, width, options, shots, errors, emails)
    threads(browser, width, options, shots, errors, emails)
    doings(browser, width, options, shots, errors, emails)
    emailing(browser, width, options, shots, errors, emails)
    around(browser, width, options, shots, errors, emails)
    keys(browser, width, options, shots, errors, emails)
    busy(browser, width, options, shots, errors, emails)
    away(browser, width, options, shots, errors, emails)


def direct(browser, width, options, shots, errors, emails):
    """Messages' direct messages (M 5; rule 57) and what is unread (M 7, 12), and its box as a script makes it (M 14,
    25), on the seed as `messages` left it: Hannah's unread messages and their New line, read on one device and so on
    the others, Priya's question answered, which Priya's list shows by itself, a DM begun, and the box's Enter, the
    message shown while it is sent, and what was typed kept across a reload, a failed send and one too long."""
    desktop = width == "desktop"
    hannah = Walk(browser, width, options, shots, errors)
    hannah.sign_in(emails["month-end"])
    priya = Walk(browser, width, options, shots, errors)
    priya.sign_in(emails["manager"])
    priya.goto("/messages")
    from_hannah = priya.tid("row").filter(has=priya.tid("row-name").get_by_text("Hannah Brandt", exact=True))
    expect(from_hannah.get_by_test_id("row-count")).to_have_count(0)
    expect(priya.tid("row-name").first).to_have_text("Curtis O.")

    # The Asheville group's two newest messages are unread (and so, since `messages`, are Movie night's newest and
    # what Priya sent her, and Priya's reply about the poster): the New line stands above the first of them, and once
    # it stood on her screen, the conversation counts as read on her other devices too (M 12).
    hannah.goto("/messages")
    expect(hannah.tid("unread-count")).to_have_text("4")
    asheville = hannah.tid("row").filter(has=hannah.tid("row-name").get_by_text("Asheville circle", exact=True))
    expect(asheville.get_by_test_id("row-count")).to_have_text("2")
    asheville.click()
    expect(hannah.page).to_have_url(URL + CHANNELS["asheville"])
    hydrated(hannah.page)
    line = hannah.tid("new-line")
    expect(line).to_have_text("New")
    expect(line.locator("xpath=following::*[@data-testid='message-text'][1]")).to_have_text(
        re.compile(r"^Gave the conversation guide to a customer")
    )
    at_its_end(hannah)
    # The one open counts nothing: it is being read.
    expect(hannah.tid("unread-count")).to_have_text("3")
    if desktop:
        expect(asheville.get_by_test_id("row-count")).to_have_count(0)
    hannah.shot("month-end-messages-new-line")
    other = Walk(browser, width, options, shots, errors)
    other.sign_in(emails["month-end"])
    other.goto("/messages")
    mine = other.tid("row").filter(has=other.tid("row-name").get_by_text("Asheville circle", exact=True))
    for _ in range(20):
        if mine.get_by_test_id("row-count").count() == 0:
            break
        other.page.wait_for_timeout(250)
        other.goto("/messages")
    expect(mine.get_by_test_id("row-count")).to_have_count(0)
    expect(other.tid("unread-count")).to_have_text("3")
    other.close()

    # Priya's question (M 5): its New line; Hannah answers, by Enter on a keyboard, by the button on a phone, where
    # Enter is a new line (the prototype's Uncertain choice 6). Priya's list shows it by itself, first, bold with its
    # count.
    hannah.goto("/messages")
    hannah.tid("row").filter(has=hannah.tid("row-name").get_by_text("Priya R.", exact=True)).click()
    expect(hannah.page).to_have_url(URL + DMS["priya"])
    hydrated(hannah.page)
    expect(hannah.tid("dm-name")).to_have_text("Priya R.")
    expect(hannah.tid("dm-name")).to_have_attribute(
        "href", re.compile(rf"^/people/[\w-]+\?back={re.escape(quote(DMS['priya'], safe=''))}$")
    )
    expect(hannah.tid("channel-line")).to_have_count(0)
    expect(hannah.tid("new-line").locator("xpath=following::*[@data-testid='message-text'][1]")).to_have_text(
        re.compile(r"^also, do you have a really big piece of cardboard")
    )
    expect(hannah.tid("composer-text")).to_have_attribute("placeholder", "Message Priya")
    expect(hannah.tid("unread-count")).to_have_text("2")
    box = hannah.tid("composer-text")
    box.click()
    box.press_sequentially("I have one from the move")
    box.press("Shift+Enter")
    box.press_sequentially("it’s on the porch")
    if desktop:
        box.press("Enter")
    else:
        box.press("Enter")
        expect(box).to_have_value("I have one from the move\nit’s on the porch\n")
        hannah.tid("send").click()
    expect(hannah.tid("message-text").last).to_have_text("I have one from the move\nit’s on the porch")
    expect(box).to_have_value("")
    expect(from_hannah.get_by_test_id("row-count")).to_have_text("1", timeout=10_000)
    expect(from_hannah.get_by_test_id("row-line")).to_have_text("Hannah: I have one from the move it’s on the porch")
    expect(priya.tid("row-name").first).to_have_text("Hannah Brandt")
    expect(priya.tid("unread-count")).to_have_text(re.compile(r"\d"))
    hannah.shot("month-end-messages-dm")

    # What was typed is kept across a reload, as across a deploy (M 25); a send that fails puts it back with why.
    box.fill("See you at 5")
    hannah.page.reload()
    hydrated(hannah.page)
    expect(hannah.tid("composer-text")).to_have_value("See you at 5")
    # Kept for her alone (rules 56 and 57): whoever signs in next on the same browser has a box of their own, also in
    # their DM with Priya, and never what Hannah did not send; signed in again, she has hers.
    hannah.sign_in(emails["member"])
    hannah.goto(DMS["priya"])
    expect(hannah.tid("composer-text")).to_have_value("")
    hannah.sign_in(emails["month-end"])
    hannah.goto(DMS["priya"])
    expect(hannah.tid("composer-text")).to_have_value("See you at 5")
    if desktop:
        # Held back: the message stands at its end, faded, until the answer comes (M 25).
        sending = re.compile(".*/messages/dm/.*")

        def slowly(route):
            if route.request.method == "POST":
                hannah.page.wait_for_timeout(1500)
            route.continue_()

        hannah.page.route(sending, slowly)
        hannah.tid("send").click()
        expect(hannah.tid("pending")).to_contain_text("See you at 5")
        expect(hannah.tid("composer-text")).to_have_value("")
        expect(hannah.tid("pending")).to_have_count(0, timeout=10_000)
        expect(hannah.tid("message-text").last).to_have_text("See you at 5")
        hannah.page.unroute(sending)
        # Lost on its way: back in the box, with why; sent again, it is one message.
        hannah.page.route(sending, lambda route: route.abort() if route.request.method == "POST" else route.continue_())
        hannah.tid("composer-text").fill("Or at 6")
        hannah.tid("send").click()
        expect(hannah.tid("notice")).to_have_text("Not sent: the hub couldn’t be reached. Try again.")
        expect(hannah.tid("composer-text")).to_have_value("Or at 6")
        hannah.page.unroute(sending)
        hannah.tid("send").click()
        expect(hannah.tid("message-text").last).to_have_text("Or at 6")
        expect(hannah.tid("notice")).to_have_count(0)
        errors[:] = [error for error in errors if "ERR_FAILED" not in error]
        # Longer than a message may be (M 14: 40,000 characters): not sent, and it stays in the box with why.
        too_long = "Cardboard. " * 3637
        hannah.tid("composer-text").fill(too_long)
        hannah.tid("send").click()
        expect(hannah.tid("notice")).to_have_text("Not sent: longer than 40,000 characters.")
        expect(hannah.tid("composer-text")).to_have_value(too_long)
        expect(hannah.tid("pending")).to_have_count(0)
        hannah.shot("month-end-messages-too-long")
        hannah.tid("composer-text").fill("Cardboard, short.")
        hannah.tid("send").click()
        expect(hannah.tid("message-text").last).to_have_text("Cardboard, short.")
        expect(hannah.tid("notice")).to_have_count(0)
    else:
        hannah.tid("send").click()
        expect(hannah.tid("message-text").last).to_have_text("See you at 5")

    # A DM with somebody she has none with: their circle, name and town, and a first message, which begins it.
    hannah.goto(DMS["curtis"])
    expect(hannah.tid("dm-start")).to_contain_text("Curtis O.")
    expect(hannah.tid("dm-start")).to_contain_text("Black Mountain, NC")
    expect(hannah.tid("message")).to_have_count(0)
    hannah.shot("month-end-messages-new-dm")
    hannah.tid("composer-text").fill("Hi Curtis! Laura says you have a projector?")
    hannah.tid("send").click()
    expect(hannah.tid("message-text")).to_have_text(["Hi Curtis! Laura says you have a projector?"])
    expect(hannah.tid("dm-start")).to_have_count(0)
    hannah.goto("/messages")
    expect(hannah.tid("row-name").first).to_have_text("Curtis O.")
    # None with oneself.
    assert priya.context.request.get(URL + DMS["priya"]).status == 404, "a DM with oneself"
    hannah.close()
    priya.close()

    # Times by the reader's own clock (M 15): the browser's time zone, which the hub notes and words every time in.
    west = Walk(browser, width, {**options, "timezone_id": "America/Los_Angeles"}, shots, errors)
    west.sign_in(emails["month-end"])
    west.goto(CHANNELS["asheville"])
    # Priya wrote at 9:14 PM in the East, four days ago.
    message = west.tid("message").filter(has_text="The paper has a piece today")
    expect(message.locator("time")).to_have_text("6:14 PM", timeout=10_000)
    west.close()


def threads(browser, width, options, shots, errors, emails):
    """Messages' threads and a task's discussion (the prototype's Spec 7 and 8; M 8, 12, 22, 23), on the seed as
    `direct` left it: Threads, a thread beside its channel or as a screen of its own, read; a reply also sent to the
    channel, which another's Threads shows by itself; Reply on a message; a message linked to a task, which begins its
    thread, and one linked to a task that has one, which answers it there; and the same without scripts."""
    desktop = width == "desktop"
    movie = CHANNELS["movie-night"]
    hannah = Walk(browser, width, options, shots, errors)
    hannah.sign_in(emails["month-end"])
    laura = Walk(browser, width, options, shots, errors)
    laura.sign_in(emails["active"])
    laura.goto("/messages/threads")

    # Threads (the prototype's screen 4): the threads Hannah wrote in, unread first, each with its newest reply.
    hannah.goto("/messages")
    expect(hannah.tid("row-threads").get_by_test_id("row-count")).to_have_text("1")
    hannah.tid("row-threads").click()
    expect(hannah.page).to_have_url(URL + "/messages/threads")
    hydrated(hannah.page)
    cards = hannah.tid("thread-card")
    expect(cards.get_by_test_id("thread-title")).to_have_text(
        ["Design the poster", "Pick the film and get the license to show it"]
    )
    expect(cards.first.get_by_test_id("new-pill")).to_have_text("1 new")
    expect(cards.nth(1).get_by_test_id("new-pill")).to_have_count(0)
    expect(cards.first.get_by_test_id("thread-last")).to_have_text(
        "Priya: ha, fair. Bigger time, and the address on its own line"
    )
    expect(cards.first).to_contain_text("3 replies")
    if not desktop:
        expect(hannah.tid("conversation-list")).to_be_hidden()
        expect(hannah.tid("back")).to_have_attribute("href", "/messages")
    hannah.shot("month-end-messages-threads")

    # A thread at its address (M 23): beside the channel on a laptop, a screen of its own on a phone, with its first
    # message headed by its task, its replies, the New line, and "Also sent to the channel" (the prototype's screen 3).
    cards.first.click()
    expect(hannah.page).to_have_url(
        re.compile(re.escape(URL + movie) + r"\?thread=[\w-]+&back=%2Fmessages%2Fthreads$")
    )
    hydrated(hannah.page)
    thread = hannah.tid("thread")
    pane = hannah.page.locator("aside").filter(has=thread)
    expect(hannah.tid("thread-channel")).to_have_text("Movie night")
    expect(thread.get_by_test_id("task-head")).to_contain_text("Design the poster")
    expect(thread.get_by_test_id("message")).to_have_count(4)
    expect(thread.get_by_test_id("new-line").locator("xpath=following::*[@data-testid='message-text'][1]")).to_have_text(
        "ha, fair. Bigger time, and the address on its own line"
    )
    expect(thread.get_by_test_id("also-sent")).to_have_text(["Also sent to the channel"])
    expect(thread.get_by_test_id("reply")).to_have_count(0)
    expect(pane.get_by_test_id("composer-text")).to_have_attribute("placeholder", "Reply")
    # Its "+" attaches a file, and links no task (rule 70).
    expect(pane.get_by_test_id("composer-plus")).to_have_count(1)
    expect(pane.get_by_test_id("task-option")).to_have_count(0)
    if desktop:
        expect(hannah.tid("messages")).to_be_visible()
        expect(hannah.tid("close-thread")).to_have_attribute("href", movie)
    else:
        # Opened from Threads, its way back leads there (Simon, 2026-12-01).
        expect(hannah.tid("messages")).to_be_hidden()
        expect(pane.get_by_test_id("back")).to_have_attribute("href", "/messages/threads")
    # Read once it stood on the screen (M 12): Threads counts it no more, and the tab nothing, as the channel that is
    # open, which is being read, and what she had read is all there was.
    expect(hannah.tid("row-threads").get_by_test_id("row-count")).to_have_count(0)
    expect(hannah.tid("unread-count")).to_have_count(0)
    hannah.shot("month-end-messages-thread")

    # A reply also sent to the channel: in the thread, saying so, and in the channel, under "replied to a thread".
    # Laura, who follows the thread, has it on Threads by itself (M 24).
    pane.get_by_test_id("composer-text").fill("Bigger time works. I’ll print 30 on Thursday")
    pane.get_by_test_id("also-send").check()
    pane.get_by_test_id("send").click()
    expect(thread.get_by_test_id("message-text").last).to_have_text("Bigger time works. I’ll print 30 on Thursday")
    expect(thread.get_by_test_id("also-sent")).to_have_count(2)
    expect(pane.get_by_test_id("also-send")).not_to_be_checked()
    expect(pane.get_by_test_id("composer-text")).to_have_value("")
    expect(hannah.page).to_have_url(re.compile(r"\?thread="))
    if desktop:
        sent = hannah.tid("messages").get_by_test_id("message").last
        expect(sent.get_by_test_id("replied-to")).to_have_text(re.compile(r"^replied to a thread:\s*Design the poster$"))
        expect(sent.get_by_test_id("message-text")).to_have_text("Bigger time works. I’ll print 30 on Thursday")
    poster = laura.tid("thread-card").filter(has=laura.tid("thread-title").get_by_text("Design the poster", exact=True))
    expect(poster.get_by_test_id("thread-last")).to_have_text(
        "Hannah: Bigger time works. I’ll print 30 on Thursday", timeout=10_000
    )
    expect(poster).to_contain_text("4 replies")
    laura.shot("active-messages-threads")
    laura.close()

    # Reply on a message of the channel (the prototype's Uncertain choice 28): on a laptop in a bar on its corner while
    # the pointer is on it, on a phone at the end of its first line. Its thread begins with the first reply, which the
    # channel then shows below the message.
    hannah.goto(movie)
    asked = hannah.tid("message").filter(has_text="Who can bring a projector")
    if desktop:
        asked.hover()
    asked.get_by_test_id("reply").click()
    expect(hannah.page).to_have_url(re.compile(re.escape(URL + movie) + r"\?thread=[\w-]+$"))
    hydrated(hannah.page)
    pane = hannah.page.locator("aside").filter(has=hannah.tid("thread"))
    expect(hannah.tid("thread").get_by_test_id("message")).to_have_count(1)
    box = pane.get_by_test_id("composer-text")
    box.fill("Curtis says yes, I’ll pick it up Wednesday")
    if desktop:
        box.press("Enter")
    else:
        pane.get_by_test_id("send").click()
    expect(hannah.tid("thread").get_by_test_id("message-text").last).to_have_text(
        "Curtis says yes, I’ll pick it up Wednesday"
    )
    if desktop:
        hannah.tid("close-thread").click()
    else:
        pane.get_by_test_id("back").click()
    expect(hannah.page).to_have_url(URL + movie)
    expect(hannah.tid("thread")).to_have_count(0)
    expect(asked.get_by_test_id("replies")).to_contain_text("1 reply")
    expect(asked.get_by_test_id("replies")).to_contain_text("Last: Hannah")

    # A message linked to a task (the prototype's Spec 8, its screen 7): "+" in a project's channel, "Link to a task",
    # every task of the project, its task for everyone too, done ones grey; the first one linked to a task begins its thread, headed by the task;
    # one linked to a task that has a thread answers it there, and stands in the channel too, also where the hub's
    # line that the task is past its day began it (M 11).
    hydrated(hannah.page)
    hannah.tid("composer-plus").locator("summary").click()
    expect(hannah.tid("task-picker")).to_be_visible()
    expect(hannah.tid("task-option")).to_have_count(6)
    expect(hannah.tid("task-option").first).to_contain_text("Pick the film and get the license to show it")
    expect(hannah.tid("task-option").first).to_contain_text("Hannah Brandt · Done")
    hannah.shot("month-end-messages-link-task")
    hannah.tid("task-option").filter(has_text="Put up 30 posters").click()
    expect(hannah.tid("task-picker")).to_be_hidden()
    expect(hannah.tid("linked-task")).to_have_text("Put up 30 posters")
    hannah.tid("composer-text").fill("Twenty posters are up, ten to go")
    hannah.tid("send").click()
    expect(hannah.tid("linked-task")).to_have_count(0)
    last = hannah.tid("message").last
    expect(last.get_by_test_id("message-text")).to_have_text("Twenty posters are up, ten to go")
    expect(last.get_by_test_id("task-head")).to_have_text("TaskPut up 30 posters")
    here = hannah.page.url
    back = quote(here.removeprefix(URL), safe="")
    expect(last.get_by_test_id("task-head").get_by_role("link")).to_have_attribute(
        "href", f"/projects/movie-night/4?back={back}"
    )
    # A task's page and a profile opened from the channel lead back to it, "Messages" (Simon, 2026-12-01).
    last.get_by_test_id("task-head").get_by_role("link").click()
    expect(hannah.tid("back")).to_have_text("Messages")
    hannah.shot("month-end-task-from-channel")
    hannah.tid("back").click()
    expect(hannah.page).to_have_url(here)
    hydrated(hannah.page)
    hannah.tid("messages").get_by_test_id("author").filter(has_text="Laura").first.click()
    expect(hannah.page).to_have_url(re.compile(rf"/people/[\w-]+\?back={re.escape(back)}$"))
    expect(hannah.tid("back")).to_have_text("Messages")
    hannah.tid("back").click()
    expect(hannah.page).to_have_url(here)
    hydrated(hannah.page)
    hannah.tid("composer-plus").locator("summary").click()
    hannah.tid("task-option").filter(has_text="Book a room").click()
    hannah.tid("composer-text").fill("St. Mark’s is booked for Thursday")
    hannah.tid("send").click()
    last = hannah.tid("message").last
    expect(last.get_by_test_id("message-text")).to_have_text("St. Mark’s is booked for Thursday")
    expect(last.get_by_test_id("replied-to")).to_have_text(re.compile(r"^replied to a thread:\s*Book a room$"))
    hannah.tid("composer-plus").locator("summary").click()
    hannah.tid("task-option").filter(has_text="Design the poster").click()
    hannah.tid("composer-text").fill("The proof is at the printer")
    hannah.tid("send").click()
    last = hannah.tid("message").last
    expect(last.get_by_test_id("message-text")).to_have_text("The proof is at the printer")
    expect(last.get_by_test_id("replied-to")).to_have_text(re.compile(r"^replied to a thread:\s*Design the poster$"))
    expect(last.get_by_test_id("task-head")).to_have_count(0)
    # The hub's own lines (M 11), from the seed: Priya joined, from her town; Hannah marked the film's task done.
    expect(hannah.tid("hub-joined").first).to_have_text(re.compile(r"^Priya R\. joined from Hendersonville, NC\. "))
    expect(hannah.tid("hub-done").first).to_have_text(
        re.compile(r"^Hannah Brandt marked Pick the film and get the license to show it done\. ")
    )
    expect(hannah.tid("hub-done").first.get_by_role("link", name="Pick the film and get the license to show it")).to_have_attribute(
        "href", re.compile(r"^/projects/movie-night/1\?back=%2Fmessages%2F")
    )
    hannah.close()

    # Without scripts (M 22): Reply opens the thread, a reply goes into it and, ticked, into the channel; "+" opens, and
    # a task picked there goes with the message.
    plain = Walk(browser, width, {**options, "java_script_enabled": False}, shots, errors)
    link = npm("sign-in-link", "--", emails["manager"])
    plain.page.goto(URL + link[link.index("/sign-in/link") :])
    plain.tid("sign-in").click()
    plain.page.goto(URL + movie)
    plain.tid("message").filter(has_text="Who can bring a projector").get_by_test_id("reply").click()
    expect(plain.page).to_have_url(re.compile(r"\?thread="))
    pane = plain.page.locator("aside").filter(has=plain.tid("thread"))
    pane.get_by_test_id("composer-text").fill("I’ll bring the extension cord")
    pane.get_by_test_id("also-send").check()
    pane.get_by_test_id("send").click()
    expect(plain.page).to_have_url(re.compile(re.escape(URL + movie) + r"\?thread=[\w-]+$"))
    expect(plain.tid("thread").get_by_test_id("message-text").last).to_have_text("I’ll bring the extension cord")
    expect(plain.tid("thread").get_by_test_id("also-sent")).to_have_count(1)
    plain.page.goto(URL + movie)
    expect(plain.tid("message").last.get_by_test_id("replied-to")).to_have_text(
        re.compile(r"^replied to a thread:\s*@channel Talked to her")
    )
    plain.tid("composer-plus").locator("summary").click()
    plain.tid("task-option").filter(has_text="Bring a projector and snacks").click()
    plain.tid("composer-text").fill("Snacks are on me")
    plain.tid("send").click()
    expect(plain.page).to_have_url(URL + movie)
    expect(plain.tid("message").last.get_by_test_id("task-head")).to_have_text("TaskBring a projector and snacks")
    plain.close()


def in_menu(walk, message):
    """Opens the menu of a message (⋯): on a laptop its bar shows while the pointer is on the message."""
    if walk.width == "desktop":
        message.hover()
    message.get_by_test_id("message-menu").locator("summary").click()
    expect(message.get_by_test_id("menu")).to_be_visible()
    return message.get_by_test_id("menu")


def long_press(walk, target):
    """A finger that rests on `target` for most of a second, through the browser's own touch input (Chromium's DevTools
    protocol): a phone's long press."""
    box = target.bounding_box()
    point = {"x": box["x"] + box["width"] / 2, "y": box["y"] + box["height"] / 2}
    touch = walk.page.context.new_cdp_session(walk.page)
    touch.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [point]})
    walk.page.wait_for_timeout(800)
    touch.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    touch.detach()


def doings(browser, width, options, shots, errors, emails):
    """What is done to a message (the vault's project ",implement messaging in the hub", M 9, 10, 22; rules 58 to 60;
    the prototype's screens 5, 6, 10, 11, 12, 15 and 26), on the seed as `threads` left it: mentions, with the
    suggestions after an @ and `@channel` for whoever manages the group; reactions, from the picker and the menu; the
    menu as a member, a lead and an admin have it; an edit; deleting one's own message, and nobody else's, also
    managing the group; a DM's card, in the seed and from the address that "Ask a question" opens; and the same without
    scripts."""
    desktop = width == "desktop"
    movie = CHANNELS["movie-night"]

    # Laura created Movie night, so she manages it: an @ offers her `@channel` first, then the channel's people (M 4.3,
    # 9; the prototype's screen 10). Picked, a name stands in the text, and the message mentions that person.
    laura = Walk(browser, width, options, shots, errors)
    laura.sign_in(emails["active"])
    laura.goto(movie)
    expect(laura.tid("message").filter(has_text="Talked to her").get_by_test_id("mention")).to_have_text(["@channel"])
    box = laura.tid("composer-text")
    box.fill("Last thing for Thursday: @")
    offered = laura.tid("suggestion")
    expect(offered.first).to_contain_text("channel")
    expect(offered.first).to_contain_text(re.compile(r"all \d+ members"))
    expect(laura.tid("suggestions")).to_contain_text("Hannah B.")
    # The box keeps the focus: what it offers goes with it.
    laura.shot("active-messages-suggestions", blur=False)
    box.press_sequentially("han")
    expect(offered).to_have_count(1)
    if desktop:
        box.press("Enter")
    else:
        offered.first.click()
    expect(box).to_have_value("Last thing for Thursday: @Hannah ")
    # While it is typed, the box shows what will be a mention: whom she picked, and `@channel`, which she may write
    # (Simon, 2026-12-01); a name half typed is none.
    marks = laura.tid("composer-mention")
    expect(marks).to_have_text(["@Hannah"])
    box.press_sequentially("could you bring the big cardboard? @channel too, and @Pri")
    expect(marks).to_have_text(["@Hannah", "@channel"])
    laura.shot("active-messages-box-mentions", blur=False)
    for _ in "@channel too, and @Pri":
        box.press("Backspace")
    expect(marks).to_have_text(["@Hannah"])
    if desktop:
        box.press("Enter")
    else:
        laura.tid("send").click()
    expect(marks).to_have_count(0)
    sent = laura.tid("message").filter(has_text="Last thing for Thursday")
    expect(sent.get_by_test_id("mention")).to_have_text(["@Hannah"])
    # A link in a message opens in a tab of its own, by its host and path (the prototype's RichText).
    laura.goto(CHANNELS["asheville"])
    notes = laura.tid("message").filter(has_text="Notes from Tuesday")
    expect(notes.get_by_role("link", name="docs.google.com/…")).to_have_attribute("target", "_blank")
    laura.goto(movie)

    # Hannah, a member: the mention, her menu on somebody else's message, with the six reactions, and no Edit or Delete
    # (the prototype's screen 5), nor "Message", which Laura's profile has; a reaction from it, which stands below the
    # message with the others.
    hannah = Walk(browser, width, options, shots, errors)
    hannah.sign_in(emails["month-end"])
    hannah.goto(movie)
    asked = hannah.tid("message").filter(has_text="Last thing for Thursday")
    expect(asked.get_by_test_id("mention")).to_have_text(["@Hannah"])
    if desktop:
        menu = in_menu(hannah, asked)
        expect(menu.get_by_test_id("copy-text")).to_be_hidden()
    else:
        # On a phone a long press on the message opens it too (Simon, 2026-12-01), and selects nothing of its text, which
        # "Copy text" copies.
        long_press(hannah, asked.get_by_test_id("message-text"))
        menu = asked.get_by_test_id("menu")
        expect(menu).to_be_visible()
        expect(menu.get_by_test_id("copy-text")).to_be_visible()
        assert hannah.page.evaluate("getSelection().toString()") == "", "a long press selected text"
    expect(menu.get_by_test_id("quick-reaction")).to_have_count(6)
    expect(menu.get_by_test_id("edit")).to_have_count(0)
    expect(menu.get_by_test_id("delete")).to_have_count(0)
    expect(menu).not_to_contain_text("Message")
    hannah.shot("month-end-messages-menu")
    menu.get_by_test_id("quick-reaction").filter(has_text="👍").click()
    expect(menu).to_be_hidden()
    reaction = asked.get_by_test_id("reaction")
    expect(reaction).to_have_text(["👍 1"])
    expect(reaction).to_have_attribute("aria-pressed", "true")
    expect(reaction).to_have_attribute("title", "Hannah Brandt")
    # The picker (the prototype's screen 6): all of the standard emoji, found by name, loaded once it opens; on a laptop
    # from the bar, on a phone from the menu's "More reactions", along the window's foot.
    if desktop:
        asked.hover()
        asked.get_by_test_id("add-reaction").click()
    else:
        in_menu(hannah, asked).get_by_test_id("more-reactions").click()
    picker = hannah.tid("emoji-picker")
    expect(picker.get_by_test_id("emoji").first).to_be_visible()
    hannah.shot("month-end-messages-picker")
    hannah.tid("emoji-search").fill("party popper")
    expect(picker.get_by_test_id("emoji")).to_have_count(1)
    picker.get_by_test_id("emoji").click()
    expect(picker).to_have_count(0)
    expect(reaction).to_have_text(["👍 1", "🎉 1"])
    # Pressed again, hers goes. Laura's page shows what stands by itself (M 24).
    reaction.filter(has_text="👍").click()
    expect(reaction).to_have_text(["🎉 1"])
    expect(laura.tid("message").filter(has_text="Last thing for Thursday").get_by_test_id("reaction")).to_have_text(
        ["🎉 1"], timeout=10_000
    )
    if not desktop:
        # "Copy text": the message's words, as Laura wrote them.
        hannah.context.grant_permissions(["clipboard-read", "clipboard-write"], origin=URL)
        in_menu(hannah, asked).get_by_test_id("copy-text").click()
        copied = hannah.page.evaluate("navigator.clipboard.readText()")
        assert copied == "Last thing for Thursday: @Hannah could you bring the big cardboard?", copied

    # Her own message: Edit, in its place, and Save, which leaves "(edited)"; Delete, which takes it away.
    box = hannah.tid("composer-text")
    box.fill("I have one from the move, it’s huge")
    hannah.tid("send").click()
    mine = hannah.tid("message").filter(has_text="I have one from the move")
    menu = in_menu(hannah, mine)
    menu.get_by_test_id("edit").click()
    expect(hannah.page).to_have_url(re.compile(r"\?edit="))
    field = mine.get_by_test_id("edit-text")
    expect(field).to_be_focused()
    hannah.shot("month-end-messages-edit")
    field.fill("I have one from the move, it’s huge. Bringing it Thursday")
    mine.get_by_test_id("save-edit").click()
    expect(hannah.page).to_have_url(URL + movie)
    expect(mine.get_by_test_id("message-text")).to_have_text("I have one from the move, it’s huge. Bringing it Thursday")
    expect(mine.get_by_test_id("edited")).to_have_text("(edited)")
    # Escape leaves an edit as it was.
    in_menu(hannah, mine).get_by_test_id("edit").click()
    expect(mine.get_by_test_id("edit-text")).to_be_focused()
    mine.get_by_test_id("edit-text").press("Escape")
    expect(hannah.page).to_have_url(URL + movie)
    expect(mine.get_by_test_id("edit-form")).to_have_count(0)
    box.fill("Typo, ignore")
    hannah.tid("send").click()
    typo = hannah.tid("message").filter(has_text="Typo, ignore")
    in_menu(hannah, typo).get_by_test_id("delete").click()
    expect(typo).to_have_count(0)

    # Laura manages the channel, and deletes nobody's message there all the same (rule 58): no Delete, and no Edit, on
    # Hannah's. Hannah deletes it, and it leaves Laura's page by itself (M 24).
    laura.goto(movie)
    theirs = laura.tid("message").filter(has_text="I have one from the move")
    menu = in_menu(laura, theirs)
    expect(menu.get_by_test_id("quick-reaction")).to_have_count(6)
    expect(menu.get_by_test_id("delete")).to_have_count(0)
    expect(menu.get_by_test_id("edit")).to_have_count(0)
    laura.page.keyboard.press("Escape")
    in_menu(hannah, mine).get_by_test_id("delete").click()
    expect(mine).to_have_count(0)
    expect(theirs).to_have_count(0, timeout=10_000)

    # A DM's card (M 10): Isaac's question about Movie night, from its "Ask a question" (the prototype's screen 11), and
    # Renee's answer to Hannah's question, with what she had asked (screen 27).
    laura.goto(DMS["isaac"])
    expect(laura.tid("question-card")).to_contain_text("Question about")
    expect(laura.tid("question-card").get_by_role("link", name="Movie night")).to_have_attribute(
        "href", "/projects/movie-night"
    )
    laura.shot("active-messages-question")
    hannah.goto(DMS["renee"])
    card = hannah.tid("feedback-card")
    expect(card).to_contain_text("Feedback · Question · ")
    expect(card).to_contain_text("Is it ok to post our events in local Facebook")
    hannah.shot("month-end-messages-answered")
    # Its first four lines; a click shows all of it, in place, since she has no Feedback to open (the vault's item "let
    # the feedback card of a message open its feedback").
    expect(card).not_to_have_attribute("open", "")
    card.click()
    expect(card).to_have_attribute("open", "")
    expect(card.get_by_text("Is there a guide for this somewhere?", exact=False)).to_be_in_viewport()
    hannah.shot("month-end-messages-answered-open")
    hannah.close()

    # Marcus, in no team, asks Laura about Movie night from its address (what "Ask a question" opens: lib/links.ts,
    # `dmPath`; the prototype's screen 15): the card stands below her town before his first message, which carries it,
    # and is offered no more after it.
    marcus = Walk(browser, width, options, shots, errors)
    marcus.sign_in(emails["accepted-nearby"])
    group = movie.rsplit("/", 1)[1]
    marcus.goto(f"{DMS['laura']}?about={group}")
    expect(marcus.tid("dm-start")).to_contain_text("Laura W.")
    expect(marcus.tid("dm-start").get_by_test_id("question-card")).to_contain_text("Movie night")
    marcus.shot("accepted-nearby-messages-ask")
    marcus.tid("composer-text").fill("Hi! Is the movie night open to people outside the group?")
    marcus.tid("send").click()
    first = marcus.tid("message").filter(has_text="Is the movie night open")
    expect(first.get_by_test_id("question-card")).to_contain_text("Movie night")
    expect(marcus.tid("offered-card")).to_have_count(0)
    marcus.goto(f"{DMS['laura']}?about={group}")
    expect(marcus.tid("question-card")).to_have_count(1)
    marcus.close()
    laura.close()

    # Renee, an admin, manages Meet your representative without being in it (M 2.8): her `@channel` there, and her menu
    # on somebody else's message, with the reactions and without Delete (rule 58).
    renee = Walk(browser, width, options, shots, errors)
    renee.sign_in(emails["admin"])
    renee.goto(CHANNELS["meet-your-representative"])
    handout = renee.tid("message").filter(has_text="The handout has a new version")
    expect(handout.get_by_test_id("mention")).to_have_text(["@channel"])
    expect(handout.get_by_test_id("reaction")).to_have_text(["👍 3"])
    expect(handout.get_by_test_id("message-file")).to_contain_text("Handout, December.pdf")
    darnell = renee.tid("message").filter(has_text="I called on day eight")
    menu = in_menu(renee, darnell)
    expect(menu.get_by_test_id("quick-reaction")).to_have_count(6)
    expect(menu.get_by_test_id("delete")).to_have_count(0)
    renee.page.keyboard.press("Escape")
    expect(darnell.get_by_test_id("menu")).to_be_hidden()
    renee.close()

    # Without scripts (M 22): the menu opens, a reaction from it and from below a message, an edit and a deletion, a
    # mention by name, and a DM's card from its address.
    plain = Walk(browser, width, {**options, "java_script_enabled": False}, shots, errors)
    link = npm("sign-in-link", "--", emails["manager"])
    plain.page.goto(URL + link[link.index("/sign-in/link") :])
    plain.tid("sign-in").click()
    plain.page.goto(URL + movie)
    # Longer than a message may be (M 14): not sent, the page comes back with it in the box and why.
    too_long = "Poster. " * 5001
    plain.tid("composer-text").fill(too_long)
    plain.tid("send").click()
    expect(plain.page).to_have_url(URL + movie)
    expect(plain.tid("composer").get_by_test_id("notice")).to_have_text("Not sent: longer than 40,000 characters.")
    expect(plain.tid("composer-text")).to_have_value(too_long.strip())
    plain.shot("manager-messages-too-long-plain")
    plain.tid("composer-text").fill("@Hannah the printer opens at 9")
    plain.tid("send").click()
    expect(plain.page).to_have_url(URL + movie)
    said = plain.tid("message").filter(has_text="the printer opens at 9")
    expect(said.get_by_test_id("mention")).to_have_text(["@Hannah"])
    expect(said.get_by_test_id("add-reaction")).to_have_count(0)
    said.get_by_test_id("message-menu").locator("summary").click()
    said.get_by_test_id("quick-reaction").filter(has_text="🙏").click()
    expect(plain.page).to_have_url(URL + movie)
    expect(said.get_by_test_id("reaction")).to_have_text(["🙏 1"])
    said.get_by_test_id("reaction").click()
    expect(said.get_by_test_id("reaction")).to_have_count(0)
    said.get_by_test_id("message-menu").locator("summary").click()
    said.get_by_test_id("edit").click()
    expect(plain.page).to_have_url(re.compile(r"\?edit="))
    # Longer than a message may be (M 14): not saved, the page comes back with it in the edit and why.
    too_long = "Printer. " * 4445
    said.get_by_test_id("edit-text").fill(too_long)
    said.get_by_test_id("save-edit").click()
    editing = plain.tid("edit-form")
    expect(editing.get_by_test_id("notice")).to_have_text("Not saved: longer than 40,000 characters.")
    expect(editing.get_by_test_id("edit-text")).to_have_value(too_long.strip())
    editing.get_by_test_id("edit-text").fill("@Hannah the printer opens at 10")
    editing.get_by_test_id("save-edit").click()
    # Back at the channel, with the edit's place in the address: a browser keeps it across a redirect.
    back = re.compile(re.escape(URL + movie) + r"(#[\w-]+)?$")
    expect(plain.page).to_have_url(back)
    edited = plain.tid("message").filter(has_text="the printer opens at 10")
    expect(edited.get_by_test_id("edited")).to_have_text("(edited)")
    edited.get_by_test_id("message-menu").locator("summary").click()
    edited.get_by_test_id("delete").click()
    expect(plain.page).to_have_url(back)
    expect(plain.tid("message").filter(has_text="the printer opens")).to_have_count(0)
    plain.page.goto(f"{URL}{DMS['curtis']}?about={group}")
    expect(plain.tid("question-card")).to_contain_text("Movie night")
    plain.tid("composer-text").fill("Could you bring the projector?")
    plain.tid("send").click()
    expect(plain.page).to_have_url(URL + DMS["curtis"])
    expect(plain.tid("message").last.get_by_test_id("question-card")).to_contain_text("Movie night")
    plain.close()


def emailing(browser, width, options, shots, errors, emails):
    """What a member is emailed of Messages (M 16 to 19; the prototype's screens 8 and 24): the bell in a conversation's
    head, the profile's list, and the page an email's link opens without signing in; and the hub's line of a task past
    its day (M 11); with scripts and without."""
    asheville = CHANNELS["asheville"]
    # Hannah: the bell in her group's channel, each line with its three choices, the default marked; a choice closes it.
    hannah = Walk(browser, width, options, shots, errors)
    hannah.sign_in(emails["month-end"])
    hannah.goto(asheville)
    bell, menu = hannah.tid("notify"), hannah.tid("notify-menu")
    bell.locator("summary").click()
    expect(menu).to_be_visible()
    expect(menu.locator("legend")).to_have_text(["Mentions and replies", "Everything else"])
    expect(hannah.tid("notify-mentions-soon")).to_have_attribute("aria-pressed", "true")
    expect(hannah.tid("notify-mentions-soon")).to_have_text("After 10 minutes (default)")
    expect(hannah.tid("notify-rest-daily")).to_have_attribute("aria-pressed", "true")
    expect(hannah.tid("notify-rest-never")).to_have_attribute("aria-pressed", "false")
    hannah.shot("month-end-email-setting")
    hannah.tid("notify-rest-never").click()
    expect(menu).to_be_hidden()
    bell.locator("summary").click()
    expect(hannah.tid("notify-rest-never")).to_have_attribute("aria-pressed", "true")
    hannah.page.keyboard.press("Escape")
    expect(menu).to_be_hidden()
    # A DM's has one line, for all its messages.
    hannah.goto(DMS["priya"])
    hannah.tid("notify").locator("summary").click()
    expect(hannah.tid("notify-menu").locator("legend")).to_have_text(["Messages"])
    hannah.page.keyboard.press("Escape")
    # Her profile: her channels, teams' then projects', then her DMs, each with its lines; the project whose everything
    # else she had set to never, and her group's, just set so.
    hannah.goto("/me")
    rows = hannah.tid("notify-row")
    expect(rows.get_by_test_id("notify-name").first).to_have_text("Asheville circle")
    talk = rows.filter(has=hannah.page.get_by_text("A talk for churches and civic clubs", exact=True))
    expect(talk.get_by_test_id("notify-select-rest")).to_have_value("never")
    group = rows.filter(has=hannah.page.get_by_text("Asheville circle", exact=True))
    expect(group.get_by_test_id("notify-select-rest")).to_have_value("never")
    dm = rows.filter(has=hannah.page.get_by_text("Priya R.", exact=True))
    expect(dm.get_by_test_id("notify-select-rest")).to_have_count(0)
    # Last, since she is in a team: whether its new projects are emailed (rule 65; on the profile since 2026-12-09),
    # and whether the new events of her teams and projects are (rule 72; since 2026-12-11), which she turns off and,
    # with her group's line, on again.
    expect(rows.get_by_test_id("notify-name").nth(-2)).to_have_text("New projects in teams I’m in")
    expect(rows.get_by_test_id("notify-name").last).to_have_text("New events in teams and projects I’m in")
    own, events = hannah.tid("notify-select-projects"), hannah.tid("notify-select-events")
    expect(own).to_have_value("on")
    expect(events).to_have_value("on")
    own.select_option("never")
    events.select_option("never")
    hannah.tid("notify-save").click()
    expect(hannah.tid("emails-saved")).to_have_text("Saved.")
    expect(own).to_have_value("never")
    expect(events).to_have_value("never")
    own.select_option("on")
    events.select_option("on")
    group.get_by_test_id("notify-select-rest").select_option("daily")
    hannah.tid("notify-save").click()
    expect(hannah.tid("emails-saved")).to_have_text("Saved.")
    expect(group.get_by_test_id("notify-select-rest")).to_have_value("daily")
    expect(own).to_have_value("on")
    expect(events).to_have_value("on")
    hannah.shot("month-end-email-settings")
    hannah.close()

    # The page "Change what we email you" of one of her emails opens, signed out: the setting of each conversation the
    # email held, and nothing else (M 19); a link that is not the hub's shows nothing.
    out = Walk(browser, width, options, shots, errors)
    out.goto(EMAIL_LINK["hannah"])
    expect(out.tid("notify-name")).to_have_text(["Asheville circle", "Priya R."])
    expect(out.tid("tab-messages")).to_have_count(0)
    first = out.tid("notify-row").first.get_by_test_id("notify-select-mentions")
    first.select_option("never")
    out.tid("notify-save").click()
    expect(out.tid("emails-saved")).to_have_text("Saved.")
    expect(first).to_have_value("never")
    out.shot("signed-out-email-settings")
    out.goto(EMAIL_LINK["hannah"].replace("sig=", "sig=x"))
    expect(out.tid("emails-gone")).to_have_text("This link no longer works.")
    expect(out.tid("notify-row")).to_have_count(0)
    # The same page of the email of a new project in a team of Hannah's (rule 65; since 2026-12-01): one row, whether
    # such emails come, which needs no messaging; turned off.
    out.goto(EMAIL_LINK["projects"])
    expect(out.tid("notify-name")).to_have_text(["New projects in teams I’m in"])
    projects = out.tid("notify-select-projects")
    expect(projects).to_have_value("on")
    projects.select_option("never")
    out.tid("notify-save").click()
    expect(out.tid("emails-saved")).to_have_text("Saved.")
    expect(projects).to_have_value("never")
    out.shot("signed-out-project-emails")
    # And of the email of a new event of a team or a project of hers (rule 72; since 2026-12-11).
    out.goto(EMAIL_LINK["events"])
    expect(out.tid("notify-name")).to_have_text(["New events in teams and projects I’m in"])
    events = out.tid("notify-select-events")
    expect(events).to_have_value("on")
    events.select_option("never")
    out.tid("notify-save").click()
    expect(out.tid("emails-saved")).to_have_text("Saved.")
    expect(events).to_have_value("never")
    out.shot("signed-out-event-emails")
    out.close()

    # Laura: the hub's line that her task is past its day begins its thread, under the task's name, in Movie night.
    laura = Walk(browser, width, options, shots, errors)
    laura.sign_in(emails["active"])
    laura.goto(CHANNELS["movie-night"])
    line = laura.tid("messages").get_by_test_id("hub-overdue")
    expect(line.get_by_test_id("task-head")).to_contain_text("Book a room")
    expect(line).to_contain_text("and still open. @Laura Whitfield has it.")
    # Its replies where `threads` answered it, else "Reply": either opens its thread.
    line.get_by_test_id("replies").or_(line.get_by_test_id("line-reply")).click()
    expect(laura.page).to_have_url(re.compile(r"\?thread="))
    expect(laura.tid("thread").get_by_test_id("hub-overdue")).to_contain_text("Book a room")
    laura.shot("active-task-past-its-day")
    laura.close()

    # Without scripts: the bell opens, a choice sends its form, and the page comes back with it; the profile's Save.
    plain = Walk(browser, width, {**options, "java_script_enabled": False}, shots, errors)
    link = npm("sign-in-link", "--", emails["month-end"])
    plain.page.goto(URL + link[link.index("/sign-in/link") :])
    plain.tid("sign-in").click()
    plain.page.goto(URL + asheville)
    plain.tid("notify").locator("summary").click()
    plain.tid("notify-mentions-daily").click()
    expect(plain.page).to_have_url(URL + asheville)
    plain.tid("notify").locator("summary").click()
    expect(plain.tid("notify-mentions-daily")).to_have_attribute("aria-pressed", "true")
    plain.page.goto(URL + "/me")
    group = plain.tid("notify-row").filter(has=plain.page.get_by_text("Asheville circle", exact=True))
    expect(group.get_by_test_id("notify-select-mentions")).to_have_value("daily")
    group.get_by_test_id("notify-select-mentions").select_option("soon")
    plain.tid("notify-save").click()
    expect(plain.tid("emails-saved")).to_have_text("Saved.")
    expect(group.get_by_test_id("notify-select-mentions")).to_have_value("soon")
    plain.close()


def around(browser, width, options, shots, errors, emails):
    """The pages around Messages (the vault's project ",implement messaging in the hub", Spec 31; its prototype's Spec 14
    to 18, screens 13 to 27), after the other flows of Messages: "Ask a question" on a project's page, which begins a DM
    with its card; "Message" on a profile; "Open channel" on a team's page; a task's discussion opened on its page,
    answered also to the channel, and begun on a task that had none, with scripts and without; "Ask the PFP team", a
    question and a report sent through Help & feedback, which an admin answers with "Reply in a DM" and resolves."""
    of = lambda slug: CHANNELS[slug].rsplit("/", 1)[1]

    # Marcus, in no team: "Ask a question" on the Greenville group's page opens his DM with Walt, its lead, with the
    # group's card, which his first message after it carries (M 10, 31.1; the prototype's screens 15 and 19). Movie
    # night's he asked in `doings`, from its DM's address, which offers its card no more.
    marcus = Walk(browser, width, options, shots, errors)
    marcus.sign_in(emails["accepted-nearby"])
    marcus.goto("/teams/greenville")
    marcus.tid("ask").click()
    expect(marcus.page).to_have_url(f"{URL}{DMS['walt']}?about={of('greenville')}")
    # The card stands below Walt's town where their DM has no message yet, else at its end.
    offered = marcus.tid("dm-start").or_(marcus.tid("offered-card")).get_by_test_id("question-card")
    expect(offered).to_contain_text("Question about")
    expect(offered).to_contain_text("Greenville for a Pause")
    marcus.tid("composer-text").fill("Does the Greenville group ever meet on a weekend?")
    marcus.tid("send").click()
    asked = marcus.tid("message").filter(has_text="Does the Greenville group ever meet")
    expect(asked.get_by_test_id("question-card")).to_contain_text("Greenville for a Pause")
    marcus.shot("accepted-nearby-asked-a-question")
    # "Message" on Laura's profile opens their DM, without a card.
    marcus.goto(DMS["laura"].replace("/messages/dm/", "/people/"))
    # How she heard about us is for admins alone (2026-11-30).
    expect(marcus.tid("heard-from")).to_have_count(0)
    marcus.tid("message-person").click()
    expect(marcus.page).to_have_url(URL + DMS["laura"])
    expect(marcus.tid("offered-card")).to_have_count(0)
    # "Ask the PFP team", on Messages for whoever is in no team or project: Help & feedback with Question picked, and
    # after it is sent, where the answer comes (the prototype's screen 14, its Uncertain choice 35).
    marcus.goto("/messages")
    marcus.tid("ask-team").click()
    expect(marcus.tid("feedback-form")).to_be_visible()
    expect(marcus.tid("feedback-form").locator("legend")).to_have_text("Write to the PFP team")
    expect(marcus.tid("feedback-kinds").locator("label")).to_have_text(
        ["Question", "Bug or problem", "Report someone", "Other feedback"]
    )
    expect(marcus.tid("feedback-question")).to_be_checked()
    marcus.tid("feedback-text").fill("Is there a group I could join near Asheville that meets on weekends?")
    marcus.shot("accepted-nearby-ask-the-team", blur=False)
    marcus.tid("feedback-send").click()
    expect(marcus.tid("feedback-sent")).to_have_text("Thanks! The answer comes in Messages.")
    marcus.close()

    # Hannah reports somebody: "Report someone" in Help & feedback (the prototype's Spec 18). What she wrote stays, its
    # kind picked, while she looks elsewhere: a click beside the form closes it, and another page has a form of its own;
    # sent, it is gone, and Cancel takes away what is typed too (Simon, 2026-12-09).
    report = "Somebody I don’t know keeps sending me the same link in a DM."
    hannah = Walk(browser, width, options, shots, errors)
    hannah.sign_in(emails["month-end"])
    hannah.goto("/projects")
    hannah.tid("feedback-button").click()
    hannah.tid("feedback-report").check()
    hannah.tid("feedback-text").fill(report)
    hannah.page.mouse.click(8, 300)
    expect(hannah.tid("feedback")).to_be_hidden()
    hannah.tid("feedback-button").click()
    expect(hannah.tid("feedback-report")).to_be_checked()
    expect(hannah.tid("feedback-text")).to_have_value(report)
    hannah.goto("/teams/asheville")
    hannah.tid("feedback-button").click()
    expect(hannah.tid("feedback-report")).to_be_checked()
    expect(hannah.tid("feedback-text")).to_have_value(report)
    hannah.tid("feedback-send").click()
    expect(hannah.tid("feedback-sent")).to_have_text("Thanks. An admin will look into it.")
    hannah.page.keyboard.press("Escape")
    hannah.tid("feedback-button").click()
    expect(hannah.tid("feedback-text")).to_have_value("")
    hannah.tid("feedback-text").fill("Never mind")
    hannah.tid("feedback-cancel").click()
    hannah.tid("feedback-button").click()
    expect(hannah.tid("feedback-text")).to_have_value("")
    hannah.page.keyboard.press("Escape")
    # "Open channel" on her group's page leads to its channel.
    hannah.tid("open-channel").click()
    expect(hannah.page).to_have_url(URL + CHANNELS["asheville"])

    # Renee answers Marcus's question with "Reply in a DM": the DM with him, its first message carrying the feedback
    # (the prototype's screens 25 and 26); then she resolves both, which "Reply in a DM" does not.
    renee = Walk(browser, width, options, shots, errors)
    renee.sign_in(emails["admin"])
    # A card's feedback opens on Feedback for an admin, also where it is resolved, as Hannah's is, folded away there (the
    # vault's item "let the feedback card of a message open its feedback").
    renee.goto(DMS["hannah"])
    renee.tid("feedback-card").click()
    expect(renee.page).to_have_url(re.compile(r"/feedback\?id=[^#]+#feedback-"))
    expect(renee.tid("resolved-feedback")).to_have_attribute("open", "")
    hers = renee.tid("resolved-feedback").get_by_test_id("feedback-item").filter(has_text="Is it ok to post our events")
    expect(hers).to_be_in_viewport()
    renee.shot("admin-feedback-from-its-card")
    renee.goto("/feedback")
    question = renee.tid("open-feedback").get_by_test_id("feedback-item").filter(has_text="meets on weekends")
    report = renee.tid("open-feedback").get_by_test_id("feedback-item").filter(has_text="the same link in a DM")
    expect(report.get_by_test_id("feedback-kind")).to_have_text("Report someone")
    renee.shot("admin-feedback-reply")
    question.get_by_test_id("reply-in-dm").click()
    expect(renee.page).to_have_url(re.compile("^" + re.escape(URL + DMS["marcus"]) + r"\?feedback="))
    offered = renee.tid("dm-start").or_(renee.tid("offered-card")).get_by_test_id("feedback-card")
    expect(offered).to_contain_text("Feedback · Question")
    renee.tid("composer-text").fill("Hi Marcus, the Asheville group meets on Saturdays now and then. Laura knows more.")
    renee.tid("send").click()
    answer = renee.tid("message").filter(has_text="Laura knows more")
    expect(answer.get_by_test_id("feedback-card")).to_contain_text("meets on weekends")
    renee.shot("admin-replied-in-a-dm")
    answer.get_by_test_id("feedback-card").click()
    expect(question).to_be_in_viewport()
    # Feedback then says who answered it in a DM, and never what the DM says (the vault's item "let admins reply to
    # feedback by email from the hub", Spec 8); the report, which nobody answered, has no such line.
    expect(question.get_by_test_id("reply")).to_have_text(re.compile(r"^Renee Calloway replied in a DM \w{3} \d{1,2}$"))
    expect(question).not_to_contain_text("Laura knows more")
    expect(report.get_by_test_id("reply")).to_have_count(0)
    renee.shot("admin-feedback-replied-in-a-dm")
    for item in (question, report):
        item.get_by_test_id("resolve").click()
        expect(item).to_have_count(0)
    renee.close()

    # A task's discussion on its page (M 8, 31; the prototype's screens 20 and 21): Hannah opens it, and answers in it,
    # also to the channel, where the answer stands too.
    poster = "/projects/movie-night/3"
    hannah.goto(poster)
    discussion = hannah.tid("discussion")
    expect(discussion.get_by_test_id("message").first).to_be_hidden()
    hannah.tid("discussion-toggle").click()
    expect(discussion.get_by_test_id("message").first).to_be_visible()
    expect(discussion.get_by_test_id("task-head")).to_have_count(0)
    hannah.shot("month-end-task-discussion", blur=False)
    discussion.get_by_test_id("composer-text").fill("I can print a test copy at the library tomorrow")
    discussion.get_by_test_id("also-send").check()
    discussion.get_by_test_id("send").click()
    mine = discussion.get_by_test_id("message").filter(has_text="print a test copy at the library")
    expect(mine.get_by_test_id("also-sent")).to_be_visible()
    # Read: nothing of it counts as new, here or beside the tab.
    expect(hannah.tid("discussion-new")).to_have_count(0)
    discussion.get_by_test_id("open-in-channel").click()
    expect(hannah.page).to_have_url(re.compile(re.escape(URL + CHANNELS["movie-night"]) + r"\?thread="))
    # The thread, beside the channel on a laptop and a screen of its own on a phone, with her answer; the channel has
    # it too.
    expect(hannah.tid("thread").get_by_test_id("message").filter(has_text="print a test copy")).to_be_visible()
    expect(hannah.tid("messages").get_by_test_id("message").filter(has_text="print a test copy")).to_have_count(1)
    hannah.close()

    # Laura begins the discussion of a task that has none, on its page; the list of tasks then counts it.
    laura = Walk(browser, width, options, shots, errors)
    laura.sign_in(emails["active"])
    laura.goto("/projects/a-talk-for-churches-and-civic-clubs/3")
    expect(laura.tid("discussion-count")).to_have_text("Discussion (0)")
    laura.tid("discussion-toggle").click()
    box = laura.tid("discussion").get_by_test_id("composer-text")
    expect(box).to_have_attribute("placeholder", "Write about this task")
    box.fill("A handout: one page, both sides, with the QR code to the website")
    laura.tid("discussion").get_by_test_id("send").click()
    expect(laura.tid("discussion-count")).to_have_text("Discussion (1)")
    expect(laura.tid("discussion").get_by_test_id("also-send")).to_be_visible()
    laura.goto("/projects/a-talk-for-churches-and-civic-clubs")
    expect(laura.tid("task-count").get_by_test_id("task-messages")).to_have_text(["1"])
    laura.close()

    # Without scripts: the discussion opens, and a reply is sent from it; the page comes back with it open (M 22).
    plain = Walk(browser, width, {**options, "java_script_enabled": False}, shots, errors)
    link = npm("sign-in-link", "--", emails["month-end"])
    plain.page.goto(URL + link[link.index("/sign-in/link") :])
    plain.tid("sign-in").click()
    # The task opened from the list of all tasks leads back to it, also once the discussion is open and a reply sent
    # (lib/back.ts).
    plain.page.goto(URL + "/projects/movie-night/tasks")
    plain.tid("all-tasks-task").first.locator("h2 a").click()
    expect(plain.page).to_have_url(URL + "/projects/movie-night/1")
    plain.tid("discussion-toggle").click()
    plain.tid("discussion").get_by_test_id("composer-text").fill("Without scripts, from the film’s page")
    plain.tid("discussion").get_by_test_id("send").click()
    expect(plain.page).to_have_url(URL + "/projects/movie-night/1?discussion")
    expect(plain.tid("back")).to_have_attribute("href", "/projects/movie-night/tasks")
    expect(plain.tid("back")).to_have_text("Back")
    expect(plain.tid("discussion").get_by_test_id("message").filter(has_text="Without scripts, from the film")).to_be_visible()
    plain.shot("month-end-task-discussion-without-scripts")
    plain.close()


# What has the focus: its test id, or that of what holds it, and "body" where nothing has it.
FOCUSED = """() => { const e = document.activeElement;
  return !e || e === document.body ? 'body' : e.dataset.testid || e.closest('[data-testid]')?.dataset.testid || e.tagName }"""


def tab_to(walk, test_id, within=None, back=False, most=150):
    """Tabs (`back`: Shift+Tab) until what has the focus is `test_id`, inside the element of `within` where given."""
    for _ in range(most):
        walk.page.keyboard.press("Shift+Tab" if back else "Tab")
        if walk.page.evaluate(FOCUSED) == test_id and (
            within is None or walk.page.evaluate("(within) => !!document.activeElement.closest(within)", within)
        ):
            return
    raise AssertionError(f"Tab reaches no {test_id}")


def focus_on(walk, test_id, within=None):
    """The focus is on `test_id` (inside `within`), and shows."""
    walk.page.wait_for_function(
        "([id, within]) => { const e = document.activeElement; const t = e?.dataset.testid || e?.closest('[data-testid]')?.dataset.testid;"
        " return t === id && (!within || !!e.closest(within)) }",
        arg=[test_id, within],
    )


# Every button, link, summary and field on the page has a name for a screen reader: its words, or its label.
UNNAMED = """() => [...document.querySelectorAll('a[href], button, summary, select, textarea, input:not([type=hidden])')]
  .filter((e) => e.getClientRects().length > 0 && !e.closest('[aria-hidden=true]'))
  .filter((e) => !(e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || (e.labels && e.labels.length)
    || e.textContent.trim() || e.getAttribute('title')))
  .map((e) => e.outerHTML.slice(0, 120))"""


def keys(browser, width, options, shots, errors, emails):
    """Messages with the keyboard alone, on a laptop (the vault's item "harden the pages of messaging in the hub", 1.2):
    a conversation opened from its row with the focus in its box, a message sent by Enter, a message's bar and menu
    reached by Shift+Tab, a reaction from the menu and one from the picker, an edit and a deletion, each with the focus
    where it was opened from (or, of a deleted message, in the box), Escape closing a menu, a thread opened by Reply with
    the focus in its box and closed back into the channel's, the bell's choice, "+" with its tasks under the arrows, a
    task's discussion and the profile's email settings; and every control named for a screen reader."""
    if width != "desktop":
        return
    laura = Walk(browser, width, options, shots, errors)
    laura.sign_in(emails["active"])
    page = laura.page
    laura.goto("/messages")
    for _ in range(60):
        page.keyboard.press("Tab")
        if page.evaluate("() => document.activeElement.querySelector?.('[data-testid=row-name]')?.textContent") == "Movie night":
            break
    page.keyboard.press("Enter")
    expect(page).to_have_url(URL + CHANNELS["movie-night"])
    focus_on(laura, "composer-text")
    assert page.evaluate(UNNAMED) == [], page.evaluate(UNNAMED)
    page.keyboard.type("Sent with the keys alone")
    page.keyboard.press("Enter")
    sent = laura.tid("message").filter(has_text="Sent with the keys alone")
    expect(sent).to_be_visible()
    focus_on(laura, "composer-text")
    # Its bar, from the box backwards, shows while it has the focus; the menu by Enter, a reaction in it by Tab and Enter.
    tab_to(laura, "message-menu", back=True)
    expect(sent.get_by_test_id("message-actions")).to_have_css("opacity", "1")
    page.keyboard.press("Enter")
    page.keyboard.press("Tab")
    focus_on(laura, "quick-reaction")
    page.keyboard.press("Enter")
    expect(sent.get_by_test_id("reaction").filter(has_text="👍")).to_have_attribute("aria-pressed", "true")
    focus_on(laura, "message-menu")
    expect(sent.get_by_test_id("menu")).to_be_hidden()
    page.keyboard.press("Enter")
    expect(sent.get_by_test_id("menu")).to_be_visible()
    page.keyboard.press("Escape")
    expect(sent.get_by_test_id("menu")).to_be_hidden()
    focus_on(laura, "message-menu")
    # The picker: its field has the focus, Enter takes the first emoji found, and the focus is back where it opened.
    tab_to(laura, "add-reaction", back=True)
    page.keyboard.press("Enter")
    focus_on(laura, "emoji-search")
    laura.shot("active-keys-picker", blur=False)
    page.keyboard.type("red heart")
    page.keyboard.press("Enter")
    expect(laura.tid("emoji-picker")).to_have_count(0)
    expect(sent.get_by_test_id("reaction").filter(has_text="❤️")).to_have_attribute("aria-pressed", "true")
    focus_on(laura, "add-reaction")
    # An edit by Edit and Enter, then the focus on the message's ⋯; a deletion, then the focus in the box.
    tab_to(laura, "message-menu")
    page.keyboard.press("Enter")
    tab_to(laura, "edit")
    page.keyboard.press("Enter")
    focus_on(laura, "edit-text")
    page.keyboard.press("End")
    page.keyboard.type(", and edited")
    page.keyboard.press("Enter")
    edited = laura.tid("message").filter(has_text="Sent with the keys alone, and edited")
    expect(edited.get_by_test_id("edited")).to_be_visible()
    focus_on(laura, "message-menu")
    page.keyboard.press("Enter")
    tab_to(laura, "delete")
    page.keyboard.press("Enter")
    expect(edited).to_have_count(0)
    focus_on(laura, "composer-text")
    # Reply by Enter: the thread, with the focus in its box; closed again, the focus is in the channel's.
    tab_to(laura, "reply", back=True)
    page.keyboard.press("Enter")
    expect(page).to_have_url(re.compile(r"\?thread="))
    focus_on(laura, "composer-text", within="aside")
    tab_to(laura, "close-thread", back=True)
    page.keyboard.press("Enter")
    expect(page).to_have_url(URL + CHANNELS["movie-night"])
    focus_on(laura, "composer-text")
    # The bell: a choice by Enter, and the focus on the bell again.
    tab_to(laura, "notify", back=True)
    page.keyboard.press("Enter")
    tab_to(laura, "notify-rest-never")
    page.keyboard.press("Enter")
    expect(laura.tid("notify-rest-never")).to_have_attribute("aria-pressed", "true")
    focus_on(laura, "notify")
    expect(laura.tid("notify-menu")).to_be_hidden()
    # "+": "Attach a file" first, then the arrows move through its tasks without picking one; Enter picks, and the
    # focus is in the box.
    tab_to(laura, "composer-plus")
    page.keyboard.press("Enter")
    page.keyboard.press("Tab")
    expect(laura.tid("attach-file")).to_be_focused()
    page.keyboard.press("Tab")
    page.keyboard.press("ArrowDown")
    expect(laura.tid("task-picker")).to_be_visible()
    laura.shot("active-keys-task-picker", blur=False)
    page.keyboard.press("Enter")
    expect(laura.tid("task-picker")).to_be_hidden()
    expect(laura.tid("linked-task")).to_be_visible()
    focus_on(laura, "composer-text")
    # A task's discussion opens by Enter, and its box is reached.
    laura.goto("/projects/movie-night/1")
    tab_to(laura, "discussion-toggle")
    page.keyboard.press("Enter")
    tab_to(laura, "composer-text", within="[data-testid=discussion]")
    assert page.evaluate(UNNAMED) == [], page.evaluate(UNNAMED)
    # The profile's email settings: a select changed by the arrows, and Save by Enter.
    laura.goto("/me")
    tab_to(laura, "notify-select-rest")
    page.keyboard.press("ArrowDown")
    tab_to(laura, "notify-save")
    page.keyboard.press("Enter")
    expect(laura.tid("emails-saved")).to_have_text("Saved.")
    laura.close()


def busy(browser, width, options, shots, errors, emails):
    """A page that renders anew while messages come in every second, on a slow connection (a second each way, as a
    phone on a weak signal; the vault's item "harden the pages of messaging in the hub", 1.1): what its reader does
    shows while they come, and so do they. Each fresh render took the place of the one before it before that came, so
    that until 2026-11-30 such a page showed nothing new until the messages stopped."""
    if width != "desktop":
        return
    priya = Walk(browser, width, options, shots, errors)
    priya.sign_in(emails["manager"])
    priya.goto(CHANNELS["movie-night"])
    laura = Walk(browser, width, options, shots, errors)
    laura.sign_in(emails["active"])
    laura.goto(CHANNELS["movie-night"])
    laura.tid("composer-text").fill("Busy, and still shown")
    laura.tid("send").click()
    mine = laura.tid("message").filter(has_text="Busy, and still shown")
    expect(mine).to_be_visible()
    slow = laura.context.new_cdp_session(laura.page)
    slow.send("Network.enable")
    slow.send("Network.emulateNetworkConditions", {"offline": False, "latency": 1000, "downloadThroughput": -1, "uploadThroughput": -1})
    priya.page.evaluate(
        """() => { let n = 0; window.stream = setInterval(() => { const box = document.querySelector('[data-testid=composer-text]');
        box.value = 'One a second, number ' + (++n); box.closest('form').requestSubmit() }, 1000) }"""
    )
    try:
        expect(laura.tid("message").filter(has_text="One a second, number 3")).to_be_visible(timeout=15_000)
        mine.get_by_test_id("reactions").or_(mine.get_by_test_id("message-text")).first.hover()
        mine.get_by_test_id("message-menu").locator("summary").click()
        mine.get_by_test_id("quick-reaction").first.click()
        expect(mine.get_by_test_id("reaction").filter(has_text="👍")).to_have_attribute("aria-pressed", "true", timeout=10_000)
        newest = priya.page.evaluate("() => document.querySelectorAll('[data-testid=message]').length")
        expect(laura.tid("message").filter(has_text=f"One a second, number {max(newest - 30, 8)}")).to_be_visible(timeout=10_000)
    finally:
        priya.page.evaluate("() => clearInterval(window.stream)")
    laura.close()
    priya.close()


def away(browser, width, options, shots, errors, emails):
    """A page of Messages whose tab comes to the front while the network is away, as a phone that is taken out where it
    has no signal (the vault's item "check messaging in the hub a second time with fresh eyes"): it stays as it is,
    with what was typed in its box, and shows what came meanwhile once the hub is there again. Until 2026-11-30 it
    asked for a fresh render at once: Next, which the network failed, loaded the address anew, and the browser's own
    error page stood in the conversation's place."""
    if width != "phone":
        return
    priya = Walk(browser, width, options, shots, errors)
    priya.sign_in(emails["manager"])
    priya.goto(CHANNELS["movie-night"])
    # Errors of its own: the browser logs each request that the network fails.
    laura = Walk(browser, width, options, shots, [])
    laura.sign_in(emails["active"])
    # The page's connection to the hub is gone, as a phone's that slept: the browser this runs in keeps one that
    # stands open through `set_offline`, over which the hub would go on saying that it is there.
    live = "**/api/messages/live*"
    laura.context.route(live, lambda route: route.abort())
    laura.goto(CHANNELS["movie-night"])
    laura.tid("composer-text").fill("Typed before the tunnel")
    shown = laura.tid("message").count()
    laura.context.set_offline(True)
    priya.tid("composer-text").fill("Written while Laura was away")
    priya.tid("send").click()
    # Longer than the hub is ever silent: it says a word every 20 seconds (components/messages/live.tsx, `THERE`).
    laura.page.wait_for_timeout(26_000)
    laura.page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    laura.page.wait_for_timeout(3_000)
    expect(laura.page).to_have_url(URL + CHANNELS["movie-night"])
    expect(laura.tid("message")).to_have_count(shown)
    expect(laura.tid("composer-text")).to_have_value("Typed before the tunnel")
    laura.context.unroute(live)
    laura.context.set_offline(False)
    expect(laura.tid("message").filter(has_text="Written while Laura was away")).to_be_visible(timeout=40_000)
    expect(laura.tid("composer-text")).to_have_value("Typed before the tunnel")
    laura.close()
    priya.close()


def names(browser, width, options, shots, errors, emails):
    """Rule 6 (since 2026-11-30), on the seed as it was written: Curtis, who manages nothing, reads every profile in the
    hub, his group's channel, a DM before its first message, Threads, all of the map's people and the teams, whose leads
    their pages name, with nobody else's last name, but an admin's, and nobody's Discord name (`names_check`, which every
    page above meets as well); Walt, a group's lead, reads its members' names whole, and nobody else's, and no Discord
    name, and the form of his profile tells him that members read his own short (since 2026-12-14); Renee, an admin,
    everybody's, with their Discord names. Curtis reads nothing that `messages` counts as unread."""
    by = {person["email"].split("@")[0]: person for person in NAMED}
    profile = lambda key: f"/people/{by[key]['id']}"

    curtis = Walk(browser, width, options, shots, errors)
    curtis.sign_in(emails["member"])
    for person in NAMED:
        if person["inHub"]:
            curtis.goto(f"/people/{person['id']}")
            names_check(curtis, emails["member"])
    for path in (
        CHANNELS["asheville"],
        DMS["hannah"],
        DMS["walt"],
        "/messages/threads",
        "/map?people=58",
        "/map/groups/greenville",
        "/teams",
        "/teams/local",
        "/teams/greenville",
        "/teams/comms",
        "/teams/comms/roles/comms-newsletter-editor",
    ):
        curtis.goto(path)
        names_check(curtis, emails["member"])
    curtis.goto(profile("hannah"))
    expect(curtis.tid("page-head")).to_contain_text("Hannah B.")
    expect(curtis.tid("discord-name")).to_have_count(0)
    curtis.shot("member-profile-of-a-member")
    curtis.goto(profile("walt"))
    expect(curtis.tid("page-head")).to_contain_text("Walt H.")
    expect(curtis.tid("discord-name")).to_have_count(0)
    curtis.close()

    walt = Walk(browser, width, options, shots, errors)
    walt.sign_in(emails["group-lead"])
    walt.goto("/teams/greenville")
    expect(walt.tid("members")).to_contain_text("Tasha Greene")
    expect(walt.tid("members")).to_contain_text("Peter Novak")
    walt.goto(profile("tasha"))
    expect(walt.tid("page-head")).to_contain_text("Tasha Greene")
    expect(walt.tid("discord-name")).to_have_count(0)
    walt.goto(profile("hannah"))
    expect(walt.tid("page-head")).to_contain_text("Hannah B.")
    assert "Brandt" not in walt.page.content(), "a lead reads the last name of somebody outside his groups"
    walt.goto("/me/edit")
    expect(walt.tid("name-note")).to_be_visible()
    walt.close()

    admin = Walk(browser, width, options, shots, errors)
    admin.sign_in(emails["admin"])
    admin.goto(profile("hannah"))
    expect(admin.tid("page-head")).to_contain_text("Hannah Brandt")
    expect(admin.tid("discord-name")).to_have_text(f"Discord: {by['hannah']['discord']}")
    admin.shot("admin-profile-of-a-member")
    admin.goto("/me/edit")
    expect(admin.tid("name-note")).to_have_count(0)
    admin.close()


def member_view(browser, width, options, shots, errors, emails):
    """Rule 75: Renee, an admin, sees the hub as a member, from "See the hub as a member" on her profile, in this browser
    alone: no admin's tools, a member's names, no admin's page, and on every page the bar that says so, Messages' too,
    whose "Back to admin" shows the page it stands on as an admin sees it again. Her other browser stays an admin's."""
    hannah = next(person for person in NAMED if person["email"].startswith("hannah@"))
    admins_tools = ("applications-link", "feedback-link", "announcements-link", "advanced-link")

    renee = Walk(browser, width, options, shots, errors)
    renee.sign_in(emails["admin"])
    renee.goto("/projects")
    for tool in admins_tools:
        expect(renee.tid(tool)).to_be_visible()
    expect(renee.tid("member-view")).to_have_count(0)
    renee.shot("admin-projects-before-member-view")
    renee.goto("/me")
    renee.tid("see-as-member").click()
    expect(renee.page).to_have_url(URL + "/me")
    expect(renee.tid("member-view")).to_have_text("You’re seeing the hub as a member.Back to admin")
    expect(renee.tid("see-as-member")).to_have_count(0)
    renee.shot("member-view-profile")
    renee.goto("/projects")
    expect(renee.tid("member-view")).to_be_visible()
    for tool in admins_tools:
        expect(renee.tid(tool)).to_have_count(0)
    renee.shot("member-view-projects")
    renee.goto(f"/people/{hannah['id']}")
    expect(renee.tid("page-head")).to_contain_text("Hannah B.")
    expect(renee.tid("discord-name")).to_have_count(0)
    # Asked without the page, whose console would report the 404; its frame has the bar too.
    response = renee.context.request.get(URL + "/applications")
    assert response.status == 404, "the member's view opens the admins' list"
    assert "Back to admin" in response.text(), "the page that is not found lacks the bar"
    renee.goto(CHANNELS["asheville"])
    expect(renee.tid("member-view")).to_be_visible()
    renee.shot("member-view-messages")

    other = Walk(browser, width, options, shots, errors)
    other.sign_in(emails["admin"])
    other.goto("/projects")
    expect(other.tid("advanced-link")).to_be_visible()
    expect(other.tid("member-view")).to_have_count(0)
    other.close()

    renee.tid("back-to-admin").click()
    expect(renee.tid("member-view")).to_have_count(0)
    expect(renee.page).to_have_url(URL + CHANNELS["asheville"])
    renee.goto("/projects")
    expect(renee.tid("advanced-link")).to_be_visible()
    renee.goto(f"/people/{hannah['id']}")
    expect(renee.tid("page-head")).to_contain_text("Hannah Brandt")
    renee.close()


def story(browser, width, options, shots, errors, emails):
    """The way into the hub, saved for real (Spec 6 to 11), on the seed as the pages above left it."""

    def walk(state):
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(emails[state])
        return w

    # Applying: a form without a tag comes back, with what was typed and the box to commit still ticked; complete, it
    # waits. The experience may stay empty (Spec 7).
    new = walk("new")
    # A local group's invite link, opened before she is in, lets her into nothing (rule 52): she applies.
    new.goto("/teams/greenville/invite")
    expect(new.page).to_have_url(URL + "/apply")
    new.goto("/map")
    expect(new.page).to_have_url(URL + "/apply")
    new.tid("about").fill("I teach music in Tulsa.")
    new.tid("why").fill("My students.")
    new.tid("hours").get_by_text("2–5 hours").click()
    new.tid("event").get_by_text("Yes").click()
    new.page.locator("input[name=which-event]").fill("The march in Tulsa")
    # How she heard about us (2026-11-30): "Other" opens a line, which comes back with the form too.
    expect(new.page.locator("input[name=heard-other]")).to_be_hidden()
    new.tid("heard").get_by_text("Other", exact=True).click()
    new.page.locator("input[name=heard-other]").fill("A flyer at the library")
    new.tid("commitment").check()
    # The volunteer agreement, which she signs with the application (rule 66), and which comes back with it too.
    new.tid("agree").check()
    new.tid("adult").check()
    new.page.locator("input[name=signature]").fill("Olivia M. Grant")
    new.tid("apply").click()
    expect(new.tid("notice")).to_have_text("Answer each question, and pick at least one thing you’d like to help with.")
    expect(new.tid("about")).to_have_value("I teach music in Tulsa.")
    expect(new.tid("commitment")).to_be_checked()
    expect(new.tid("agree")).to_be_checked()
    expect(new.page.locator("input[name=signature]")).to_have_value("Olivia M. Grant")
    expect(new.page.locator("input[name=heard-other]")).to_have_value("A flyer at the library")
    new.shot("story-application-without-a-tag")
    new.tid("interests").get_by_text("Organizing events").click()
    # Where only how she heard about us is missing, the notice names it (2026-11-30): no tag, then "Other" without
    # its line, which went with the tag.
    new.tid("heard").get_by_text("Other", exact=True).click()
    new.tid("apply").click()
    expect(new.tid("notice")).to_have_text("Pick how you heard about us.")
    expect(new.tid("interests").get_by_role("checkbox", name="Organizing events")).to_be_checked()
    new.shot("story-application-without-how-she-heard")
    new.tid("heard").get_by_text("Other", exact=True).click()
    expect(new.page.locator("input[name=heard-other]")).to_have_value("")
    new.tid("apply").click()
    expect(new.tid("notice")).to_have_text("Say where you heard about us.")
    new.shot("story-application-without-where")
    new.page.locator("input[name=heard-other]").fill("A flyer at the library")
    # "Web search" opens a line of its own, what she searched for, which may stay empty (2026-12-09).
    search = new.page.locator("input[name=heard-search]")
    expect(search).to_be_hidden()
    new.tid("heard").get_by_text("Web search", exact=True).click()
    expect(search).to_be_visible()
    expect(new.page.locator("[data-field=heard-search] label")).to_have_text("What did you search for? (optional)")
    search.fill("stop ai tulsa")
    new.shot("story-application-web-search")
    new.tid("apply").click()
    expect(new.tid("waiting-status")).to_be_visible()

    # Feedback from the waiting page (Spec 6, 21.1): its kind, which the form asks, and the admins read.
    waiting = walk("waiting")
    waiting.goto("/")
    expect(waiting.tid("waiting-status")).to_be_visible()
    waiting.tid("feedback-button").click()
    expect(waiting.tid("feedback-form")).to_be_visible()
    waiting.tid("feedback-question").check()
    waiting.tid("feedback-text").fill("Can I come to an event before I'm accepted?")
    waiting.shot("story-feedback-waiting")
    waiting.tid("feedback-send").click()
    expect(waiting.tid("feedback-sent")).to_be_visible()
    waiting.close()

    # An admin reads it with all it says, and accepts it with her own welcome (the vault's item "make the hub's
    # acceptance email a personal welcome from the admin who accepted", Spec 2, 3 and 9 to 15): she changes the text
    # for everyone, then turns her own version on, a copy of it, and saves it with a slot for what differs per
    # applicant, which Accept then loads between the greeting and her first name, and which "Accept and send" refuses
    # until it is filled in; then Olivia is a trial member, with the tabs.
    admin = walk("admin")
    admin.goto("/applications")
    admin.tid("welcome-email").click()
    expect(admin.page).to_have_url(URL + "/applications/welcome")
    shared = admin.tid("welcome-shared").get_by_test_id("email-text")
    expect(shared).to_have_value(FOR_EVERYONE)
    everyone = shared.input_value().replace("Speak soon,", "See you soon,")
    shared.fill(everyone)
    admin.tid("save").click()
    expect(admin.tid("saved")).to_be_visible()
    expect(shared).to_have_value(everyone)
    admin.tid("own-on").click()
    text = admin.tid("welcome-own").get_by_test_id("email-text")
    expect(text).to_have_value(everyone)
    expect(admin.tid("welcome-own").get_by_test_id("greeting")).to_have_text("Hi <first name>,")
    expect(admin.tid("welcome-own").get_by_test_id("signed")).to_have_text("Renee")
    expect(admin.tid("own-on")).to_have_count(0)
    own = "I’m Renee, the organizing director. [A line about their application]\n\nJust reply to this email."
    text.fill(own)
    # Every Save of this page leads to the same address, which says "saved" already: what follows waits for it.
    with admin.page.expect_response(lambda response: response.request.method == "POST"):
        admin.tid("save").click()
    expect(admin.tid("saved")).to_be_visible()
    expect(text).to_have_value(own)
    expect(shared).to_have_value(everyone)
    expect(admin.tid("own-off")).to_have_text("Use the text for everyone")
    admin.shot("story-admin-own-welcome")
    admin.tid("back").click()
    application = admin.tid("hub-application").filter(has_text="Olivia Hartman")
    expect(application).to_contain_text("The march in Tulsa")
    expect(application).to_contain_text("Web search for “stop ai tulsa” · A flyer at the library")
    expect(application).to_contain_text("olivia@seed.example")
    admin.shot("story-admin-applications")
    application.get_by_test_id("accept").click()
    expect(admin.page).to_have_url(re.compile(r"/applications/accept\?id="))
    expect(admin.tid("page-head")).to_contain_text("Accept Olivia Hartman")
    expect(admin.tid("applicant")).to_contain_text("olivia@seed.example")
    expect(admin.tid("answers")).to_contain_text("The march in Tulsa")
    expect(admin.tid("email-from")).to_have_text("People for a Pause <hello@peopleforapause.net>")
    expect(admin.tid("email-reply-to")).to_have_text("renee@seed.example")
    expect(admin.tid("email-subject")).to_have_text(WELCOME_SUBJECT)
    text = admin.tid("email-text")
    expect(text).to_have_value(f"Hi Olivia,\n\n{own}\nRenee")
    expect(admin.tid("email-button")).to_have_text("Open the volunteer hub")
    admin.shot("story-admin-accept")
    admin.tid("accept-and-send").click()
    expect(admin.tid("refused")).to_have_text("A slot is left to fill in or delete: [A line about their application].")
    expect(text).to_have_value(f"Hi Olivia,\n\n{own}\nRenee")
    expect(admin.tid("hub-application")).to_have_count(0)
    admin.shot("story-admin-accept-slot-left")
    filled = own.replace("[A line about their application]", "A music teacher who marched in Tulsa: welcome!")
    text.fill(f"Hi Olivia,\n\n{filled}\nRenee")
    admin.tid("accept-and-send").click()
    expect(admin.page).to_have_url(URL + "/applications")
    expect(admin.tid("hub-application").filter(has_text="Olivia Hartman")).to_have_count(0)
    # Her own version stays hers until she turns it off, and the text for everyone is hers again.
    admin.goto("/applications/welcome")
    expect(admin.tid("welcome-own").get_by_test_id("email-text")).to_have_value(own)
    admin.tid("own-off").click()
    expect(admin.tid("saved")).to_be_visible()
    expect(admin.tid("welcome-own")).to_have_count(0)
    expect(admin.tid("welcome-shared").get_by_test_id("email-text")).to_have_value(everyone)
    expect(admin.tid("own-on")).to_be_visible()
    admin.goto("/applications")
    # Decided, it leaves the list for the past applications, newest first; nothing there undoes it (Spec 19).
    admin.tid("past-applications").click()
    expect(admin.tid("past-application").first).to_contain_text("Olivia Hartman")
    expect(admin.tid("past-decision").first).to_contain_text("Accepted")
    new.goto("/")
    expect(new.page).to_have_url(URL + "/projects")
    expect(new.tid("tabs")).to_be_visible()
    expect(new.tid("answers-callout")).to_have_count(0)
    # Once she is in, she is offered the group whose invite link she opened, until she joins it or says no.
    expect(new.tid("group-invite")).to_have_text(re.compile("You’re invited to join Greenville for a Pause."))
    new.shot("story-group-invite")
    new.tid("group-invite-dismiss").click()
    expect(new.page).to_have_url(URL + "/projects")
    expect(new.tid("group-invite")).to_have_count(0)
    new.close()

    # Invited at the switch: her profile tells the admins she gets in without approval, which she does with one button,
    # and on to the page that was asked for; then the callout.
    admin.goto("/teams/madison")
    admin.tid("members").get_by_role("link", name="Gloria Simmons").click()
    expect(admin.tid("outside")).to_contain_text("without approval")
    admin.shot("story-admin-profile-outside")
    gloria = admin.page.url[len(URL) :]
    invited = walk("invited")
    invited.goto("/teams/madison")
    expect(invited.page).to_have_url(URL + "/join?next=%2Fteams%2Fmadison")
    invited.tid("join-hub").click()
    # In without applying, she signs the volunteer agreement before any page (rule 66), in the frame of the way in, and
    # goes on to the page she asked for. Until then the admins' list names her among who has not signed.
    expect(invited.page).to_have_url(URL + "/agreement?next=%2Fteams%2Fmadison")
    expect(invited.tid("tabs")).to_have_count(0)
    invited.shot("story-agreement")
    admin.goto("/applications/agreement")
    expect(admin.tid("unsigned-person")).to_contain_text("Gloria Simmons")
    admin.shot("story-agreement-unsigned")
    invited.tid("agree").check()
    invited.tid("adult").check()
    invited.page.locator("input[name=signature]").fill("Gloria Simmons")
    invited.tid("sign").click()
    expect(invited.page).to_have_url(URL + "/teams/madison")
    expect(invited.tid("page-head")).to_contain_text("Team member")
    admin.goto("/applications/agreement")
    expect(admin.tid("everyone-signed")).to_be_visible()
    expect(admin.tid("signed-person").first).to_contain_text("As “Gloria Simmons”")
    invited.goto("/")
    expect(invited.tid("answers-callout")).to_be_visible()
    invited.tid("answer").click()
    expect(invited.page).to_have_url(URL + "/apply")
    expect(invited.tid("commitment")).to_have_count(0)
    # Whoever is in the hub is not asked about our events, which is for whoever reviews an application (2026-11-29), nor
    # how they heard about us (2026-11-30).
    expect(invited.tid("event")).to_have_count(0)
    expect(invited.tid("heard")).to_have_count(0)
    invited.shot("story-invited-answers")
    invited.close()
    admin.goto(gloria)
    expect(admin.tid("standing")).to_have_text("Trial member")
    expect(admin.tid("outside")).to_have_count(0)

    # A direct link, opened in the hub by someone who answered the onboarding before the switch and was let in without
    # applying: it puts him into the project it leads to, and on to its page (rule 49). Signed in outside the hub it has
    # one button, which `journey` presses.
    peter = walk("let-in")
    peter.goto("/join/seed-lobbying-workshop")
    expect(peter.page).to_have_url(URL + "/projects/meet-your-representative")
    expect(peter.tid("tabs")).to_be_visible()
    expect(peter.tid("task-everyone")).to_have_count(4)
    expect(peter.tid("join")).to_have_count(0)
    peter.shot("story-direct-link-enrolled")
    peter.close()
    # Signed out: name, email, ZIP code, and the same answer for every address. One that has ended lets nobody in.
    visitor = Walk(browser, width, options, shots, errors)
    visitor.goto("/join/seed-lobbying-workshop")
    visitor.page.locator("input[name=name]").fill("Nora Feld")
    visitor.page.locator("input[name=email]").fill(f"nora-{width}@seed.example")
    visitor.page.locator("input[name=zip]").fill("29601")
    visitor.tid("join-hub").click()
    expect(visitor.tid("link-sent")).to_be_visible()
    visitor.shot("story-direct-link-sent")
    visitor.close()
    rejected = walk("rejected")
    rejected.goto("/join/seed-volunteer-form")
    expect(rejected.tid("link-ended")).to_be_visible()
    expect(rejected.tid("link-ended-on")).to_have_attribute("href", "/apply")
    expect(rejected.tid("join-hub")).to_have_count(0)
    # One that lets people in turns away whoever an admin rejected in the last 30 days (rule 25): the application, in
    # place of its button, filled in with what he sent.
    rejected.goto("/join/seed-lobbying-workshop")
    expect(rejected.page).to_have_url(URL + "/apply")
    expect(rejected.tid("application")).to_be_visible()
    expect(rejected.tid("about")).to_have_value("Crypto trader and podcaster.")
    rejected.shot("story-direct-link-turned-away")
    rejected.close()

    # The end of the trial month: the box sends the request, and an admin makes a member.
    month = walk("month-end")
    month.goto("/")
    month.tid("renew").check()
    month.tid("stay-on").click()
    expect(month.tid("month-requested")).to_be_visible()
    month.close()
    admin.goto("/applications")
    admin.tid("member-request").filter(has_text="Hannah Brandt").get_by_test_id("accept").click()
    expect(admin.tid("member-request").filter(has_text="Hannah Brandt")).to_have_count(0)
    admin.shot("story-admin-decided")

    # Whoever was let in by mistake an admin takes out of the hub, on their profile (Spec 10): their application
    # then stands among the past ones as rejected.
    admin.goto("/applications/past")
    admin.shot("story-admin-past-applications")
    # How he heard about us stands among the facts of his profile, for admins alone (2026-11-30).
    admin.tid("past-application").filter(has_text="Victor Hale").get_by_role("link", name="Victor Hale").click()
    expect(admin.tid("heard-from")).to_have_text("Heard about us through: Social media · A trading forum")
    admin.shot("story-admin-profile-heard")
    admin.goto("/applications/past")
    past = admin.tid("past-application").filter(has_text="Marcus Ellery")
    past.get_by_role("link", name="Marcus Ellery").click()
    admin.tid("take-out").locator("summary").click()
    admin.shot("story-admin-take-out")
    admin.tid("take-out-confirm").click()
    expect(admin.tid("taken-out")).to_be_visible()
    expect(admin.tid("take-out")).to_have_count(0)
    out = walk("accepted-nearby")
    out.goto("/map")
    expect(out.page).to_have_url(URL + "/apply")
    expect(out.tid("tabs")).to_have_count(0)
    # What he wrote in Messages while he was in (`messages`: his questions to Laura and to Walt) stays when he deletes
    # his account, and he can delete nothing there any more: its page says so, and to write to us (M 6).
    out.goto("/me/delete")
    expect(out.tid("delete-messages")).to_have_text(
        "Your messages stay where you wrote them, under “Deleted account”. To have them deleted too, write to us first."
    )
    out.shot("story-taken-out-me-delete")
    # Nor does a direct link let him in again for 30 days (rule 25).
    out.goto("/join/seed-lobbying-workshop")
    expect(out.page).to_have_url(URL + "/apply")
    expect(out.tid("application")).to_be_visible()
    out.close()
    admin.goto("/applications/past")
    expect(admin.tid("past-application").first).to_contain_text("Marcus Ellery")
    expect(past.get_by_test_id("past-decision")).to_contain_text("Rejected")
    admin.goto("/applications")
    expect(admin.tid("hub-application").filter(has_text="Marcus Ellery")).to_have_count(0)
    # The feedback from the waiting page, first, with its kind, from "Feedback" on Projects, with what is open counted.
    admin.goto("/")
    expect(admin.tid("feedback-link").get_by_test_id("waiting")).to_have_text("6")
    admin.tid("feedback-link").click()
    expect(admin.page).to_have_url(URL + "/feedback")
    sent = "Can I come to an event before I'm accepted?"
    first = admin.tid("open-feedback").get_by_test_id("feedback-item").first
    expect(first).to_contain_text(sent)
    expect(first.get_by_test_id("feedback-kind")).to_have_text("Question")
    expect(first).to_contain_text("/apply")
    # Its writer is outside the hub, with no messaging: it is answered by email (the vault's item "let admins reply to
    # feedback by email from the hub", Spec 1 to 4), from a page with the feedback and the reply as it goes, which opens
    # with the greeting and her name and is not sent as it opened; sent, the feedback says who replied, and stays open.
    # What the email quotes below the text the page does not repeat: the feedback stands above the form.
    first.get_by_test_id("reply-by-email").click()
    expect(admin.page).to_have_url(re.compile(r"/feedback/reply\?id="))
    expect(admin.tid("page-head")).to_contain_text("Reply to Theo Lindgren")
    expect(admin.tid("feedback-written")).to_have_text(sent)
    expect(admin.tid("email-from")).to_have_text("People for a Pause <hello@peopleforapause.net>")
    expect(admin.tid("email-subject")).to_have_text("Your feedback on the volunteer hub")
    expect(admin.tid("email-adds")).to_have_count(0)
    reply = admin.tid("email-text")
    expect(reply).to_have_value("Hi Theo,\n\n\n\nRenee")
    admin.tid("send-reply").click()
    expect(admin.tid("refused")).to_have_text("Nothing is written between the greeting and your name.")
    reply.fill("Hi Theo,\n\nYes, our events are open to everyone: https://luma.com/pfp\n\nRenee")
    admin.shot("story-feedback-reply")
    admin.tid("send-reply").click()
    expect(admin.page).to_have_url(URL + "/feedback")
    first = admin.tid("open-feedback").get_by_test_id("feedback-item").first
    expect(first).to_contain_text(sent)
    # The feedback then has the reply under it (Spec 7 there): who sent it and when, a line that opens to what it said;
    # and "Reply by email" once more opens the page with that reply above its form, for a further one.
    replied = first.get_by_test_id("reply")
    expect(replied.locator("summary")).to_have_text(re.compile(r"^Renee Calloway replied by email \w{3} \d{1,2}$"))
    expect(replied.get_by_test_id("reply-text")).to_be_hidden()
    replied.locator("summary").click()
    expect(replied.get_by_test_id("reply-text")).to_have_text(
        re.compile(r"^Hi Theo,\s+Yes, our events are open to everyone: https://luma\.com/pfp\s+Renee$")
    )
    admin.shot("story-feedback-replied")
    first.get_by_test_id("reply-by-email").click()
    expect(admin.page).to_have_url(re.compile(r"/feedback/reply\?id="))
    earlier = admin.tid("replies").get_by_test_id("reply")
    expect(earlier).to_have_count(1)
    expect(earlier.locator("summary")).to_have_text(re.compile(r"^Renee Calloway replied by email \w{3} \d{1,2}$"))
    expect(earlier.get_by_test_id("reply-text")).to_be_visible()
    expect(earlier.get_by_test_id("reply-text")).to_contain_text("Yes, our events are open to everyone")
    expect(admin.tid("email-text")).to_have_value("Hi Theo,\n\n\n\nRenee")
    admin.shot("story-feedback-reply-again")
    admin.tid("cancel").click()
    expect(admin.page).to_have_url(URL + "/feedback")
    first = admin.tid("open-feedback").get_by_test_id("feedback-item").first
    # Resolved, it leaves what is open for "Resolved", folded, first there; Reopen puts it back (rule 18).
    first.get_by_test_id("resolve").click()
    expect(admin.tid("open-feedback")).not_to_contain_text(sent)
    # Besides the two of the seed, the question and the report that `around` sent, answered and resolved.
    expect(admin.tid("resolved-feedback").locator(":scope > summary")).to_have_text("Resolved (5)")
    admin.tid("resolved-feedback").locator(":scope > summary").click()
    resolved = admin.tid("resolved-feedback").get_by_test_id("feedback-item").first
    expect(resolved).to_contain_text(sent)
    expect(resolved.get_by_test_id("resolved-on")).to_contain_text("by Renee Calloway")
    admin.shot("story-feedback-resolved")
    resolved.get_by_test_id("reopen").click()
    expect(admin.tid("open-feedback").get_by_test_id("feedback-item").first).to_contain_text(sent)
    expect(admin.tid("resolved-feedback").locator(":scope > summary")).to_have_text("Resolved (4)")
    admin.close()


def people(browser, width, options, shots, errors, emails):
    """The map's people, profiles and Resources, saved for real (Spec 14.5, 16; the map's Spec, People), on the seed as
    the pages above left it."""

    def walk(state):
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(emails[state])
        return w

    # The two filters of the map's people (the map's Spec, People, 3), drop-downs in the row of the list's title: a form
    # that sends itself on every change (no Filter button), and they stay in the address: whoever has any of the
    # interests picked, those with more of them first (the vault's item "show close matches in the map's people
    # filter"), with at least the hours (Simon, 2026-11-29).
    active = walk("active")
    active.goto("/map")
    expect(active.tid("filter")).to_have_count(0)
    rows, interests = active.tid("map-person"), active.tid("filter-interests")

    def listed(name):
        return rows.filter(has_text=name)

    interests.locator("summary").click()
    interests.get_by_text("Graphic design").click()
    expect(active.page).to_have_url(URL + "/map?interests=design&hours=any&name=")
    expect(listed("Mei Z.")).to_have_count(1)
    expect(listed("Priya Raman")).to_have_count(1)
    expect(listed("Laura Whitfield")).to_have_count(0)
    # The drop-down stays open while one picks.
    expect(interests).to_have_attribute("open", "")
    interests.get_by_text("Social media").click()
    expect(active.page).to_have_url(URL + "/map?interests=social_media&interests=design&hours=any&name=")
    # Priya has both, first, and Mei Z. and Diane one each; each row says which.
    expect(rows.first.get_by_test_id("map-person-name")).to_have_text("Priya Raman")
    expect(rows.first.get_by_test_id("picks")).to_have_text("Social media · Graphic design")
    expect(listed("Mei Z.").get_by_test_id("picks")).to_have_text("Graphic design")
    expect(listed("Diane K.").get_by_test_id("picks")).to_have_text("Social media")
    expect(listed("Laura Whitfield")).to_have_count(0)
    interests.get_by_text("Social media").click()
    expect(active.page).to_have_url(URL + "/map?interests=design&hours=any&name=")
    if width == "desktop":
        # Escape closes it, and gives the focus back to what opened it.
        active.page.keyboard.press("Escape")
        expect(interests.locator("summary")).to_be_focused()
    else:
        # A touch beside it closes it.
        active.page.locator("#map-title").tap()
    expect(interests).not_to_have_attribute("open", "")
    active.tid("filter-hours").select_option("over_10")
    expect(active.page).to_have_url(URL + "/map?interests=design&hours=over_10&name=")
    expect(active.tid("nobody")).to_have_text("Nobody matches these filters.")
    active.tid("filter-hours").select_option("from_2_to_5")
    expect(active.page).to_have_url(URL + "/map?interests=design&hours=from_2_to_5&name=")
    expect(listed("Mei Z.")).to_have_count(1)
    expect(listed("Priya Raman")).to_have_count(1)
    active.shot("story-map-people-filtered")
    # The name, the field below them (the vault's item "add a name search to the map's people list"): any part of it,
    # capitals aside, as the reader reads it (rule 6), once the typing pauses. Mei Zhao is "Mei Z." to a volunteer, who
    # finds her by that and not by her last name; an admin finds Carmen by hers, below.
    name = active.tid("filter-name")
    name.fill("zhao")
    expect(active.page).to_have_url(URL + "/map?interests=design&hours=from_2_to_5&name=zhao")
    expect(active.tid("nobody")).to_have_text("Nobody matches these filters.")
    name.fill("MEI Z")
    expect(active.page).to_have_url(URL + "/map?interests=design&hours=from_2_to_5&name=MEI+Z")
    expect(rows.get_by_test_id("map-person-name")).to_have_text(["Mei Z."])
    expect(name).to_be_focused()
    active.shot("story-map-people-by-name")
    name.fill("")
    expect(active.page).to_have_url(URL + "/map?interests=design&hours=from_2_to_5&name=")
    # A row opens the profile, under the tab Map, with the miles from the reader, in steps of 5, and no email address.
    listed("Priya Raman").get_by_test_id("map-person-name").click()
    expect(active.page).to_have_url(re.compile(r"/people/[0-9a-f-]{36}$"))
    expect(active.tid("tab-map")).to_have_attribute("aria-current", "page")
    # Its link back leads to the map as it was left, its filters kept (lib/back.ts).
    expect(active.tid("back")).to_have_attribute("href", "/map?interests=design&hours=from_2_to_5&name=")
    expect(active.tid("place")).to_have_text(re.compile(r"\d*[05] mi from you$"))
    expect(active.tid("email")).to_have_count(0)
    expect(active.tid("take-out")).to_have_count(0)
    active.shot("story-profile")
    # An admin's profile says so beside the name, in place of "Member" (Spec 16).
    active.goto("/map?people=58")
    listed("Renee Calloway").get_by_test_id("map-person-name").click()
    expect(active.tid("page-head")).to_contain_text("Renee Calloway")
    expect(active.tid("standing")).to_have_text("Admin")
    active.shot("story-profile-of-an-admin")
    # Resources' form is for admins alone (asked without the page, whose console would report the 404).
    assert active.context.request.get(URL + "/resources/edit").status == 404
    active.close()

    # Edit: the answers, saved; without a tag the rest is saved and the form comes back.
    carmen = walk("accepted")
    carmen.goto("/me/edit")
    carmen.page.locator("input[name=other]").fill("Spanish translations")
    carmen.tid("interests").get_by_text("Video").click()
    carmen.tid("save-profile").click()
    expect(carmen.page).to_have_url(URL + "/me")
    expect(carmen.tid("something-else")).to_have_text("Spanish translations")
    expect(carmen.tid("interests")).to_contain_text("Video")
    carmen.goto("/me/edit")
    picked = carmen.tid("interests").locator("label:has(input:checked)")
    while picked.count() > 0:
        picked.first.click()
    carmen.tid("experience").fill("I ran the books for a campaign.")
    carmen.tid("save-profile").click()
    expect(carmen.page).to_have_url(URL + "/me/edit?error=1")
    expect(carmen.tid("notice")).to_be_visible()
    expect(carmen.tid("experience")).to_have_value("I ran the books for a campaign.")
    expect(carmen.tid("interests").locator("input:checked")).to_have_count(3)
    carmen.shot("story-edit-without-a-tag")
    # A name has 100 characters at most (since 2026-12-01: `NAME_MAX` in lib/text.ts): a longer one is refused, and the
    # form comes back as it was typed, also without scripts, with nothing of it saved.
    long_name = "Carmen " + "Ortiz-" * 16
    plain = Walk(browser, width, {**options, "java_script_enabled": False}, shots, errors)
    link = npm("sign-in-link", "--", emails["accepted"])
    plain.page.goto(URL + link[link.index("/sign-in/link") :])
    plain.tid("sign-in").click()
    for w in (carmen, plain):
        w.page.goto(URL + "/me/edit")
        if w is carmen:
            hydrated(w.page)
        w.page.locator("input[name=name]").fill(long_name)
        w.tid("experience").fill("I kept the books for a campaign.")
        w.tid("save-profile").click()
        expect(w.page).to_have_url(re.compile(r"/me/edit\?kept="))
        expect(w.tid("notice-title")).to_have_text("Nothing was saved.")
        expect(w.tid("refused")).to_have_text("The name is longer than 100 characters.")
        expect(w.page.locator("input[name=name]")).to_have_value(long_name)
        expect(w.tid("experience")).to_have_value("I kept the books for a campaign.")
    carmen.shot("story-edit-name-too-long")
    plain.close()
    carmen.goto("/me")
    expect(carmen.tid("page-head")).to_contain_text("Carmen Ortiz")
    expect(carmen.page.get_by_text("I kept the books")).to_have_count(0)
    # The application, as whoever is in the hub updates their profile with it (Simon, 2026-12-01): one that lacks an
    # answer comes back as it was sent and saves nothing; a whole one is saved, how she heard about us too, which her
    # profile's form does not ask, and leads to her profile.
    carmen.goto("/apply")
    heard, where = carmen.tid("heard"), carmen.page.locator("input[name=heard-other]")
    expect(heard.get_by_role("checkbox", name="Someone I know", exact=True)).to_be_checked()
    heard.get_by_text("Other", exact=True).click()
    carmen.tid("update-profile").click()
    expect(carmen.page).to_have_url(re.compile(r"/apply\?kept="))
    expect(carmen.tid("notice-title")).to_have_text("Nothing was saved.")
    expect(carmen.tid("refused")).to_have_text("Say where you heard about us.")
    expect(heard.get_by_role("checkbox", name="Someone I know", exact=True)).to_be_checked()
    expect(heard.get_by_role("checkbox", name="Other", exact=True)).to_be_checked()
    expect(where).to_be_visible()
    carmen.shot("story-apply-update-without-where")
    where.fill("A poster at the library")
    carmen.tid("update-profile").click()
    expect(carmen.page).to_have_url(URL + "/me")
    expect(carmen.tid("something-else")).to_have_text("Spanish translations")
    carmen.goto("/apply")
    expect(heard.get_by_role("checkbox", name="Other", exact=True)).to_be_checked()
    expect(where).to_have_value("A poster at the library")
    carmen.close()

    # An admin: the email address on a profile, and the way out of the hub; the old address leads there.
    admin = walk("admin")
    admin.goto("/map")
    admin.tid("filter-name").fill("ortiz")
    expect(admin.page).to_have_url(URL + "/map?hours=any&name=ortiz")
    admin.tid("map-person").filter(has_text="Carmen Ortiz").get_by_test_id("map-person-name").click()
    expect(admin.tid("email")).to_have_text("carmen@seed.example")
    expect(admin.tid("take-out")).to_be_visible()
    expect(admin.tid("heard-from")).to_have_text("Heard about us through: Someone I know · A poster at the library")
    admin.shot("story-admin-profile")
    profile = admin.page.url[len(URL) :]
    admin.goto(profile.replace("/people/", "/p/"))
    expect(admin.page).to_have_url(URL + profile)
    # Whoever is not in the hub reads nobody's profile.
    outside = walk("rejected")
    outside.goto(profile)
    expect(outside.page).to_have_url(URL + "/apply")
    outside.close()
    # Resources: in its Edit, a new section with two resources, the second moved up; the page shows them.
    admin.goto("/resources")
    admin.tid("edit-resources").click()
    admin.tid("add-section").click()
    admin.page.locator("input[name=name]").fill("Fundraising")
    admin.tid("save").click()
    section = admin.tid("manage-section").filter(has_text="Fundraising")
    section.get_by_test_id("add-resource").click()
    admin.page.locator("input[name=title]").fill("Asking friends")
    admin.page.locator("input[name=url]").fill("https://example.com/docs/asking")
    admin.page.locator("input[name=description]").fill("How to ask, and for how much")
    admin.tid("save").click()
    section.get_by_test_id("add-resource").click()
    admin.page.locator("input[name=title]").fill("Grants we could apply for")
    admin.page.locator("input[name=url]").fill("/projects")
    admin.tid("save").click()
    section.get_by_test_id("manage-resource").last.get_by_test_id("move-up").click()
    expect(section.get_by_test_id("manage-resource").first).to_contain_text("Grants we could apply for")
    admin.shot("story-admin-resources-edit")
    admin.tid("back").click()
    group = admin.tid("resource-group").filter(has_text="Fundraising")
    expect(group.get_by_test_id("resource").first).to_contain_text("Grants we could apply for")
    expect(group.get_by_test_id("resource").first.locator("a")).to_have_attribute("href", "/projects")
    expect(group.get_by_test_id("resource").last).to_contain_text("How to ask, and for how much")
    admin.shot("story-admin-resources")
    admin.close()


def projects(browser, width, options, shots, errors, emails):
    """Projects, saved for real (P 14 to 16; Spec 14.2 to 14.7), on the seed as the story above left it."""

    def walk(state):
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(emails[state])
        return w

    # Joining a project with one click; a task for everyone marked done for her alone, and undone; another one done,
    # which her card then passes over for the first she has not done.
    new = walk("accepted")
    new.goto("/projects/meet-your-representative")
    new.tid("join").click()
    # Each task for everyone stands out while she has not done it (since 2026-12-10).
    expect(new.tid("task-everyone")).to_have_count(4)
    new.tid("task-everyone").first.get_by_role("link").click()
    expect(new.tid("how-to").get_by_role("link", name="the meeting guide")).to_be_visible()
    new.shot("projects-task-for-everyone")
    new.tid("mark-done").click()
    # Spec 21.3: "You did this" and Undo on the line Mark done stood on, the way to the next task below.
    expect(new.tid("done")).to_have_text("You did this")
    expect(new.tid("next-task")).to_contain_text("Ask for a meeting")
    new.shot("projects-task-done")
    new.tid("undo").click()
    expect(new.tid("mark-done")).to_be_visible()
    new.goto("/projects/meet-your-representative/4")
    new.tid("mark-done").click()
    expect(new.tid("done")).to_have_text("You did this")
    new.goto("/")
    expect(new.tid("yours").get_by_test_id("card-meet-your-representative").get_by_test_id("card-task")).to_have_text(
        "Your task: Read the resources"
    )
    expect(new.tid("join").get_by_test_id("card-meet-your-representative")).to_have_count(0)
    # Leave: out, with Join back on the page.
    new.goto("/projects/meet-your-representative")
    new.tid("leave").locator("summary").click()
    new.tid("leave-confirm").click()
    expect(new.tid("join")).to_be_visible()

    # A task for everyone's steps: each member ticks them for herself alone, which marks nothing done (rule 8; since
    # 2026-12-10). Of "Invite two friends" Laura ticked all three, Hannah the first.
    hannah = walk("month-end")
    hannah.goto("/projects/movie-night/6")
    expect(hannah.tid("task-step-done")).to_have_text(["Pick two friends"])
    hannah.tid("tick").nth(1).click()
    expect(hannah.page).to_have_url(URL + "/projects/movie-night/6#steps")
    expect(hannah.tid("task-step-done")).to_have_text(["Pick two friends", "Send each a photo of the poster"])
    expect(hannah.tid("mark-done")).to_be_visible()
    hannah.shot("projects-everyone-steps")
    hannah.close()

    # An application with the creator's questions; Withdraw takes it back.
    new.goto("/projects/t-shirts-and-stickers")
    new.tid("apply").click()
    expect(new.tid("answer")).to_have_count(2)
    for answer in new.tid("answer").all():
        answer.fill("I could take the orders.")
    new.tid("commit").check()
    new.tid("send-application").click()
    expect(new.tid("pending")).to_be_visible()
    expect(new.tid("page-head")).to_contain_text("Application sent")
    new.tid("withdraw").locator("summary").click()
    new.tid("withdraw-confirm").click()
    expect(new.tid("apply")).to_be_visible()

    # A project from a template (Spec 14.4), by "Use this template" on the template's page, which she finds on
    # Resources (the project ",get protest project template live on the hub", Spec 14 to 14.5): the form, with it
    # picked; its tasks come along with their how-tos, and it is unlisted, its creator's to invite people to.
    new.goto("/resources")
    new.tid("template").filter(has_text="Flyering").locator("h3 a").click()
    expect(new.page).to_have_url(URL + "/templates/template-flyering")
    # Its old address below /projects/, and its tasks' and their page's, lead here for good; a project that is no
    # template is found at its own address, not below /templates/, which alone leads to the templates on Resources
    # (since 2026-11-28).
    for old, to in (
        ("/projects/template-flyering", "/templates/template-flyering"),
        ("/projects/template-flyering/2", "/templates/template-flyering/2"),
        ("/projects/template-flyering/tasks", "/templates/template-flyering/tasks"),
        ("/projects/template-flyering/apply", "/templates/template-flyering"),
        ("/templates/movie-night", "/projects/movie-night"),
        ("/templates/movie-night/2", "/projects/movie-night/2"),
    ):
        moved = new.context.request.get(URL + old, max_redirects=0)
        assert (moved.status, moved.headers.get("location")) == (308, to), (old, moved.status, moved.headers)
    lead = new.context.request.get(URL + "/templates", max_redirects=0)
    assert (lead.status, lead.headers.get("location")) == (307, "/resources#templates"), lead.headers
    assert new.context.request.get(URL + "/templates/no-such-template").status == 404
    new.goto("/projects/template-flyering/2")
    expect(new.page).to_have_url(URL + "/templates/template-flyering/2")
    new.goto("/templates/template-flyering")
    new.tid("use-template").click()
    expect(new.page).to_have_url(URL + "/projects/new?template=template-flyering")
    expect(new.tid("template")).to_have_value("template-flyering")
    expect(new.page.locator("input[name=name]")).to_have_value("Flyering")
    new.page.locator("input[name=name]").fill("Flyers at the farmers market")
    new.tid("create").click()
    expect(new.page).to_have_url(URL + "/projects/flyers-at-the-farmers-market")
    expect(new.tid("tasks").locator("li")).to_have_count(4)
    expect(new.tid("invite")).to_be_visible()
    expect(new.tid("waits-for-approval")).to_have_count(0)
    # A task opens its page (Spec 14.1): claimed there, marked done, and not done again. Each she can claim says
    # "Claim" on its line, which opens its page as its title does, whose link lies over the whole line (the vault's
    # item "let several people claim one hub task and replace Open with a Claim button").
    expect(new.tid("task-unclaimed")).to_have_count(4)
    expect(new.tid("claim")).to_have_count(4)
    new.tid("claim").first.click(force=True)
    expect(new.page).to_have_url(URL + "/projects/flyers-at-the-farmers-market/1")
    expect(new.tid("how-to")).to_contain_text("Saturday mornings")
    # Its steps came along, none ticked, and no due date (Spec 17, 18 of the vault's project ",get protest project
    # template live on the hub").
    expect(new.tid("task-step")).to_have_count(2)
    expect(new.tid("task-step-done")).to_have_count(0)
    expect(new.tid("due")).to_have_count(0)
    new.tid("claim-task").click()
    expect(new.tid("task-people")).to_have_text("You")
    # Claimed, the page asks her once to book the time for it, with its address to paste, without the query (Matilda's
    # ask, the vault's item "prompt volunteers to book diary time when they claim a hub task").
    expect(new.page).to_have_url(URL + "/projects/flyers-at-the-farmers-market/1?taken=1")
    expect(new.tid("book-time")).to_contain_text("Book time for it in your calendar now")
    expect(new.tid("book-time-address")).to_have_text(URL + "/projects/flyers-at-the-farmers-market/1")
    new.shot("projects-task-taken")
    # Whoever has it ticks a step, which leads back to the steps, and unticks it; ticking marks nothing done.
    new.tid("tick").first.click()
    expect(new.page).to_have_url(URL + "/projects/flyers-at-the-farmers-market/1#steps")
    expect(new.tid("book-time")).to_have_count(0)
    expect(new.tid("task-step-done")).to_have_text("Walk past two places at the hour you would go")
    expect(new.tid("tick").first).to_have_attribute("aria-pressed", "true")
    expect(new.tid("mark-done")).to_be_visible()
    new.tid("tick").first.click()
    expect(new.tid("task-step-done")).to_have_count(0)
    # A step ticked while she writes where its result is keeps what she wrote, which it does not send (since
    # 2026-11-29: the steps are buttons of that field's form, and the page comes back with it).
    new.tid("result").fill("In our plan, under")
    new.tid("tick").first.click()
    expect(new.page).to_have_url(re.compile(r"/projects/flyers-at-the-farmers-market/1\?kept=[0-9a-f-]+#steps$"))
    expect(new.tid("task-step-done")).to_have_count(1)
    expect(new.tid("result")).to_have_value("In our plan, under")
    expect(new.tid("notice")).to_have_count(0)
    # Done takes where its result is (Spec 11 of the vault's project ",get protest project template live on the hub"):
    # without it the browser sends nothing.
    expect(new.tid("result")).to_have_attribute("required", "")
    new.tid("result").fill("In our plan, under Places: https://example.com/docs/our-plan")
    new.shot("projects-task-result")
    new.tid("mark-done").click()
    expect(new.tid("done")).to_have_text("Done")
    expect(new.tid("task-result").get_by_role("link")).to_have_attribute("href", "https://example.com/docs/our-plan")
    expect(new.tid("next-task")).to_contain_text("Make the flyer and print 50")
    new.shot("projects-task-done")
    # Not done again, its field keeps what she wrote.
    new.tid("undo").click()
    expect(new.tid("mark-done")).to_be_visible()
    expect(new.tid("result")).to_have_value(re.compile("under Places"))
    # Given back, beside Mark done, with what she wrote: unclaimed again, "Claim this task" where it stood (Spec 11.1
    # of the vault's project ",get protest project template live on the hub"), and what stood in the field there to
    # copy (since 2026-11-29); and claimed again.
    new.tid("give-back").click()
    expect(new.page).to_have_url(re.compile(r"/projects/flyers-at-the-farmers-market/1\?kept=[0-9a-f-]+$"))
    expect(new.tid("task-people")).to_have_text("Unclaimed")
    expect(new.tid("give-back")).to_have_count(0)
    expect(new.tid("kept-texts").locator("textarea")).to_have_value(re.compile("under Places"))
    new.shot("projects-task-given-back")
    new.tid("claim-task").click()
    expect(new.tid("give-back")).to_be_visible()
    new.tid("back").click()
    expect(new.tid("task-done")).to_have_count(0)
    expect(new.tid("tasks").locator("li").first).to_contain_text("You")
    # It stands in no list, and anyone in the hub who has its address opens it and joins.
    other = walk("member")
    other.goto("/projects/browse")
    expect(other.tid("card-flyers-at-the-farmers-market")).to_have_count(0)
    other.goto("/projects/flyers-at-the-farmers-market")
    expect(other.tid("invite")).to_have_count(0)
    other.tid("join").click()
    expect(other.tid("members").locator("li")).to_have_count(2)
    # A task he did stays his when he leaves, and he changes it no more: its page says Done, without Undo (rule 36).
    other.goto("/projects/flyers-at-the-farmers-market/2")
    other.tid("claim-task").click()
    other.tid("result").fill("Printed, in my bag for Saturday.")
    other.tid("mark-done").click()
    expect(other.tid("undo")).to_be_visible()
    other.goto("/projects/flyers-at-the-farmers-market")
    other.tid("leave").locator("summary").click()
    other.tid("leave-confirm").click()
    expect(other.tid("join")).to_be_visible()
    other.goto("/projects/flyers-at-the-farmers-market/2")
    expect(other.tid("task-people")).to_have_text("You")
    expect(other.tid("page-head")).to_contain_text("Done")
    expect(other.tid("task-actions")).to_have_count(0)
    other.shot("projects-task-done-left")
    other.close()
    # The hub's own lines in its channel (M 11), in the order they came: its creator joined as she created it, and
    # marked a task done, which "Undo" leaves; he joined, and marked his done, which leads to its page; leaving is
    # none.
    new.goto("/messages")
    new.tid("row").filter(has=new.tid("row-name").get_by_text("Flyers at the farmers market", exact=True)).click()
    hydrated(new.page)
    lines = new.page.locator("[data-testid=hub-joined], [data-testid=hub-done]")
    expect(lines).to_have_count(4)
    expect(lines.nth(0)).to_have_text(re.compile(r"^Carmen Ortiz joined from Albuquerque, NM\. "))
    expect(lines.nth(1)).to_have_text(re.compile(r"^Carmen Ortiz marked Pick a place and a time done\. "))
    expect(lines.nth(2)).to_have_text(re.compile(r" joined( from [^.]+)?\. "))
    expect(lines.nth(3)).to_have_text(re.compile(r" marked Make the flyer and print 50 done\. "))
    # Its way back leads to the channel it was opened from (`?back=`, since 2026-12-01).
    expect(lines.nth(3).get_by_role("link", name="Make the flyer and print 50")).to_have_attribute(
        "href", re.compile(r"^/projects/flyers-at-the-farmers-market/2\?back=%2Fmessages%2F[0-9a-f-]+$")
    )
    new.shot("projects-messages-lines")
    # Its request to be listed, from "Share with" in its Manage (since 2026-11-29, in place of "List it for everyone"
    # at the foot of its page, which has none); then "End project": a past project.
    new.goto("/projects/flyers-at-the-farmers-market")
    expect(new.tid("list")).to_have_count(0)
    new.tid("manage").click()
    expect(new.tid("share")).to_have_value("private")
    expect(new.tid("share").locator("option")).to_have_text(
        ["Only the people you invite", "Everyone (needs approval)"]
    )
    new.tid("share").select_option("listed")
    new.shot("projects-created-list")
    new.tid("save").click()
    expect(new.page).to_have_url(URL + "/projects/flyers-at-the-farmers-market")
    expect(new.tid("waits-for-approval")).to_be_visible()
    expect(new.tid("page-head")).to_contain_text("Waiting for approval")
    new.tid("manage").click()
    expect(new.tid("share")).to_be_disabled()
    expect(new.tid("share").locator("option")).to_have_text(["Everyone (needs approval)"])
    new.goto("/projects/flyers-at-the-farmers-market")
    new.tid("end").locator("summary").click()
    new.tid("end-done").click()
    expect(new.tid("page-head")).to_contain_text("Done")
    expect(new.tid("end")).to_have_count(0)
    new.shot("projects-ended")
    # Its tasks change no more; it stands among her past projects, and the page of all of them is the admins'.
    new.goto("/projects/flyers-at-the-farmers-market/1")
    expect(new.tid("task-actions")).to_have_count(0)
    new.goto("/")
    expect(new.tid("yours-past")).to_contain_text("Flyers at the farmers market · Done")
    expect(new.tid("yours").get_by_test_id("card-flyers-at-the-farmers-market")).to_have_count(0)
    assert new.context.request.get(URL + "/projects/past").status == 404
    # Shared with everyone, the request waits from the start, with how it is to be joined once listed, which "Create a
    # project" asks then: by application, here (rule 63; since 2026-12-10).
    new.goto("/projects/new")
    new.page.locator("input[name=name]").fill("Letters to the editor")
    new.tid("share").select_option("listed")
    new.tid("joining").get_by_text("By application").click()
    new.shot("projects-new-filled")
    new.tid("create").click()
    expect(new.tid("waits-for-approval")).to_be_visible()
    new.close()
    # A stream's old address leads to its new page (Spec 13.6).
    old = walk("active")
    old.goto("/s/get-started/2")
    expect(old.page).to_have_url(URL + "/projects/get-started/2")
    old.goto("/streams")
    expect(old.page).to_have_url(URL + "/projects/browse")
    old.close()
    # A team's project, created from its team's page (rule 65; since 2026-12-01): its page says how many of the team's
    # other members were emailed of it, Diane and Caleb of Comms.
    laura = walk("active")
    laura.goto("/teams/comms/new-project")
    laura.page.locator("input[name=name]").fill("Pitch the local papers")
    laura.tid("create").click()
    expect(laura.page).to_have_url(URL + "/projects/pitch-the-local-papers?emailed=2")
    expect(laura.tid("emailed-team")).to_have_text("Emailed 2 members of Comms team about the new project.")
    laura.shot("projects-new-in-a-team")
    laura.close()


def teams(browser, width, options, shots, errors, emails):
    """Teams, saved for real (P 17 to 19; Spec 14.7, 14.8, 15), on the seed as the pages above left it."""

    def walk(state):
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(emails[state])
        return w

    # The local circle nearby, joined with one click from the top of Teams: a team member, who joins none of its
    # projects by that; and Leave, after which Join stands on its page again.
    near = walk("accepted-nearby")
    # Its channel, which he reads before he is in it (rule 56; since 2026-12-06): Join where the box stands, which
    # leads back to it, now with the box; and Leave.
    near.goto(CHANNELS["asheville"])
    expect(near.tid("composer")).to_have_count(0)
    near.tid("join-channel").click()
    expect(near.page).to_have_url(URL + CHANNELS["asheville"])
    expect(near.tid("composer")).to_be_visible()
    expect(near.tid("join-to-write")).to_have_count(0)
    near.goto("/teams/asheville")
    near.tid("leave").locator("summary").click()
    near.tid("leave-confirm").click()
    expect(near.tid("size")).to_have_text("4 members")
    near.goto("/teams")
    near.tid("local").get_by_test_id("nearby").first.get_by_test_id("join").click()
    # Joined, the box that leads to its channel to introduce himself (Simon, 2026-12-06), which "Not now" closes.
    expect(near.page).to_have_url(URL + "/teams/asheville?hello=1")
    expect(near.tid("hello")).to_contain_text("Introduce yourself in the circle’s channel")
    expect(near.tid("hello-open")).to_have_attribute("href", CHANNELS["asheville"])
    near.shot("teams-joined-community-hello")
    near.tid("hello-not-now").click()
    expect(near.page).to_have_url(URL + "/teams/asheville")
    expect(near.tid("hello")).to_have_count(0)
    expect(near.tid("page-head")).to_contain_text("Team member")
    expect(near.tid("size")).to_have_text("5 members")
    expect(near.tid("projects").locator("h3")).to_have_text(["Movie night"])
    near.shot("teams-joined-community")
    near.goto("/")
    expect(near.tid("yours").get_by_test_id("card-movie-night")).to_have_count(0)
    near.goto("/teams/asheville")
    near.tid("leave").locator("summary").click()
    near.tid("leave-confirm").click()
    expect(near.tid("join")).to_be_visible()
    expect(near.tid("size")).to_have_text("4 members")
    # A local group's invite link (rule 52, since 2026-11-29), which no page shows: whoever opens it in the hub is
    # offered the group below the top bar, on every page, until they join it or say no.
    near.goto("/teams/asheville/invite")
    expect(near.page).to_have_url(URL + "/teams/asheville")
    expect(near.tid("group-invite")).to_have_text(re.compile("You’re invited to join Asheville circle."))
    near.shot("teams-group-invite")
    near.goto("/map")
    near.tid("group-invite-dismiss").click()
    expect(near.page).to_have_url(URL + "/map")
    expect(near.tid("group-invite")).to_have_count(0)
    near.goto("/teams/asheville/invite")
    near.tid("group-invite-join").click()
    expect(near.page).to_have_url(URL + "/teams/asheville?hello=1")
    expect(near.tid("page-head")).to_contain_text("Team member")
    expect(near.tid("group-invite")).to_have_count(0)
    expect(near.tid("invite")).to_have_count(0)
    # This time he opens the circle's channel from the box, where he writes.
    near.tid("hello-open").click()
    expect(near.page).to_have_url(URL + CHANNELS["asheville"])
    expect(near.tid("composer")).to_be_visible()
    near.goto("/teams/asheville")
    near.tid("leave").locator("summary").click()
    near.tid("leave-confirm").click()
    expect(near.tid("size")).to_have_text("4 members")
    expect(near.tid("group-invite")).to_have_count(0)
    near.close()

    # A local circle has no lead: each member edits its description and resources in its Manage, and Save leads
    # back to its page (Spec 14.1).
    member = walk("month-end")
    member.goto("/teams/asheville")
    member.tid("manage").click()
    expect(member.page).to_have_url(URL + "/manage/asheville")
    member.tid("markdown-hint").first.focus()
    expect(member.tid("markdown-basics").first).to_be_visible()
    member.page.locator("textarea[name=description]").fill(
        "For anyone in or near Asheville. We meet at the library on the first Monday of the month."
    )
    member.shot("teams-community-manage")
    member.tid("save").click()
    expect(member.page).to_have_url(URL + "/teams/asheville")
    expect(member.tid("about")).to_contain_text("first Monday of the month")
    # Its events too (rule 71; since 2026-12-10): one without a day, added from its page by "Add an event", which
    # stands there while it has none (since 2026-12-11), and whose form leads back there; the page shows it from then
    # on, and says to how many of the circle's other members it was emailed (rule 72; since 2026-12-11).
    member.tid("add-event").click()
    expect(member.page).to_have_url(URL + "/manage/asheville/event?from=page")
    member.page.locator("input[name=title]").fill("Library meeting")
    member.page.locator("input[name=time]").fill("First Mondays, 6 pm ET")
    member.page.locator("input[name=location]").fill("Pack Memorial Library")
    member.tid("save-event").click()
    expect(member.page).to_have_url(re.compile(re.escape(URL + "/teams/asheville?told=") + r"[1-9]\d*#events$"))
    expect(member.tid("emailed-event")).to_have_text(re.compile(r"^Emailed [1-9]\d* members? about the new event\.$"))
    expect(member.tid("event-when")).to_have_text(["First Mondays, 6 pm ET"])
    expect(member.tid("event-where")).to_have_text(["Pack Memorial Library"])
    member.shot("teams-community-event")
    member.tid("manage").click()
    expect(member.tid("manage-event")).to_have_text([re.compile("^Library meeting")])
    member.close()

    # Creating a local circle: named after its town, at its town's address, its creator a member like any
    # other.
    new = walk("accepted")
    new.goto("/teams")
    new.tid("create-community").click()
    expect(new.tid("page-head")).to_have_text("Start a local circle")
    new.tid("description").fill("For anyone in or near Albuquerque.")
    expect(new.tid("create")).to_have_text("Start local circle")
    new.tid("create").click()
    # Started, the same box as for whoever joins (Simon, 2026-12-06), which leads to its channel.
    expect(new.page).to_have_url(URL + "/teams/albuquerque?hello=1")
    expect(new.tid("hello")).to_contain_text("Introduce yourself in the circle’s channel")
    new.shot("teams-community-created-hello")
    new.tid("hello-open").click()
    expect(new.page).to_have_url(re.compile(r"/messages/[0-9a-f-]+$"))
    expect(new.tid("composer")).to_be_visible()
    expect(new.tid("channel-line")).to_have_text("Team · 1 member · Everyone in the hub can read it")
    new.goto("/teams/albuquerque")
    expect(new.tid("page-head")).to_contain_text("Albuquerque circle")
    expect(new.tid("page-head")).to_contain_text("Team member")
    expect(new.tid("page-head").locator("li").first).to_have_text("Local circle")
    expect(new.tid("place")).to_contain_text("Albuquerque, NM")
    # It comes with a project of its own made from the template that the admins picked for new local circles, hers
    # from here on (rule 67; since 2026-12-04).
    expect(new.tid("projects").locator("h3")).to_have_text(["Getting started with local organizing"])
    expect(new.tid("projects").locator("article")).to_contain_text("Joined")
    expect(new.tid("manage")).to_be_visible()
    new.shot("teams-community-created")
    # Whoever is in a local circle or a local group may start another one (Simon, 2026-12-08): Teams still offers it,
    # and its form opens.
    new.goto("/teams")
    expect(new.tid("yours").get_by_test_id("card-albuquerque")).to_contain_text("Team member")
    new.tid("create-community").click()
    expect(new.page).to_have_url(URL + "/teams/new")
    expect(new.tid("community-form")).to_be_visible()
    # A team project from a template: its tasks come along, and it stands on the team's page, never listed.
    new.goto("/teams/albuquerque")
    new.tid("create-project").click()
    new.tid("template").select_option("template-tabling")
    new.tid("create").click()
    expect(new.page).to_have_url(URL + "/projects/tabling")
    expect(new.tid("team")).to_have_text("Albuquerque circle")
    expect(new.tid("tasks").locator("li")).to_have_count(5)
    expect(new.tid("invite")).to_have_count(0)
    # Its link back leads to its team (Spec 21.3).
    expect(new.tid("back")).to_have_text("Albuquerque circle")
    new.tid("back").click()
    expect(new.tid("card-tabling")).to_contain_text("Joined")
    # Its application to become a local group: who would lead, and what it has done; then it waits.
    new.tid("become-group").click()
    new.tid("lead").get_by_text("Carmen Ortiz").click()
    new.tid("answer").fill("We ran a table at the growers’ market twice.")
    new.shot("teams-become-a-group")
    new.tid("send-application").click()
    expect(new.page).to_have_url(URL + "/teams/albuquerque")
    expect(new.tid("becoming")).to_be_visible()
    expect(new.tid("become-group")).to_have_count(0)

    # An application to a team: from its invite link (rule 52), which offers a national team with the way to its
    # application, and is done with once that is sent; withdrawn, and sent again from the team's page.
    new.goto("/teams/comms/invite")
    expect(new.page).to_have_url(URL + "/teams/comms")
    expect(new.tid("group-invite")).to_have_text(re.compile("You’re invited to join Comms team."))
    expect(new.tid("group-invite-join")).to_have_count(0)
    new.shot("teams-team-invite")
    new.tid("group-invite-apply").click()
    expect(new.page).to_have_url(URL + "/teams/comms/apply")
    new.tid("application-text").fill("I write for a living.")
    new.tid("send-application").click()
    expect(new.page).to_have_url(URL + "/teams/comms")
    expect(new.tid("page-head")).to_contain_text("Application sent")
    expect(new.tid("group-invite")).to_have_count(0)
    new.tid("withdraw").locator("summary").click()
    new.tid("withdraw-confirm").click()
    expect(new.tid("apply")).to_be_visible()
    expect(new.tid("group-invite")).to_have_count(0)
    new.tid("apply").click()
    new.tid("application-text").fill("I write for a living, and I’d like to edit.")
    new.tid("send-application").click()
    expect(new.tid("pending")).to_contain_text("Diane usually reviews")
    # Begun on the page of one of its roles, it says which (rule 73; since 2026-12-14), and the team's lead reads it first.
    new.tid("withdraw").locator("summary").click()
    new.tid("withdraw-confirm").click()
    new.tid("open-roles").get_by_role("link", name="View & apply: Designer").click()
    expect(new.page).to_have_url(URL + "/teams/comms/roles/comms-designer")
    new.tid("apply").click()
    expect(new.page).to_have_url(URL + "/teams/comms/apply?role=comms-designer")
    new.tid("application-text").fill("I lay out our parish bulletin.")
    new.tid("send-application").click()
    expect(new.page).to_have_url(URL + "/teams/comms")
    new.goto("/teams/comms/roles/comms-designer")
    expect(new.tid("page-head")).to_contain_text("Application sent")
    expect(new.tid("apply")).to_have_count(0)
    new.shot("teams-role-of-a-team-applied-to")
    admin = walk("admin")
    admin.goto("/manage/comms")
    carmens = admin.tid("application").filter(has_text="Carmen Ortiz")
    expect(carmens.get_by_test_id("application-answer")).to_have_text("RoleDesigner")
    expect(carmens.get_by_test_id("application-text")).to_have_text("I lay out our parish bulletin.")
    # Of a team that anybody joins, a role's page joins it with one click and stands there again, to claim the role.
    # Whoever leaves the team has none of its roles any more.
    admin.goto("/manage/madison/role")
    admin.page.locator("input[name=name]").fill("Greeter")
    admin.tid("save-role").click()
    expect(admin.tid("manage-role")).to_have_count(3)
    new.goto("/teams/madison")
    new.tid("open-roles").get_by_role("link", name="View & join: Greeter").click()
    expect(new.tid("holders")).to_have_text("Open")
    greeter = new.page.url
    expect(new.tid("join")).to_have_text("Join the team")
    new.shot("teams-role-of-a-group-to-join")
    new.tid("join").click()
    expect(new.tid("claim-role")).to_be_visible()
    expect(new.page).to_have_url(greeter)
    new.tid("claim-role").click()
    expect(new.tid("holders")).to_have_text("Carmen Ortiz")
    new.tid("back").click()
    expect(new.tid("open-roles")).to_have_count(0)
    new.tid("leave").locator("summary").click()
    new.tid("leave-confirm").click()
    expect(new.tid("join")).to_be_visible()
    admin.goto(greeter.removeprefix(URL))
    expect(admin.tid("holders")).to_have_text("Open")
    admin.tid("edit").click()
    admin.tid("remove").locator("summary").click()
    admin.tid("remove-confirm").click()
    expect(admin.tid("manage-role")).to_have_count(2)
    admin.close()
    # Applying to lead a local group, naming the local circle she is in (Spec 15): sent, the page says so in the
    # form's place; Withdraw brings the form back.
    new.goto("/teams")
    new.tid("lead").click()
    expect(new.tid("answer")).to_have_count(6)
    for answer in new.tid("answer").all()[:5]:
        answer.fill("Albuquerque, with two neighbors.")
    expect(new.tid("community").locator("option")).to_have_text(["None", "Albuquerque circle"])
    new.tid("community").select_option(label="Albuquerque circle")
    new.shot("teams-lead-form")
    new.tid("send-application").click()
    expect(new.page).to_have_url(URL + "/teams/lead")
    expect(new.tid("page-head")).to_contain_text("Application sent")
    expect(new.tid("apply-form")).to_have_count(0)
    new.shot("teams-lead-sent")
    new.tid("withdraw").locator("summary").click()
    new.tid("withdraw-confirm").click()
    expect(new.tid("apply-form")).to_be_visible()
    new.close()

    # A team's member and its roles (rule 73; since 2026-12-14): one claimed with one click, which is theirs from then
    # on and open no more, and which the team's channel says; given back, it is open again.
    claims = walk("active")
    claims.goto("/teams/comms")
    claims.tid("open-roles").get_by_role("link", name="View & claim: Designer").click()
    claims.tid("claim-role").click()
    expect(claims.tid("page-head")).to_contain_text("Your role")
    expect(claims.page).to_have_url(URL + "/teams/comms/roles/comms-designer")
    expect(claims.tid("holders")).to_have_text("Laura Whitfield")
    claims.shot("teams-role-claimed")
    claims.tid("back").click()
    expect(claims.tid("open-roles").locator("h3")).to_have_text(["Newsletter editor", "Social media manager"])
    expect(claims.tid("members").locator("li").filter(has_text="Laura Whitfield")).to_contain_text(
        "Designer, Newsletter editor"
    )
    claims.goto(CHANNELS["comms"])
    expect(claims.tid("hub-role_claimed").last).to_contain_text("Laura Whitfield claimed the role Designer.")
    claims.shot("teams-role-claimed-in-channel")
    claims.goto("/teams/comms/roles/comms-designer")
    claims.tid("give-role-back").locator("summary").click()
    claims.shot("teams-role-give-back")
    claims.tid("give-role-back-confirm").click()
    expect(claims.tid("claim-role")).to_be_visible()
    expect(claims.tid("holders")).to_have_text("Open")
    claims.goto(CHANNELS["comms"])
    expect(claims.tid("hub-role_given_back").last).to_contain_text("Laura Whitfield gave the role Designer back.")
    # One that is by application: hers withdrawn, and sent again.
    claims.goto("/teams/comms/roles/comms-social-media-manager")
    claims.tid("withdraw").locator("summary").click()
    claims.tid("withdraw-confirm").click()
    claims.tid("apply-for-role").click()
    expect(claims.page).to_have_url(URL + "/teams/comms/roles/comms-social-media-manager/apply")
    expect(claims.tid("back")).to_have_text("Social media manager")
    expect(claims.tid("page-head").locator("h1")).to_have_text("Apply for this role")
    # Its one question names the team's lead, and may stay empty (Simon, 2026-12-14).
    expect(claims.page.locator("[data-field=text] label")).to_have_text("Anything you’d like Diane to know? (optional)")
    claims.shot("teams-role-apply")
    claims.tid("application-text").fill("I run our school’s accounts and answer every parent who writes.")
    claims.tid("send-application").click()
    expect(claims.page).to_have_url(URL + "/teams/comms/roles/comms-social-media-manager")
    expect(claims.tid("pending")).to_contain_text("Diane usually reviews")
    # Sent, its form opens no more.
    claims.goto("/teams/comms/roles/comms-social-media-manager/apply")
    expect(claims.page).to_have_url(URL + "/teams/comms/roles/comms-social-media-manager")
    claims.close()

    # A local group is joined with one click too, as a local circle is: a team member at once, with no
    # application for its lead to decide (since 2026-11-28; a trial team member comes from a national team's
    # application: `manage`).
    applicant = walk("direct-link")
    applicant.goto("/teams")
    applicant.tid("local").get_by_test_id("nearby").first.get_by_test_id("join").click()
    expect(applicant.page).to_have_url(URL + "/teams/greenville")
    expect(applicant.tid("page-head")).to_contain_text("Team member")
    expect(applicant.tid("page-head")).not_to_contain_text("Trial team member")
    expect(applicant.tid("members")).to_contain_text("Isaac Brennan")
    expect(applicant.tid("members")).not_to_contain_text("trial team member")
    expect(applicant.tid("create-project")).to_be_visible()
    expect(applicant.tid("card-saturday-market-table")).to_be_visible()
    applicant.shot("teams-joined-established-group")
    lead = walk("group-lead")
    lead.goto("/teams/greenville")
    expect(lead.tid("manage").get_by_test_id("waiting")).to_have_count(0)
    lead.tid("manage").click()
    expect(lead.tid("application")).to_have_count(0)
    expect(lead.tid("manage-member").filter(has_text="Isaac Brennan")).to_be_visible()
    lead.close()
    # In a local group now: Teams has "Join a local group or circle".
    applicant.goto("/teams")
    expect(applicant.tid("local").locator("h2")).to_have_text("Join a local group or circle")
    # A local group's old address leads to its new page, and so do the others of before v2 (Spec 13.6).
    applicant.goto("/g/greenville")
    expect(applicant.page).to_have_url(URL + "/teams/greenville")
    applicant.goto("/groups")
    expect(applicant.page).to_have_url(URL + "/teams/local")
    applicant.goto("/v/start-a-local-group")
    expect(applicant.page).to_have_url(URL + "/teams/lead")
    applicant.goto("/vacancies")
    expect(applicant.page).to_have_url(URL + "/teams")
    # An apply page's address of before v2, and the onboarding's.
    applicant.goto("/apply/comms")
    expect(applicant.page).to_have_url(URL + "/teams/comms/apply")
    applicant.goto("/welcome")
    expect(applicant.page).to_have_url(URL + "/apply")
    applicant.close()


def manage(browser, width, options, shots, errors, emails):
    """Manage and the admins' screens, saved for real (Spec 14.1, 15, 18, 19), on the seed as the stories left it."""

    def walk(state):
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(emails[state])
        return w

    # A project's creator: its tasks, each in a form of its own (Spec 14.1). One added with its how-to and given
    # to a member; one changed, given away and done; one opened again; one removed. Opening a form saves Manage's.
    creator = walk("creator")
    creator.goto("/manage/t-shirts-and-stickers")
    creator.page.locator("input[name=commitment]").fill("A few hours, in all")
    creator.tid("add-task").click()
    expect(creator.page).to_have_url(URL + "/manage/t-shirts-and-stickers/task")
    expect(creator.tid("task-done")).to_have_count(0)
    creator.page.locator("input[name=title]").fill("Order 50 stickers")
    # Several people can claim it, of whom she gives it to one (the vault's item "let several people claim one hub task
    # and replace Open with a Claim button").
    expect(creator.tid("task-who").get_by_label("One person")).to_be_checked()
    creator.tid("task-who").get_by_text("Several people").click()
    expect(creator.tid("task-people-field").locator("label")).to_have_text(["Mei Zhao", "Priya Raman"])
    creator.tid("task-people-field").get_by_label("Priya Raman").check()
    # Its due date and its steps, one to a line (Spec 17, 18 of the vault's project ",get protest project template
    # live on the hub").
    due = date.today() + timedelta(days=7)
    due_label = "Due " + due.strftime("%a, %b ") + str(due.day)
    creator.page.locator("input[name=due]").fill(due.isoformat())
    creator.tid("task-body").fill("From the shop with the best price in [the list](https://example.com/docs/print-shops).")
    creator.tid("task-steps-field").fill("Pick the design\n\nOrder them from the cheaper shop")
    # Above them, how they are read and what a step is to whoever has the task (since 2026-11-29).
    expect(creator.tid("steps-note")).to_have_text(
        "One to a line. Ticking them doesn’t mark the task done, and on a task for everyone each person ticks their"
        " own."
    )
    creator.shot("manage-task-form")
    creator.tid("save-task").click()
    expect(creator.page).to_have_url(URL + "/manage/t-shirts-and-stickers#tasks")
    expect(creator.page.locator("input[name=commitment]")).to_have_value("A few hours, in all")
    tasks = creator.tid("manage-task")
    expect(tasks).to_have_count(4)
    expect(tasks.last).to_contain_text("Order 50 stickers")
    expect(tasks.last.get_by_test_id("task-facts")).to_have_text(
        "Priya Raman · Several people can claim it · " + due_label
    )
    # Whoever manages the project ticks a task's steps on its page too, which marks nothing done.
    creator.goto("/projects/t-shirts-and-stickers/4")
    expect(creator.tid("due")).to_have_text(due_label)
    expect(creator.tid("task-step")).to_have_text(["Pick the design", "Order them from the cheaper shop"])
    creator.tid("tick").first.click()
    expect(creator.page).to_have_url(URL + "/projects/t-shirts-and-stickers/4#steps")
    expect(creator.tid("task-step-done")).to_have_text("Pick the design")
    expect(creator.tid("task-people")).to_have_text("Priya Raman")
    # Several people can claim it: she may too, beside Priya.
    expect(creator.tid("claim-task")).to_be_visible()
    expect(creator.tid("page-head")).not_to_contain_text("Done")
    creator.shot("project-task-steps")
    # Its form shows the steps as they were written, and keeps the tick of a line that stays.
    creator.tid("edit").click()
    expect(creator.tid("task-steps-field")).to_have_value("Pick the design\nOrder them from the cheaper shop")
    expect(creator.page.locator("input[name=due]")).to_have_value(due.isoformat())
    # A save that the hub refuses gives back what was typed (the vault's item "keep what was typed when a hub form refuses
    # a save"): here the project has ended while the form stood open, so the form cannot be shown again, and what was
    # typed stands to copy. A step is as long as it is written (since 2026-11-29: before, 200 characters at most).
    long_step = "Ask " + "the shop " * 30 + "for a quote, and the price of a second run"
    how_to = "From the cheaper shop, once both have answered."
    # What one Save cannot take (1 MB, Next's limit on a request) stays in the form, saying so, and nothing is sent.
    creator.tid("task-body").evaluate("(field) => { field.value = 'word '.repeat(220000) }")
    creator.tid("save-task").click()
    expect(creator.tid("task-form").get_by_test_id("too-much")).to_contain_text("this form holds 1.1 MB")
    expect(creator.page).to_have_url(re.compile(r"/manage/t-shirts-and-stickers/task\?id=[^&]+$"))
    assert len(creator.tid("task-body").input_value()) == 1_100_000
    creator.tid("task-body").fill(how_to)
    creator.tid("task-steps-field").fill("Pick the design\n" + long_step)
    other = creator.context.new_page()
    other.goto(URL + "/manage/t-shirts-and-stickers")
    hydrated(other)
    other.get_by_test_id("end").locator("summary").click()
    other.get_by_test_id("end-done").click()
    expect(other.get_by_test_id("ended")).to_contain_text("Done")
    creator.tid("save-task").click()
    expect(creator.page).to_have_url(re.compile(r"/manage/t-shirts-and-stickers/task\?id=[^&]+&kept="))
    expect(creator.tid("notice")).to_contain_text("Nothing was saved.")
    expect(creator.tid("refused")).to_have_text("The project has ended.")
    texts = creator.tid("kept-texts")
    expect(texts.locator("textarea[name=body]")).to_have_value(how_to)
    expect(texts.locator("textarea[name=steps]")).to_have_value("Pick the design\n" + long_step)
    creator.shot("manage-task-not-saved")
    other.get_by_test_id("reopen").click()
    expect(other.get_by_test_id("end")).to_be_visible()
    other.close()
    # Open again, the same is saved, the long step whole.
    creator.goto("/projects/t-shirts-and-stickers/4")
    creator.tid("edit").click()
    creator.tid("task-body").fill(how_to)
    creator.tid("task-steps-field").fill("Pick the design\n" + long_step)
    creator.tid("save-task").click()
    expect(creator.page).to_have_url(URL + "/projects/t-shirts-and-stickers/4")
    expect(creator.tid("how-to")).to_have_text(how_to)
    expect(creator.tid("task-step")).to_have_text([long_step])
    creator.tid("edit").click()
    creator.tid("task-steps-field").fill("Pick the design\nAsk Priya which shop\nOrder them from the cheaper shop")
    creator.tid("save-task").click()
    expect(creator.page).to_have_url(URL + "/projects/t-shirts-and-stickers/4")
    expect(creator.tid("task-step-done")).to_have_text("Pick the design")
    expect(creator.tid("task-step")).to_have_count(2)
    creator.goto("/manage/t-shirts-and-stickers")
    tasks.nth(2).get_by_test_id("open-task").click()
    expect(creator.page).to_have_url(re.compile(r"/manage/t-shirts-and-stickers/task\?id="))
    creator.page.locator("input[name=title]").fill("Set up the order form for the local teams")
    creator.tid("task-people-field").get_by_label("Mei Zhao").check()
    creator.tid("save-task").click()
    # A task that was changed is shown on its page.
    expect(creator.page).to_have_url(URL + "/projects/t-shirts-and-stickers/3")
    expect(creator.tid("page-head")).to_contain_text("Set up the order form for the local teams")
    expect(creator.tid("task-people")).to_have_text("You")
    expect(creator.tid("how-to")).to_contain_text("Print shops and prices")
    creator.tid("edit").click()
    creator.tid("task-done").check()
    creator.tid("save-task").click()
    expect(creator.tid("done")).to_have_text("Done")
    creator.goto("/manage/t-shirts-and-stickers")
    tasks.first.get_by_test_id("open-task").click()
    expect(creator.tid("task-result-field")).to_have_value(re.compile(r"\[Print shops and prices\]"))
    creator.shot("manage-task-form-done")
    creator.tid("task-done").uncheck()
    creator.tid("save-task").click()
    creator.goto("/manage/t-shirts-and-stickers")
    tasks.last.get_by_test_id("open-task").click()
    expect(creator.page).to_have_url(re.compile(r"/task\?id="))
    creator.tid("remove").locator("summary").click()
    creator.tid("remove-confirm").click()
    expect(creator.page).to_have_url(URL + "/manage/t-shirts-and-stickers#tasks")
    expect(tasks).to_have_count(3)
    expect(tasks.locator("[data-testid=task-facts]")).to_have_text(["Mei Zhao", "Priya Raman", "Mei Zhao · Done"])
    # A task moves up and down (Spec 22 of the vault's project ",get protest project template live on the hub"); at
    # either end of the list its arrow does nothing.
    expect(tasks.first.get_by_test_id("move-up")).to_be_disabled()
    expect(tasks.last.get_by_test_id("move-down")).to_be_disabled()
    tasks.last.get_by_test_id("move-up").click()
    expect(creator.page).to_have_url(URL + "/manage/t-shirts-and-stickers#tasks")
    expect(tasks.locator("[data-testid=task-facts]")).to_have_text(["Mei Zhao", "Mei Zhao · Done", "Priya Raman"])
    creator.shot("manage-tasks-moved")
    tasks.nth(1).get_by_test_id("move-down").click()
    expect(tasks.locator("[data-testid=task-facts]")).to_have_text(["Mei Zhao", "Priya Raman", "Mei Zhao · Done"])
    creator.goto("/projects/t-shirts-and-stickers")
    expect(creator.tid("task-done")).to_have_count(1)
    expect(creator.tid("tasks")).to_contain_text("Set up the order form for the local teams")
    # Mark done in the list, without its form: done, and back to the list.
    expect(creator.tid("list-mark-done")).to_have_count(2)
    creator.tid("tasks").locator("li").nth(1).get_by_test_id("list-mark-done").click()
    expect(creator.page).to_have_url(URL + "/projects/t-shirts-and-stickers#tasks")
    expect(creator.tid("task-done")).to_have_count(2)
    expect(creator.tid("list-mark-done")).to_have_count(1)
    creator.shot("project-list-mark-done")
    # An application accepted, with what was typed into the form at that moment kept.
    creator.tid("manage").click()
    creator.page.locator("input[name=commitment]").fill("A few evenings")
    creator.tid("application").filter(has_text="Curtis Odom").get_by_test_id("accept").click()
    expect(creator.tid("decided-application").filter(has_text="Curtis Odom")).to_contain_text("Accepted")
    expect(creator.page.locator("input[name=commitment]")).to_have_value("A few evenings")
    expect(creator.tid("manage-member")).to_have_count(3)
    # A member made a manager, who manages the project as its creator does, and taken back (Spec 20 of the vault's
    # project ",get protest project template live on the hub"). Its creator is none: she manages it.
    priya = creator.tid("manage-member").filter(has_text="Priya Raman")
    expect(creator.tid("manage-member").filter(has_text="Mei Zhao").get_by_test_id("make-manager")).to_have_count(0)
    priya.get_by_test_id("make-manager").click()
    expect(creator.page).to_have_url(URL + "/manage/t-shirts-and-stickers#members")
    expect(priya.get_by_test_id("member-manager")).to_be_visible()
    expect(creator.page.locator("input[name=commitment]")).to_have_value("A few evenings")
    creator.shot("manage-manager")
    manager = walk("manager")
    manager.goto("/projects/t-shirts-and-stickers")
    manager.tid("manage").click()
    expect(manager.page).to_have_url(URL + "/manage/t-shirts-and-stickers")
    expect(manager.tid("application").filter(has_text="Tasha Greene")).to_be_visible()
    expect(manager.tid("admin")).to_have_count(0)
    priya.get_by_test_id("take-back-manager").click()
    expect(priya.get_by_test_id("member-manager")).to_have_count(0)
    manager.goto("/projects/t-shirts-and-stickers")
    expect(manager.tid("manage")).to_have_count(0)
    # Whoever takes it back from themselves manages it no more, and is led to its page.
    manager.goto("/manage/movie-night")
    manager.tid("manage-member").filter(has_text="Priya Raman").get_by_test_id("take-back-manager").click()
    expect(manager.page).to_have_url(URL + "/projects/movie-night")
    expect(manager.tid("manage")).to_have_count(0)
    manager.close()
    # "End project", and the way back.
    creator.tid("end").locator("summary").click()
    creator.tid("end-done").click()
    expect(creator.tid("ended")).to_contain_text("Done")
    expect(creator.tid("manage-tasks")).to_have_count(0)
    creator.shot("manage-ended")
    creator.goto("/")
    expect(creator.tid("yours-past")).to_contain_text("T-shirts and stickers · Done")
    creator.goto("/projects/t-shirts-and-stickers")
    expect(creator.tid("tasks").locator("li")).to_have_count(3)
    expect(creator.tid("add-task")).to_have_count(0)
    expect(creator.tid("list-mark-done")).to_have_count(0)
    creator.goto("/manage/t-shirts-and-stickers")
    creator.tid("reopen").click()
    expect(creator.tid("end")).to_be_visible()
    expect(creator.tid("manage-task")).to_have_count(3)
    creator.goto("/projects/t-shirts-and-stickers")
    expect(creator.tid("page-head")).not_to_contain_text("Done")
    creator.close()

    # A team's lead: "Make team member"; an application accepted makes a trial team member; Remove; and a task of
    # a team's project given to a member.
    lead = walk("team-lead")
    lead.goto("/manage/community-engagement")
    lead.tid("make-member").click()
    expect(lead.page).to_have_url(URL + "/manage/community-engagement#members")
    expect(lead.tid("member-trial")).to_have_count(0)
    expect(lead.tid("make-member")).to_have_count(0)
    lead.tid("application").filter(has_text="Laura Whitfield").get_by_test_id("accept").click()
    laura = lead.tid("manage-member").filter(has_text="Laura Whitfield")
    expect(laura.get_by_test_id("member-trial")).to_be_visible()
    lead.shot("manage-team-members")
    tasha = lead.tid("manage-member").filter(has_text="Tasha Greene")
    tasha.get_by_test_id("remove-member").locator("summary").click()
    tasha.get_by_test_id("remove-member-confirm").click()
    expect(lead.tid("manage-member")).to_have_count(3)
    lead.goto("/teams/community-engagement")
    expect(lead.tid("members").locator("li")).to_have_text(
        [re.compile("Alicia Moreno · lead"), re.compile("Nadia Haddad$"), re.compile("Laura Whitfield · trial team member")]
    )
    # A team's roles (rule 53; the vault's item "create a role feature within Teams in the hub"): its lead adds one in
    # its Manage, in a form of its own, as a task has one, and gives it to two of the team's members.
    lead.tid("manage").click()
    lead.tid("add-role").click()
    expect(lead.page).to_have_url(URL + "/manage/community-engagement/role")
    expect(lead.tid("role-holders").locator("label")).to_have_text(
        ["Alicia Moreno · lead", "Laura Whitfield · trial team member", "Nadia Haddad"]
    )
    lead.page.locator("input[name=name]").fill("Welcome call host")
    lead.tid("role-description").fill(
        "## About the role\n\nHosts the weekly welcome call.\n\n## Reports to\n\nAlicia Moreno."
    )
    lead.tid("role-holders").get_by_label("Laura Whitfield").check()
    lead.tid("role-holders").get_by_label("Nadia Haddad").check()
    lead.shot("manage-role-form")
    lead.tid("save-role").click()
    expect(lead.page).to_have_url(URL + "/manage/community-engagement#roles")
    expect(lead.tid("manage-role").get_by_test_id("open-role")).to_have_text(["Welcome call host"])
    expect(lead.tid("role-facts")).to_have_text(["Laura Whitfield, Nadia Haddad"])
    lead.shot("manage-roles")
    # The team's page has it beside each of its holders, who stand together after the lead, by name, a trial team
    # member among them; and its own page is one click from there.
    lead.goto("/teams/community-engagement")
    expect(lead.tid("members").locator("li")).to_have_text(
        [
            re.compile("Alicia Moreno · lead$"),
            re.compile("Laura Whitfield · trial team member · Welcome call host$"),
            re.compile("Nadia Haddad · Welcome call host$"),
        ]
    )
    expect(lead.tid("open-roles")).to_have_count(0)
    lead.shot("team-roles")
    lead.tid("members").get_by_test_id("role").first.click()
    expect(lead.page).to_have_url(re.compile(r"/teams/community-engagement/roles/[0-9a-f-]{36}$"))
    role_page = lead.page.url
    expect(lead.tid("page-head").locator("h1")).to_have_text("Welcome call host")
    expect(lead.tid("holders").locator("a")).to_have_text(["Laura Whitfield", "Nadia Haddad"])
    expect(lead.tid("role-text").locator("h3")).to_have_text(["About the role", "Reports to"])
    # Edit, on its page, opens its form, whose crumb, Cancel and Save lead back there. Taken from both, it is open: on
    # its page, and among the team's open roles.
    lead.tid("edit").click()
    expect(lead.tid("page-head")).to_contain_text("Edit role")
    expect(lead.tid("back")).to_have_text("Welcome call host")
    lead.page.get_by_role("link", name="Cancel").click()
    expect(lead.page).to_have_url(role_page)
    # Ticked "Show as an open role even if someone already holds it" (the vault's item "let several people share a role
    # of a hub team"), it stands among the team's open roles while they hold it, its card naming them.
    lead.tid("edit").click()
    expect(lead.tid("role-several")).not_to_be_checked()
    lead.tid("role-several").check()
    lead.tid("save-role").click()
    expect(lead.page).to_have_url(role_page)
    expect(lead.tid("holders")).to_have_text("Laura Whitfield, Nadia Haddad · Open")
    lead.tid("back").click()
    open_roles = lead.tid("open-roles").get_by_test_id("role")
    expect(open_roles.locator("h3")).to_have_text(["Welcome call host"])
    expect(open_roles.locator("p")).to_have_text(["Laura Whitfield, Nadia Haddad"])
    lead.shot("team-role-open-to-more")
    lead.goto(role_page.removeprefix(URL))
    lead.tid("edit").click()
    lead.tid("role-holders").get_by_label("Laura Whitfield").uncheck()
    lead.tid("role-holders").get_by_label("Nadia Haddad").uncheck()
    lead.tid("save-role").click()
    expect(lead.page).to_have_url(role_page)
    expect(lead.tid("holders")).to_have_text("Open")
    lead.shot("role-open")
    lead.tid("back").click()
    expect(lead.page).to_have_url(URL + "/teams/community-engagement")
    expect(lead.tid("open-roles").locator("h3")).to_have_text(["Welcome call host"])
    expect(lead.tid("members").locator("li").get_by_test_id("role")).to_have_count(0)
    lead.shot("team-open-role")
    # By application (rule 73; since 2026-12-14): set in its form; a member applies, and their application stands in
    # Manage with the role, where the lead accepts it: they hold the role, and it waits no more.
    lead.goto(role_page.removeprefix(URL))
    expect(lead.tid("claim-role")).to_be_visible()
    lead.tid("edit").click()
    lead.tid("role-get").get_by_text("By application").click()
    lead.tid("save-role").click()
    expect(lead.page).to_have_url(role_page)
    # Whoever manages the team claims it all the same, and reads there that others apply for it.
    expect(lead.tid("claim-role")).to_be_visible()
    expect(lead.tid("holders")).to_have_text("Open, by application")
    applies = Walk(browser, width, options, shots, errors)
    applies.sign_in(emails["active"])
    applies.goto(role_page.removeprefix(URL))
    # Sent without a word, it is decided like any other, and has no empty line in Manage; rejected, she applies again.
    applies.tid("apply-for-role").click()
    applies.tid("send-application").click()
    expect(applies.page).to_have_url(role_page)
    expect(applies.tid("pending")).to_contain_text("Alicia usually reviews")
    lead.goto("/teams/community-engagement")
    lead.tid("manage").click()
    asked = lead.tid("application").filter(has_text="Laura Whitfield")
    expect(asked.get_by_test_id("for-role")).to_have_text("Welcome call host")
    expect(asked.get_by_test_id("application-text")).to_have_count(0)
    lead.shot("manage-role-application-without-a-text")
    asked.get_by_test_id("reject").click()
    expect(asked).to_have_count(0)
    applies.goto(role_page.removeprefix(URL))
    applies.tid("apply-for-role").click()
    applies.tid("application-text").fill("I could host every other week.")
    applies.tid("send-application").click()
    expect(applies.page).to_have_url(role_page)
    lead.goto("/manage/community-engagement")
    expect(asked.get_by_test_id("application-text")).to_have_text("I could host every other week.")
    lead.shot("manage-role-application")
    asked.get_by_test_id("accept").click()
    expect(lead.page).to_have_url(URL + "/manage/community-engagement#applications")
    expect(asked).to_have_count(0)
    expect(lead.tid("role-facts")).to_have_text(["Laura Whitfield · Open, by application"])
    applies.goto(role_page.removeprefix(URL))
    expect(applies.tid("page-head")).to_contain_text("Your role")
    applies.tid("give-role-back").locator("summary").click()
    applies.tid("give-role-back-confirm").click()
    expect(applies.tid("apply-for-role")).to_be_visible()
    applies.close()
    lead.goto("/teams/community-engagement")
    # Remove, in its form: back to Manage's roles, and the role is gone.
    lead.tid("open-roles").locator("h3 a").click()
    lead.tid("edit").click()
    lead.tid("remove").locator("summary").click()
    expect(lead.tid("remove-what")).to_have_text("“Welcome call host”. It can’t be undone.")
    lead.tid("remove-confirm").click()
    expect(lead.page).to_have_url(URL + "/manage/community-engagement#roles")
    expect(lead.tid("manage-role")).to_have_count(0)
    lead.goto("/manage/welcome-calls")
    lead.tid("manage-task").last.get_by_test_id("open-task").click()
    expect(lead.tid("task-people-field").locator("label")).to_have_text(["Alicia Moreno", "Nadia Haddad"])
    lead.tid("task-people-field").get_by_label("Nadia Haddad").check()
    lead.tid("save-task").click()
    expect(lead.page).to_have_url(URL + "/projects/welcome-calls/3")
    expect(lead.tid("task-people")).to_have_text("Nadia Haddad")
    lead.tid("back").click()
    expect(lead.tid("task-unclaimed")).to_have_count(0)
    lead.close()

    # An admin's one list: a request to list a project, accepted; a local circle's application to become a
    # local group, accepted; an application to lead one, accepted. Each leaves the list, and nothing there undoes it
    # (Spec 19).
    admin = walk("admin")
    admin.goto("/applications")
    listing = admin.tid("listing-request").filter(has_text="A talk for churches and civic clubs")
    listing.get_by_test_id("accept").click()
    expect(admin.tid("listing-request").filter(has_text="A talk for churches")).to_have_count(0)
    expect(admin.tid("undo-request")).to_have_count(0)
    admin.goto("/projects/browse")
    expect(admin.tid("card-a-talk-for-churches-and-civic-clubs")).to_be_visible()
    admin.goto("/applications")
    admin.tid("local-group-request").filter(has_text="Boise circle").get_by_test_id("accept").click()
    expect(admin.tid("local-group-request").filter(has_text="Boise circle")).to_have_count(0)
    admin.tid("lead-application").filter(has_text="Darnell Whitaker").get_by_test_id("accept").click()
    expect(admin.tid("lead-application").filter(has_text="Darnell Whitaker")).to_have_count(0)
    admin.shot("manage-admin-decided")
    admin.goto("/teams/boise")
    expect(admin.tid("page-head").locator("li").first).to_have_text("Local group")
    expect(admin.tid("lead")).to_have_text("Mei Zhao")
    expect(admin.tid("members").locator("li")).to_have_count(2)
    # What was accepted of the applications to lead stands in the vacancy's Manage, with Undo.
    admin.goto("/manage/start-a-local-group")
    expect(admin.tid("decided-application").filter(has_text="Darnell Whitaker")).to_contain_text("Accepted")

    # Its place among the recommended, in its Manage, whose Save leads back to the project's page (Spec 14.1).
    admin.goto("/manage/a-talk-for-churches-and-civic-clubs")
    expect(admin.tid("share")).to_have_value("listed")
    admin.page.locator("input[name=recommended]").fill("3")
    admin.shot("manage-admin-project")
    admin.tid("save").click()
    expect(admin.page).to_have_url(URL + "/projects/a-talk-for-churches-and-civic-clubs")
    admin.goto("/")
    expect(admin.tid("join").locator("h3").last).to_have_text("A talk for churches and civic clubs")

    # Spec 15: an admin makes a member of a local circle its lead, and it is a local group (since 2026-11-29: "Make
    # lead" beside the member, a button of Manage's form, which it saves first).
    admin.goto("/manage/asheville")
    admin.page.locator("textarea[name=description]").fill("For anyone in or near Asheville. Curtis leads us now.")
    curtis = admin.tid("manage-member").filter(has_text="Curtis Odom")
    curtis.get_by_test_id("make-lead").locator("summary").click()
    expect(curtis.get_by_test_id("make-lead-what")).to_have_text(
        "Asheville circle becomes the local group Asheville for a Pause."
    )
    admin.shot("manage-admin-make-lead")
    curtis.get_by_test_id("make-lead-confirm").click()
    expect(admin.page).to_have_url(URL + "/manage/asheville#members")
    expect(admin.tid("manage-member").filter(has_text="Curtis Odom")).to_contain_text("· lead")
    expect(admin.tid("manage-member").filter(has_text="Curtis Odom").get_by_test_id("make-lead")).to_have_count(0)
    expect(admin.tid("manage-member").filter(has_text="Laura").get_by_test_id("make-lead")).to_have_count(1)
    # A local group now: making somebody else lead says nothing more.
    expect(admin.tid("make-lead-what")).to_have_count(0)
    expect(admin.tid("circle-becomes")).to_have_count(0)
    admin.goto("/teams/asheville")
    expect(admin.tid("page-head").locator("li").first).to_have_text("Local group")
    expect(admin.tid("lead")).to_have_text("Curtis Odom")
    expect(admin.tid("become-group")).to_have_count(0)
    expect(admin.page.get_by_text("Curtis leads us now.")).to_be_visible()

    # Spec 18: beside the title of Teams (since 2026-11-30), an admin adds a national team, which she leads, and a local
    # circle or a local group (since 2026-12-14; before, a local group's form named its lead by email): a local circle,
    # as the form has it picked, anywhere, with nobody in it; a local group, which she leads until she makes a member
    # lead.
    admin.goto("/teams")
    admin.tid("add-national_team").click()
    admin.page.locator("input[name=name]").fill("Lobbying team")
    admin.page.locator("textarea[name=description]").fill("We help volunteers meet their members of Congress.")
    admin.shot("manage-admin-add-team")
    admin.tid("create").click()
    expect(admin.page).to_have_url(URL + "/teams/lobbying-team")
    expect(admin.tid("page-head")).to_contain_text("National team")
    expect(admin.tid("lead")).to_have_text("Renee Calloway")
    admin.goto("/teams")
    admin.tid("add-local_group").click()
    admin.page.locator("input[name=name]").fill("Austin circle")
    admin.page.locator("input[name=place]").fill("Austin, TX")
    admin.page.locator("input[name=zip]").fill("78701")
    admin.tid("create").click()
    expect(admin.page).to_have_url(URL + "/teams/austin-circle")
    expect(admin.tid("page-head").locator("li").first).to_have_text("Local circle")
    expect(admin.tid("lead")).to_have_count(0)
    expect(admin.tid("size")).to_have_text("0 members")
    expect(admin.tid("members").get_by_test_id("no-members")).to_have_text("No members yet.")
    expect(admin.tid("place")).to_contain_text("Austin, TX")
    expect(admin.tid("join")).to_be_visible()
    # Its Manage says, above "No members yet.", how it becomes a local group (since 2026-12-14).
    admin.goto("/manage/austin-circle")
    members = admin.tid("manage-members")
    expect(members.get_by_test_id("circle-becomes")).to_have_text(
        "This circle becomes a local group once you make a member its lead."
    )
    expect(members.get_by_test_id("no-members")).to_be_visible()
    admin.shot("manage-admin-new-circle")
    admin.goto("/teams")
    admin.tid("add-local_group").click()
    admin.tid("kind").get_by_text("Local group").click()
    admin.page.locator("input[name=name]").fill("Charlotte for a Pause")
    admin.page.locator("input[name=place]").fill("Charlotte, NC")
    admin.page.locator("input[name=zip]").fill("28202")
    admin.shot("manage-admin-add-local-group")
    admin.tid("create").click()
    expect(admin.page).to_have_url(URL + "/teams/charlotte-for-a-pause")
    expect(admin.tid("page-head").locator("li").first).to_have_text("Local group")
    expect(admin.tid("lead")).to_have_text("Renee Calloway")
    expect(admin.tid("place")).to_contain_text("Charlotte, NC")
    admin.goto("/teams/local")
    for slug in ("charlotte-for-a-pause", "austin-circle"):
        expect(admin.tid(f"card-{slug}")).to_be_visible()

    # Rule 51 (since 2026-11-29): an admin adds someone who is in the hub to a team, found by name, a team member at
    # once, also where others apply. "Add a member" is a button of Manage's form, which it saves first.
    admin.goto("/manage/lobbying-team")
    admin.page.locator("textarea[name=description]").fill("We help volunteers meet their members of Congress, in pairs.")
    admin.tid("add-member").click()
    expect(admin.page).to_have_url(URL + "/manage/lobbying-team/add-member")
    admin.tid("find-member").locator("input[name=name]").fill("ortiz")
    admin.tid("find").click()
    expect(admin.tid("addable-person")).to_have_text([re.compile("Carmen Ortiz")])
    admin.shot("manage-admin-add-member")
    admin.tid("add").click()
    expect(admin.tid("added")).to_have_text("Added Carmen Ortiz.")
    expect(admin.tid("nobody-found")).to_be_visible()
    # Its lead it finds no more than its members.
    admin.tid("find-member").locator("input[name=name]").fill("Calloway")
    admin.tid("find").click()
    expect(admin.tid("nobody-found")).to_be_visible()
    admin.tid("back").click()
    expect(admin.page).to_have_url(URL + "/manage/lobbying-team#members")
    expect(admin.page.locator("textarea[name=description]")).to_have_value(
        "We help volunteers meet their members of Congress, in pairs."
    )
    added = admin.tid("manage-member").filter(has_text="Carmen Ortiz")
    expect(added).to_be_visible()
    expect(added.get_by_test_id("member-trial")).to_have_count(0)
    admin.goto("/teams/lobbying-team")
    expect(admin.tid("members")).to_contain_text("Carmen Ortiz")
    # And to a project (since 2026-12-04): of a team's project, only whoever is in its team.
    admin.goto("/manage/media-outreach")
    admin.tid("add-member").click()
    expect(admin.page).to_have_url(URL + "/manage/media-outreach/add-member")
    admin.tid("find-member").locator("input[name=name]").fill("ortiz")
    admin.tid("find").click()
    expect(admin.tid("nobody-found")).to_have_text("Nobody in Comms team to add by that name.")
    admin.tid("find-member").locator("input[name=name]").fill("laura")
    admin.tid("find").click()
    admin.tid("add").click()
    expect(admin.tid("added")).to_have_text("Added Laura Whitfield.")
    admin.goto("/projects/media-outreach")
    expect(admin.tid("members")).to_contain_text("Laura Whitfield")
    # Rule 76: a project of a team with sub-teams moves among them, by "Share with" in its Manage.
    admin.goto("/manage/media-outreach")
    expect(admin.tid("share").locator("option")).to_have_text(["Comms team", "Comms team › Social media"])
    expect(admin.tid("share")).to_have_value("team:comms")

    # Tasks for everyone (Spec 14.2), since 2026-12-10 in the form of every task (round 2 of the vault's item "consider
    # revamping projects so it's not project level quest vs collab but task level"): a new one, its links in its
    # how-to, with a due date and steps, added from the project's page, which its form leads back to (Spec 14.1);
    # "Who does it" hides what a task for people alone has. Get started's tasks have no "Who does it"; the links
    # that were their buttons stand at the end of their how-tos.
    admin.goto("/projects/talk-to-friends")
    admin.tid("add-task").click()
    expect(admin.page).to_have_url(URL + "/manage/talk-to-friends/task?from=page")
    expect(admin.tid("back")).to_have_attribute("href", "/projects/talk-to-friends#tasks")
    expect(admin.page.locator("textarea[name=resources]")).to_have_count(0)
    expect(admin.page.locator("input[name=who][value=one]")).to_be_checked()
    admin.tid("task-who").get_by_text("Everyone").click()
    expect(admin.tid("for-people")).to_be_hidden()
    expect(admin.tid("task-steps-field")).to_be_visible()
    due = date.today() + timedelta(days=10)
    admin.page.locator("input[name=title]").fill("Tell us what you would do differently")
    admin.page.locator("input[name=due]").fill(due.isoformat())
    admin.tid("task-body").fill("Look up who near you went through it on [the map](/map), and compare notes.")
    admin.tid("task-steps-field").fill("Find two people on the map\nWrite to them")
    admin.shot("manage-admin-task-for-everyone-form")
    admin.tid("save-task").click()
    expect(admin.page).to_have_url(URL + "/projects/talk-to-friends#tasks")
    last = admin.tid("tasks").locator("li").last
    expect(last).to_contain_text("Tell us what you would do differently")
    expect(last.get_by_test_id("task-facts")).to_have_text("Everyone · Due " + due.strftime("%a, %b ") + str(due.day))
    # Its page: the steps, which whoever manages it ticks none of.
    admin.goto("/projects/talk-to-friends/4")
    expect(admin.tid("how-to").get_by_role("link", name="the map")).to_have_attribute("href", "/map")
    expect(admin.tid("task-step")).to_have_text(["Find two people on the map", "Write to them"])
    expect(admin.tid("tick")).to_have_count(0)
    admin.goto("/manage/get-started")
    admin.tid("open-task").first.click()
    expect(admin.tid("task-who")).to_have_count(0)
    expect(admin.tid("task-body")).to_have_value(re.compile(r"\[See our events\]\(https://lu\.ma/peopleforapause\)$"))
    admin.shot("manage-admin-get-started-task")

    # Events (rule 71; since 2026-12-10, when they left tasks): one added in Manage, below its content, which the
    # project's page shows from then on, the nearest first, and which is emailed to its members (rule 72; since
    # 2026-12-11), as Manage then says; a day that has passed refused, the form given back as typed; removed.
    admin.goto("/manage/talk-to-friends")
    admin.tid("add-event").click()
    expect(admin.page).to_have_url(URL + "/manage/talk-to-friends/event")
    expect(admin.tid("back")).to_have_attribute("href", "/manage/talk-to-friends#events")
    soon = date.today() + timedelta(days=3)
    admin.page.locator("input[name=title]").fill("Practice call")
    admin.page.locator("input[name=day]").fill(soon.isoformat())
    admin.page.locator("input[name=time]").fill("7 pm ET")
    admin.page.locator("input[name=location]").fill("Online")
    admin.page.locator("input[name=link]").fill("https://example.com/calls/practice")
    admin.shot("manage-admin-event-form")
    admin.tid("save-event").click()
    expect(admin.page).to_have_url(re.compile(re.escape(URL + "/manage/talk-to-friends?told=") + r"[1-9]\d*#events$"))
    expect(admin.tid("emailed-event")).to_have_text(re.compile(r"^Emailed [1-9]\d* members? about the new event\.$"))
    expect(admin.tid("manage-event")).to_have_text(
        [re.compile("^Practice call"), re.compile("^Workshop: bringing up AI risk news")]
    )
    expect(admin.tid("event-facts").first).to_have_text(re.compile(" · 7 pm ET · Online$"))
    admin.shot("manage-admin-events")
    admin.goto("/projects/talk-to-friends")
    expect(admin.tid("event-when").first).to_have_text(soon.strftime("%a, %b ") + str(soon.day) + " · 7 pm ET")
    expect(admin.tid("event-where")).to_have_text(["Online"])
    expect(admin.tid("event-link").first).to_have_attribute("href", "https://example.com/calls/practice")
    admin.goto("/manage/talk-to-friends")
    admin.tid("open-event").first.click()
    admin.page.locator("input[name=day]").fill((date.today() - timedelta(days=2)).isoformat())
    admin.tid("save-event").click()
    expect(admin.tid("refused")).to_have_text("The day has passed.")
    expect(admin.page.locator("input[name=title]")).to_have_value("Practice call")
    admin.tid("remove").locator("summary").click()
    admin.tid("remove-confirm").click()
    expect(admin.page).to_have_url(URL + "/manage/talk-to-friends#events")
    expect(admin.tid("manage-event")).to_have_count(1)

    # Spec 14.4: a project an admin marks Template is what "Create from template" copies; Resources lists it.
    admin.goto("/projects/new")
    admin.page.locator("input[name=name]").fill("Letter-writing evening")
    admin.tid("create").click()
    expect(admin.page).to_have_url(URL + "/projects/letter-writing-evening")
    # Its first task, from its page, where "Add a task" stands without a list yet; its form leads back there.
    expect(admin.tid("tasks").locator("li")).to_have_count(0)
    admin.tid("add-task").click()
    expect(admin.page).to_have_url(URL + "/manage/letter-writing-evening/task?from=page")
    expect(admin.tid("back")).to_have_text("Letter-writing evening")
    admin.page.locator("input[name=title]").fill("Find a room and a date")
    admin.tid("task-body").fill("A library’s meeting room, a weekday evening.")
    admin.tid("save-task").click()
    expect(admin.page).to_have_url(URL + "/projects/letter-writing-evening#tasks")
    expect(admin.tid("tasks").locator("li")).to_have_text([re.compile("Find a room and a date")])
    admin.shot("project-task-added")
    # A template, hidden until it is ready (the project ",get protest project template live on the hub", Spec 3,
    # 14): Resources lists it to admins, marked so, and their form offers it, marked so (Spec 14.6 there); a
    # volunteer has it nowhere. Unticking Hide in its Manage makes it live.
    admin.tid("manage").click()
    # Its address in Admin is below /projects/ until it is a template, and its page then below /templates/ (since
    # 2026-11-28).
    expect(admin.tid("admin").get_by_text("/projects/", exact=True)).to_be_visible()
    expect(admin.tid("share")).to_have_value("private")
    # Its creator is in it: nobody is in a template, so Template is not taken, and Admin says why, with what was typed
    # there; nothing of Admin is saved, and nobody's part in it ends (rule 47; since 2026-11-29).
    expect(admin.tid("manage-member")).to_have_count(1)
    expect(admin.tid("for-members")).to_be_visible()
    admin.tid("template").check()
    admin.tid("hide").check()
    admin.tid("save").click()
    expect(admin.page).to_have_url(re.compile(r"/manage/letter-writing-evening\?error=has-people&kept=[0-9a-f-]+#admin$"))
    expect(admin.tid("admin").get_by_test_id("notice")).to_have_text(
        "Not made a template: it has 1 member. For a new template, use “Create a template” on Resources."
    )
    expect(admin.tid("template")).to_be_checked()
    expect(admin.tid("hide")).to_be_checked()
    expect(admin.tid("hidden")).to_have_count(0)
    expect(admin.tid("manage-member")).to_have_count(1)
    admin.shot("manage-template-refused")
    # Once she has left it (Remove beside her, with Template unticked, since every button saves the form first), it is
    # made one: a project nobody is in stays as it was.
    admin.tid("template").uncheck()
    admin.tid("remove-member").locator("summary").click()
    admin.tid("remove-member-confirm").click()
    expect(admin.page).to_have_url(URL + "/manage/letter-writing-evening#members")
    expect(admin.tid("no-members")).to_be_visible()
    admin.tid("template").check()
    admin.tid("hide").check()
    admin.tid("save").click()
    expect(admin.page).to_have_url(URL + "/templates/letter-writing-evening")
    admin.goto("/projects/letter-writing-evening")
    expect(admin.page).to_have_url(URL + "/templates/letter-writing-evening")
    admin.goto("/manage/letter-writing-evening")
    expect(admin.tid("admin").get_by_text("/templates/", exact=True)).to_be_visible()
    # "Hide from volunteers" stands once, at the top of the form, above its content, no longer in Admin (since
    # 2026-12-07: at Admin's foot it was missed).
    expect(admin.tid("hide")).to_have_count(1)
    expect(admin.tid("admin").get_by_test_id("hide")).to_have_count(0)
    content_top = admin.page.get_by_role("heading", name="Content", exact=True).bounding_box()["y"]
    assert admin.tid("hide").bounding_box()["y"] < content_top, "Hide from volunteers stands below Content"
    admin.shot("manage-template-hide")
    # A template has no listing: everyone finds it on Resources, and it stands in no list (since 2026-11-29).
    expect(admin.tid("share")).to_have_count(0)
    expect(admin.page.locator("input[name=recommended]")).to_have_count(0)
    # Nobody is in it, its creator neither, who manages it still, and it keeps nothing for members (since
    # 2026-11-29): beside Remove, no member goes with it.
    for absent in ("manage-members", "for-members"):
        expect(admin.tid(absent)).to_have_count(0)
    expect(admin.tid("remove-what")).to_have_text("Letter-writing evening, with 1 task. It can’t be undone.")
    # Its task is nobody's and not done: its line in Manage has its number, and nothing of that.
    expect(admin.tid("manage-task").locator("span.grid")).to_have_text("1")
    expect(admin.tid("task-facts")).to_have_count(0)
    expect(admin.tid("manage-task")).to_have_count(1)
    expect(admin.tid("manage-end")).to_have_count(0)
    admin.goto("/advanced")
    expect(admin.tid("templates")).to_have_count(0)
    # Hidden, it is among the templates to pick for new local circles all the same (rule 67; since 2026-12-15). She
    # picks Flyering for them, which Save keeps, and takes it out again.
    rows = admin.tid("circle-template")
    expect(rows).to_have_count(5)
    expect(rows.filter(has_text="Letter-writing evening")).to_have_count(1)
    flyering = rows.filter(has_text="Flyering").get_by_test_id("circle-template-box")
    flyering.check()
    admin.tid("save-circle-templates").click()
    expect(admin.page).to_have_url(URL + "/advanced?saved=circles")
    expect(admin.tid("circle-templates-saved")).to_have_text("Saved.")
    expect(flyering).to_be_checked()
    admin.shot("manage-circle-templates")
    flyering.uncheck()
    admin.tid("save-circle-templates").click()
    expect(flyering).not_to_be_checked()
    expect(rows.filter(has_text="Getting started with local organizing").get_by_test_id("circle-template-box")).to_be_checked()
    # And for new local groups (since 2026-12-15), which the template's Manage then says, until she takes it out.
    groups = admin.tid("group-template")
    expect(groups).to_have_count(5)
    groups.filter(has_text="Flyering").get_by_test_id("group-template-box").check()
    admin.tid("save-group-templates").click()
    expect(admin.page).to_have_url(URL + "/advanced?saved=groups")
    expect(admin.tid("group-templates-saved")).to_have_text("Saved.")
    admin.goto("/manage/template-flyering")
    expect(admin.tid("starter-groups")).to_have_text(
        "Every new local group gets its own copy of this project, which its lead can then change. What you change"
        " here reaches only groups made from now on."
    )
    admin.shot("manage-group-template")
    admin.goto("/advanced")
    box = admin.tid("group-template").filter(has_text="Flyering").get_by_test_id("group-template-box")
    box.uncheck()
    admin.tid("save-group-templates").click()
    expect(box).not_to_be_checked()
    # It stands on Projects no more, among its creator's own neither (Spec 14.2 there).
    admin.goto("/projects")
    expect(admin.tid("card-letter-writing-evening")).to_have_count(0)
    admin.goto("/resources")
    expect(admin.tid("template")).to_have_count(5)
    hidden = admin.tid("template").filter(has_text="Letter-writing evening")
    expect(hidden.get_by_test_id("hidden")).to_have_text("Hidden")
    expect(hidden.get_by_test_id("template-line")).to_have_count(0)
    expect(admin.tid("template").get_by_test_id("hidden")).to_have_count(1)
    admin.shot("resources-admin-templates")
    admin.goto("/projects/new")
    expect(admin.page.locator("#template option[value=letter-writing-evening]")).to_have_text(
        "Letter-writing evening · Hidden"
    )
    admin.tid("template").select_option("letter-writing-evening")
    expect(admin.page.locator("input[name=name]")).to_have_value("Letter-writing evening")
    expect(admin.tid("template-brings")).to_contain_text("Find a room and a date")
    hiding = walk("member")
    hiding.goto("/resources")
    expect(hiding.tid("template")).to_have_count(4)
    expect(hiding.tid("templates")).not_to_contain_text("Letter-writing evening")
    hiding.goto("/projects/new")
    expect(hiding.page.locator("#template option[value=letter-writing-evening]")).to_have_count(0)
    assert hiding.context.request.get(URL + "/projects/letter-writing-evening").status == 404
    assert hiding.context.request.get(URL + "/templates/letter-writing-evening").status == 404
    hiding.close()
    # Its card opens its page, where nobody is in it, its creator included (Spec 14.3 there): it is read, and
    # changed in its Manage.
    admin.goto("/resources")
    hidden.locator("h3 a").click()
    expect(admin.page).to_have_url(URL + "/templates/letter-writing-evening")
    for absent in ("badge", "leave", "members", "join"):
        expect(admin.tid(absent)).to_have_count(0)
    expect(admin.tid("manage")).to_be_visible()
    expect(admin.tid("use-template")).to_have_attribute("href", "/projects/new?template=letter-writing-evening")
    admin.shot("project-template")
    admin.tid("tasks").locator("li").first.get_by_role("link").click()
    expect(admin.page).to_have_url(URL + "/templates/letter-writing-evening/1")
    expect(admin.tid("task-people")).to_have_count(0)
    expect(admin.tid("task-actions")).to_have_count(0)
    expect(admin.tid("edit")).to_be_visible()
    # A template's task has steps, which nobody ticks there, and no due date: a copy gets none (Spec 17, 18 there).
    # Its form has nothing of whose it is or whether it is done either (since 2026-11-28), but whether several people
    # can claim it, which a copy keeps (since 2026-12-04).
    admin.tid("edit").click()
    expect(admin.page.locator("input[name=due]")).to_have_count(0)
    expect(admin.tid("task-who").get_by_label("One person")).to_be_checked()
    for absent in ("task-people-field", "task-done", "task-result-field"):
        expect(admin.tid(absent)).to_have_count(0)
    admin.tid("task-steps-field").fill("Book the room\nAsk two friends to come")
    admin.tid("save-task").click()
    expect(admin.tid("task-step")).to_have_count(2)
    expect(admin.tid("tick")).to_have_count(0)
    # Manage beside its card; there, what it is a template for, its line on the card.
    admin.goto("/resources")
    hidden.get_by_test_id("manage").click()
    expect(admin.page).to_have_url(URL + "/manage/letter-writing-evening")
    admin.page.locator("input[name=templateLine]").fill("Template for an evening of letters to Congress.")
    admin.tid("hide").uncheck()
    admin.tid("save").click()
    expect(admin.page).to_have_url(URL + "/templates/letter-writing-evening")
    admin.goto("/resources")
    shown = admin.tid("template").filter(has_text="Letter-writing evening")
    expect(shown.get_by_test_id("template-line")).to_have_text("Template for an evening of letters to Congress.")
    expect(shown.get_by_test_id("hidden")).to_have_count(0)
    admin.goto("/projects/new")
    admin.tid("template").select_option("letter-writing-evening")
    expect(admin.tid("template-brings")).to_contain_text("Find a room and a date")
    # "Create a template" below the templates on Resources, the admins' (rule 47; since 2026-11-29): a template at once,
    # hidden until it is filled in, with nobody in it, which asks nothing of joining or sharing, and on to its Manage,
    # where its tasks are added.
    admin.goto("/resources")
    admin.tid("create-template").click()
    expect(admin.page).to_have_url(URL + "/templates/new")
    admin.page.locator("input[name=name]").fill("Phone bank")
    admin.tid("description").fill("An evening of calls to your senators, together.")
    admin.page.locator("input[name=templateLine]").fill("Template for an evening of calls to Congress.")
    admin.tid("resources").fill("- [The call script](https://example.org/call-script)")
    admin.tid("create").click()
    expect(admin.page).to_have_url(URL + "/manage/phone-bank")
    expect(admin.tid("hidden")).to_have_text("Hidden")
    expect(admin.tid("template")).to_be_checked()
    expect(admin.tid("hide")).to_be_checked()
    expect(admin.page.locator("input[name=templateLine]")).to_have_value("Template for an evening of calls to Congress.")
    expect(admin.page.locator("textarea[name=resources]")).to_have_value(
        "- [The call script](https://example.org/call-script)"
    )
    for absent in ("manage-members", "for-members", "applications", "share", "manage-end"):
        expect(admin.tid(absent)).to_have_count(0)
    admin.shot("manage-template-created")
    admin.tid("add-task").click()
    expect(admin.page).to_have_url(URL + "/manage/phone-bank/task")
    admin.page.locator("input[name=title]").fill("Find three friends to call with")
    admin.tid("save-task").click()
    expect(admin.page).to_have_url(URL + "/manage/phone-bank#tasks")
    expect(admin.tid("manage-task")).to_have_count(1)
    admin.goto("/resources")
    created = admin.tid("template").filter(has_text="Phone bank")
    expect(created.get_by_test_id("hidden")).to_have_text("Hidden")
    expect(created.get_by_test_id("template-line")).to_have_text("Template for an evening of calls to Congress.")
    expect(created.locator("h3 a")).to_have_attribute("href", "/templates/phone-bank")
    admin.close()
    # What a volunteer has of it: Manage is not theirs, and the template, live now, stands on Resources, without
    # Manage, and in their form; nor do they create a template, or see one that is hidden (since 2026-11-29).
    other = walk("member")
    assert other.context.request.get(URL + "/manage/t-shirts-and-stickers").status == 404
    assert other.context.request.get(URL + "/applications").status == 404
    assert other.context.request.get(URL + "/advanced").status == 404
    assert other.context.request.get(URL + "/templates/new").status == 404
    assert other.context.request.get(URL + "/templates/phone-bank").status == 404
    other.goto("/resources")
    live = other.tid("template").filter(has_text="Letter-writing evening")
    expect(live.get_by_test_id("template-line")).to_have_text("Template for an evening of letters to Congress.")
    expect(live.get_by_test_id("manage")).to_have_count(0)
    expect(other.tid("create-template")).to_have_count(0)
    expect(other.tid("templates")).not_to_contain_text("Phone bank")
    other.goto("/projects/new")
    expect(other.tid("template").locator("option")).to_contain_text(["Letter-writing evening"])
    # He leads Asheville now, a local group: its Manage is his.
    other.goto("/teams/asheville")
    expect(other.tid("page-head")).to_contain_text("Lead")
    expect(other.tid("manage")).to_be_visible()
    other.close()


def journey(browser, width, options, shots, errors, emails):
    """One volunteer the whole way through the parts of the hub, saved for real (Purpose 3 and 4), on the seed as the
    stories above left it: Olivia, whom `story` let in, from Get started to a local group of her own, with an
    application to a national team on the way; and a direct link made in its form, which leads a newcomer to her
    group's page. Each part's own story holds its details; this one holds that the parts lead into each other."""

    def walk(state):
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(emails[state])
        return w

    olivia = walk("new")
    # Spec 14.2: she goes through Get started's four tasks, each time the first she has not done, and its card says
    # "Start here" no more.
    for _ in range(4):
        olivia.goto("/projects/get-started")
        olivia.tid("task-everyone").first.get_by_role("link").click()
        olivia.tid("mark-done").click()
        expect(olivia.tid("done")).to_be_visible()
    olivia.goto("/projects/get-started")
    expect(olivia.tid("task-done")).to_have_count(4)
    expect(olivia.tid("task-everyone")).to_have_count(0)
    olivia.shot("journey-get-started-done")
    # No local group or circle within 30 miles of Tulsa: she creates a local circle, and with it comes its project
    # of the template that the admins picked for new local circles (rule 67).
    olivia.goto("/teams")
    olivia.tid("create-community").click()
    olivia.tid("create").click()
    expect(olivia.page).to_have_url(URL + "/teams/tulsa?hello=1")
    olivia.tid("hello-not-now").click()
    expect(olivia.page).to_have_url(URL + "/teams/tulsa")
    expect(olivia.tid("projects").locator("h3").first).to_have_text("Getting started with local organizing")
    # A team project from a template, with a task of hers done on its page.
    olivia.tid("create-project").click()
    olivia.tid("template").select_option("template-tabling")
    olivia.tid("create").click()
    expect(olivia.tid("team")).to_have_text("Tulsa circle")
    olivia.tid("tasks").locator("li").first.get_by_role("link").click()
    olivia.tid("claim-task").click()
    olivia.tid("result").fill("Library, Saturday the 6th, 10 to 1. The form is in our group chat.")
    olivia.tid("mark-done").click()
    expect(olivia.tid("done")).to_be_visible()
    olivia.tid("back").click()
    expect(olivia.tid("task-done")).to_have_count(1)
    olivia.goto("/")
    expect(olivia.tid("yours").get_by_test_id("card-get-started").get_by_test_id("card-task")).to_have_count(0)
    expect(olivia.tid("yours").get_by_test_id("card-get-started")).not_to_contain_text("Start here")
    expect(olivia.tid("yours").locator("article").filter(has_text="Getting started with local organizing")).to_be_visible()
    olivia.shot("journey-projects")
    # The map, where People's address leads: its people, nearest first, herself before them, and a profile from there.
    olivia.goto("/people")
    expect(olivia.page).to_have_url(URL + "/map")
    expect(olivia.tid("map-person").first.get_by_test_id("you-row")).to_have_text("You")
    olivia.tid("map-person").nth(1).get_by_test_id("map-person-name").click()
    expect(olivia.page).to_have_url(re.compile(r"/people/[0-9a-f-]{36}$"))
    # A national team: her application, which its lead accepts.
    olivia.goto("/teams/community-engagement")
    olivia.tid("apply").click()
    olivia.tid("application-text").fill("I like calling people.")
    olivia.tid("send-application").click()
    expect(olivia.tid("pending")).to_be_visible()
    lead = walk("team-lead")
    lead.goto("/manage/community-engagement")
    lead.tid("application").filter(has_text="Olivia Hartman").get_by_test_id("accept").click()
    expect(lead.tid("application").filter(has_text="Olivia Hartman")).to_have_count(0)
    lead.close()
    olivia.goto("/me")
    expect(olivia.tid("profile-teams")).to_contain_text("Community engagement team")
    expect(olivia.tid("profile-teams")).to_contain_text("Trial team member")
    # Her community applies to become a local group, with her as its lead, and an admin accepts.
    olivia.goto("/teams/tulsa/become-a-group")
    olivia.tid("lead").locator("label").first.click()
    for answer in olivia.tid("answer").all():
        answer.fill("Two tables at the library.")
    olivia.tid("send-application").click()
    expect(olivia.tid("becoming")).to_be_visible()
    admin = walk("admin")
    admin.goto("/applications")
    admin.tid("local-group-request").filter(has_text="Tulsa circle").get_by_test_id("accept").click()
    expect(admin.tid("local-group-request").filter(has_text="Tulsa circle")).to_have_count(0)
    olivia.goto("/teams/tulsa")
    expect(olivia.tid("page-head")).to_contain_text("Lead")
    expect(olivia.tid("page-head").locator("li").first).to_have_text("Local group")
    expect(olivia.tid("manage")).to_be_visible()
    olivia.shot("journey-local-group")
    olivia.close()

    # The core team: a direct link made in its form leads whoever comes in through it to the group's page.
    admin.goto("/direct-links")
    admin.page.locator("input[name=label]").fill("Tulsa info session")
    admin.tid("link-page").select_option(label="Local group: Tulsa for a Pause")
    admin.tid("create-link").click()
    made = admin.tid("link").filter(has_text="Tulsa info session")
    expect(made.get_by_test_id("link-does")).to_contain_text("leads to Tulsa for a Pause")
    address = made.get_by_test_id("link-address").inner_text().strip()
    admin.shot("journey-direct-link")
    # Theo, whose application waits: the link lets him in without it.
    newcomer = walk("waiting")
    newcomer.page.goto(address)
    hydrated(newcomer.page)
    newcomer.tid("join-hub").click()
    expect(newcomer.page).to_have_url(URL + "/teams/tulsa")
    expect(newcomer.tid("join")).to_be_visible()
    newcomer.close()
    admin.goto("/direct-links")
    expect(made.get_by_test_id("came-in")).to_contain_text("Theo Lindgren")
    # A link whose last day has passed: a later one lets people in through it again, at the same address.
    over = admin.tid("link").filter(has_text="Local groups info session")
    over.get_by_test_id("last-day").fill("2099-12-31")
    over.get_by_test_id("save-last-day").click()
    expect(over.get_by_test_id("link-does")).to_have_text("through Thu, Dec 31, 2099")
    expect(over.get_by_test_id("link-address")).to_contain_text("/join/seed-info-session")
    admin.shot("journey-direct-link-last-day")
    admin.close()


def the_map(browser, width, options, shots, errors, emails):
    """The map with the mouse, the finger and the keyboard (the vault's task "add a events and groups map", Spec), on
    the seed as the pages above left it: so nothing here counts the hub's people. What each view shows of the seed is
    `map_checks`."""

    def walk(state):
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(emails[state])
        return w

    # Alicia, in Tempe, with no local group near her.
    lead = walk("team-lead")
    lead.goto("/map")
    chart, title, rows = lead.tid("map"), lead.page.locator("#map-title"), lead.tid("map-person")
    if width == "desktop":
        # The map, 5: the mouse over a state, a dot, a local group or an event says its name and its members; over
        # one's own dot "You" as well.
        tip = lead.tid("map-tip")
        lead.tid("state-WY").hover()
        expect(tip).to_be_visible()
        expect(tip).to_have_text("Wyoming0 members")
        chart.locator("[data-testid^=dot-].is-you").hover()
        expect(tip).to_have_text(re.compile(r"^You · .+, AZ\d+ members?$"))
        lead.tid("group-boise").hover()
        expect(tip).to_have_text(re.compile(r"^(Boise circleLocal circle|Boise for a PauseLocal group) · \d+ members?$"))
        lead.tid(f"event-{RALLY_DC}").hover()
        expect(tip).to_have_text(re.compile(r"^Rally to Ban Recursive Self-Improvement.+ · United States Capitol$"))
        # The map, 2; The views, 1: a click on a state opens it, at an address of its own: the panel names it, the map
        # draws its districts, and the keyboard's focus, which went with the link that was clicked, is on the
        # panel's title. Back leads back.
        lead.tid("state-WY").click()
        expect(lead.page).to_have_url(URL + "/map/wy")
        expect(title).to_have_text("Wyoming")
        expect(title).to_be_focused()
        expect(chart.get_by_test_id("district-WY-AL")).to_have_count(1)
        expect(lead.tid("map-panel")).not_to_have_attribute("aria-busy", "true")
        lead.page.go_back()
        expect(lead.page).to_have_url(URL + "/map")
        expect(title).to_have_text("United States")
        # The keyboard: "Skip the map" shows with the focus alone, and leads past the map's links to the panel's
        # title, where Tab goes on in the panel; Enter on a link of the map opens its view, the focus on the title.
        skip = lead.tid("skip-map")
        expect(skip).to_have_css("opacity", "0")
        skip.focus()
        expect(skip).to_have_css("opacity", "1")
        lead.page.keyboard.press("Enter")
        expect(title).to_be_focused()
        lead.page.keyboard.press("Tab")
        assert lead.page.evaluate("document.activeElement.closest('[data-testid=map-panel]') !== null")
        lead.tid("state-CO").focus()
        lead.page.keyboard.press("Enter")
        expect(lead.page).to_have_url(URL + "/map/co")
        expect(title).to_have_text("Colorado")
        expect(title).to_be_focused()
        lead.goto("/map")
    # The map, 4: the switch to the shading, which every link of the page carries on, and back.
    lead.tid("shade-toggle").click()
    expect(lead.page).to_have_url(URL + "/map?shade=1")
    expect(lead.tid("shade-scale")).to_be_visible()
    # The panel, the US, 2: "See what's near you" opens her own view, with its ring.
    lead.tid("near-you").click()
    expect(lead.page).to_have_url(URL + "/map/you?shade=1")
    expect(title).to_have_text("Near you")
    expect(lead.tid("ring")).to_have_count(1)
    lead.shot("map-near-you-shaded")
    lead.tid("show-dots").click()
    expect(lead.page).to_have_url(URL + "/map/you")
    expect(lead.tid("shade-scale")).to_have_count(0)
    # The map's crumbs lead up, and so does "Zoom out", and a row of the panel's lists opens its view: a phone's way to
    # what is too small to tap.
    lead.tid("crumbs").get_by_role("link", name="Arizona").click()
    expect(lead.page).to_have_url(URL + "/map/az")
    expect(title).to_have_text("Arizona")
    lead.tid("map-below").get_by_test_id("map-area").first.get_by_role("link").click()
    expect(lead.page).to_have_url(re.compile(r"/map/az-\d+$"))
    expect(lead.tid("crumbs").locator("a")).to_have_text(["United States", "Arizona"])
    lead.tid("zoom-out").click()
    expect(lead.page).to_have_url(URL + "/map/az")
    expect(title).to_have_text("Arizona")
    lead.tid("crumbs").get_by_role("link", name="United States").click()
    expect(lead.page).to_have_url(URL + "/map")
    # People, 4: "Show … more" adds its rows in place, and the focus is on the first of them.
    expect(rows).to_have_count(8)
    lead.tid("show-more").click()
    expect(lead.page).to_have_url(URL + "/map?people=58")
    expect(rows.nth(8).get_by_test_id("map-person-name")).to_be_focused()
    expect(lead.tid("show-more")).to_have_count(0)
    # Tabs and pages, 1: what was People's address leads here, with its filters.
    lead.goto("/people?interests=events&hours=from_5_to_10")
    expect(lead.page).to_have_url(URL + "/map?interests=events&hours=from_5_to_10")
    expect(lead.tid("filter-hours")).to_have_value("from_5_to_10")
    lead.close()

    # A member without a ZIP code (Terms, 1): her own view leads to the US's, which asks for one. With one, the map has
    # her dot and her own view, and there she joins the local group nearby, the page's first job: its row then says
    # what she is in it, and nothing offers her a group of her own.
    joy = walk("no-zip")
    joy.goto("/map/you?shade=1")
    expect(joy.page).to_have_url(URL + "/map?shade=1")
    joy.tid("add-zip").click()
    expect(joy.page).to_have_url(URL + "/me/edit")
    joy.page.locator("input[name=zip]").fill("53703")
    joy.tid("save-profile").click()
    expect(joy.page).to_have_url(URL + "/me")
    joy.goto("/map")
    expect(joy.tid("add-zip")).to_have_count(0)
    expect(joy.tid("you-mark")).to_have_count(1)
    joy.tid("near-you").click()
    expect(joy.page).to_have_url(URL + "/map/you")
    expect(joy.tid("your-town")).to_have_text("Madison, WI")
    madison = joy.tid("map-group").filter(has_text="Madison for a Pause")
    madison.get_by_test_id("join").click()
    expect(joy.page).to_have_url(URL + "/teams/madison")
    joy.goto("/map/you")
    expect(madison.get_by_test_id("badge")).to_have_text("Team member")
    expect(madison.get_by_test_id("join")).to_have_count(0)
    expect(joy.tid("create-community")).to_have_count(0)
    joy.shot("map-joined-from-the-map")
    joy.close()

    # Without scripts (The map, 2: everything clickable is a link): the server draws the same map, the filters have
    # their button, and a state's link opens its view with them.
    plain = browser.new_context(**options, java_script_enabled=False)
    plain.add_cookies([{"name": "local-sign-in", "value": "off", "url": URL}])
    page = plain.new_page()
    link = npm("sign-in-link", "--", emails["active"])
    page.goto(URL + link[link.index("/sign-in/link") :])
    page.get_by_test_id("sign-in").click()
    page.goto(URL + "/map")
    expect(page.get_by_test_id("map").locator("[data-testid^=state-]")).to_have_count(51)
    expect(page.get_by_test_id("you-mark")).to_have_count(1)
    page.get_by_test_id("filter-interests").locator("summary").click()
    page.get_by_test_id("filter-interests").get_by_text("Organizing events").click()
    page.get_by_test_id("filter").click()
    expect(page).to_have_url(URL + "/map?interests=events&hours=any&name=")
    page.get_by_test_id("state-WY").click()
    expect(page).to_have_url(URL + "/map/wy?interests=events")
    expect(page.locator("#map-title")).to_have_text("Wyoming")
    expect(page.get_by_test_id("district-WY-AL")).to_have_count(1)
    plain.close()


def run(browser, width, options):
    seeded = json.loads(npm("seed", "--", "--json"))
    cast = seeded["cast"]
    CHANNELS.update(seeded["channels"])
    DMS.update(seeded["dms"])
    EMAIL_LINK["hannah"] = seeded["emailLink"]
    EMAIL_LINK["projects"] = seeded["projectsLink"]
    EMAIL_LINK["events"] = seeded["eventsLink"]
    NAMED[:] = seeded["people"]
    unknown = set(PAGES) - {"*"} - {person["state"] for person in cast}
    assert not unknown, f"PAGES names states the seed has not: {unknown}"
    shots, errors = [0], []

    # Signed out: the sign-in page, where every address of the hub leads; and a direct link's page (Spec 8), one that
    # lets people in and one an admin has ended.
    signed_out = Walk(browser, width, options, shots, errors)
    signed_out.goto("/")
    expect(signed_out.page).to_have_url(URL + "/sign-in")
    signed_out.shot("signed-out")
    # The switch between light and dark (Spec 21.1): pressed, the other mode, kept across pages; pressed again, back.
    switch, html = signed_out.tid("theme-switch"), signed_out.page.locator("html")
    shown, other = ("dark", "light") if DARK else ("light", "dark")
    expect(switch).to_have_accessible_name(f"{other.capitalize()} mode")
    switch.click()
    expect(html).to_have_attribute("data-theme", other)
    signed_out.goto("/sign-in")
    expect(html).to_have_attribute("data-theme", other)
    expect(switch).to_have_accessible_name(f"{shown.capitalize()} mode")
    switch.click()
    expect(html).to_have_attribute("data-theme", shown)
    signed_out.goto("/join/seed-lobbying-workshop")
    expect(signed_out.tid("join-hub")).to_be_visible()
    expect(signed_out.tid("newsletter-note")).to_have_text("We’ll add you to our newsletter. Unsubscribe anytime.")
    expect(signed_out.page.get_by_text("Lobbying workshop")).to_have_count(0)
    signed_out.shot("signed-out-direct-link")
    signed_out.goto("/join/seed-volunteer-form")
    expect(signed_out.tid("link-ended")).to_be_visible()
    expect(signed_out.tid("link-ended-on")).to_have_attribute("href", "https://peopleforapause.net/join/")
    signed_out.shot("signed-out-direct-link-ended")
    # A local group's invite link is no direct link: it lets nobody in, and leads whoever is signed out to sign in,
    # and back to it (rule 52).
    signed_out.goto("/teams/greenville/invite")
    expect(signed_out.page).to_have_url(URL + "/sign-in?next=%2Fteams%2Fgreenville%2Finvite")
    signed_out.close()

    for person in cast:
        state = person["state"]
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(person["email"], state)
        for path in PAGES["*"] + PAGES.get(state, []):
            w.goto(path)
            expect(w.tid("home")).to_be_visible()
            checks(w, state, path)
            names_check(w, person["email"])
            w.shot(f"{state}{re.sub(r'[^a-z0-9]+', '-', path).rstrip('-') or '-home'}")
        w.close()

    emails = {person["state"]: person["email"] for person in cast}
    # What rule 6 gives of names, on the seed as it was written, reading what `messages` reads nothing of.
    names(browser, width, options, shots, errors, emails)
    member_view(browser, width, options, shots, errors, emails)
    # Messages first, on the seed as it was written: the others change who is in what.
    messages(browser, width, options, shots, errors, emails)
    deleted_account(browser, width, options, shots, errors, emails)
    back_links(browser, width, options, shots, errors, emails)
    announcements(browser, width, options, shots, errors, emails)
    # Teams next: the way in then takes out of the hub who joins a local group here.
    teams(browser, width, options, shots, errors, emails)
    story(browser, width, options, shots, errors, emails)
    people(browser, width, options, shots, errors, emails)
    projects(browser, width, options, shots, errors, emails)
    manage(browser, width, options, shots, errors, emails)
    journey(browser, width, options, shots, errors, emails)
    the_map(browser, width, options, shots, errors, emails)
    page_photos(browser, width, options, shots, errors, emails)
    # Files last: what it sends would stand in the lists that the parts above check.
    files(browser, width, options, shots, errors, emails)

    if errors:
        raise AssertionError(f"{width}: " + "; ".join(errors))
    print(f"{width}: {shots[0]} screenshots")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.png"):
        old.unlink()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for width, options in VIEWPORTS.items():
            run(browser, width, options)
        browser.close()
    print(f"Screenshots: {OUT}")


if __name__ == "__main__":
    main()
