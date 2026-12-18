import { describe, expect, it } from 'vitest'
import {
  activeLabel,
  clockLabel,
  dayIn,
  dayLine,
  dueLabel,
  emailName,
  eventDayLabel,
  eventWhenLabel,
  firstNameOf,
  greetingNameOf,
  initialsOf,
  milesLabel,
  namesLabel,
  notTemplateLabel,
  openLabel,
  removalLabel,
  shortNameOf,
  taskFactsLabel,
  webLink,
  whenLabel,
} from './format'

describe('names', () => {
  it('greets with the first word', () => {
    expect(firstNameOf(' Jordan  Lee Miller ')).toBe('Jordan')
    expect(firstNameOf('')).toBe('')
  })

  it('greets in an email only with a first word that looks like a name', () => {
    expect(greetingNameOf('jordan Miller')).toBe('Jordan')
    expect(greetingNameOf("Mary-Jane O'Brien")).toBe('Mary-Jane')
    expect(greetingNameOf('D’Angelo')).toBe('D’Angelo')
    expect(greetingNameOf('José')).toBe('José')
    expect(greetingNameOf('Chloé')).toBe('Chloé')
    expect(greetingNameOf('')).toBeNull()
    expect(greetingNameOf('-Jo')).toBeNull()
    expect(greetingNameOf('Jo--Ann')).toBeNull()
    expect(greetingNameOf('evil.com')).toBeNull()
    expect(greetingNameOf('https://x.io')).toBeNull()
    expect(greetingNameOf('J0rdan')).toBeNull()
    expect(greetingNameOf('A'.repeat(21))).toBeNull()
    expect(greetingNameOf('A'.repeat(20))).toBe('A'.repeat(20))
  })

  it('takes the initials of the first and last word, else of the address', () => {
    expect(initialsOf('Jordan Lee Miller')).toBe('JM')
    expect(initialsOf('jordan')).toBe('J')
    expect(initialsOf('', 'jordan@example.com')).toBe('J')
    expect(initialsOf('  ', '')).toBe('?')
  })

  it('shortens a name to its first word and the initial of its last, which it keeps as it is', () => {
    expect(shortNameOf(' Jordan  Lee Miller ')).toBe('Jordan M.')
    expect(shortNameOf('jordan miller')).toBe('jordan M.')
    expect(shortNameOf('Ludwig van Beethoven')).toBe('Ludwig B.')
    expect(shortNameOf('Chloé Émond')).toBe('Chloé É.')
    expect(shortNameOf('Jordan')).toBe('Jordan')
    expect(shortNameOf('')).toBe('')
    const names = ['Jordan Lee Miller', 'Jordan', 'Ludwig van Beethoven', 'Mei 赵']
    for (const name of [...names, 'Doe, Jane', 'van Dyke, Mary Ann', 'John Smith, Jr.']) {
      expect(shortNameOf(shortNameOf(name))).toBe(shortNameOf(name))
      expect(firstNameOf(shortNameOf(name))).toBe(firstNameOf(name))
      expect(initialsOf(shortNameOf(name))).toBe(initialsOf(name))
    }
  })

  it('reads a name typed last name first in the order it is said, and leaves out a suffix', () => {
    expect(shortNameOf('Doe, Jane')).toBe('Jane D.')
    expect(shortNameOf(' van Dyke ,  Mary Ann ')).toBe('Mary D.')
    expect(shortNameOf('Doe,Jane')).toBe('Jane D.')
    expect(shortNameOf('John Smith, Jr.')).toBe('John S.')
    expect(shortNameOf('Smith Jr., John')).toBe('John S.')
    expect(shortNameOf('Doe, Jane, PhD')).toBe('Jane D.')
    expect(shortNameOf('John Smith III')).toBe('John S.')
    expect(shortNameOf('Doe,')).toBe('Doe')
    expect(shortNameOf('Jr.')).toBe('Jr.')
    expect(firstNameOf('Doe, Jane')).toBe('Jane')
    expect(greetingNameOf('doe, jane')).toBe('Jane')
    expect(initialsOf('Doe, Jane')).toBe('JD')
    expect(initialsOf('John Smith, Jr.')).toBe('JS')
  })

  it('says a name in an email to its first 100 characters, an emoji counting one', () => {
    expect(emailName('Jordan Lee Miller')).toBe('Jordan Lee Miller')
    expect(emailName('A'.repeat(100))).toBe('A'.repeat(100))
    expect(emailName('A'.repeat(101))).toBe(`${'A'.repeat(100)}…`)
    expect(emailName(`${'A'.repeat(99)} B`)).toBe(`${'A'.repeat(99)}…`)
    expect(emailName('😀'.repeat(150))).toBe(`${'😀'.repeat(100)}…`)
    // A megabyte is read no further than it says.
    const started = Date.now()
    expect(emailName('a '.repeat(500_000))).toHaveLength(100)
    expect(Date.now() - started).toBeLessThan(100)
  })
})

