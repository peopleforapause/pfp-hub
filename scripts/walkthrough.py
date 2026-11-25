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
answers, has the hub's frame and the link to the privacy page, and raises no console error; and each is
screenshotted. An item that builds a page adds it to PAGES, for whoever has it, and what the page has to show to
`checks`. Whoever is in the hub has the frame's tabs on every page, and nobody else has (Spec 6); whoever is signed in
has the feedback button; every page has the switch between light and dark in its top bar, which is pressed once; a
sign-in link's button says "Apply now" where the application follows. Then `story` goes the way into the hub, saved
for real: applying, feedback from the waiting page, an admin's Accept, the invitation's one button, a direct link
signed in and signed out, and one that turns away whoever was rejected or taken out, the request at the end of the
trial month, the past applications, taking a person out. `people`
goes People and profiles and Resources (Spec 14.5, 16): the filters, a profile from People, Edit, an admin's view of a
profile, and an admin's Edit of Resources. And `projects` goes through Projects (P 14 to 16): joining a quest, a step marked
done, a report, a task taken and done on its page, an application with its creator's questions and its Withdraw,
Leave, a project created from a template picked in its form, its request to be listed, and "End project". And `teams`
goes through Teams (P 17 to 19): the local group nearby, a forming one, joined with one click from Teams, and left; a
local group created, a project of it from a template, and its application to become established; an application to a
team, withdrawn, sent again and accepted by its lead; the application to lead a local group; and a local group's old
address; a forming group's member editing its texts in its Manage. Last, `manage` goes through Manage and the admins'
screens (Spec 14.1, 15, 18, 19) as a project's creator, a team's lead and an admin: a collab's tasks in their form, an
application accepted, "End project" and its way back; "Make team member" and Remove; the admins' one list with a
request to list a project, a forming group's application to become established and an application to lead one, each
decided there, none undone; a project recommended in its Manage, whose Save leads to its page; a forming group's lead
named; a national team and a local group added; a step's form, a button only Get started's, and the reports; and a
project made a template. And
`journey` goes one volunteer the whole way through these parts, into a local group of her own, and a direct link made
in its form. Fails (exit 1) on any of these. Needs Python Playwright with Chromium.
Then scripts/color_balance.py [out_dir] measures red and blue per screenful; look at the screenshots too. The hub follows
the device's light or dark mode until someone presses its switch: run it once with --dark as well.
"""

import json
import re
import subprocess
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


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
OUTSIDE = {"new", "waiting", "invited", "before-switch", "rejected"}
# Who has signed up and not applied, of the states in `CAST`: a sign-in link's button says "Apply now" (Spec 6).
APPLY_NOW = {"new", "rejected"}

# The pages each of the seed's people opens, by their state in `CAST`; "*" is everyone's: `/` opens Projects for
# whoever is in the hub, and leads everybody else to their way in (the application, the waiting page, the page with
# the one button, which asks whoever answered the onboarding of before v2 to complete their profile first). Projects, Teams, People and Resources are v2's (P 14 to 21), and so are Manage and the admins' pages
# (Spec 14.1, 18, 19).
PAGES = {
    "*": ["/"],
    "new": ["/me/delete"],
    "accepted": [
        "/people",
        "/me",
        "/projects/browse",
        "/projects/get-started",
        "/projects/get-started/2",
        "/projects/get-started/5",
        "/projects/talk-to-friends",
        "/teams",
        "/teams/new",
        "/teams/local",
        "/teams/comms",
        "/teams/comms/apply",
        "/teams/lead",
    ],
    "accepted-nearby": [
        "/projects/talk-to-friends/1",
        "/projects/movie-night",
        "/projects/movie-night/4",
        "/teams",
        "/teams/asheville",
    ],
    "active": [
        "/me",
        "/me/edit",
        "/teams",
        "/people",
        "/resources",
        "/projects/get-started",
        "/projects/get-started/2",
        "/projects/get-started/3",
        "/projects/local-organizing",
        "/projects/meet-your-representative",
        "/projects/meet-your-representative/2",
        "/projects/meet-your-representative/4",
        "/projects/newsletter",
        "/projects/newsletter/2",
        "/projects/newsletter/4",
        "/projects/movie-night/2",
        "/projects/a-talk-for-churches-and-civic-clubs",
        "/projects/new",
        "/projects/senate-hearing-phone-bank",
        "/teams/local",
        "/teams/asheville",
        "/teams/asheville/new-project",
        "/teams/asheville/become-a-group",
        "/teams/comms",
        "/teams/community-engagement",
    ],
    "month-end": [
        "/projects/t-shirts-and-stickers",
        "/projects/t-shirts-and-stickers/apply",
        "/teams/asheville",
        "/manage/asheville",
    ],
    "member": [
        "/projects/browse",
        "/projects/talk-to-friends",
        "/projects/talk-to-friends/4",
        "/projects/t-shirts-and-stickers",
        "/teams/greenville",
    ],
    "direct-link": ["/apply", "/me", "/teams", "/teams/greenville", "/teams/greenville/apply"],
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
        "/teams",
        "/teams/boise",
        "/manage/boise",
    ],
    "group-lead": ["/teams/greenville", "/manage/greenville"],
    "admin": [
        "/people",
        "/resources",
        "/resources/edit",
        "/applications",
        "/applications/past",
        "/direct-links",
        "/manage",
        "/manage?kind=national_team",
        "/manage?kind=local_group",
        "/manage/get-started",
        "/manage/talk-to-friends",
        "/manage/a-talk-for-churches-and-civic-clubs",
        "/manage/template-flyering",
        "/manage/boise",
        "/manage/start-a-local-group",
        "/projects/browse",
        "/projects/past",
        "/projects/campus-groups",
        "/projects/template-flyering",
        "/teams",
        "/teams/greenville",
        "/teams/lead",
        "/feedback",
    ],
}


# What `/` shows to each state that the way in has something for: the test id that has to be there.
WAY_IN = {
    "new": "application",
    "before-switch": "complete-profile",
    "rejected": "application",
    "waiting": "waiting-status",
    "invited": "join-hub",
    "direct-link": "answers-callout",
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
    if path == "/" and state in APPLY_NOW:
        # Spec 7: the question on experience is optional, and reads so.
        expect(w.page.locator("[data-field=experience] label")).to_have_text(
            "What relevant experience do you have? (optional)"
        )
        expect(w.page.locator("[data-testid=experience][required]")).to_have_count(0)
    if path == "/me/delete":
        # Spec 6: deleting one's account keeps one on the newsletter, which has its own way out.
        expect(w.tid("delete-newsletter")).to_contain_text("You stay on our newsletter")
    if state == "admin" and path == "/feedback":
        # Spec 21.1: what kind each is, but on what was sent before the form asked; an applicant's among them.
        expect(w.tid("feedback-item")).to_have_count(4)
        expect(w.tid("feedback-kind")).to_have_text(["Question", "Bug or problem", "Other feedback"])
        expect(w.tid("feedback-item").first).to_contain_text("Theo Lindgren")
    if path == "/" and state in WAY_IN:
        expect(w.tid(WAY_IN[state])).to_be_visible()
    if path == "/" and state not in ("direct-link", "invited", *OUTSIDE):
        expect(w.tid("answers-callout")).to_have_count(0)
    if state == "before-switch" and path == "/":
        # Spec 11: whoever answered the onboarding of before v2 completes their profile, filled in from those answers,
        # and is in with the page's button: no application, so no box to commit.
        expect(w.page).to_have_url(URL + "/join")
        expect(w.tid("page-head")).to_contain_text("Complete your profile")
        expect(w.tid("about")).not_to_be_empty()
        expect(w.page.locator("input[name=other]")).to_have_value("Handing out flyers at the plant gate.")
        expect(w.tid("join-hub")).to_have_text("Join the volunteer hub")
        expect(w.tid("visibility-note")).to_be_visible()
        expect(w.tid("commitment")).to_have_count(0)
    if state == "active" and path == "/":
        expect(w.tid("month-end")).to_have_count(0)
    projects_checks(w, state, path)
    teams_checks(w, state, path)
    manage_checks(w, state, path)
    if state == "admin" and path == "/direct-links":
        expect(w.tid("link")).to_have_count(3)
        expect(w.tid("end-link")).to_have_count(1)
        expect(w.tid("came-in")).to_contain_text("Isaac Brennan")
        # What each does now: the one that lets people in enrolls, the two that let nobody in name no page.
        expect(w.tid("link-does")).to_have_text(
            [re.compile(r"^enrolls in Meet your representative · through "), "Ended", "Its last day has passed"]
        )
    if path == "/people":
        # Spec 16: everyone in the hub, nearest first, never an email address; Discord names to whoever has connected.
        expect(w.tid("person").first).to_be_visible()
        expect(w.page.get_by_text("@seed.example")).to_have_count(0)
        if state == "accepted":
            expect(w.tid("discord-name")).to_have_count(0)
        else:
            expect(w.tid("discord-name").first).to_be_visible()
        if state == "active":
            expect(w.tid("person").first.get_by_test_id("place")).to_contain_text("Asheville, NC")
    if path == "/me":
        expect(w.tid("email")).to_have_count(0)
        if state == "active":
            expect(w.tid("place")).to_have_text("Asheville, NC")
            expect(w.tid("standing")).to_have_text("Trial member")
            expect(w.tid("profile-teams")).to_contain_text("Comms team")
            expect(w.tid("profile-teams")).to_contain_text("Application sent")
            # Spec 12: a local group with its status.
            expect(w.tid("profile-teams")).to_contain_text("Forming local group · Team member")
        if state == "direct-link":
            expect(w.tid("profile-about")).to_have_count(0)
    if path == "/me/edit":
        # P 20: the application's questions, but not the one on events.
        expect(w.tid("interests")).to_be_visible()
        expect(w.tid("event")).to_have_count(0)
    if path == "/resources":
        expect(w.tid("resource-group").first).to_be_visible()
        expect(w.tid("edit-resources")).to_have_count(1 if state == "admin" else 0)
    if path == "/resources/edit":
        expect(w.tid("resources-text")).not_to_be_empty()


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
        expect(yours.get_by_test_id("card-get-started")).to_contain_text("Up next: RSVP to an event")
        # P 14.2: the two recommended ones, in their order.
        expect(w.tid("join").locator("h3")).to_have_text(
            ["Talk to friends about AI risk news", "Meet your representative"]
        )
    if path == "/" and state == "active":
        # Whoever is in a forming local group has its quest; a team's project of hers; her own, which waits.
        expect(yours.get_by_test_id("card-local-organizing")).to_be_visible()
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
        expect(w.tid("page-head")).to_contain_text("Manage")
    if state == "accepted" and path == "/projects/get-started/5":
        # Spec 14.2: its action is "Connect Discord", and it is optional; without Discord (the local stack) it is
        # marked like any step.
        expect(w.tid("page-head")).to_contain_text("Step 5 of 5 · Optional")
        expect(w.tid("mark-done").or_(w.tid("connect-discord"))).to_be_visible()
    if state == "accepted" and path == "/projects/talk-to-friends":
        expect(w.tid("join")).to_be_visible()
        expect(w.tid("steps").locator("li")).to_have_count(4)
        expect(w.tid("event-day")).to_contain_text("or the recording")
    if state == "accepted-nearby" and path == "/projects/talk-to-friends/1":
        # Anyone reads a step before joining: the workshop's RSVP and its recording, and no Mark done.
        expect(w.tid("step-action")).to_have_text(re.compile("RSVP"))
        expect(w.tid("recording")).to_be_visible()
        expect(w.tid("mark-done")).to_have_count(0)
    if state == "accepted-nearby" and path == "/projects/movie-night":
        # P 15.3: a team's project is joined from within the team; all of it can be read before. Its link back leads
        # to its team (Spec 21.3).
        expect(w.tid("join-team")).to_have_attribute("href", "/teams/asheville")
        expect(w.tid("join")).to_have_count(0)
        expect(w.tid("tasks").locator("li")).to_have_count(5)
        expect(w.tid("back")).to_have_attribute("href", "/teams/asheville")
        expect(w.tid("back")).to_have_text("People for a Pause Asheville")
    if state == "accepted-nearby" and path == "/projects/movie-night/4":
        # A task's page, to whoever may open its project: its how-to, and nobody takes it from outside.
        expect(w.tid("page-head")).to_contain_text("Task 4 of 5")
        expect(w.tid("assignee")).to_have_text("Open")
        expect(w.tid("how-to")).to_contain_text("Ask before you put one up")
        expect(w.tid("take-task")).to_have_count(0)
    if state == "active" and path == "/projects/get-started":
        # Spec 14.2: the last step, Discord's, is optional, and counts for nothing.
        expect(w.tid("progress")).to_have_text("Quest · 2 of 4 done")
        expect(w.tid("step-next")).to_contain_text("RSVP to an event")
        expect(w.tid("step-optional")).to_have_count(1)
        expect(w.tid("join")).to_have_count(0)
        expect(w.tid("leave")).to_have_count(0)
    if state == "accepted" and path == "/projects/get-started/2":
        # A step's link to a page of the hub, with what its button says.
        expect(w.tid("step-action")).to_have_attribute("href", "/teams")
        expect(w.tid("step-action")).to_contain_text("Open Teams")
    if state == "active" and path == "/projects/get-started/3":
        # Spec 21.3: done, on its line with Undo, and the next step below.
        expect(w.tid("done")).to_have_text("Done")
        expect(w.tid("undo")).to_be_visible()
        expect(w.tid("next-step")).to_contain_text("RSVP to an event")
    if state == "active" and path == "/projects/meet-your-representative/2":
        # Spec 14.2: a step has no button of its own but Get started's: its links stand in its how-to.
        expect(w.tid("step-action")).to_have_count(0)
        expect(w.tid("how-to").get_by_role("link", name="house.gov")).to_have_attribute(
            "href", "https://www.house.gov/representatives/find-your-representative"
        )
        expect(w.tid("resources")).to_have_count(0)
    if state == "active" and path == "/projects/meet-your-representative/4":
        expect(w.tid("report")).to_be_visible()
        expect(w.tid("mark-done")).to_contain_text("Send report")
    if state == "active" and path == "/projects/newsletter":
        expect(w.tid("team")).to_have_text("Comms team")
        expect(w.tid("back")).to_have_attribute("href", "/teams/comms")
        # Spec 21.3: each task opens its own page, where it is taken and marked; the parts in this order.
        expect(w.tid("tasks").locator("li a")).to_have_count(4)
        expect(w.tid("tasks").locator("li").nth(1)).to_contain_text("You")
        expect(w.tid("take-task")).to_have_count(0)
        expect(w.tid("members").locator("li")).to_have_count(3)
        expect(w.tid("manage")).to_have_count(0)
        parts = "[data-testid=about], [data-testid=instructions], [data-testid=tasks], [data-testid=resources], [data-testid=members]"
        order = w.page.locator(parts).evaluate_all("parts => parts.map((part) => part.dataset.testid)")
        assert order == ["about", "tasks", "resources", "members"], order
    if state == "active" and path == "/projects/newsletter/2":
        # Her own task's page: its how-to, and Mark done.
        expect(w.tid("page-head")).to_contain_text("Task 2 of 4")
        expect(w.tid("assignee")).to_have_text("You")
        expect(w.tid("how-to")).to_contain_text("300 words")
        expect(w.tid("mark-done")).to_be_visible()
        expect(w.tid("edit")).to_have_count(0)
    if state == "active" and path == "/projects/newsletter/4":
        expect(w.tid("assignee")).to_have_text("Open")
        expect(w.tid("take-task")).to_be_visible()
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
        w.page.locator("input[name=name]").fill("Our own name")
        w.tid("template").select_option("template-movie-night")
        expect(w.tid("template-brings").locator("li")).to_have_count(6)
        expect(w.page.locator("input[name=name]")).to_have_value("Movie night")
        expect(w.tid("description")).to_have_value(re.compile("A film and a talk"))
        # Its kind is the template's: picked, and out of sight while the template is.
        expect(w.page.locator("input[name=kind][value=collab]")).to_be_checked()
        expect(w.tid("kind")).to_be_hidden()
        w.tid("template").select_option("")
        expect(w.tid("template-brings")).to_have_count(0)
        expect(w.tid("kind")).to_be_visible()
        # Picked again, for the screenshot.
        w.tid("template").select_option("template-movie-night")
    if state == "active" and path == "/projects/senate-hearing-phone-bank":
        # P 15.5: a past project still opens, with its tasks and members, and takes nobody.
        expect(w.tid("page-head")).to_contain_text("Cancelled")
        expect(w.tid("tasks").locator("li")).to_have_count(3)
        expect(w.tid("apply")).to_have_count(0)
    if state == "month-end" and path == "/projects/t-shirts-and-stickers":
        expect(w.tid("apply")).to_have_attribute("href", "/projects/t-shirts-and-stickers/apply")
    if state == "month-end" and path == "/projects/t-shirts-and-stickers/apply":
        expect(w.tid("answer")).to_have_count(2)
    if state == "member" and path == "/projects/talk-to-friends/4":
        # Spec 14.2: the report is saved with the done mark, and its sender reads it.
        expect(w.tid("own-report")).to_contain_text("My brother-in-law")
    if state == "member" and path == "/projects/t-shirts-and-stickers":
        expect(w.tid("pending")).to_contain_text("Mei usually reviews")
        expect(w.tid("withdraw")).to_be_visible()
    if state == "creator" and path == "/projects/t-shirts-and-stickers":
        expect(w.tid("manage").get_by_test_id("waiting")).to_have_text("2")
    if state == "creator" and path == "/manage/t-shirts-and-stickers":
        # Spec 14.1: a project's creator manages it.
        expect(w.tid("accept")).to_have_count(2)
    if state == "team-lead" and path == "/projects/welcome-calls":
        expect(w.tid("manage")).to_be_visible()
    if state == "admin" and path == "/projects/template-flyering":
        # Spec 14.4: a template stands in no list and takes nobody; an admin opens it by its address.
        expect(w.tid("join")).to_have_count(0)
        expect(w.tid("manage")).to_be_visible()


def teams_checks(w, state, path):
    """Teams and its pages (P 17 to 19; Spec 14.8, 15, 21.2), as the seed's people meet them."""
    if path == "/" and state not in OUTSIDE:
        # Spec 21.2: no local group near you on Projects; Teams has it at its top.
        expect(w.tid("nearby")).to_have_count(0)
    if path == "/teams" and state == "direct-link":
        # The local group nearby: an established one, joined by application.
        near = w.tid("local").get_by_test_id("nearby").first
        expect(near).to_contain_text("People for a Pause Greenville")
        expect(near.get_by_test_id("stamp")).to_have_text("Local group")
        expect(near.get_by_test_id("status")).to_have_text("Established")
        expect(near.get_by_test_id("apply")).to_have_attribute("href", "/teams/greenville/apply")
    if path == "/teams":
        local = w.tid("local")
        # P 18: the title alone, without a chip above it; "All local groups" in blue (Spec 21.7).
        expect(w.tid("page-head").locator("p")).to_have_count(0)
        expect(w.tid("lead")).to_have_attribute("href", "/teams/lead")
        expect(w.tid("all-local")).to_have_text("All local groups")
        expect(w.tid("all-local")).to_have_class(re.compile("text-blue"))
        if state in ("accepted", "team-lead"):
            # P 18: in no local group, and none within 50 miles: creating one is the main button.
            expect(local.locator("h2")).to_have_text("Get started with local organizing")
            expect(local.get_by_test_id("none-nearby")).to_contain_text("No local group within 50 miles of you.")
            expect(local.get_by_test_id("create-community")).to_have_attribute("href", "/teams/new")
            expect(local.get_by_test_id("create-community")).to_have_text("Create your local group")
        if state == "accepted":
            expect(w.tid("yours")).to_have_count(0)
            expect(w.tid("national").locator("article")).to_have_count(2)
        if state == "team-lead":
            # Her own team stands among hers, with the applications that wait, and not among those to join.
            expect(w.tid("yours").get_by_test_id("card-community-engagement")).to_contain_text("Lead")
            expect(w.tid("yours").get_by_test_id("waiting")).to_have_text("2 to review")
            expect(w.tid("national").locator("article")).to_have_count(1)
        if state == "accepted-nearby":
            # The teams within 50 miles, nearest first, each with its way in; the nearest's is the main button.
            expect(local.get_by_test_id("nearby-team")).to_have_text(
                ["People for a Pause Asheville", "People for a Pause Greenville"]
            )
            expect(local.get_by_test_id("nearby").first).to_contain_text("4 mi from you · 4 members")
            # Spec 12: one name, "Local group", and how far each is beside it.
            expect(local.get_by_test_id("nearby").get_by_test_id("stamp")).to_have_text(["Local group", "Local group"])
            expect(local.get_by_test_id("nearby").get_by_test_id("status")).to_have_text(["Forming", "Established"])
            expect(local.get_by_test_id("nearby").first.get_by_test_id("join")).to_be_visible()
            expect(local.get_by_test_id("nearby").last.get_by_test_id("apply")).to_be_visible()
            expect(local.get_by_test_id("create-community")).to_have_text("Create a local group")
        if state == "active":
            # P 18: your teams, each with what you are there; whoever is in a local group creates no second.
            yours = w.tid("yours")
            expect(yours.get_by_test_id("card-asheville")).to_contain_text("Team member")
            expect(yours.get_by_test_id("card-asheville").get_by_test_id("status")).to_have_text("Forming")
            expect(yours.get_by_test_id("card-comms")).to_contain_text("Trial team member")
            expect(yours.get_by_test_id("card-comms").get_by_test_id("status")).to_have_count(0)
            expect(yours.get_by_test_id("card-community-engagement")).to_contain_text("Application sent")
            expect(local.locator("h2")).to_have_text("Join a local group")
            expect(w.tid("create-community")).to_have_count(0)
            expect(w.tid("national")).to_have_count(0)
        if state == "creator":
            expect(w.tid("yours").get_by_test_id("card-boise")).to_contain_text("Boise, ID")
    if path == "/teams/local":
        # Every local group, forming or established, nearest first, with its status and its miles.
        expect(w.tid("page-head")).to_contain_text("All local groups")
        expect(w.page.locator("article")).to_have_count(4)
        expect(w.page.locator("article").get_by_test_id("stamp")).to_have_text(["Local group"] * 4)
        if state == "active":
            expect(w.page.locator("article").first).to_contain_text("People for a Pause Asheville")
            expect(w.page.locator("article").first).to_contain_text("Team member")
    if state == "accepted" and path == "/teams/new":
        # Spec 14.8, P 18: the town is the person's own, in front of it the name that follows from it.
        expect(w.page.locator("input[name=town]")).to_have_value("Albuquerque")
        expect(w.tid("community-form")).to_contain_text("People for a Pause")
    if state == "accepted" and path == "/teams/comms":
        # P 19: whoever is not in it reads what it does and who is in it, and has the way in; nothing of its members'.
        expect(w.tid("apply")).to_have_attribute("href", "/teams/comms/apply")
        expect(w.tid("about")).to_contain_text("Who should apply")
        expect(w.tid("projects").locator("article")).to_have_count(4)
        expect(w.tid("members").locator("li")).to_have_text(
            [re.compile("Diane Kowalski · lead"), re.compile("Caleb Pike"), re.compile("trial team member")]
        )
        for members_only in ("resources", "create-project", "leave", "manage"):
            expect(w.tid(members_only)).to_have_count(0)
    if state == "accepted" and path == "/teams/comms/apply":
        # P 17.4: a team's application asks one question.
        expect(w.tid("application-text")).to_be_visible()
        expect(w.tid("commit")).to_have_count(0)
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
        # The quest that comes with a community is its members'.
        expect(w.tid("card-local-organizing")).to_have_count(0)
        expect(w.tid("card-movie-night")).to_be_visible()
        expect(w.tid("become-group")).to_have_count(0)
    if state == "active" and path == "/teams/asheville":
        # P 19: for a member the description is folded, the quest stands first among the projects, and she creates
        # a team project below them (Spec 21.4); each member edits the forming group's texts in its Manage, its
        # creator no more than the others (Spec 14.1), and any member applies for it to become established.
        expect(w.tid("page-head")).to_contain_text("Team member")
        # Spec 12: one name, and beside its name how far it is.
        expect(w.tid("page-head").locator("p").first).to_have_text("Local group")
        expect(w.tid("page-head").get_by_test_id("status")).to_have_text("Forming")
        expect(w.tid("page-head").get_by_test_id("create-project")).to_have_count(0)
        expect(w.tid("about").locator("summary")).to_have_text("About People for a Pause Asheville")
        expect(w.tid("resources")).to_contain_text("meeting notes")
        expect(w.tid("projects").locator("h3")).to_have_text(["Getting started with local organizing", "Movie night"])
        expect(w.tid("projects").get_by_test_id("create-project")).to_have_attribute(
            "href", "/teams/asheville/new-project"
        )
        expect(w.tid("members").locator("li")).to_have_count(4)
        expect(w.tid("manage")).to_be_visible()
        expect(w.tid("become-group")).to_have_attribute("href", "/teams/asheville/become-a-group")
        expect(w.tid("become-group")).to_have_text("Apply to become an established group")
        expect(w.tid("leave")).to_be_visible()
        # Spec 17.3, where Discord is on (the four DISCORD_* set): a forming group has no channel of its own, and
        # to whoever has connected its page shows the channel of everyone who organizes locally.
        if w.tid("discord").count():
            expect(w.tid("discord").locator("p")).to_have_text(["Local organizing on Discord"])
            expect(w.tid("open-discord")).to_have_count(0)
            expect(w.tid("open-discord-also")).to_have_attribute("href", re.compile(r"/1573469481710256279$"))
    if state == "active" and path == "/teams/asheville/new-project":
        # The form of "Create a project", with its templates; a team's project is never listed.
        w.tid("template").select_option("template-flyering")
        expect(w.tid("template-brings").locator("li")).to_have_count(5)
        expect(w.page.locator("input[name=name]")).to_have_value("Flyering")
        expect(w.tid("listed")).to_have_count(0)
    if state == "active" and path == "/teams/asheville/become-a-group":
        expect(w.tid("page-head")).to_contain_text("Become an established group")
        expect(w.tid("lead").locator("label")).to_have_count(4)
    if state == "active" and path == "/teams/comms":
        # P 17.4: a trial team member has a team member's rights.
        expect(w.tid("page-head")).to_contain_text("Trial team member")
        expect(w.tid("resources")).to_be_visible()
        expect(w.tid("create-project")).to_be_visible()
        expect(w.tid("card-newsletter")).to_contain_text("Your task")
        expect(w.tid("manage")).to_have_count(0)
        # A national team has its own channel alone.
        expect(w.tid("open-discord-also")).to_have_count(0)
    if state == "active" and path == "/teams/community-engagement":
        expect(w.tid("page-head")).to_contain_text("Application sent")
        expect(w.tid("pending")).to_contain_text("Alicia usually reviews")
        expect(w.tid("withdraw")).to_be_visible()
        expect(w.tid("apply")).to_have_count(0)
        expect(w.tid("resources")).to_have_count(0)
    if state == "member" and path == "/teams/greenville":
        expect(w.tid("page-head").get_by_test_id("status")).to_have_text("Established")
        expect(w.tid("lead")).to_have_text("Walt Hensley")
        expect(w.tid("apply")).to_have_attribute("href", "/teams/greenville/apply")
    if state == "team-lead" and path == "/teams/community-engagement":
        expect(w.tid("page-head")).to_contain_text("Lead")
        expect(w.tid("manage").get_by_test_id("waiting")).to_have_text("2")
        w.tid("leave").locator("summary").click()
        expect(w.tid("leave-lead")).to_be_visible()
    if state == "creator" and path == "/teams/boise":
        # Spec 15: the forming group's application to become established waits for the admins.
        expect(w.tid("becoming")).to_have_text("Your group’s application to become established is in.")
        expect(w.tid("become-group")).to_have_count(0)
        expect(w.tid("manage")).to_be_visible()
    if state in ("creator", "month-end") and path in ("/manage/boise", "/manage/asheville"):
        # Spec 14.1: a community has no lead; each member, its creator too, edits its description and resources,
        # and nothing else: no name, town or ZIP code, no members to remove, no Admin.
        expect(w.page.locator("textarea[name=description]")).to_be_visible()
        expect(w.page.locator("textarea[name=resources]")).to_be_visible()
        for absent in ("input[name=name]", "input[name=place]", "input[name=zip]"):
            expect(w.page.locator(absent)).to_have_count(0)
        for absent in ("manage-members", "remove-member", "admin"):
            expect(w.tid(absent)).to_have_count(0)
    if state == "month-end" and path == "/teams/asheville":
        expect(w.tid("manage")).to_be_visible()
        expect(w.tid("manage").get_by_test_id("waiting")).to_have_count(0)
    if state == "group-lead" and path == "/teams/greenville" and w.tid("discord").count():
        # Spec 17.3, where Discord is on: an established group keeps the channel it has from before, and below it
        # the channel of everyone who organizes locally.
        expect(w.tid("discord").locator("p")).to_have_text(
            ["People for a Pause Greenville on Discord", "Local organizing on Discord"]
        )
    if state == "admin" and path == "/teams/greenville":
        # Rule 17: an admin joins at once what others apply to.
        expect(w.tid("join")).to_be_visible()
        expect(w.tid("apply")).to_have_count(0)


