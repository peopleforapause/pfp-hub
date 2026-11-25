// `npm run smoke`: builds the Docker image as Railway does and proves it against a throwaway
// Postgres in Docker. The container has to migrate and start; then the health check, a signup,
// a whole sign-in, the way into the hub (the application, an admin's Accept, a direct link),
// an admin filling the hub through Manage and a visit to it (a quest that anybody joins, a
// step marked done, Get started) are run against it over HTTP, as a browser without
// JavaScript would. Needs Docker and Node, nothing installed.
// Every item ends with this passing (CLAUDE.md, rule 7).
import { execFileSync, spawnSync } from 'node:child_process'

const run = `pfp-hub-smoke-${process.pid}`
const image = 'pfp-hub:smoke'
const db = `${run}-db`
const app = `${run}-app`

const docker = (...args) =>
  execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
/** Everything the app container has written, to either stream. */
function appLog() {
  const { stdout, stderr } = spawnSync('docker', ['logs', app], { encoding: 'utf8' })
  return `${stdout}${stderr}`
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

let passed = 0
function check(what, ok, detail = '') {
  if (!ok) throw new Error(`FAILED: ${what}${detail ? `\n${detail}` : ''}`)
  passed += 1
  console.log(`  ok  ${what}`)
}

async function until(what, attempt, seconds) {
  for (let waited = 0; waited < seconds; waited++) {
    try {
      if (await attempt()) return
    } catch {
      // Not yet.
    }
    await sleep(1000)
  }
  throw new Error(`FAILED: ${what} within ${seconds} seconds`)
}

/** An attribute's value as the browser reads it: React escapes these five. */
const unescape = (value) =>
  value
    .replaceAll('&quot;', '"')
    .replaceAll('&#x27;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')

/**
 * The hidden fields and inputs of a page's form: what a browser would post. Of the form with
 * this `data-testid`, where a page has several; without one, of the page's own form, not the
 * feedback button's.
 */
function formOf(html, testId) {
  const form = new FormData()
  if (testId) {
    html = new RegExp(`<form[^>]*data-testid="${testId}"[^]*?</form>`).exec(html)?.[0]
    if (!html) throw new Error(`FAILED: the page has no form "${testId}"`)
  } else {
    html = html.replace(/<form[^>]*data-testid="feedback-form"[^]*?<\/form>/, '')
  }
  for (const [input] of html.matchAll(/<input[^>]*>/g)) {
    const name = /name="([^"]*)"/.exec(input)?.[1]
    if (!name) continue
    const value = /value="([^"]*)"/.exec(input)?.[1]
    // A box that is ticked sends its value ("on" where it has none), and one that is not
    // sends nothing; of radio buttons the one that is picked.
    if (/type="(?:checkbox|radio)"/.test(input)) {
      if (/\schecked[\s=>/]/.test(input)) form.set(name, unescape(value ?? 'on'))
      continue
    }
    form.set(name, unescape(value ?? ''))
  }
  return form
}