describe('activeLabel', () => {
  it('says how long ago someone was last in the hub, in days, weeks or months', () => {
    const today = '2026-11-19'
    expect(activeLabel('2026-11-19', today)).toBe('Active today')
    expect(activeLabel('2026-11-18', today)).toBe('Active yesterday')
    expect(activeLabel('2026-11-06', today)).toBe('Active 13 days ago')
    expect(activeLabel('2026-11-05', today)).toBe('Active 2 weeks ago')
    expect(activeLabel('2026-09-01', today)).toBe('Active 3 months ago')
  })
})

describe('milesLabel', () => {
  it('rounds to whole miles, never under one', () => {
    expect(milesLabel(33.5)).toBe('34 mi from you')
    expect(milesLabel(0)).toBe('1 mi from you')
    expect(milesLabel(1135.8)).toBe('1,136 mi from you')
  })
})

describe('removalLabel', () => {
  const none = {
    members: 0,
    applications: 0,
    steps: 0,
    tasks: 0,
    roles: 0,
    projects: [],
    subTeams: [],
  }

  it('names a team’s projects, which go with it, with how many of each', () => {
    expect(
      removalLabel('DC for a Pause', {
        ...none,
        members: 2,
        projects: ['Flyering', 'Rally on December 5', 'T-shirts and stickers'],
      }),
    ).toBe(
      'DC for a Pause, with 2 members and 3 projects: “Flyering”, “Rally on December 5”, “T-shirts and stickers”. It can’t be undone.',
    )
    expect(removalLabel('DC for a Pause', { ...none, members: 1, projects: ['Flyering'] })).toBe(
      'DC for a Pause, with 1 member and 1 project: “Flyering”. It can’t be undone.',
    )
    expect(removalLabel('DC for a Pause', { ...none, members: 2 })).toBe(
      'DC for a Pause, with 2 members. It can’t be undone.',
    )
  })

  it('counts a project’s tasks, its members and the applications that wait', () => {
    expect(removalLabel('Rally on December 5', { ...none, tasks: 12, members: 8 })).toBe(
      'Rally on December 5, with 12 tasks and 8 members. It can’t be undone.',
    )
    expect(removalLabel('Town halls', { ...none, tasks: 1, members: 23, applications: 1 })).toBe(
      'Town halls, with 1 task, 23 members, and 1 application. It can’t be undone.',
    )
    expect(removalLabel('Media outreach', { ...none, applications: 3 })).toBe(
      'Media outreach, with 3 applications. It can’t be undone.',
    )
    expect(removalLabel('Flyering', none)).toBe('Flyering. It can’t be undone.')
  })

  it('counts a team’s roles, which go with it, before its projects (rule 53)', () => {
    expect(
      removalLabel('Comms team', { ...none, members: 3, roles: 5, projects: ['Newsletter'] }),
    ).toBe('Comms team, with 3 members, 5 roles, and 1 project: “Newsletter”. It can’t be undone.')
    expect(removalLabel('Comms team', { ...none, members: 3, roles: 1 })).toBe(
      'Comms team, with 3 members and 1 role. It can’t be undone.',
    )
  })

  it('names a team’s sub-teams, which go with it, after its projects (rule 76)', () => {
    expect(
      removalLabel('Comms team', {
        ...none,
        members: 3,
        projects: ['Newsletter'],
        subTeams: ['Social media'],
      }),
    ).toBe(
      'Comms team, with 3 members, 1 project, and 1 sub-team: “Newsletter”, “Social media”. It can’t be undone.',
    )
  })
})

describe('notTemplateLabel (since 2026-11-29)', () => {
  it('counts who has a part in a project that an admin would make a template', () => {
    expect(notTemplateLabel({ members: 2, applications: 1, tasks: 3 })).toBe(
      'Not made a template: it has 2 members, 1 application, and 3 tasks that somebody has. For a new template, use “Create a template” on Resources.',
    )
    expect(notTemplateLabel({ members: 1, applications: 0, tasks: 0 })).toBe(
      'Not made a template: it has 1 member. For a new template, use “Create a template” on Resources.',
    )
    expect(notTemplateLabel({ members: 0, applications: 0, tasks: 1 })).toBe(
      'Not made a template: it has 1 task that somebody has. For a new template, use “Create a template” on Resources.',
    )
    expect(notTemplateLabel({ members: 0, applications: 0, tasks: 0 })).toBeNull()
  })
})