def manage_checks(w, state, path):
    """Manage and the admins' screens (Spec 14.1, 15, 18, 19), as the seed's lead, creator and admin meet them."""
    if state == "admin" and path == "/":
        # Spec 19: the count of all that waits: eight applications, and one request of each of the four kinds.
        expect(w.tid("applications-link").get_by_test_id("waiting")).to_have_text("13")
    if state == "admin" and path == "/applications":
        # Spec 19: first what waits for the core team, each decided here; then the rest, by what was applied to.
        expect(w.page.locator("h2")).to_have_text(
            [
                "To the hub",
                "To become a member",
                "To list a project",
                "To become an established group",
                "To lead a local group",
                "To projects and teams",
            ]
        )
        # Nothing decided stands here, and nothing is undone: the past applications to the hub are a page of their own.
        expect(w.tid("past-applications")).to_have_attribute("href", "/applications/past")
        expect(w.tid("decided")).to_have_count(0)
        expect(w.tid("hub-application")).to_have_count(1)
        expect(w.tid("member-request")).to_have_count(1)
        expect(w.tid("listing-request")).to_contain_text("A talk for churches and civic clubs")
        expect(w.tid("listing-request")).to_contain_text("by Laura Whitfield")
        group = w.tid("local-group-request")
        expect(group).to_contain_text("People for a Pause Boise")
        expect(group.get_by_test_id("lead")).to_have_text("Mei Zhao")
        expect(group).to_contain_text("150 stickers")
        expect(group.get_by_test_id("accept")).to_be_visible()
        lead = w.tid("lead-application").filter(has_text="Darnell Whitaker")
        expect(lead).to_contain_text("Plaza Midwood")
        expect(lead.get_by_test_id("accept")).to_be_visible()
        # Spec 15: the forming local group an applicant named, with the application.
        named = w.tid("lead-application").filter(has_text="Priya Raman")
        expect(named).to_contain_text("Your local group")
        expect(named).to_contain_text("People for a Pause Asheville")
        expect(lead).not_to_contain_text("Your local group")
        # Spec 12: an established group among what waits, with its status.
        expect(w.tid("waiting-in").filter(has_text="People for a Pause Greenville")).to_contain_text(
            "Established local group"
        )
        # The applications to lead a local group stand in their own part, the other vacancy's with the rest.
        expect(w.tid("waiting-in")).to_have_count(5)
        expect(w.tid("group-applications")).not_to_contain_text("Lead a local group")
    if state == "admin" and path == "/applications/past":
        # Spec 19: the past applications to the hub, newest first, to read: what was decided, when, by whom.
        expect(w.tid("past-application").first).to_be_visible()
        victor = w.tid("past-application").filter(has_text="Victor Hale")
        expect(victor.get_by_test_id("past-decision")).to_contain_text("Rejected")
        expect(victor.get_by_test_id("past-decision")).to_contain_text("by Renee")
        expect(w.tid("past-application").filter(has_text="Laura Whitfield")).to_contain_text("Accepted")
        victor.locator("summary").click()
        expect(victor.get_by_test_id("past-written")).to_contain_text("Why AI risk")
        for absent in ("accept", "reject", "undo-request"):
            expect(w.tid(absent)).to_have_count(0)
    if state == "admin" and path == "/manage":
        # Spec 18: a national team, a local group, a direct link; the announcement stays. And the templates.
        for kind in ("national_team", "local_group"):
            expect(w.tid(f"add-{kind}")).to_have_attribute("href", f"/manage?kind={kind}")
        expect(w.tid("add-quest")).to_have_count(0)
        expect(w.tid("direct-links-link")).to_be_visible()
        expect(w.tid("announcement-link")).to_be_visible()
        expect(w.tid("template")).to_have_count(3)
        expect(w.tid("enrolls").locator("span.font-bold")).to_have_text(
            ["Get started", "Getting started with local organizing"]
        )
    if state == "admin" and path == "/manage?kind=local_group":
        # Spec 15, 18: a local group is added established, for whoever will lead it.
        expect(w.tid("page-head").get_by_test_id("status")).to_have_text("Established")
        expect(w.page.locator("input[name=leadEmail]")).to_have_value("renee@seed.example")
        expect(w.page.locator("input[name=zip]")).to_be_visible()
        expect(w.page.locator("input[name=commitment]")).to_have_count(0)
        # Spec 17.3: a local group gets no Discord channel, also where Discord is on.
        expect(w.page.locator("input[name=discordChannel]")).to_have_count(0)
    if state == "admin" and path == "/manage?kind=national_team":
        expect(w.page.locator("input[name=zip]")).to_have_count(0)
        expect(w.page.locator("textarea[name=questions]")).to_be_visible()
    if state == "admin" and path == "/manage/talk-to-friends":
        # Spec 14.1: a quest's steps and the reports; what admins set of a project.
        expect(w.tid("manage-step")).to_have_count(4)
        expect(w.tid("manage-reports")).to_contain_text("Who did you talk to, and how did they react?")
        expect(w.tid("report")).to_contain_text("My brother-in-law")
        expect(w.tid("listed")).to_be_checked()
        expect(w.page.locator("input[name=recommended]")).to_have_value("1")
        expect(w.tid("template")).not_to_be_checked()
        expect(w.tid("end")).to_be_visible()
        expect(w.tid("manage-tasks")).to_have_count(0)
    if state == "admin" and path == "/manage/a-talk-for-churches-and-civic-clubs":
        expect(w.tid("listed")).not_to_be_checked()
        expect(w.tid("manage-task")).to_have_count(3)
    if state == "admin" and path == "/manage/template-flyering":
        # Spec 14.4: a template is a project an admin marked Template; nobody ends it.
        expect(w.tid("template")).to_be_checked()
        expect(w.tid("manage-task")).to_have_count(4)
        expect(w.tid("manage-end")).to_have_count(0)
    if state == "admin" and path == "/manage/get-started":
        # A quest nobody joins: its content and steps; never listed anew, a template, hidden, ended or removed.
        expect(w.tid("manage-step")).to_have_count(5)
        for absent in ("listed", "template", "hide", "manage-end", "remove", "manage-members"):
            expect(w.tid(absent)).to_have_count(0)
    if state == "admin" and path == "/manage/start-a-local-group":
        # The vacancy behind "Apply to lead a local group": what its page says and asks; its address stays.
        expect(w.page.locator("textarea[name=questions]")).to_be_visible()
        expect(w.page.locator("input[name=slug]")).to_be_hidden()
        expect(w.page.locator("input[name=commitment]")).to_have_count(0)
    if state == "admin" and path == "/manage/boise":
        # Spec 15: naming a forming group's lead makes it established.
        expect(w.page.locator("input[name=leadEmail]")).to_have_value("")
        expect(w.tid("leadEmail-note")).to_contain_text("Naming one makes it established")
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
    if state == "team-lead" and path == "/manage/welcome-calls":
        # A team's project is managed by its team's lead: its tasks, each with whose it is, each opening its form.
        expect(w.tid("manage-task")).to_have_count(3)
        expect(w.tid("task-facts")).to_have_text(["Alicia Moreno", "Nadia Haddad", "Open"])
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
        expect(w.tid("listed")).to_have_count(0)
    if state == "group-lead" and path == "/manage/greenville":
        expect(w.page.locator("input[name=place]")).to_have_value("Greenville, SC")
        expect(w.page.locator("input[name=zip]")).to_have_value("29609")