async function main() {
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  console.log(`Building ${image} from ${commit.slice(0, 7)}`)
  execFileSync(
    'docker',
    ['build', '--quiet', '-t', image, '--build-arg', `RAILWAY_GIT_COMMIT_SHA=${commit}`, '.'],
    { stdio: 'inherit' },
  )

  docker('network', 'create', run)
  docker(
    ...['run', '-d', '--name', db, '--network', run, '--tmpfs', '/var/lib/postgresql'],
    ...['-e', 'POSTGRES_PASSWORD=postgres', '-e', 'POSTGRES_DB=pfp_hub', 'postgres:18'],
  )
  // The TCP check: the image's first start also listens on its socket, before it restarts.
  await until('Postgres is up', () => docker('exec', db, 'pg_isready', '-h', '127.0.0.1'), 60)

  docker(
    ...['run', '-d', '--name', app, '--network', run, '-p', '127.0.0.1::3000'],
    ...['-e', `DATABASE_URL=postgresql://postgres:postgres@${db}:5432/pfp_hub`],
    ...['-e', 'BETTER_AUTH_URL=http://localhost:3000'],
    ...['-e', 'BETTER_AUTH_SECRET=only-for-the-smoke-test'],
    ...['-e', 'CRON_SECRET=only-for-the-smoke-test'],
    ...['-e', `RAILWAY_GIT_COMMIT_SHA=${commit}`, image],
  )
  const base = `http://${docker('port', app, '3000')}`
  const get = (path, headers = {}) => fetch(base + path, { headers, redirect: 'manual' })
  const post = (path, body, headers = {}) =>
    fetch(base + path, {
      method: 'POST',
      body,
      headers: { origin: base, ...headers },
      redirect: 'manual',
    })
  const sql = (query) =>
    docker('exec', db, 'psql', '-U', 'postgres', '-d', 'pfp_hub', '-Atc', query)

  console.log('The container migrates and starts')
  await until('the health check answers', async () => (await get('/api/health')).ok, 90)
  const health = await (await get('/api/health')).json()
  check(
    '/api/health reports the commit it was built from',
    health.ok && health.commit === commit,
    JSON.stringify(health),
  )
  check(
    'the migrations ran',
    Number(sql('select count(*) from _prisma_migrations where finished_at is not null')) >= 1,
  )
  check(
    'and left one group in an empty hub: the quest that comes with a local community, without steps',
    sql('select kind, enrolls, listed, (select count(*) from steps) from groups') ===
      'quest|communities|f|0',
  )

  console.log('The backup job dumps the database')
  check('the backup refuses a wrong secret', (await post('/api/cron/backup', null)).status === 401)
  const backup = await post('/api/cron/backup', null, {
    authorization: 'Bearer only-for-the-smoke-test',
  })
  const dumped = backup.ok ? await backup.json() : { status: backup.status, log: appLog() }
  check('pg_dump runs in the image', dumped.ok && dumped.dumpKb > 0, JSON.stringify(dumped))

  console.log('A signup lands')
  const signup = new FormData()
  for (const [name, value] of Object.entries({
    name: 'Smoke Test',
    email: 'Smoke@Example.com',
    zip: '52240',
    src: 'smoke',
  })) {
    signup.set(name, value)
  }
  const joined = await post('/api/join', signup)
  check(
    'POST /api/join answers {"ok":true}',
    joined.status === 200 && (await joined.json()).ok === true,
  )
  check(
    'the person is in the database, with the state of their ZIP',
    sql("select name, zip, state, source from users where email = 'smoke@example.com'") ===
      'Smoke Test|52240|IA|smoke',
  )
  const noScript = await post('/api/join', new URLSearchParams(signup), { accept: 'text/html' })
  check(
    'a form posted without JavaScript is sent on to the confirmation',
    noScript.status === 303 &&
      noScript.headers.get('location') === 'https://peopleforapause.net/join#joined',
  )
  check('sending it again adds nobody', sql('select count(*) from users') === '1')
  const badZip = await post(
    '/api/join',
    new URLSearchParams({ name: 'x', email: 'x@example.com', zip: 'abc' }),
  )
  check(
    'a wrong ZIP is refused',
    badZip.status === 400 && (await badZip.json()).error === 'invalid zip',
  )
  // A caller without Netlify's signature has five requests a day (lib/join.ts), and those were
  // three of them: whatever else is posted to /api/join here has to fit before this.
  await post('/api/join', signup)
  await post('/api/join', signup)
  const sixth = await post('/api/join', signup)
  check(
    'the sixth request of a day from a caller without Netlify is refused',
    sixth.status === 429 && (await sixth.json()).error === 'rate limited',
  )
  check('GET /api/join is not allowed', (await get('/api/join')).status === 405)

  console.log('Signing in')
  const signedOut = await get('/')
  check(
    'the hub sends a signed-out visitor to /sign-in',
    signedOut.status === 307 && signedOut.headers.get('location') === '/sign-in',
  )
  const signInPage = await get('/sign-in')
  const signInHtml = await signInPage.text()
  check(
    'the sign-in page is served',
    signInPage.status === 200 && signInHtml.includes('Email me a sign-in link'),
  )
  const policyOf = (response) =>
    response.headers.get('content-security-policy') ??
    response.headers.get('content-security-policy-report-only') ??
    ''
  const nonceOf = (policy) =>
    /script-src 'self' 'nonce-([^']+)' 'strict-dynamic';/.exec(policy)?.[1]
  const nonce = nonceOf(policyOf(signInPage))
  check(
    'a page comes with a Content-Security-Policy, and every script of it carries the policy’s nonce',
    nonce &&
      signInHtml.includes(`nonce="${nonce}"`) &&
      !/<script(?![^>]*\snonce="[^"]+")/.test(signInHtml) &&
      !policyOf(signInPage).includes('unsafe-eval'),
    policyOf(signInPage),
  )
  check('each page has a nonce of its own', nonceOf(policyOf(await get('/sign-in'))) !== nonce)
  const reported = await post(
    '/api/csp-report',
    JSON.stringify({
      'csp-report': {
        'document-uri': `${base}/sign-in/link?token=not-for-the-log`,
        'effective-directive': 'script-src-elem',
        'blocked-uri': 'inline',
        disposition: 'report',
      },
    }),
    { 'content-type': 'application/csp-report' },
  )
  check(
    'what a browser reports of the policy is logged, without the page’s query',
    reported.status === 204 &&
      appLog().includes(`[csp] report: script-src-elem blocked inline on ${base}/sign-in/link (`) &&
      !appLog().includes('not-for-the-log'),
  )

  const deep = await get('/manage/social-media')
  check(
    'a link into the hub is sent to /sign-in with the page it points to',
    deep.status === 307 &&
      deep.headers.get('location') === '/sign-in?next=%2Fmanage%2Fsocial-media',
    deep.headers.get('location'),
  )
  const nextOn = async (path) => formOf(await (await get(path)).text()).get('next')
  check(
    'which the sign-in page keeps for the link it sends',
    (await nextOn('/sign-in?next=%2Fmanage%2Fsocial-media')) === '/manage/social-media',
  )
  for (const elsewhere of [
    'https://evil.example/',
    '//evil.example',
    '/\\evil.example',
    '/api/discord/connect',
  ]) {
    check(
      `and ${elsewhere} is the main page to it`,
      (await nextOn(`/sign-in?next=${encodeURIComponent(elsewhere)}`)) === '/',
    )
  }

  const printed = docker('exec', app, 'npm', 'run', '-s', 'sign-in-link', '--', 'smoke@example.com')
  const link = '/sign-in/link?token=' + new URL(printed).searchParams.get('token')
  check(
    'the script prints a sign-in link',
    /^http:\/\/localhost:3000\/sign-in\/link\?token=[\w-]{43}$/.test(printed),
    printed,
  )

  const landing = await (await get(link)).text()
  check(
    'the landing page offers the button, which says that the application follows',
    landing.includes('smoke@example.com') &&
      landing.includes('$ACTION_ID_') &&
      /data-testid="sign-in"[^>]*>Apply now</.test(landing),
  )
  check(
    'opening the link has not used it',
    (await (await get(link)).text()).includes('$ACTION_ID_'),
  )

  const foreign = await post(link, formOf(landing), { origin: 'https://evil.example' })
  check(
    'a post from another site is refused',
    foreign.status >= 400 && foreign.headers.getSetCookie().length === 0,
  )

  const redeemed = await post(link, formOf(landing))
  const cookie = redeemed.headers
    .getSetCookie()
    .map((line) => line.split(';')[0])
    .join('; ')
  const attributes = redeemed.headers.getSetCookie().join().toLowerCase()
  check(
    'the button signs in and goes to the hub',
    redeemed.status === 303 && redeemed.headers.get('location') === '/',
  )
  check(
    'the session is an httpOnly cookie for 90 days',
    cookie.includes('session_token=') &&
      attributes.includes('httponly') &&
      attributes.includes('max-age=7776000'),
    attributes,
  )

  /** A page as the signed-in person gets it; React's markers between pieces of text removed. */
  const page = async (path) => {
    const response = await get(path, { cookie })
    return { status: response.status, html: (await response.text()).replaceAll('<!-- -->', '') }
  }

  const cookieOf = (response) =>
    response.headers
      .getSetCookie()
      .map((line) => line.split(';')[0])
      .join('; ')
  /** Signs somebody in with a link the script prints; `flags` as `npm run sign-in-link` takes them. */
  const signIn = async (email, ...flags) => {
    const printed = docker(
      ...['exec', app, 'npm', 'run', '-s', 'sign-in-link', '--', email, ...flags],
    )
    const link = '/sign-in/link?token=' + new URL(printed).searchParams.get('token')
    return cookieOf(await post(link, formOf(await (await get(link)).text())))
  }

  console.log('The way in')
  const first = await get('/', { cookie })
  check(
    'a first visit goes to the application',
    first.status === 307 && first.headers.get('location') === '/apply',
    first.headers.get('location'),
  )
  const apply = await page('/apply')
  check(
    'which shows nothing of the hub: no tab, no profile; but the feedback button',
    apply.status === 200 &&
      apply.html.includes('Apply to join') &&
      !apply.html.includes('data-testid="tabs"') &&
      !apply.html.includes('data-testid="me"') &&
      apply.html.includes('data-testid="feedback-button"') &&
      apply.html.includes('data-testid="theme-switch"'),
  )
  const question = formOf(apply.html, 'feedback-form')
  question.set('kind', 'question')
  question.set('text', 'Smoke question')
  const questioned = await post('/apply', question, { cookie })
  check(
    'whose form, sent without JavaScript before acceptance, is stored with its kind and page',
    questioned.status === 200 && sql('select kind, page from feedback') === 'question|/apply',
    questioned.status,
  )
  for (const closed of [
    '/projects',
    '/people',
    '/me',
    '/projects/social-media',
    '/manage',
    '/applications',
  ]) {
    const answer = await get(closed, { cookie })
    check(
      `${closed} is closed before acceptance`,
      answer.status === 307 && answer.headers.get('location') === '/apply',
      `${answer.status} ${answer.headers.get('location')}`,
    )
  }
  // As the browser sends the form: its radio buttons and boxes are picked below.
  const application = formOf(apply.html, 'application')
  application.set('about', 'I am the smoke test.')
  application.set('why', 'So that the hub works.')
  application.set('experience', 'Every deploy.')
  application.set('other', 'Testing.')
  application.set('hours', 'from_1_to_2')
  application.set('event', 'yes')
  application.set('which-event', 'The last deploy')
  application.set('commitment', 'on')
  application.delete('interests')
  const untagged = await post('/apply', application, { cookie })
  const cameBack = (await page('/apply?error=1&committed=1')).html
  check(
    'an application without a tag comes back, and what was typed is kept, the box to commit too',
    untagged.status === 303 &&
      untagged.headers.get('location') === '/apply?error=1&committed=1' &&
      sql("select standing, about from users where email = 'smoke@example.com'") ===
        'signed_up|I am the smoke test.' &&
      cameBack.includes('I am the smoke test.') &&
      /<input[^>]*name="commitment"[^>]*checked/.test(cameBack),
    untagged.headers.get('location'),
  )
  application.set('interests', 'writing')
  const applied = await post('/apply', application, { cookie })
  check(
    'complete, it waits: the answers are the profile, and the admins have a request',
    applied.status === 303 &&
      applied.headers.get('location') === '/apply' &&
      sql(
        "select standing, about, why_ai_risk, interests, wanted_work, experience, hours, been_to_event, which_event from users where email = 'smoke@example.com'",
      ) ===
        'applied|I am the smoke test.|So that the hub works.|{writing}|Testing.|Every deploy.|from_1_to_2|t|The last deploy' &&
      sql('select kind, status from requests') === 'hub|pending',
  )
  const waitingPage = await page('/apply')
  check(
    'the waiting page says so, and offers no form to change it',
    waitingPage.html.includes('Your application is in') &&
      !waitingPage.html.includes('data-testid="application"') &&
      (await get('/projects', { cookie })).headers.get('location') === '/apply',
  )
  const admin = await signIn('admin@example.com', '--create', '--admin', '--name', 'Admin Person')
  const pageAs = async (path, as) => {
    const response = await get(path, { cookie: as })
    return { status: response.status, html: (await response.text()).replaceAll('<!-- -->', '') }
  }
  const list = await pageAs('/applications', admin)
  check(
    'an admin reads the application, with all it says and the address',
    list.status === 200 &&
      list.html.includes('Smoke Test') &&
      list.html.includes('smoke@example.com') &&
      list.html.includes('So that the hub works.') &&
      list.html.includes('The last deploy'),
  )
  const accepted = await post('/applications', formOf(list.html, 'accept-form'), { cookie: admin })
  check(
    'Accept makes a trial member',
    accepted.status === 303 &&
      sql(
        "select standing, accepted_at is not null from users where email = 'smoke@example.com'",
      ) === 'trial|t' &&
      sql('select status from requests') === 'accepted',
  )
  await until(
    'the acceptance email is handed to the transport',
    () => appLog().includes('Subject: Your application was accepted'),
    10,
  )
  const opened = await get('/', { cookie })
  check(
    'and `/` opens Projects',
    opened.status === 307 && opened.headers.get('location') === '/projects',
    opened.headers.get('location'),
  )
  const home = await page('/projects')
  check(
    'the hub knows who is signed in, and has its tabs',
    home.status === 200 &&
      // The initials of Smoke Test in the top bar: Projects greets nobody (Spec 21.2).
      /data-testid="me"[^>]*>ST</.test(home.html) &&
      !home.html.includes('Hi Smoke') &&
      home.html.includes('data-testid="tabs"') &&
      sql("select last_active_on is not null from users where email = 'smoke@example.com'") === 't',
  )
  const after = await pageAs('/applications', admin)
  const past = await pageAs('/applications/past', admin)
  check(
    'decided, it leaves the list for the past applications, where nothing undoes it',
    !after.html.includes('data-testid="hub-application"') &&
      after.html.includes('href="/applications/past"') &&
      past.status === 200 &&
      past.html.includes('smoke@example.com') &&
      past.html.includes('Accepted') &&
      !past.html.includes('undo'),
  )

  console.log('Manage')
  check(
    'a volunteer has no way to add to the hub',
    !home.html.includes('Add to the hub') && (await page('/manage')).status === 404,
  )
  // An admin creates a project as anyone does, with "Create a project": a quest that anybody
  // joins. It is unlisted until an admin lists it in its Manage.
  const projectForm = formOf((await pageAs('/projects/new', admin)).html, 'create-project-form')
  projectForm.set('name', 'Social media')
  projectForm.set('kind', 'quest')
  projectForm.set('join', 'open')
  projectForm.set('description', 'Do it **now**')
  const createdProject = await post('/projects/new', projectForm, { cookie: admin })
  // The one project of the checks below; the quest that came with the migrations is the other.
  const group = (columns) => sql(`select ${columns} from groups where slug = 'social-media'`)
  check(
    'Create project makes a quest that anybody joins, unlisted, with what the form held, and opens its page',
    createdProject.status === 303 &&
      createdProject.headers.get('location') === '/projects/social-media' &&
      group('kind, by_application, listed, description') === 'quest|f|f|Do it **now**',
    createdProject.headers.get('location'),
  )
  const asAdmin = (is) =>
    sql(`update users set is_admin = ${is} where email = 'smoke@example.com' returning is_admin`)
  asAdmin(true)
  const addPage = await page('/manage')
  check(
    'an admin has "Add to the hub": a national team and a local group, each opening its form',
    addPage.status === 200 &&
      addPage.html.includes('href="/manage?kind=national_team"') &&
      addPage.html.includes('href="/manage?kind=local_group"') &&
      !addPage.html.includes('kind=quest') &&
      (await page('/projects')).html.includes('Add to the hub'),
  )
  const newForm = await page('/manage?kind=national_team')
  const adding = formOf(newForm.html, 'new-form')
  adding.set('name', 'Comms team')
  adding.set('description', 'What we say in public.')
  check(
    'the form of what is added adds nothing by being opened',
    newForm.status === 200 &&
      sql("select count(*) from groups where kind = 'national_team'") === '0',
  )
  const added = await post('/manage?kind=national_team', adding, { cookie })
  check(
    'Create adds a national team, led by the admin who added it, and opens its page',
    added.status === 303 &&
      added.headers.get('location') === '/teams/comms-team' &&
      sql(
        "select g.kind, g.by_application, u.email, m.status from groups g join users u on u.id = g.lead_id join memberships m on m.group_id = g.id and m.user_id = u.id where g.slug = 'comms-team'",
      ) === 'national_team|t|smoke@example.com|member',
    added.headers.get('location'),
  )
  // Out of the hub again, with its lead's membership: the checks below count on one project.
  sql("delete from groups where slug = 'comms-team'")
  const contentForm = await page('/manage/social-media')
  const content = formOf(contentForm.html, 'manage-form')
  content.set('name', 'Social media')
  content.set('description', 'Do it **now**, <b>raw</b>: [the tool](https://example.org/tool)')
  content.set('instructions', 'Kept for members')
  content.set('listed', 'on')
  content.set('recommended', '1')
  const filled = await post('/manage/social-media', content, { cookie })
  check(
    'Save leads back to the project’s page, with the content in the database, and the project listed and recommended as the admin set',
    filled.status === 303 &&
      filled.headers.get('location') === '/projects/social-media' &&
      group('kind, instructions, listed, recommended') === 'quest|Kept for members|t|1',
    group('kind, instructions, listed, recommended'),
  )
  const stepForm = await page('/manage/social-media/step')
  const step1 = formOf(stepForm.html, 'step-form')
  step1.set('title', 'Message your representatives')
  step1.set('minutes', '2')
  step1.set('body', 'Open [the tool](https://example.org/tool).')
  // A button is Get started's alone: what a request sends of one for any other step is not taken.
  step1.set('actionUrl', 'https://example.org/button')
  step1.set('actionLabel', 'Open it')
  const stepped = await post('/manage/social-media/step', step1, { cookie })
  check(
    'a step is added to its list, its link in its how-to, and no button',
    stepped.status === 303 &&
      stepped.headers.get('location') === '/manage/social-media#steps' &&
      sql(
        "select position, title, minutes, body, coalesce(action_url, '-'), action_label from steps",
      ) === '1|Message your representatives|2|Open [the tool](https://example.org/tool).|-|',
  )
  const manage = await page('/manage/social-media')
  check(
    'Manage lists it',
    manage.status === 200 && manage.html.includes('Message your representatives'),
  )
  // A form that stands open while somebody else saves takes nothing back: of what it sends,
  // only what its user changed is written.
  const reopened = formOf((await page('/manage/social-media')).html, 'manage-form')
  sql("update groups set instructions = 'Saved by somebody else' where slug = 'social-media'")
  reopened.set('description', 'Do it **now**, <b>raw</b>: [the tool](https://example.org/tool)!')
  reopened.set('instructions', 'Kept for members')
  await post('/manage/social-media', reopened, { cookie })
  check(
    'a form opened earlier writes what was changed in it, and nothing else',
    group('instructions, right(description, 6)') === 'Saved by somebody else|tool)!',
  )
  sql("update groups set instructions = 'Kept for members' where slug = 'social-media'")
  asAdmin(false)
  content.set('name', 'Taken over')
  const refused = await post('/manage/social-media', content, { cookie })
  check(
    'Manage is closed to a volunteer, and what they post changes nothing',
    (await page('/manage/social-media')).status === 404 &&
      refused.headers.get('location') === '/' &&
      group('name') === 'Social media',
  )

  console.log('The pages')
  const outside = await page('/projects/social-media')
  check(
    'a page renders its markdown, and none of its HTML',
    outside.status === 200 &&
      outside.html.includes('<strong>now</strong>') &&
      outside.html.includes('href="https://example.org/tool"') &&
      outside.html.includes('&lt;b&gt;raw&lt;/b&gt;'),
  )
  check('what is kept for members is not on it', !outside.html.includes('Kept for members'))
  const joining = await post('/projects/social-media', formOf(outside.html), { cookie })
  check(
    'Join makes a member at once',
    joining.status === 303 &&
      joining.headers.get('location') === '/projects/social-media' &&
      sql(
        "select m.status from memberships m join users u on u.id = m.user_id where u.email = 'smoke@example.com'",
      ) === 'member',
  )
  const inside = await page('/projects/social-media')
  check(
    'a member gets the member parts and their progress',
    inside.html.includes('Kept for members') && inside.html.includes('0 of 1 done'),
  )
  const step = await page('/projects/social-media/1')
  check(
    'a step’s page has its how-to with its link, and Mark done',
    step.status === 200 &&
      step.html.includes('href="https://example.org/tool"') &&
      !step.html.includes('data-testid="step-action"') &&
      step.html.includes('Mark done'),
  )
  const marked = await post('/projects/social-media/1', formOf(step.html), { cookie })
  check(
    'Mark done is recorded',
    marked.status === 303 &&
      marked.headers.get('location') === '/projects/social-media/1' &&
      sql('select count(*) from step_progress') === '1',
  )
  check('Projects shows it', (await page('/projects')).html.includes('1 of 1 steps done'))
  // Get started, the quest everyone is in, without a membership; its first step is an event.
  sql(
    "insert into groups (id, kind, enrolls, listed, name, slug, updated_at) values ('gs', 'quest', 'everyone', true, 'Get started', 'getting-started', now())",
  )
  sql(
    "insert into steps (id, group_id, position, title, is_event, action_url) values ('gs-1', 'gs', 1, 'RSVP for the call', true, 'https://example.org/luma')",
  )
  const withStart = (await page('/projects')).html
  check(
    'everyone is in Get started, without a click, its event up next',
    withStart.includes('Your projects') &&
      withStart.includes('card-social-media') &&
      withStart.indexOf('card-getting-started') < withStart.indexOf('card-social-media') &&
      withStart.includes('RSVP for the call'),
  )
  const event = await page('/projects/getting-started/1')
  check(
    'an event’s page has RSVP and “I’ve RSVPed”',
    event.status === 200 &&
      event.html.includes('href="https://example.org/luma"') &&
      event.html.includes('I’ve RSVPed') &&
      !event.html.includes('data-testid="join"'),
  )
  const rsvped = await post('/projects/getting-started/1', formOf(event.html), { cookie })
  check(
    'marking it is recorded, and nobody became a member',
    rsvped.status === 303 &&
      sql("select count(*) from step_progress where step_id = 'gs-1'") === '1' &&
      sql("select count(*) from memberships where group_id = 'gs'") === '0',
  )
  for (const [path, text] of [
    ['/teams', 'Create your local group'],
    ['/teams/local', 'No local groups yet.'],
    ['/me/edit', 'ZIP code'],
  ]) {
    const { status, html } = await page(path)
    check(`${path} is served`, status === 200 && html.includes(text))
  }
  // A local group, a forming one (the data's local community): anyone in the hub creates one,
  // named after its town.
  const community = formOf((await page('/teams/new')).html, 'community-form')
  community.set('town', 'Smoketown')
  const created = await post('/teams/new', community, { cookie })
  check(
    'Create local group makes it at its town’s address, its creator a member, and opens its page',
    created.status === 303 &&
      created.headers.get('location') === '/teams/smoketown' &&
      sql(
        "select g.kind, g.name, g.by_application, g.creator_id = m.user_id, m.status from groups g join memberships m on m.group_id = g.id where g.slug = 'smoketown'",
      ) === 'local_community|People for a Pause Smoketown|f|t|member',
    created.headers.get('location'),
  )
  const team = await page('/teams/smoketown')
  check(
    'its page has its status and what a member gets: the team’s projects to add to, and the way to make it established',
    team.status === 200 &&
      team.html.includes('Forming') &&
      team.html.includes('Create team project') &&
      team.html.includes('Apply to become an established group') &&
      (await page('/teams/new')).status === 307,
  )
  const oldTeam = await get('/g/smoketown', { cookie })
  check(
    'a local group’s old address leads to its new page',
    oldTeam.status === 308 && oldTeam.headers.get('location') === '/teams/smoketown',
    `${oldTeam.status} ${oldTeam.headers.get('location')}`,
  )
  check(
    'an address nobody has answers 404',
    (await page('/projects/no-such-project')).status === 404,
  )
  const old = await get('/s/social-media/1', { cookie })
  check(
    'a stream’s old address leads to its new page',
    old.status === 308 && old.headers.get('location') === '/projects/social-media/1',
    `${old.status} ${old.headers.get('location')}`,
  )
  const me = await page('/me')
  check('/me is the person’s profile', me.status === 200 && me.html.includes('Smoke Test'))

  console.log('A link into the hub')
  const linkFor = (email, next) => {
    const printed = docker(
      ...['exec', app, 'npm', 'run', '-s', 'sign-in-link', '--', email],
      ...['--create', '--name', 'Second Person'],
    )
    const token = new URL(printed).searchParams.get('token')
    return `/sign-in/link?token=${token}&next=${encodeURIComponent(next)}`
  }
  const stepLink = linkFor('second@example.com', '/projects/social-media/1')
  const arrived = await post(stepLink, formOf(await (await get(stepLink)).text()))
  const second = cookieOf(arrived)
  check(
    'the button of a link that was sent for from a page goes on to that page',
    arrived.status === 303 && arrived.headers.get('location') === '/projects/social-media/1',
    arrived.headers.get('location'),
  )
  const held = await get('/projects/social-media/1', { cookie: second })
  check(
    'which is closed to whoever has only signed up: the application comes first',
    held.status === 307 && held.headers.get('location') === '/apply',
    held.headers.get('location'),
  )

  console.log('A direct link')
  const linkForm = formOf((await pageAs('/direct-links', admin)).html, 'link-form')
  linkForm.set('label', 'Smoke workshop')
  linkForm.set('page', 'social-media')
  const made = await post('/direct-links', linkForm, { cookie: admin })
  const token = sql('select token from direct_links')
  check(
    'an admin makes one, with a secret, to a project’s page, for a week unless the form says otherwise',
    made.status === 303 &&
      made.headers.get('location') === '/direct-links' &&
      /^[\w-]{24}$/.test(token) &&
      sql(
        'select label, last_day - current_date between 6 and 8, (select slug from groups where id = group_id) from direct_links',
      ) === 'Smoke workshop|t|social-media',
    token,
  )
  check('nobody else has the page of the links', (await page('/direct-links')).status === 404)
  const linkPage = await (await get(`/join/${token}`)).text()
  check(
    'its page asks a signed-out visitor for name, email and ZIP code, says that it puts on the newsletter, and names nothing of the hub',
    linkPage.includes('Join the volunteer hub') &&
      linkPage.includes('name="zip"') &&
      linkPage.includes('add you to our newsletter') &&
      !linkPage.includes('Smoke workshop') &&
      !linkPage.includes('Social media'),
  )
  const visitor = formOf(linkPage, 'join')
  visitor.set('name', 'Third Person')
  visitor.set('email', 'Third@Example.com')
  visitor.set('zip', '10001')
  const signedUp = await post(`/join/${token}`, visitor)
  check(
    'the form is answered "Check your inbox."',
    signedUp.status === 303 && signedUp.headers.get('location') === `/join/${token}?sent=1`,
    signedUp.headers.get('location'),
  )
  await until(
    'the signup is recorded, with a sign-in link that carries the invitation, and no welcome to come',
    () =>
      sql(
        "select standing, state, source, welcomed_at is not null, (select count(*) from sign_in_links l where l.user_id = u.id and l.direct_link_id is not null) from users u where email = 'third@example.com'",
      ) === 'signed_up|NY|direct-link|t|1',
    10,
  )
  const invitation = await get(`/join/${token}`, { cookie: second })
  const invitationHtml = await invitation.text()
  check(
    'signed in, the page has its one button',
    invitation.status === 200 && invitationHtml.includes('data-testid="join-hub"'),
  )
  const entered = await post(`/join/${token}`, formOf(invitationHtml, 'join'), { cookie: second })
  check(
    'which lets in at once, as a trial member who came in through the link, and leads on to its page',
    entered.status === 303 &&
      entered.headers.get('location') === '/projects/social-media' &&
      sql(
        "select standing, direct_link_id is not null from users where email = 'second@example.com'",
      ) === 'trial|t' &&
      (await get('/projects/social-media/1', { cookie: second })).status === 200,
    entered.headers.get('location'),
  )
  const enrolled = (email) =>
    sql(
      `select count(*) from memberships m join users u on u.id = m.user_id join groups g on g.id = m.group_id where u.email = '${email}' and g.slug = 'social-media' and m.status = 'member'`,
    )
  check(
    'and makes a member of the project it leads to',
    enrolled('second@example.com') === '1' &&
      (await pageAs('/projects/social-media', second)).html.includes('Kept for members'),
  )
  const inHub = await signIn('fourth@example.com', '--create', '--admin', '--name', 'Fourth Person')
  const straightOn = await get(`/join/${token}`, { cookie: inHub })
  check(
    'whoever is in the hub already is a member of it by opening the link, and goes straight on',
    straightOn.status === 307 &&
      straightOn.headers.get('location') === '/projects/social-media' &&
      enrolled('fourth@example.com') === '1',
    straightOn.headers.get('location'),
  )
  const ended = await post(
    '/direct-links',
    formOf((await pageAs('/direct-links', admin)).html, 'end-form'),
    { cookie: admin },
  )
  const endedPage = await (await get(`/join/${token}`)).text()
  check(
    'ended by an admin, it lets nobody in, and its page names the way in without it',
    ended.status === 303 &&
      endedPage.includes('This link no longer works.') &&
      endedPage.includes('href="https://peopleforapause.net/join/"') &&
      !endedPage.includes('name="zip"'),
  )
  const late = await get(`/join/${token}`, { cookie: admin })
  sql(
    "delete from memberships where user_id = (select id from users where email = 'fourth@example.com')",
  )
  check(
    'nor into its project: whoever is in the hub is led to Projects',
    late.status === 307 &&
      late.headers.get('location') === '/' &&
      (await get(`/join/${token}`, { cookie: inHub })).headers.get('location') === '/' &&
      enrolled('fourth@example.com') === '0',
    late.headers.get('location'),
  )
  const forgedLink = linkFor('second@example.com', '/teams')
  const forged = formOf(await (await get(forgedLink)).text())
  forged.set('next', '//evil.example/')
  const refusedNext = await post(forgedLink, forged)
  check(
    'a form that names another site signs in and goes to the main page',
    refusedNext.status === 303 &&
      refusedNext.headers.get('location') === '/' &&
      cookieOf(refusedNext).includes('session_token='),
    refusedNext.headers.get('location'),
  )

  console.log('Whoever answered the onboarding of before v2')
  const onboarded = await signIn('fifth@example.com', '--create', '--name', 'Fifth Person')
  sql(
    "update users set standing = 'onboarded', about = 'I answered the onboarding.', hours = 'from_2_to_5' where email = 'fifth@example.com'",
  )
  const sentOn = await get('/people', { cookie: onboarded })
  const profile = await pageAs('/join?next=%2Fpeople', onboarded)
  check(
    'is asked to complete their profile, filled in with those answers, and sees nothing of the hub before',
    sentOn.status === 307 &&
      sentOn.headers.get('location') === '/join?next=%2Fpeople' &&
      profile.status === 200 &&
      profile.html.includes('Complete your profile') &&
      profile.html.includes('I answered the onboarding.') &&
      profile.html.includes('Members of the hub see your name') &&
      !profile.html.includes('name="commitment"') &&
      !profile.html.includes('data-testid="tabs"') &&
      (await get('/apply', { cookie: onboarded })).headers.get('location') === '/join',
    sentOn.headers.get('location'),
  )
  // As the browser sends the form: the texts it shows, and what is picked below.
  const answers = formOf(profile.html, 'complete-profile')
  answers.set('about', 'I answered the onboarding.')
  answers.set('why', 'So that the switch works.')
  answers.set('hours', 'from_2_to_5')
  answers.set('event', 'no')
  const incomplete = await post('/join', answers, { cookie: onboarded })
  check(
    'without a tag the form comes back, what was typed is kept, and they are not in',
    incomplete.status === 303 &&
      incomplete.headers.get('location') === '/join?error=1&next=%2Fpeople' &&
      sql("select standing, why_ai_risk from users where email = 'fifth@example.com'") ===
        'onboarded|So that the switch works.',
    incomplete.headers.get('location'),
  )
  answers.set('interests', 'flyering')
  const completed = await post('/join', answers, { cookie: onboarded })
  check(
    'complete, they are in at once, a trial member, on the page they asked for: nobody reviews it',
    completed.status === 303 &&
      completed.headers.get('location') === '/people' &&
      sql(
        "select standing, accepted_at is not null, interests, been_to_event from users where email = 'fifth@example.com'",
      ) === 'trial|t|{flyering}|f' &&
      sql(
        "select count(*) from requests where user_id = (select id from users where email = 'fifth@example.com')",
      ) === '0' &&
      (await get('/people', { cookie: onboarded })).status === 200,
    completed.headers.get('location'),
  )

  // The checks below count on one person and one session.
  sql("delete from users where email <> 'smoke@example.com'")

  console.log('The session')

  sql("update sessions set expires_at = now() + interval '88 days'")
  const later = await get('/', { cookie })
  check(
    'a visit two days later extends the session to 90 days again',
    later.headers.getSetCookie().join().toLowerCase().includes('max-age=7776000') &&
      sql("select expires_at > now() + interval '89 days' from sessions") === 't',
  )

  const again = await (await get(link)).text()
  check(
    'the link works once: used, it offers a fresh one to its address',
    again.includes('already been used') && again.includes('value="smoke@example.com"'),
  )
  const reused = await post(link, formOf(landing))
  check(
    'posting it again signs nobody in',
    reused.headers.getSetCookie().length === 0 && reused.headers.get('location') !== '/',
  )

  console.log('Feedback')
  const feedback = formOf(step.html, 'feedback-form')
  feedback.set('kind', 'problem')
  feedback.set('text', 'Smoke feedback')
  // An admin to be told: the person themselves, for once.
  asAdmin(true)
  const sent = await post('/projects/social-media/1', feedback, { cookie })
  check(
    'the feedback button’s form, sent without JavaScript, is stored with its kind and page',
    sent.status === 200 &&
      sql("select kind, page from feedback where text = 'Smoke feedback'") ===
        'problem|/projects/social-media/1',
    sent.status,
  )
  await until(
    'and the admins are emailed, the subject saying what kind it is',
    () => appLog().includes('Subject: New bug or problem in the hub'),
    10,
  )
  asAdmin(false)

  const request = formOf(signInHtml)
  request.set('email', 'smoke@example.com')
  const asked = await post('/sign-in', request)
  check(
    'asking for a link is answered "sent"',
    asked.status === 303 && asked.headers.get('location') === '/sign-in?sent=1',
  )
  await until(
    'the email is handed to the transport',
    () => appLog().includes('[email] not sent'),
    10,
  )
  check('no sign-in link is written to the log', !appLog().includes('token='))

  const out = await post('/me', formOf(me.html), { cookie })
  check(
    'signing out goes to /sign-in',
    out.status === 303 && out.headers.get('location') === '/sign-in',
  )
  check('and ends the session', (await get('/', { cookie })).headers.get('location') === '/sign-in')

  console.log('A deploy that cannot work')
  const broken = spawnSync(
    'docker',
    [
      ...['run', '--rm', '--network', run],
      ...['-e', `DATABASE_URL=postgresql://postgres:postgres@${db}:5432/pfp_hub`],
      ...['-e', 'BETTER_AUTH_URL=http://localhost:3000', image],
    ],
    { encoding: 'utf8', timeout: 60_000 },
  )
  check(
    'the server stops at start when a variable it needs is missing',
    broken.status === 1 && `${broken.stdout}${broken.stderr}`.includes('BETTER_AUTH_SECRET'),
    `exit ${broken.status}\n${broken.stderr}`,
  )

  console.log(`\nSmoke test passed: ${passed} checks on ${commit.slice(0, 7)}.`)
}

let failed = false
try {
  await main()
} catch (error) {
  failed = true
  console.error(`\n${error.message}`)
  console.error(`\n--- log of the app container ---\n${appLog().split('\n').slice(-60).join('\n')}`)
} finally {
  for (const args of [
    ['rm', '-f', app, db],
    ['network', 'rm', run],
  ]) {
    try {
      execFileSync('docker', args, { stdio: 'ignore' })
    } catch {
      // Already gone.
    }
  }
}
process.exit(failed ? 1 : 0)