describe('openLabel (since 2026-11-30)', () => {
  it('says how many waiting applications "Anyone can join" accepts in a project’s Manage', () => {
    expect(openLabel(0)).toBe('Anyone can join')
    expect(openLabel(1)).toBe('Anyone can join (accepts 1 waiting application)')
    expect(openLabel(3)).toBe('Anyone can join (accepts 3 waiting applications)')
  })
})

describe('taskFactsLabel (since 2026-12-04)', () => {
  const jane = { name: 'Jane D.' }
  const you = { name: 'Sam K.', you: true }
  const facts = (
    people: { name: string; you?: boolean }[],
    done = false,
    due: string | null = null,
    several = false,
  ) => taskFactsLabel({ people, several, done, due })

  it('names a task’s people in the order they claimed it, the reader as "You"', () => {
    expect(facts([jane, you])).toBe('Jane D., You')
    expect(facts([you])).toBe('You')
  })

  it('says "Unclaimed", and "Done" or else the day it is due', () => {
    expect(facts([])).toBe('Unclaimed')
    expect(facts([jane], false, '2026-12-03')).toBe('Jane D. · Due Thu, Dec 3')
    expect(facts([jane], true, '2026-12-03')).toBe('Jane D. · Done')
    expect(facts([], true)).toBe('Done')
  })

  it('says that several people can claim a task that is not done, which shows no Claim to whoever has it (since 2026-12-09)', () => {
    expect(facts([jane, you], false, '2026-12-03', true)).toBe(
      'Jane D., You · Several people can claim it · Due Thu, Dec 3',
    )
    expect(facts([], false, null, true)).toBe('Unclaimed · Several people can claim it')
    expect(facts([jane], true, null, true)).toBe('Jane D. · Done')
  })

  it('says "Everyone" of a task for everyone, and whether the reader did it or else its due day (since 2026-12-10)', () => {
    const forEveryone = (done: boolean, due: string | null) =>
      taskFactsLabel({ everyone: true, people: [], several: false, done, due })
    expect(forEveryone(false, null)).toBe('Everyone')
    expect(forEveryone(false, '2026-12-03')).toBe('Everyone · Due Thu, Dec 3')
    expect(forEveryone(true, '2026-12-03')).toBe('Everyone · You did this')
  })

  it('says "Due today" on its day, as the data layer tells it (since 2026-12-10)', () => {
    const due = '2026-12-03'
    expect(dueLabel(due)).toBe('Due Thu, Dec 3')
    expect(dueLabel(due, true)).toBe('Due today')
    expect(
      taskFactsLabel({ people: [jane], several: false, done: false, due, dueToday: true }),
    ).toBe('Jane D. · Due today')
    expect(
      taskFactsLabel({
        everyone: true,
        people: [],
        several: false,
        done: false,
        due,
        dueToday: true,
      }),
    ).toBe('Everyone · Due today')
    expect(
      taskFactsLabel({ people: [jane], several: false, done: true, due, dueToday: true }),
    ).toBe('Jane D. · Done')
  })
})

describe('eventWhenLabel (since 2026-12-10)', () => {
  it('says an event’s day and time as far as it has them', () => {
    expect(eventWhenLabel({ day: '2026-12-17', time: '8 pm ET' })).toBe('Thu, Dec 17 · 8 pm ET')
    expect(eventWhenLabel({ day: '2026-12-17', time: '' })).toBe('Thu, Dec 17')
    expect(eventWhenLabel({ day: null, time: 'Tuesdays, 8 pm ET' })).toBe('Tuesdays, 8 pm ET')
    expect(eventWhenLabel({ day: null, time: '' })).toBe('')
  })
})

describe('namesLabel', () => {
  it('says names as a sentence does', () => {
    expect(namesLabel([])).toBe('')
    expect(namesLabel(['Jane D.'])).toBe('Jane D.')
    expect(namesLabel(['Jane D.', 'Sam K.'])).toBe('Jane D. and Sam K.')
    expect(namesLabel(['Ana L.', 'Jane D.', 'Sam K.'])).toBe('Ana L., Jane D. and Sam K.')
  })
})