def npm(*args):
    return subprocess.run(["npm", "run", "-s", *args], capture_output=True, text=True, check=True).stdout.strip()


class Walk:
    """One person's browser at one width."""

    def __init__(self, browser, width, options, shots, errors):
        self.width = width
        self.context = browser.new_context(**options)
        self.page = self.context.new_page()
        self.shots = shots
        self.page.on("console", lambda msg: errors.append(f"console: {msg.text}") if msg.type == "error" else None)
        self.page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))

    def tid(self, test_id):
        return self.page.get_by_test_id(test_id)

    def goto(self, path):
        response = self.page.goto(URL + path)
        assert response and response.ok, f"{path} answered {response.status if response else 'nothing'}"

    def sign_in(self, email, state=None):
        """Signs in with a fresh link. `state`, one of the seed's as it stands: its landing page's button says where it
        leads (Spec 6), "Apply now" for whoever has signed up and not applied, and is screenshotted for two of them."""
        link = npm("sign-in-link", "--", email)
        self.goto(link[link.index("/sign-in/link") :])
        expect(self.page.get_by_text(email)).to_be_visible()
        if state:
            expect(self.tid("sign-in")).to_have_text("Apply now" if state in APPLY_NOW else "Sign in")
            expect(self.tid("page-head")).to_contain_text("Apply to join" if state in APPLY_NOW else "Sign in")
            if state in ("new", "active"):
                self.shot(f"{state}-sign-in-link")
        self.tid("sign-in").click()
        expect(self.page).not_to_have_url(re.compile("/sign-in"))
        expect(self.tid("home")).to_be_visible()

    def shot(self, label):
        self.shots[0] += 1
        # Every page links the privacy page at its foot, and has the switch between light and dark in its top bar, left
        # of the profile's initials where there are any (Spec 21.1).
        expect(self.tid("footer-privacy")).to_have_attribute("href", "https://peopleforapause.net/privacy/")
        expect(self.page.locator("header").get_by_test_id("theme-switch")).to_be_visible()
        expect(self.page.locator("footer").get_by_test_id("theme-switch")).to_have_count(0)
        if self.tid("me").count():
            left = self.tid("theme-switch").bounding_box()["x"]
            assert left < self.tid("me").bounding_box()["x"], "the switch is not left of the initials"
        # No field keeps the focus: its blue frame is no part of the page's colors.
        self.page.evaluate("document.activeElement?.blur(); window.scrollTo(0, 0)")
        self.page.wait_for_timeout(200)
        self.page.screenshot(path=OUT / f"{self.width}-{self.shots[0]:03d}-{label}.png", full_page=True)

    def close(self):
        self.context.close()


def story(browser, width, options, shots, errors, emails):
    """The way into the hub, saved for real (Spec 6 to 11), on the seed as the pages above left it."""

    def walk(state):
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(emails[state])
        return w

    # Applying: a form without a tag comes back, with what was typed and the box to commit still ticked; complete, it
    # waits. The experience may stay empty (Spec 7).
    new = walk("new")
    new.goto("/people")
    expect(new.page).to_have_url(URL + "/apply")
    new.tid("about").fill("I teach music in Tulsa.")
    new.tid("why").fill("My students.")
    new.tid("hours").get_by_text("2–5 hours").click()
    new.tid("event").get_by_text("Yes").click()
    new.page.locator("input[name=which-event]").fill("The march in Tulsa")
    new.tid("commitment").check()
    new.tid("apply").click()
    expect(new.tid("notice")).to_be_visible()
    expect(new.tid("about")).to_have_value("I teach music in Tulsa.")
    expect(new.tid("commitment")).to_be_checked()
    new.shot("story-application-without-a-tag")
    new.tid("interests").get_by_text("Organizing events").click()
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

    # An admin reads it with all it says, and accepts: a trial member, with the tabs.
    admin = walk("admin")
    admin.goto("/applications")
    application = admin.tid("hub-application").filter(has_text="Olivia Hartman")
    expect(application).to_contain_text("The march in Tulsa")
    expect(application).to_contain_text("olivia@seed.example")
    application.get_by_test_id("accept").click()
    expect(admin.tid("hub-application").filter(has_text="Olivia Hartman")).to_have_count(0)
    # Decided, it leaves the list for the past applications, newest first; nothing there undoes it (Spec 19).
    admin.tid("past-applications").click()
    expect(admin.tid("past-application").first).to_contain_text("Olivia Hartman")
    expect(admin.tid("past-decision").first).to_contain_text("Accepted")
    new.goto("/")
    expect(new.page).to_have_url(URL + "/projects")
    expect(new.tid("tabs")).to_be_visible()
    expect(new.tid("answers-callout")).to_have_count(0)
    new.close()

    # Invited at the switch: one button, and on to the page that was asked for; then the callout.
    invited = walk("invited")
    invited.goto("/teams/madison")
    expect(invited.page).to_have_url(URL + "/join?next=%2Fteams%2Fmadison")
    invited.tid("join-hub").click()
    expect(invited.page).to_have_url(URL + "/teams/madison")
    expect(invited.tid("page-head")).to_contain_text("Team member")
    invited.goto("/")
    expect(invited.tid("answers-callout")).to_be_visible()
    invited.tid("answer").click()
    expect(invited.page).to_have_url(URL + "/apply")
    expect(invited.tid("commitment")).to_have_count(0)
    invited.shot("story-invited-answers")
    invited.close()

    # Answered the onboarding before the switch (Spec 11; rule 50): no application and no approval. He completes his
    # profile: without a tag the form comes back with what was typed; complete, its button lets him in, a trial member,
    # and leads on to the page he asked for. Nothing waits for the admins.
    before = walk("before-switch")
    before.goto("/people")
    expect(before.page).to_have_url(URL + "/join?next=%2Fpeople")
    expect(before.tid("tabs")).to_have_count(0)
    before.tid("why").fill("The same thing for everybody at once.")
    before.tid("event").get_by_text("No").click()
    before.tid("join-hub").click()
    expect(before.tid("notice")).to_be_visible()
    expect(before.page).to_have_url(URL + "/join?error=1&next=%2Fpeople")
    expect(before.tid("why")).to_have_value("The same thing for everybody at once.")
    before.shot("story-onboarded-without-a-tag")
    before.tid("interests").get_by_text("Flyering and tabling").click()
    before.tid("join-hub").click()
    expect(before.page).to_have_url(URL + "/people")
    expect(before.tid("tabs")).to_be_visible()
    before.goto("/me")
    expect(before.tid("standing")).to_have_text("Trial member")
    before.goto("/")
    expect(before.tid("answers-callout")).to_have_count(0)
    admin.goto("/applications")
    expect(admin.tid("hub-application").filter(has_text="Peter Novak")).to_have_count(0)
    # A direct link, opened in the hub: it puts him into the project it leads to, and on to its page (rule 49). Signed
    # in outside the hub it has one button, which `journey` presses.
    before.goto("/join/seed-lobbying-workshop")
    expect(before.page).to_have_url(URL + "/projects/meet-your-representative")
    expect(before.tid("tabs")).to_be_visible()
    expect(before.tid("progress")).to_have_text("Quest · 0 of 4 done")
    expect(before.tid("join")).to_have_count(0)
    before.shot("story-direct-link-enrolled")
    before.close()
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
    past = admin.tid("past-application").filter(has_text="Marcus Ellery")
    past.get_by_role("link", name="Marcus Ellery").click()
    admin.tid("take-out").locator("summary").click()
    admin.shot("story-admin-take-out")
    admin.tid("take-out-confirm").click()
    expect(admin.tid("taken-out")).to_be_visible()
    expect(admin.tid("take-out")).to_have_count(0)
    out = walk("accepted-nearby")
    out.goto("/people")
    expect(out.page).to_have_url(URL + "/apply")
    expect(out.tid("tabs")).to_have_count(0)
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
    # The feedback from the waiting page, first, with its kind.
    admin.goto("/feedback")
    expect(admin.tid("feedback-item").first).to_contain_text("Can I come to an event before I'm accepted?")
    expect(admin.tid("feedback-item").first.get_by_test_id("feedback-kind")).to_have_text("Question")
    expect(admin.tid("feedback-item").first).to_contain_text("/apply")
    admin.close()