describe('webLink', () => {
  it('links an http or https address and names it by host and path', () => {
    expect(webLink('https://www.lu.ma/pfp-detroit/')).toEqual({
      href: 'https://www.lu.ma/pfp-detroit/',
      host: 'lu.ma',
      text: 'lu.ma/pfp-detroit',
    })
    expect(webLink('http://act.controlai.org')).toMatchObject({
      host: 'act.controlai.org',
      text: 'act.controlai.org',
    })
  })

  it('links nothing else', () => {
    for (const not of [null, undefined, '', 'lu.ma/x', '/sign-in', 'javascript:alert(1)']) {
      expect(webLink(not)).toBeNull()
    }
    expect(webLink('JAVASCRIPT:alert(1)')).toBeNull()
    expect(webLink('data:text/html,<script>alert(1)</script>')).toBeNull()
    expect(webLink('mailto:hello@peopleforapause.net')).toBeNull()
  })
})

describe('days', () => {
  it('names an event’s day with its weekday', () => {
    expect(eventDayLabel('2026-12-03')).toBe('Thu, Dec 3')
    expect(eventDayLabel('2026-11-23')).toBe('Mon, Nov 23')
  })

  it('adds the year of a day in another year than today’s', () => {
    expect(eventDayLabel('2026-11-27', '2026-11-25')).toBe('Fri, Nov 27')
    expect(eventDayLabel('2099-12-31', '2026-11-25')).toBe('Thu, Dec 31, 2099')
    expect(eventDayLabel('2027-01-04', '2026-12-30')).toBe('Mon, Jan 4, 2027')
  })
})

describe('when a message was written (the vault\'s project ",implement messaging in the hub", Spec 15)', () => {
  // Nov 30, 2026, 01:30 in the East, where it is still Nov 29 on the Pacific.
  const at = new Date('2026-11-30T06:30:00Z')

  it('says the hour by the reader’s clock', () => {
    // Between the minutes and AM a narrow space that does not break.
    expect(clockLabel(at, 'America/New_York')).toMatch(/^1:30\sAM$/)
    expect(clockLabel(at, 'America/Los_Angeles')).toMatch(/^10:30\sPM$/)
    expect(clockLabel(new Date('2026-11-30T17:05:00Z'), 'America/Chicago')).toMatch(/^11:05\sAM$/)
  })

  it('knows which day that is where the reader is', () => {
    expect(dayIn(at, 'America/New_York')).toBe('2026-11-30')
    expect(dayIn(at, 'America/Los_Angeles')).toBe('2026-11-29')
  })

  it('names a day above its messages: today, yesterday, a weekday within the week, then its date', () => {
    const today = '2026-11-30'
    expect(dayLine('2026-11-30', today)).toBe('Today')
    expect(dayLine('2026-11-29', today)).toBe('Yesterday')
    expect(dayLine('2026-11-28', today)).toBe('Saturday')
    expect(dayLine('2026-11-24', today)).toBe('Tuesday')
    expect(dayLine('2026-11-23', today)).toBe('Nov 23')
    expect(dayLine('2026-03-08', today)).toBe('Mar 8')
    expect(dayLine('2025-12-31', today)).toBe('Dec 31, 2025')
    // Across the night in which the clocks change, a day is a day.
    expect(dayLine('2026-11-01', '2026-11-02')).toBe('Yesterday')
    expect(dayLine('2026-03-07', '2026-03-09')).toBe('Saturday')
  })

  it('says in a list when a conversation’s newest message came: the hour today, then the day, by the reader’s clock', () => {
    const now = new Date('2026-11-30T18:00:00Z')
    const east = 'America/New_York'
    expect(whenLabel(new Date('2026-11-30T14:30:00Z'), now, east)).toMatch(/^9:30\sAM$/)
    expect(whenLabel(new Date('2026-11-29T20:00:00Z'), now, east)).toBe('Yesterday')
    expect(whenLabel(new Date('2026-11-27T20:00:00Z'), now, east)).toBe('Fri')
    expect(whenLabel(new Date('2026-11-12T20:00:00Z'), now, east)).toBe('Nov 12')
    expect(whenLabel(new Date('2025-11-12T20:00:00Z'), now, east)).toBe('Nov 12, 2025')
    // 1:30 AM in the East is yesterday evening in the West.
    const night = new Date('2026-11-30T06:30:00Z')
    expect(whenLabel(night, now, east)).toMatch(/^1:30\sAM$/)
    expect(whenLabel(night, now, 'America/Los_Angeles')).toBe('Yesterday')
  })
})