def people(browser, width, options, shots, errors, emails):
    """People, profiles and Resources, saved for real (Spec 14.5, 16), on the seed as the pages above left it."""

    def walk(state):
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(emails[state])
        return w

    # The filters, a form the server answers, folded on a phone: whoever picked any of the interests, with the hours.
    active = walk("active")
    active.goto("/people")
    if width == "phone":
        expect(active.tid("filters")).to_be_hidden()
        active.tid("filters-toggle").click()
    active.tid("filter-interests").get_by_text("Graphic design").click()
    active.tid("filter-hours").get_by_text("2 or more").click()
    active.tid("filter").click()
    expect(active.page).to_have_url(URL + "/people?interests=design&hours=from_2_to_5")
    expect(active.tid("people-count")).to_contain_text(" of ")
    rows = active.tid("person")
    expect(rows.first).to_be_visible()
    for row in rows.all():
        expect(row.get_by_test_id("interests")).to_contain_text("Graphic design")
        expect(row).not_to_contain_text("1–2 hours")
    active.shot("story-people-filtered")
    # A row opens the profile, with the miles from the reader and no email address.
    rows.first.get_by_role("link").click()
    expect(active.page).to_have_url(re.compile(r"/people/[0-9a-f-]{36}$"))
    expect(active.tid("place")).to_contain_text("mi from you")
    expect(active.tid("email")).to_have_count(0)
    expect(active.tid("take-out")).to_have_count(0)
    active.shot("story-profile")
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
    carmen.close()

    # An admin: the email address on a profile, and the way out of the hub; the old address leads there.
    admin = walk("admin")
    admin.goto("/people")
    admin.tid("person").filter(has_text="Carmen Ortiz").get_by_role("link").click()
    expect(admin.tid("email")).to_have_text("carmen@seed.example")
    expect(admin.tid("take-out")).to_be_visible()
    admin.shot("story-admin-profile")
    profile = admin.page.url[len(URL) :]
    admin.goto(profile.replace("/people/", "/p/"))
    expect(admin.page).to_have_url(URL + profile)
    # Whoever is not in the hub reads nobody's profile.
    outside = walk("rejected")
    outside.goto(profile)
    expect(outside.page).to_have_url(URL + "/apply")
    outside.close()
    # Resources: one markdown text, its headings the cards.
    admin.goto("/resources")
    admin.tid("edit-resources").click()
    text = admin.tid("resources-text")
    text.fill(text.input_value() + "\n\n### Fundraising\n\n- [Asking friends](https://example.com/docs/asking)")
    admin.tid("save").click()
    expect(admin.page).to_have_url(URL + "/resources")
    expect(admin.tid("resource-group").filter(has_text="Fundraising")).to_contain_text("Asking friends")
    admin.shot("story-admin-resources")
    admin.close()


def projects(browser, width, options, shots, errors, emails):
    """Projects, saved for real (P 14 to 16; Spec 14.2 to 14.7), on the seed as the story above left it."""

    def walk(state):
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(emails[state])
        return w

    # Joining a quest with one click; a step marked done, and undone; a report sent.
    new = walk("accepted")
    new.goto("/projects/meet-your-representative")
    new.tid("join").click()
    expect(new.tid("progress")).to_have_text("Quest · 0 of 4 done")
    expect(new.tid("step-next")).to_contain_text("Read the resources")
    new.tid("step-next").get_by_role("link").click()
    expect(new.tid("how-to").get_by_role("link", name="the meeting guide")).to_be_visible()
    new.tid("mark-done").click()
    # Spec 21.3: "Done" and Undo on the line Mark done stood on, the way to the next step below.
    expect(new.tid("done")).to_have_text("Done")
    expect(new.tid("next-step")).to_contain_text("Ask for a meeting")
    new.shot("projects-step-done")
    new.tid("undo").click()
    expect(new.tid("mark-done")).to_be_visible()
    new.goto("/projects/meet-your-representative/4")
    new.tid("report").fill("The district director. She asked for the handout.")
    new.tid("mark-done").click()
    expect(new.tid("own-report")).to_contain_text("She asked for the handout.")
    new.shot("projects-report-sent")
    new.goto("/")
    expect(new.tid("yours").get_by_test_id("card-meet-your-representative")).to_contain_text("1 of 4 steps done")
    expect(new.tid("join").get_by_test_id("card-meet-your-representative")).to_have_count(0)
    # Leave: out, with Join back on the page.
    new.goto("/projects/meet-your-representative")
    new.tid("leave").locator("summary").click()
    new.tid("leave-confirm").click()
    expect(new.tid("join")).to_be_visible()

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

    # A project from a template, picked in its form (Spec 14.4): its tasks come along with their how-tos, and it is
    # unlisted, its creator's to invite people to.
    new.goto("/projects/new")
    new.tid("template").select_option("template-flyering")
    expect(new.page.locator("input[name=name]")).to_have_value("Flyering")
    new.page.locator("input[name=name]").fill("Flyers at the farmers market")
    new.tid("create").click()
    expect(new.page).to_have_url(URL + "/projects/flyers-at-the-farmers-market")
    expect(new.tid("tasks").locator("li")).to_have_count(4)
    expect(new.tid("invite")).to_be_visible()
    expect(new.tid("waits-for-approval")).to_have_count(0)
    # A task opens its page (Spec 14.1): taken there, marked done, and not done again.
    new.tid("tasks").locator("li").first.get_by_role("link").click()
    expect(new.page).to_have_url(URL + "/projects/flyers-at-the-farmers-market/1")
    expect(new.tid("how-to")).to_contain_text("Saturday mornings")
    new.tid("take-task").click()
    expect(new.tid("assignee")).to_have_text("You")
    new.tid("mark-done").click()
    expect(new.tid("done")).to_have_text("Done")
    expect(new.tid("next-task")).to_contain_text("Make the flyer and print 50")
    new.shot("projects-task-done")
    new.tid("undo").click()
    expect(new.tid("mark-done")).to_be_visible()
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
    other.tid("take-task").click()
    other.tid("mark-done").click()
    expect(other.tid("undo")).to_be_visible()
    other.goto("/projects/flyers-at-the-farmers-market")
    other.tid("leave").locator("summary").click()
    other.tid("leave-confirm").click()
    expect(other.tid("join")).to_be_visible()
    other.goto("/projects/flyers-at-the-farmers-market/2")
    expect(other.tid("assignee")).to_have_text("You")
    expect(other.tid("page-head")).to_contain_text("Done")
    expect(other.tid("task-actions")).to_have_count(0)
    other.shot("projects-task-done-left")
    other.close()
    # Its request to be listed, from its foot; then "End project": a past project.
    new.goto("/projects/flyers-at-the-farmers-market")
    new.tid("list").locator("summary").click()
    new.shot("projects-created-list")
    new.tid("list-confirm").click()
    expect(new.tid("waits-for-approval")).to_be_visible()
    expect(new.tid("page-head")).to_contain_text("Waiting for approval")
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
    # With "List it for everyone" ticked the request waits from the start; a quest by application.
    new.goto("/projects/new")
    new.page.locator("input[name=name]").fill("Letters to the editor")
    new.tid("kind").get_by_text("Quest").click()
    new.tid("join").get_by_text("By application").click()
    new.tid("questions").fill("What would you write about?")
    new.tid("listed").check()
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


def teams(browser, width, options, shots, errors, emails):
    """Teams, saved for real (P 17 to 19; Spec 14.7, 14.8, 15), on the seed as the pages above left it."""

    def walk(state):
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(emails[state])
        return w

    # The local group nearby, a forming one, joined with one click from the top of Teams: a team member, with the
    # quest that comes with a forming group; and Leave, after which Join stands on its page again.
    near = walk("accepted-nearby")
    near.goto("/teams")
    near.tid("local").get_by_test_id("nearby").first.get_by_test_id("join").click()
    expect(near.page).to_have_url(URL + "/teams/asheville")
    expect(near.tid("page-head")).to_contain_text("Team member")
    expect(near.tid("size")).to_have_text("5 members")
    expect(near.tid("projects").locator("h3").first).to_have_text("Getting started with local organizing")
    near.shot("teams-joined-community")
    near.goto("/")
    expect(near.tid("yours").get_by_test_id("card-local-organizing")).to_be_visible()
    near.goto("/teams/asheville")
    near.tid("leave").locator("summary").click()
    near.tid("leave-confirm").click()
    expect(near.tid("join")).to_be_visible()
    expect(near.tid("size")).to_have_text("4 members")
    near.close()

    # A forming group has no lead: each member edits its description and resources in its Manage, and Save leads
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
    member.close()

    # Creating a local group, a forming one: named after its town, at its town's address, its creator a member like
    # any other.
    new = walk("accepted")
    new.goto("/teams")
    new.tid("create-community").click()
    expect(new.tid("page-head")).to_contain_text("Create your local group")
    new.tid("description").fill("For anyone in or near Albuquerque.")
    expect(new.tid("create")).to_have_text("Create local group")
    new.tid("create").click()
    expect(new.page).to_have_url(URL + "/teams/albuquerque")
    expect(new.tid("page-head")).to_contain_text("People for a Pause Albuquerque")
    expect(new.tid("page-head")).to_contain_text("Team member")
    expect(new.tid("page-head").get_by_test_id("status")).to_have_text("Forming")
    expect(new.tid("place")).to_contain_text("Albuquerque, NM")
    # The quest that comes with a forming group is hers from here on, first among its projects.
    expect(new.tid("projects").locator("h3")).to_have_text(["Getting started with local organizing"])
    expect(new.tid("manage")).to_be_visible()
    new.shot("teams-community-created")
    # Whoever is in a local group creates no second one.
    new.goto("/teams/new")
    expect(new.page).to_have_url(URL + "/teams")
    expect(new.tid("yours").get_by_test_id("card-albuquerque")).to_contain_text("Team member")
    expect(new.tid("create-community")).to_have_count(0)
    # A team project from a template: its tasks come along, and it stands on the team's page, never listed.
    new.goto("/teams/albuquerque")
    new.tid("create-project").click()
    new.tid("template").select_option("template-tabling")
    new.tid("create").click()
    expect(new.page).to_have_url(URL + "/projects/tabling")
    expect(new.tid("team")).to_have_text("People for a Pause Albuquerque")
    expect(new.tid("tasks").locator("li")).to_have_count(5)
    expect(new.tid("invite")).to_have_count(0)
    # Its link back leads to its team (Spec 21.3).
    expect(new.tid("back")).to_have_text("People for a Pause Albuquerque")
    new.tid("back").click()
    expect(new.tid("card-tabling")).to_contain_text("Joined")
    # Its application to become established: who would lead, and what it has done; then it waits.
    new.tid("become-group").click()
    new.tid("lead").get_by_text("Carmen Ortiz").click()
    new.tid("answer").fill("We ran a table at the growers’ market twice.")
    new.shot("teams-become-a-group")
    new.tid("send-application").click()
    expect(new.page).to_have_url(URL + "/teams/albuquerque")
    expect(new.tid("becoming")).to_be_visible()
    expect(new.tid("become-group")).to_have_count(0)

    # An application to a team: sent, withdrawn, sent again.
    new.goto("/teams/comms")
    new.tid("apply").click()
    new.tid("application-text").fill("I write for a living.")
    new.tid("send-application").click()
    expect(new.page).to_have_url(URL + "/teams/comms")
    expect(new.tid("page-head")).to_contain_text("Application sent")
    new.tid("withdraw").locator("summary").click()
    new.tid("withdraw-confirm").click()
    expect(new.tid("apply")).to_be_visible()
    new.tid("apply").click()
    new.tid("application-text").fill("I write for a living, and I’d like to edit.")
    new.tid("send-application").click()
    expect(new.tid("pending")).to_contain_text("Diane usually reviews")
    # Applying to lead a local group, naming the forming group she is in (Spec 15): sent, the page says so in the
    # form's place; Withdraw brings the form back.
    new.goto("/teams")
    new.tid("lead").click()
    expect(new.tid("answer")).to_have_count(6)
    for answer in new.tid("answer").all()[:5]:
        answer.fill("Albuquerque, with two neighbors.")
    expect(new.tid("community").locator("option")).to_have_text(["None", "People for a Pause Albuquerque"])
    new.tid("community").select_option(label="People for a Pause Albuquerque")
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

    # A local group is joined by application, which its lead accepts in Manage: a trial team member (P 17.4).
    applicant = walk("direct-link")
    applicant.goto("/teams")
    applicant.tid("local").get_by_test_id("nearby").first.get_by_test_id("apply").click()
    applicant.tid("application-text").fill("I live ten minutes from the market.")
    applicant.tid("send-application").click()
    expect(applicant.page).to_have_url(URL + "/teams/greenville")
    lead = walk("group-lead")
    lead.goto("/teams/greenville")
    expect(lead.tid("manage").get_by_test_id("waiting")).to_have_text("2")
    lead.tid("manage").click()
    lead.tid("application").filter(has_text="Isaac Brennan").get_by_test_id("accept").click()
    expect(lead.tid("decided-application").filter(has_text="Isaac Brennan")).to_contain_text("Accepted")
    lead.close()
    applicant.goto("/teams/greenville")
    expect(applicant.tid("page-head")).to_contain_text("Trial team member")
    expect(applicant.tid("members").locator("li").last).to_contain_text("Isaac Brennan · trial team member")
    expect(applicant.tid("create-project")).to_be_visible()
    expect(applicant.tid("card-saturday-market-table")).to_be_visible()
    applicant.shot("teams-trial-team-member")
    # In a local group now: Teams has "Join a local group".
    applicant.goto("/teams")
    expect(applicant.tid("local").locator("h2")).to_have_text("Join a local group")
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

    # A project's creator: a collab's tasks, each in a form of its own (Spec 14.1). One added with its how-to and given
    # to a member; one changed, given away and done; one opened again; one removed. Opening a form saves Manage's.
    creator = walk("creator")
    creator.goto("/manage/t-shirts-and-stickers")
    creator.page.locator("input[name=commitment]").fill("A few hours, in all")
    creator.tid("add-task").click()
    expect(creator.page).to_have_url(URL + "/manage/t-shirts-and-stickers/task")
    expect(creator.tid("task-done")).to_have_count(0)
    creator.page.locator("input[name=title]").fill("Order 50 stickers")
    creator.tid("task-assignee").select_option(label="Priya Raman")
    creator.tid("task-body").fill("From the shop with the best price in [the list](https://example.com/docs/print-shops).")
    creator.shot("manage-task-form")
    creator.tid("save-task").click()
    expect(creator.page).to_have_url(URL + "/manage/t-shirts-and-stickers#tasks")
    expect(creator.page.locator("input[name=commitment]")).to_have_value("A few hours, in all")
    tasks = creator.tid("manage-task")
    expect(tasks).to_have_count(4)
    expect(tasks.last).to_contain_text("Order 50 stickers")
    expect(tasks.last.get_by_test_id("task-facts")).to_have_text("Priya Raman")
    tasks.nth(2).get_by_test_id("open-task").click()
    expect(creator.page).to_have_url(re.compile(r"/manage/t-shirts-and-stickers/task\?id="))
    creator.page.locator("input[name=title]").fill("Set up the order form for the local teams")
    creator.tid("task-assignee").select_option(label="Mei Zhao")
    creator.tid("save-task").click()
    # A task that was changed is shown on its page.
    expect(creator.page).to_have_url(URL + "/projects/t-shirts-and-stickers/3")
    expect(creator.tid("page-head")).to_contain_text("Set up the order form for the local teams")
    expect(creator.tid("assignee")).to_have_text("You")
    expect(creator.tid("how-to")).to_contain_text("Print shops and prices")
    creator.tid("edit").click()
    creator.tid("task-done").check()
    creator.tid("save-task").click()
    expect(creator.tid("done")).to_have_text("Done")
    creator.goto("/manage/t-shirts-and-stickers")
    tasks.first.get_by_test_id("open-task").click()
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
    creator.goto("/projects/t-shirts-and-stickers")
    expect(creator.tid("task-done")).to_have_count(1)
    expect(creator.tid("tasks")).to_contain_text("Set up the order form for the local teams")
    # An application accepted, with what was typed into the form at that moment kept.
    creator.tid("manage").click()
    creator.page.locator("input[name=commitment]").fill("A few evenings")
    creator.tid("application").filter(has_text="Curtis Odom").get_by_test_id("accept").click()
    expect(creator.tid("decided-application").filter(has_text="Curtis Odom")).to_contain_text("Accepted")
    expect(creator.page.locator("input[name=commitment]")).to_have_value("A few evenings")
    expect(creator.tid("manage-member")).to_have_count(3)
    # "End project", and the way back.
    creator.tid("end").locator("summary").click()
    creator.tid("end-done").click()
    expect(creator.tid("ended")).to_contain_text("Done")
    expect(creator.tid("manage-tasks")).to_have_count(0)
    creator.shot("manage-ended")
    creator.goto("/")
    expect(creator.tid("yours-past")).to_contain_text("T-shirts and stickers · Done")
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
    lead.goto("/manage/welcome-calls")
    lead.tid("manage-task").last.get_by_test_id("open-task").click()
    expect(lead.tid("task-assignee").locator("option")).to_have_text(["Open", "Alicia Moreno", "Nadia Haddad"])
    lead.tid("task-assignee").select_option(label="Nadia Haddad")
    lead.tid("save-task").click()
    expect(lead.page).to_have_url(URL + "/projects/welcome-calls/3")
    expect(lead.tid("assignee")).to_have_text("Nadia Haddad")
    lead.tid("back").click()
    expect(lead.tid("task-open")).to_have_count(0)
    lead.close()

    # An admin's one list: a request to list a project, accepted; a forming group's application to become
    # established, accepted; an application to lead one, accepted. Each leaves the list, and nothing there undoes it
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
    admin.tid("local-group-request").filter(has_text="People for a Pause Boise").get_by_test_id("accept").click()
    expect(admin.tid("local-group-request").filter(has_text="People for a Pause Boise")).to_have_count(0)
    admin.tid("lead-application").filter(has_text="Darnell Whitaker").get_by_test_id("accept").click()
    expect(admin.tid("lead-application").filter(has_text="Darnell Whitaker")).to_have_count(0)
    admin.shot("manage-admin-decided")
    admin.goto("/teams/boise")
    expect(admin.tid("page-head").get_by_test_id("status")).to_have_text("Established")
    expect(admin.tid("lead")).to_have_text("Mei Zhao")
    expect(admin.tid("members").locator("li")).to_have_count(2)
    # What was accepted of the applications to lead stands in the vacancy's Manage, with Undo.
    admin.goto("/manage/start-a-local-group")
    expect(admin.tid("decided-application").filter(has_text="Darnell Whitaker")).to_contain_text("Accepted")

    # Its place among the recommended, in its Manage, whose Save leads back to the project's page (Spec 14.1).
    admin.goto("/manage/a-talk-for-churches-and-civic-clubs")
    expect(admin.tid("listed")).to_be_checked()
    admin.page.locator("input[name=recommended]").fill("3")
    admin.shot("manage-admin-project")
    admin.tid("save").click()
    expect(admin.page).to_have_url(URL + "/projects/a-talk-for-churches-and-civic-clubs")
    admin.goto("/")
    expect(admin.tid("join").locator("h3").last).to_have_text("A talk for churches and civic clubs")

    # Spec 15: an admin names a forming group's lead, and it is established; nobody has that address: it stays
    # forming.
    admin.goto("/manage/asheville")
    admin.page.locator("input[name=leadEmail]").fill("nobody@seed.example")
    admin.tid("save").click()
    expect(admin.tid("notice")).to_contain_text("Nobody has signed up with that email.")
    admin.page.locator("input[name=leadEmail]").fill("curtis@seed.example")
    admin.shot("manage-admin-name-lead")
    admin.tid("save").click()
    expect(admin.page).to_have_url(URL + "/teams/asheville")
    expect(admin.tid("page-head").get_by_test_id("status")).to_have_text("Established")
    expect(admin.tid("lead")).to_have_text("Curtis Odom")
    expect(admin.tid("become-group")).to_have_count(0)
    admin.goto("/manage/asheville")
    expect(admin.page.locator("input[name=leadEmail]")).to_have_value("curtis@seed.example")
    expect(admin.tid("leadEmail-note")).to_have_count(0)

    # Spec 18: "Add to the hub" adds a national team, and a local group for whoever will lead it.
    admin.goto("/manage")
    admin.tid("add-national_team").click()
    admin.page.locator("input[name=name]").fill("Lobbying team")
    admin.page.locator("textarea[name=description]").fill("We help volunteers meet their members of Congress.")
    admin.page.locator("input[name=leadEmail]").fill("rob@seed.example")
    admin.shot("manage-admin-add-team")
    admin.tid("create").click()
    expect(admin.page).to_have_url(URL + "/teams/lobbying-team")
    expect(admin.tid("page-head")).to_contain_text("National team")
    expect(admin.tid("lead")).to_have_text("Rob Mancini")
    admin.goto("/manage")
    admin.tid("add-local_group").click()
    admin.page.locator("input[name=name]").fill("People for a Pause Charlotte")
    admin.page.locator("input[name=place]").fill("Charlotte, NC")
    admin.page.locator("input[name=zip]").fill("28202")
    admin.page.locator("input[name=leadEmail]").fill("darnell@seed.example")
    admin.tid("create").click()
    expect(admin.page).to_have_url(URL + "/teams/people-for-a-pause-charlotte")
    expect(admin.tid("page-head").get_by_test_id("status")).to_have_text("Established")
    expect(admin.tid("lead")).to_have_text("Darnell Whitaker")
    expect(admin.tid("place")).to_contain_text("Charlotte, NC")
    admin.goto("/teams/local")
    expect(admin.tid("card-people-for-a-pause-charlotte")).to_be_visible()

    # A quest's steps (Spec 14.2): a new one that asks for a report, its links in its how-to, as a step has no
    # button of its own; an event's form with its day, its link to RSVP and its recording; and the reports, read in
    # Manage. Get started's steps alone have a button, which admins set.
    admin.goto("/manage/talk-to-friends")
    admin.tid("add-step").click()
    expect(admin.tid("step-button")).to_have_count(0)
    expect(admin.page.locator("textarea[name=resources]")).to_have_count(0)
    admin.page.locator("input[name=title]").fill("Tell us what you would do differently")
    admin.tid("step-body").fill("Look up who near you went through it on [People](/people), and compare notes.")
    admin.page.locator("input[name=reportQuestion]").fill("What would you do differently next time?")
    admin.shot("manage-admin-step-form")
    admin.tid("save-step").click()
    expect(admin.page).to_have_url(URL + "/manage/talk-to-friends#steps")
    expect(admin.tid("manage-step")).to_have_count(5)
    expect(admin.tid("step-reports")).to_have_count(2)
    expect(admin.tid("step-reports").last.get_by_test_id("report-count")).to_have_text("· 0 reports")
    admin.tid("open-step").first.click()
    expect(admin.tid("is-event")).to_be_checked()
    expect(admin.page.locator("input[name=recordingUrl]")).to_have_value(re.compile("recordings/talk-to-friends"))
    expect(admin.page.locator("input[name=actionUrl]")).to_have_value(re.compile("lu.ma/peopleforapause"))
    expect(admin.page.locator("input[name=actionLabel]")).to_have_count(0)
    admin.goto("/projects/talk-to-friends/5")
    expect(admin.tid("step-action")).to_have_count(0)
    expect(admin.tid("how-to").get_by_role("link", name="People")).to_have_attribute("href", "/people")
    admin.goto("/manage/get-started")
    admin.tid("open-step").last.click()
    expect(admin.tid("step-button")).to_be_visible()
    expect(admin.tid("connects-discord")).to_be_checked()
    admin.goto("/manage/get-started")
    admin.tid("open-step").nth(1).click()
    expect(admin.page.locator("input[name=actionUrl]")).to_have_value("/teams")
    expect(admin.page.locator("input[name=actionLabel]")).to_have_value("Open Teams")
    admin.shot("manage-admin-get-started-step")

    # Spec 14.4: a project an admin marks Template is what "Create from template" copies; "Add to the hub" lists it.
    admin.goto("/projects/new")
    admin.page.locator("input[name=name]").fill("Letter-writing evening")
    admin.tid("kind").get_by_text("Collab").click()
    admin.tid("create").click()
    expect(admin.page).to_have_url(URL + "/projects/letter-writing-evening")
    admin.tid("manage").click()
    admin.tid("add-task").click()
    admin.page.locator("input[name=title]").fill("Find a room and a date")
    admin.tid("task-body").fill("A library’s meeting room, a weekday evening.")
    admin.tid("save-task").click()
    admin.tid("template").check()
    admin.tid("save").click()
    expect(admin.page).to_have_url(URL + "/projects/letter-writing-evening")
    admin.goto("/manage/letter-writing-evening")
    expect(admin.tid("manage-task")).to_have_count(1)
    expect(admin.tid("manage-end")).to_have_count(0)
    admin.goto("/manage")
    expect(admin.tid("template")).to_have_count(4)
    admin.shot("manage-admin-templates")
    admin.goto("/projects/new")
    admin.tid("template").select_option("letter-writing-evening")
    expect(admin.tid("template-brings")).to_contain_text("Find a room and a date")
    admin.close()
    # What a volunteer has of it: Manage is not theirs, and the template stands in their form.
    other = walk("member")
    assert other.context.request.get(URL + "/manage/t-shirts-and-stickers").status == 404
    assert other.context.request.get(URL + "/applications").status == 404
    assert other.context.request.get(URL + "/manage").status == 404
    other.goto("/projects/new")
    expect(other.tid("template").locator("option")).to_contain_text(["Letter-writing evening"])
    # He leads Asheville now, an established local group: its Manage is his.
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
    # Spec 14.2: she goes through Get started's four steps, and it is done without its last, Discord's, which is
    # optional: no step is next, and its card says "Start here" no more.
    for _ in range(4):
        olivia.goto("/projects/get-started")
        olivia.tid("step-next").get_by_role("link").click()
        olivia.tid("mark-done").click()
        expect(olivia.tid("done")).to_be_visible()
    olivia.goto("/projects/get-started")
    expect(olivia.tid("progress")).to_have_text("Quest · 4 of 4 done")
    expect(olivia.tid("step-next")).to_have_count(0)
    expect(olivia.tid("step-optional")).to_have_text("Optional")
    olivia.shot("journey-get-started-done")
    # No local group within 50 miles of Tulsa: she creates one, a forming one, and with it comes its quest.
    olivia.goto("/teams")
    olivia.tid("create-community").click()
    olivia.tid("create").click()
    expect(olivia.page).to_have_url(URL + "/teams/tulsa")
    expect(olivia.tid("projects").locator("h3").first).to_have_text("Getting started with local organizing")
    # A team project from a template, with a task of hers done on its page.
    olivia.tid("create-project").click()
    olivia.tid("template").select_option("template-tabling")
    olivia.tid("create").click()
    expect(olivia.tid("team")).to_have_text("People for a Pause Tulsa")
    olivia.tid("tasks").locator("li").first.get_by_role("link").click()
    olivia.tid("take-task").click()
    olivia.tid("mark-done").click()
    expect(olivia.tid("done")).to_be_visible()
    olivia.tid("back").click()
    expect(olivia.tid("task-done")).to_have_count(1)
    olivia.goto("/")
    expect(olivia.tid("yours").get_by_test_id("card-get-started")).to_contain_text("4 of 4 steps done")
    expect(olivia.tid("yours").get_by_test_id("card-get-started")).not_to_contain_text("Start here")
    expect(olivia.tid("yours").get_by_test_id("card-local-organizing")).to_be_visible()
    olivia.shot("journey-projects")
    # People, nearest first, and a profile from there.
    olivia.goto("/people")
    olivia.tid("person").first.get_by_role("link").click()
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
    # Her group applies to become established, with her as its lead, and an admin accepts.
    olivia.goto("/teams/tulsa/become-a-group")
    olivia.tid("lead").locator("label").first.click()
    for answer in olivia.tid("answer").all():
        answer.fill("Two tables at the library.")
    olivia.tid("send-application").click()
    expect(olivia.tid("becoming")).to_be_visible()
    admin = walk("admin")
    admin.goto("/applications")
    admin.tid("local-group-request").filter(has_text="People for a Pause Tulsa").get_by_test_id("accept").click()
    expect(admin.tid("local-group-request").filter(has_text="People for a Pause Tulsa")).to_have_count(0)
    olivia.goto("/teams/tulsa")
    expect(olivia.tid("page-head")).to_contain_text("Lead")
    expect(olivia.tid("page-head").get_by_test_id("status")).to_have_text("Established")
    expect(olivia.tid("manage")).to_be_visible()
    olivia.shot("journey-local-group")
    olivia.close()

    # The core team: a direct link made in its form leads whoever comes in through it to the group's page.
    admin.goto("/direct-links")
    admin.page.locator("input[name=label]").fill("Tulsa info session")
    admin.tid("link-page").select_option(label="Established local group: People for a Pause Tulsa")
    admin.tid("create-link").click()
    made = admin.tid("link").filter(has_text="Tulsa info session")
    expect(made.get_by_test_id("link-does")).to_contain_text("leads to People for a Pause Tulsa")
    address = made.get_by_test_id("link-address").inner_text().strip()
    admin.shot("journey-direct-link")
    # Theo, whose application waits: the link lets him in without it.
    newcomer = walk("waiting")
    newcomer.page.goto(address)
    newcomer.tid("join-hub").click()
    expect(newcomer.page).to_have_url(URL + "/teams/tulsa")
    expect(newcomer.tid("apply")).to_be_visible()
    newcomer.close()
    admin.goto("/direct-links")
    expect(made.get_by_test_id("came-in")).to_contain_text("Theo Lindgren")
    admin.close()


def run(browser, width, options):
    cast = json.loads(npm("seed", "--", "--json"))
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
    signed_out.close()

    for person in cast:
        state = person["state"]
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(person["email"], state)
        for path in PAGES["*"] + PAGES.get(state, []):
            w.goto(path)
            expect(w.tid("home")).to_be_visible()
            checks(w, state, path)
            w.shot(f"{state}{re.sub(r'[^a-z0-9]+', '-', path).rstrip('-') or '-home'}")
        w.close()

    emails = {person["state"]: person["email"] for person in cast}
    # Teams first: the way in then takes out of the hub who joins a local group here.
    teams(browser, width, options, shots, errors, emails)
    story(browser, width, options, shots, errors, emails)
    people(browser, width, options, shots, errors, emails)
    projects(browser, width, options, shots, errors, emails)
    manage(browser, width, options, shots, errors, emails)
    journey(browser, width, options, shots, errors, emails)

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
