// `npm run smoke`: builds the Docker image as Railway does and proves it against a throwaway
// Postgres in Docker. The container has to migrate and start; then the health check, a signup,
// a whole sign-in, the way into the hub (the application, an admin's Accept with its welcome, a
// reply to the applicant's feedback by email, a direct link),
// an admin filling the hub through Manage and a visit to it (a project that anybody joins, a
// task for everyone marked done, Get started), and Messages with its switch at some (a message sent, and
// the signal that tells another page of it, "Open channel" and the tab's count on a project's
// page, a DM, a reply in a thread, a reaction, an edit and a deletion) are run against it over
// HTTP, as a browser without JavaScript would. Needs Docker and Node, nothing installed.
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
    // Messaging at some: for the admins, and for the one account it names (below, Messages).
    ...['-e', 'MESSAGING=some', '-e', 'MESSAGING_FOR=second@example.com'],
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
    'and left one group in an empty hub: the hidden template that new local circles may get, without tasks',
    sql(
      'select kind, enrolls, template, hidden, for_new_circles, listed, (select count(*) from tasks) from groups',
    ) === 'project||t|t|f|f|0',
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
  const noScript = new URLSearchParams(signup)
  noScript.set('email', 'no-script@example.com')
  const sentBack = await post('/api/join', noScript, { accept: 'text/html' })
  check(
    "a form the browser posts itself, without the website's script, is sent back to the form",
    sentBack.status === 303 && sentBack.headers.get('location') === '/join',
  )
  check('and recorded nowhere', sql('select count(*) from users') === '1')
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
  check('sending it again adds nobody', sql('select count(*) from users') === '1')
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
    'the link opens the application itself, signed out: nothing there needs a session',
    landing.includes('Apply to join') &&
      landing.includes('data-testid="application"') &&
      landing.includes('name="token"') &&
      !landing.includes('data-testid="sign-out"') &&
      !landing.includes('data-testid="delete-account"') &&
      !landing.includes('data-testid="feedback-button"'),
  )
  check(
    'opening the link has not used it',
    (await (await get(link)).text()).includes('data-testid="application"'),
  )

  /** The application in `html` as the browser sends it, answered but for a tag to help with. */
  const answered = (html) => {
    const application = formOf(html, 'application')
    application.set('about', 'I am the smoke test.')
    application.set('why', 'So that the hub works.')
    application.set('experience', 'Every deploy.')
    application.set('other', 'Testing.')
    application.set('hours', 'from_1_to_2')
    application.set('event', 'yes')
    application.set('which-event', 'The last deploy')
    application.append('heard', 'news')
    application.append('heard', 'web_search')
    application.set('heard-search', 'smoke test')
    application.append('heard', 'other')
    application.set('heard-other', 'A deploy log')
    application.set('commitment', 'on')
    // The volunteer agreement, signed with the application (rule 66).
    application.set('agree', 'on')
    application.set('adult', 'on')
    application.set('signature', 'Smoke T. Test')
    application.delete('interests')
    return application
  }

  const foreign = await post(link, answered(landing), { origin: 'https://evil.example' })
  check(
    'a post from another site is refused',
    foreign.status >= 400 && foreign.headers.getSetCookie().length === 0,
  )

  // Apply, without a tag: it comes back, at /apply (below).
  const untagged = await post(link, answered(landing))
  const backTo = untagged.headers.get('location') ?? ''
  const cookie = untagged.headers
    .getSetCookie()
    .map((line) => line.split(';')[0])
    .join('; ')
  const attributes = untagged.headers.getSetCookie().join().toLowerCase()
  check(
    'Apply sends the answers with the link, which only then is used up and signs in',
    untagged.status === 303 &&
      backTo.startsWith('/apply?') &&
      (await (await get(link)).text()).includes('This link has already been used.'),
    backTo,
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

  const cameBack = (await page(backTo)).html
  check(
    'an application without a tag comes back, signed in, and what was typed is kept, the box to commit and the signature too',
    backTo.startsWith('/apply?error=1&committed=1&kept=') &&
      sql(
        "select standing, about, agreement_version from users where email = 'smoke@example.com'",
      ) === 'signed_up|I am the smoke test.|' &&
      cameBack.includes('I am the smoke test.') &&
      /<input[^>]*name="commitment"[^>]*checked/.test(cameBack) &&
      /<input[^>]*name="agree"[^>]*checked/.test(cameBack) &&
      cameBack.includes('value="Smoke T. Test"'),
    backTo,
  )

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
    '/map',
    '/me',
    '/projects/social-media',
    '/advanced',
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
  const application = answered(apply.html)
  application.set('interests', 'writing')
  const applied = await post('/apply', application, { cookie })
  check(
    'complete, it waits: the answers are the profile, the agreement is signed, and the admins have a request',
    applied.status === 303 &&
      applied.headers.get('location') === '/apply' &&
      sql(
        "select standing, about, why_ai_risk, interests, wanted_work, experience, hours, been_to_event, which_event, heard_from, heard_from_search, heard_from_other, agreement_version, agreement_name from users where email = 'smoke@example.com'",
      ) ===
        'applied|I am the smoke test.|So that the hub works.|{writing}|Testing.|Every deploy.|from_1_to_2|t|The last deploy|{news,web_search,other}|smoke test|A deploy log|1|Smoke T. Test' &&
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
  check(
    'the script makes an admin a member, with no welcome to come: that email asks to apply',
    sql(
      "select standing, is_admin, welcomed_at is not null from users where email = 'admin@example.com'",
    ) === 'member|t|t',
  )
  const pageAs = async (path, as) => {
    const response = await get(path, { cookie: as })
    return { status: response.status, html: (await response.text()).replaceAll('<!-- -->', '') }
  }
  /**
   * The volunteer agreement's page, where every page of the hub sends whoever is in it and has
   * not signed it (rule 66): signed there as `name`, it leads on to the page asked for, `path`.
   */
  const signAgreement = async (as, path, name) => {
    const sent = await get(path, { cookie: as })
    const at = sent.headers.get('location') ?? ''
    const form = formOf((await pageAs(at, as)).html, 'agreement')
    form.set('agree', 'on')
    form.set('adult', 'on')
    form.set('signature', name)
    const signed = await post(at, form, { cookie: as })
    return { sent: sent.status, at, signed: signed.status, to: signed.headers.get('location') }
  }
  const gate = await signAgreement(admin, '/applications', 'Admin Person')
  check(
    'whoever is in the hub without the volunteer agreement signed, an admin too, signs it first, as the name typed, and goes on',
    gate.sent === 307 &&
      gate.at === '/agreement?next=%2Fapplications' &&
      gate.signed === 303 &&
      gate.to === '/applications' &&
      sql(
        "select agreement_version, agreement_name from users where email = 'admin@example.com'",
      ) === '1|Admin Person',
    JSON.stringify(gate),
  )
  const list = await pageAs('/applications', admin)
  check(
    'an admin reads the application, with all it says and the address',
    list.status === 200 &&
      list.html.includes('Smoke Test') &&
      list.html.includes('smoke@example.com') &&
      list.html.includes('So that the hub works.') &&
      list.html.includes('The last deploy') &&
      list.html.includes('News, a podcast or a video · Web search for “smoke test” · A deploy log'),
  )
  // Accept opens the page of the welcome it sends (the vault's item `make the hub's acceptance
  // email a personal welcome from the admin who accepted`, Spec 2, 9 to 12, 14 and 15): below the
  // greeting the text for everyone, as the migration `shared_welcome` wrote it, and on the line
  // below its closing the admin's first name; from People for a Pause, replies to the admin;
  // "Accept and send" decides.
  const ACCEPTED = 'You’re now a member of People for a Pause. Ready to get started?'
  const acceptAt = unescape(/href="(\/applications\/accept\?id=[^"]+)"/.exec(list.html)?.[1] ?? '')
  const acceptPage = await pageAs(acceptAt, admin)
  check(
    'Accept opens the page of its welcome: the text loaded, from People for a Pause, nothing decided yet',
    acceptPage.status === 200 &&
      acceptPage.html.includes('Hi Smoke,\n\nOn behalf of the People for a Pause team') &&
      acceptPage.html.includes('Speak soon,\nAdmin</textarea>') &&
      acceptPage.html.includes('People for a Pause &lt;hello@peopleforapause.net&gt;') &&
      acceptPage.html.includes('Accept and send') &&
      sql('select status from requests') === 'pending',
    acceptAt,
  )
  const welcome = formOf(acceptPage.html, 'welcome-form')
  welcome.set('text', 'Hi Smoke,\n\nI’m Admin, [your role].')
  const slotted = await post(acceptAt, welcome, { cookie: admin })
  check(
    'a text with a slot left in square brackets comes back, and nothing is decided or sent',
    slotted.status === 303 &&
      (slotted.headers.get('location') ?? '').startsWith(`${acceptAt}&kept=`) &&
      sql('select status from requests') === 'pending' &&
      !appLog().includes(`Subject: ${ACCEPTED}`),
    slotted.headers.get('location'),
  )
  welcome.set('text', 'Hi Smoke,\n\nWelcome to the hub.\n\nAdmin')
  const accepted = await post(acceptAt, welcome, { cookie: admin })
  check(
    'Accept and send makes a trial member',
    accepted.status === 303 &&
      accepted.headers.get('location') === '/applications' &&
      sql(
        "select standing, accepted_at is not null from users where email = 'smoke@example.com'",
      ) === 'trial|t' &&
      sql('select status from requests') === 'accepted',
  )
  await until(
    'the acceptance email is handed to the transport',
    () => appLog().includes(`Subject: ${ACCEPTED}`),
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
  // The applicant's feedback, whose writer has no messaging at some (the vault's item `let admins
  // reply to feedback by email from the hub`): "Reply by email", sent from its page.
  const feedbackList = await pageAs('/feedback', admin)
  const replyAt = unescape(
    /href="(\/feedback\/reply\?id=[^"]+)"/.exec(feedbackList.html)?.[1] ?? '/feedback/reply',
  )
  const replyPage = await pageAs(replyAt, admin)
  check(
    'Feedback has "Reply by email", whose page opens with the greeting and the admin’s name',
    replyPage.status === 200 &&
      replyPage.html.includes('Hi Smoke,\n\n\n\nAdmin</textarea>') &&
      replyPage.html.includes('People for a Pause &lt;hello@peopleforapause.net&gt;') &&
      replyPage.html.includes('Smoke question'),
    replyAt,
  )
  const replyForm = formOf(replyPage.html, 'reply-form')
  replyForm.set('text', 'Hi Smoke,\n\nThe review takes a day or two.\n\nAdmin')
  const sentReply = await post(replyAt, replyForm, { cookie: admin })
  check(
    'Send reply keeps the reply with its text, resolves nothing, and leads back to Feedback',
    sentReply.status === 303 &&
      sentReply.headers.get('location') === '/feedback' &&
      sql(
        "select r.author_id is not null, r.text like 'Hi Smoke,%a day or two.%Admin', f.resolved_at is null from feedback f join feedback_replies r on r.feedback_id = f.id where f.text = 'Smoke question'",
      ) === 't|t|t',
    sentReply.headers.get('location'),
  )
  const repliedList = await pageAs('/feedback', admin)
  check(
    'and Feedback shows who replied by email, with what the reply said',
    repliedList.html.includes('Admin Person replied by email') &&
      repliedList.html.includes('The review takes a day or two.') &&
      (await pageAs(replyAt, admin)).html.includes('The review takes a day or two.'),
  )
  await until(
    'the reply is handed to the transport',
    () => appLog().includes('Subject: Your feedback on the volunteer hub'),
    10,
  )

  console.log('Manage')
  check(
    'a volunteer has neither Advanced nor the list of announcements, nor a way to add a team',
    !home.html.includes('href="/advanced"') &&
      !home.html.includes('href="/announcements"') &&
      (await page('/advanced')).status === 404 &&
      (await page('/teams/new?kind=national_team')).status === 404 &&
      !(await page('/teams')).html.includes('/teams/new?kind='),
  )
  // An admin creates a project as anyone does, with "Create a project": shared with only the
  // people they invite (the list "Share with", whose first option a browser sends), and so
  // joined with one click. It is unlisted until an admin lists it in its Manage.
  const projectForm = formOf((await pageAs('/projects/new', admin)).html, 'create-project-form')
  projectForm.set('name', 'Social media')
  projectForm.set('description', 'Do it **now**')
  projectForm.set('share', 'private')
  const createdProject = await post('/projects/new', projectForm, { cookie: admin })
  // The one project of the checks below; the template that came with the migrations is the other.
  const group = (columns) => sql(`select ${columns} from groups where slug = 'social-media'`)
  check(
    'Create project makes a project that anybody joins, unlisted, with what the form held, and opens its page',
    createdProject.status === 303 &&
      createdProject.headers.get('location') === '/projects/social-media' &&
      group('kind, by_application, listed, description') === 'project|f|f|Do it **now**',
    createdProject.headers.get('location'),
  )
  const asAdmin = (is) =>
    sql(`update users set is_admin = ${is} where email = 'smoke@example.com' returning is_admin`)
  asAdmin(true)
  const addPage = await page('/advanced')
  const teamsPage = await page('/teams')
  const projectsPage = await page('/projects')
  check(
    'an admin has a national team and a local circle or group beside the title of Teams, each opening its form, and "Announcements" and "Advanced" (until 2026-12-04 "Add to the hub") on Projects',
    teamsPage.status === 200 &&
      teamsPage.html.includes('href="/teams/new?kind=national_team"') &&
      teamsPage.html.includes('href="/teams/new?kind=local_group"') &&
      addPage.status === 200 &&
      !addPage.html.includes('?kind=') &&
      projectsPage.html.includes('href="/advanced"') &&
      projectsPage.html.includes('href="/announcements"'),
  )
  const [oldAdvanced, oldForm] = await Promise.all([
    get('/manage', { cookie }),
    get('/manage?kind=local_group', { cookie }),
  ])
  check(
    'the addresses of before 2026-12-04 lead on: /manage to /advanced, with a kind to its form on Teams',
    oldAdvanced.status === 307 &&
      oldAdvanced.headers.get('location') === '/advanced' &&
      oldForm.status === 307 &&
      oldForm.headers.get('location') === '/teams/new?kind=local_group',
    `${oldAdvanced.headers.get('location')} ${oldForm.headers.get('location')}`,
  )
  const newForm = await page('/teams/new?kind=national_team')
  const adding = formOf(newForm.html, 'new-form')
  adding.set('name', 'Comms team')
  adding.set('description', 'What we say in public.')
  check(
    'the form of what is added adds nothing by being opened',
    newForm.status === 200 &&
      sql("select count(*) from groups where kind = 'national_team'") === '0',
  )
  const added = await post('/teams/new?kind=national_team', adding, { cookie })
  check(
    'Create adds a national team, led by the admin who added it, and opens its page',
    added.status === 303 &&
      added.headers.get('location') === '/teams/comms-team' &&
      sql(
        "select g.kind, g.by_application, u.email, m.status from groups g join users u on u.id = g.lead_id join memberships m on m.group_id = g.id and m.user_id = u.id where g.slug = 'comms-team'",
      ) === 'national_team|t|smoke@example.com|member',
    added.headers.get('location'),
  )
  // A role of the team (rule 53), added in its form and given to its lead: on the team's page,
  // and on a page of its own.
  const roleForm = formOf((await page('/manage/comms-team/role')).html, 'role-form')
  roleForm.set('name', 'Press officer')
  roleForm.set('description', '## About the role\n\nAnswers reporters.')
  roleForm.set('holder', sql("select id from users where email = 'smoke@example.com'"))
  const roled = await post('/manage/comms-team/role', roleForm, { cookie })
  const roleId = sql(
    "select r.id from roles r join role_holders h on h.role_id = r.id join users u on u.id = h.user_id where r.name = 'Press officer' and u.email = 'smoke@example.com'",
  )
  const rolePage = await page(`/teams/comms-team/roles/${roleId}`)
  check(
    'a role is added to a team in its form, with who holds it, and stands on the team’s page and on its own',
    roled.status === 303 &&
      roled.headers.get('location') === '/manage/comms-team#roles' &&
      (await page('/teams/comms-team')).html.includes(`href="/teams/comms-team/roles/${roleId}"`) &&
      rolePage.status === 200 &&
      rolePage.html.includes('Press officer') &&
      rolePage.html.includes('Answers reporters.'),
    `${roled.status} ${roled.headers.get('location')} ${roleId}`,
  )
  // Out of the hub again, with its lead's membership and its role: the checks below count on
  // one project.
  sql("delete from groups where slug = 'comms-team'")
  check(
    'a team that goes takes its roles with it',
    sql('select (select count(*) from roles), (select count(*) from role_holders)') === '0|0',
  )
  // A local circle, with nobody in it, as its form has it picked; or a local group, which the
  // admin leads (since 2026-12-14).
  const local = formOf((await page('/teams/new?kind=local_group')).html, 'new-form')
  local.set('name', 'Austin circle')
  local.set('place', 'Austin, TX')
  local.set('zip', '78701')
  const circle = await post('/teams/new?kind=local_group', local, { cookie })
  const localRow = (slug) =>
    sql(
      `select g.kind, g.by_application, u.email, g.zip, (select count(*) from memberships m where m.group_id = g.id) from groups g left join users u on u.id = g.lead_id where g.slug = '${slug}'`,
    )
  check(
    'Create, with "Local circle" picked as the form has it, adds a local circle that nobody is in, and opens its page',
    circle.status === 303 &&
      circle.headers.get('location') === '/teams/austin-circle' &&
      localRow('austin-circle') === 'local_community|f||78701|0',
    circle.headers.get('location'),
  )
  local.set('kind', 'local_group')
  local.set('name', 'Austin for a Pause')
  const localGroup = await post('/teams/new?kind=local_group', local, { cookie })
  check(
    'Create, with "Local group" picked, adds a local group, led by the admin who added it, and opens its page',
    localGroup.status === 303 &&
      localGroup.headers.get('location') === '/teams/austin-for-a-pause' &&
      localRow('austin-for-a-pause') === 'local_group|f|smoke@example.com|78701|1',
    localGroup.headers.get('location'),
  )
  sql("delete from groups where slug in ('austin-circle', 'austin-for-a-pause')")
  const contentForm = await page('/manage/social-media')
  const content = formOf(contentForm.html, 'manage-form')
  content.set('name', 'Social media')
  content.set('description', 'Do it **now**, <b>raw</b>: [the tool](https://example.org/tool)')
  content.set('instructions', 'Kept for members')
  // "Share with", a list (since 2026-11-29, in place of the box "Listed for everyone"), which
  // `formOf` does not read: an admin's "Everyone" lists it at once, with "Joining" below it
  // as nobody asked otherwise, with one click (since 2026-11-30).
  content.set('share', 'listed')
  content.set('recommended', '1')
  const filled = await post('/manage/social-media', content, { cookie })
  check(
    'Save leads back to the project’s page, with the content in the database, and the project listed and recommended as the admin set, joined with one click',
    filled.status === 303 &&
      filled.headers.get('location') === '/projects/social-media' &&
      group('kind, instructions, listed, recommended, by_application') ===
        'project|Kept for members|t|1|f' &&
      content.get('join') === 'open',
    group('kind, instructions, listed, recommended, by_application'),
  )
  const taskForm = await page('/manage/social-media/task')
  const task1 = formOf(taskForm.html, 'task-form')
  task1.set('title', 'Message your representatives')
  task1.set('who', 'everyone')
  task1.set('due', '2099-12-03')
  task1.set('body', 'Open [the tool](https://example.org/tool).')
  task1.set('steps', 'Open the tool\nSend it')
  // A task has no minutes and no button since 2026-12-10: what a request sends of them is not taken.
  task1.set('minutes', '2')
  task1.set('actionUrl', 'https://example.org/button')
  const tasked = await post('/manage/social-media/task', task1, { cookie })
  check(
    'a task for everyone is added to its list, with its due date and steps, its link in its how-to',
    tasked.status === 303 &&
      tasked.headers.get('location') === '/manage/social-media#tasks' &&
      sql('select position, title, everyone, due, body from tasks') ===
        '1|Message your representatives|t|2099-12-03|Open [the tool](https://example.org/tool).' &&
      sql('select count(*) from task_steps') === '2',
  )
  const eventForm = formOf((await page('/manage/social-media/event')).html, 'event-form')
  eventForm.set('title', 'Weekly call')
  eventForm.set('time', 'Tuesdays, 8 pm ET')
  eventForm.set('location', 'Online')
  eventForm.set('link', 'https://example.org/call')
  const evented = await post('/manage/social-media/event', eventForm, { cookie })
  check(
    'an event is added to the project, and its page shows it; Manage says that its other member, who created it, is emailed of it (rule 72)',
    evented.status === 303 &&
      evented.headers.get('location') === '/manage/social-media?told=1#events' &&
      sql('select title, day is null, time, location, link from events') ===
        'Weekly call|t|Tuesdays, 8 pm ET|Online|https://example.org/call' &&
      (await page('/projects/social-media')).html.includes('Weekly call'),
    evented.headers.get('location'),
  )
  await until(
    'and the email leaves after the response',
    () => appLog().includes('Subject: New event in Social media: Weekly call'),
    10,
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
  const back = refused.headers.get('location') ?? ''
  check(
    'Manage is closed to a volunteer: what they post changes nothing, and comes back, saying so',
    (await page('/manage/social-media')).status === 404 &&
      /^\/manage\/social-media\?kept=[0-9a-f-]{36}$/.test(back) &&
      (await page(back)).html.includes('Nothing was saved.') &&
      group('name') === 'Social media',
    back,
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
    'a member gets the member parts and the events',
    inside.html.includes('Kept for members') && inside.html.includes('Weekly call'),
  )
  const taskPage = await page('/projects/social-media/1')
  check(
    'a task for everyone’s page has its how-to with its link, its due date, its steps and Mark done',
    taskPage.status === 200 &&
      taskPage.html.includes('href="https://example.org/tool"') &&
      taskPage.html.includes('Due Thu, Dec 3') &&
      taskPage.html.includes('Open the tool') &&
      taskPage.html.includes('Mark done'),
  )
  const marked = await post('/projects/social-media/1', formOf(taskPage.html, 'mark-form'), {
    cookie,
  })
  check(
    'Mark done is recorded, for the person alone',
    marked.status === 303 &&
      marked.headers.get('location') === '/projects/social-media/1' &&
      sql('select count(*) from task_progress') === '1' &&
      sql('select count(*) from tasks where done') === '0',
  )
  check('its page says so', (await page('/projects/social-media/1')).html.includes('You did this'))
  // Get started, the project everyone is in, without a membership, with an event.
  sql(
    "insert into groups (id, kind, enrolls, listed, name, slug, updated_at) values ('gs', 'project', 'everyone', true, 'Get started', 'getting-started', now())",
  )
  sql(
    "insert into tasks (id, group_id, position, title, everyone) values ('gs-1', 'gs', 1, 'RSVP for the call', true)",
  )
  sql(
    "insert into events (id, group_id, title, link) values ('gs-e', 'gs', 'Onboarding call', 'https://example.org/luma')",
  )
  const withStart = (await page('/projects')).html
  check(
    'everyone is in Get started, without a click, its task to do on its card',
    withStart.includes('Your projects') &&
      withStart.includes('card-social-media') &&
      withStart.indexOf('card-getting-started') < withStart.indexOf('card-social-media') &&
      withStart.includes('RSVP for the call'),
  )
  check(
    'its page has its event, with its link',
    (await page('/projects/getting-started')).html.includes('href="https://example.org/luma"'),
  )
  const startTask = await page('/projects/getting-started/1')
  check(
    'its task’s page has Mark done, and no Join',
    startTask.status === 200 &&
      startTask.html.includes('Mark done') &&
      !startTask.html.includes('data-testid="join"'),
  )
  const started = await post('/projects/getting-started/1', formOf(startTask.html, 'mark-form'), {
    cookie,
  })
  check(
    'marking it is recorded, and nobody became a member',
    started.status === 303 &&
      sql("select count(*) from task_progress where task_id = 'gs-1'") === '1' &&
      sql("select count(*) from memberships where group_id = 'gs'") === '0',
  )
  for (const [path, text] of [
    ['/teams', 'Start a local circle'],
    ['/teams/local', 'No local groups or circles yet.'],
    ['/me/edit', 'ZIP code'],
  ]) {
    const { status, html } = await page(path)
    check(`${path} is served`, status === 200 && html.includes(text))
  }
  // A local circle (the data's local community): anyone in the hub creates one, named
  // after its town.
  const community = formOf((await page('/teams/new')).html, 'community-form')
  community.set('town', 'Smoketown')
  const created = await post('/teams/new', community, { cookie })
  check(
    'Start local circle makes it at its town’s address, its creator a member, and opens its page, with its hello box',
    created.status === 303 &&
      created.headers.get('location') === '/teams/smoketown?hello=1' &&
      sql(
        "select g.kind, g.name, g.by_application, g.creator_id = m.user_id, m.status from groups g join memberships m on m.group_id = g.id where g.slug = 'smoketown'",
      ) === 'local_community|Smoketown circle|f|t|member',
    created.headers.get('location'),
  )
  const team = await page('/teams/smoketown')
  check(
    'its page has its kind and what a member gets: the team’s projects to add to, and the way to make it a local group; they may start another (rule 42)',
    team.status === 200 &&
      team.html.includes('Local circle') &&
      team.html.includes('Create team project') &&
      team.html.includes('Apply to become a local group') &&
      (await page('/teams/new')).status === 200,
  )
  const oldTeam = await get('/g/smoketown', { cookie })
  check(
    'a local group’s old address leads to its new page',
    oldTeam.status === 308 && oldTeam.headers.get('location') === '/teams/smoketown',
    `${oldTeam.status} ${oldTeam.headers.get('location')}`,
  )
  // The map (the vault's task "add a events and groups map"), which stands where People stood:
  // its pages are served from the image, with the shapes they draw and the local group at its
  // town; the image has no events without `LUMA_CALENDAR_ICS`; and /people leads there for
  // good, with its filters.
  const map = await page('/map')
  check(
    'the map is served: the states, the person’s own dot, the local group, and no events',
    map.status === 200 &&
      map.html.includes('data-testid="state-IA"') &&
      map.html.includes('data-testid="you-mark"') &&
      map.html.includes('data-testid="near-you"') &&
      map.html.includes('data-testid="group-smoketown"') &&
      map.html.includes('No events here yet.') &&
      !map.html.includes('data-testid="map-event"'),
    map.status,
  )
  for (const [path, text] of [
    ['/map/ia', 'data-testid="district-IA-1"'],
    ['/map/ia-1', 'data-testid="district-IA-1"'],
    ['/map/you', 'Near you'],
    ['/map/groups/smoketown', 'data-testid="ring"'],
    ['/map?shade=1', 'members per million residents'],
  ]) {
    const { status, html } = await page(path)
    check(`${path} is served`, status === 200 && html.includes(text), status)
  }
  const people = await get('/people?interests=design', { cookie })
  check(
    '/people leads to the map for good, with its filters',
    people.status === 308 && people.headers.get('location') === '/map?interests=design',
    `${people.status} ${people.headers.get('location')}`,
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
  // A template's pages are below /templates/, where its addresses below /projects/ lead for
  // good, and back once it is a template no more (the vault's project ",get protest project
  // template live on the hub", since 2026-11-28); a browser keeps neither redirect.
  sql("update groups set template = true where slug = 'social-media' returning slug")
  const toTemplate = await get('/projects/social-media/1', { cookie })
  const template = await page('/templates/social-media/1')
  sql("update groups set template = false where slug = 'social-media' returning slug")
  const toProject = await get('/templates/social-media', { cookie })
  check(
    'a template’s address below /projects/ leads below /templates/, and back once it is none',
    toTemplate.status === 308 &&
      toTemplate.headers.get('location') === '/templates/social-media/1' &&
      /no-store/.test(toTemplate.headers.get('cache-control') ?? '') &&
      template.status === 200 &&
      toProject.status === 308 &&
      toProject.headers.get('location') === '/projects/social-media',
    `${toTemplate.status} ${toTemplate.headers.get('location')} ${toTemplate.headers.get('cache-control')}; ${template.status}; ${toProject.status} ${toProject.headers.get('location')}`,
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
  const taskLink = linkFor('second@example.com', '/projects/social-media/1')
  check(
    'a link that was sent for from a page behind acceptance opens the application to whoever has only signed up',
    (await (await get(taskLink)).text()).includes('data-testid="application"'),
  )
  // Their account's deletion is no such page: its link has the button that signs in.
  const deleteLink = linkFor('second@example.com', '/me/delete')
  const arrived = await post(deleteLink, formOf(await (await get(deleteLink)).text()))
  const second = cookieOf(arrived)
  check(
    'the button of a link that was sent for from a page goes on to that page',
    arrived.status === 303 && arrived.headers.get('location') === '/me/delete',
    arrived.headers.get('location'),
  )
  const held = await get('/projects/social-media/1', { cookie: second })
  check(
    'a page behind acceptance is closed to whoever has only signed up: the application comes first',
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
      ) === 'trial|t',
    entered.headers.get('location'),
  )
  const secondGate = await signAgreement(second, '/projects/social-media/1', 'Second Person')
  check(
    'in without applying, they sign the volunteer agreement before any page, and go on to it',
    secondGate.at === '/agreement?next=%2Fprojects%2Fsocial-media%2F1' &&
      secondGate.to === '/projects/social-media/1' &&
      (await get('/projects/social-media/1', { cookie: second })).status === 200,
    JSON.stringify(secondGate),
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
  await signAgreement(inHub, '/projects/social-media', 'Fourth Person')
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

  console.log('Messages')
  // The switch stands at some and names second@example.com (the container's MESSAGING and
  // MESSAGING_FOR; README, Messaging): that account and the admins have messaging, and the
  // first person, a member of the same project whom it does not name, has none of it.
  const channelId = sql("select id from groups where slug = 'social-media'")
  const channelPath = `/messages/${channelId}`
  const livePath = `/api/messages/live?open=${channelId}`
  const GONE = 'event: gone\ndata:\n\n'
  check(
    'a member the switch does not name has no Messages: no tab, no page, no channel, no signal',
    !(await page('/projects')).html.includes('data-testid="tab-messages"') &&
      (await page('/messages')).status === 404 &&
      (await page(channelPath)).status === 404 &&
      (await (await get(livePath, { cookie })).text()) === GONE,
  )
  check('nor has a visitor who is signed out', (await (await get(livePath)).text()) === GONE)
  const ownList = await pageAs('/messages', second)
  check(
    'an account it names has the tab, and the channels of what they are in in their list',
    ownList.status === 200 &&
      ownList.html.includes('data-testid="tab-messages"') &&
      ownList.html.includes(`href="${channelPath}"`) &&
      ownList.html.includes('Social media'),
  )
  const adminList = await pageAs('/messages', inHub)
  check(
    'an admin has it too: in no team or project, they have no channel in their list, and open one at its address',
    adminList.status === 200 &&
      adminList.html.includes('No channels yet') &&
      !adminList.html.includes(`href="${channelPath}"`) &&
      (await pageAs(channelPath, inHub)).status === 200,
  )
  const box = formOf((await pageAs(channelPath, second)).html, 'composer')
  box.set('text', 'A smoke message\nwith a second line')
  const sentMessage = await post(channelPath, box, { cookie: second })
  check(
    'a message sent without JavaScript is stored, and the answer leads back to its channel',
    sentMessage.status === 303 &&
      sentMessage.headers.get('location') === channelPath &&
      sql('select m.text, u.email from messages m join users u on u.id = m.author_id') ===
        'A smoke message\nwith a second line|second@example.com',
    `${sentMessage.status} ${sentMessage.headers.get('location')}`,
  )
  const written = (await pageAs(channelPath, admin)).html
  check(
    'and stands in the channel for whoever is in it, under its author’s name',
    written.includes('A smoke message\nwith a second line') && written.includes('Second Person'),
  )
  // The signal (lib/live.ts): a connection says first whether anything changed since the page
  // was rendered, then that something did, as it happens, and never what.
  const listening = new AbortController()
  const connection = await fetch(`${base}${livePath}&since=${Date.now()}`, {
    headers: { cookie: second },
    signal: listening.signal,
  })
  const words = connection.body.getReader()
  const said = async () => {
    const next = await Promise.race([words.read(), sleep(5000).then(() => null)])
    return next ? new TextDecoder().decode(next.value) : 'nothing within 5 seconds'
  }
  const firstWord = await said()
  check(
    'the signal answers as server-sent events that nothing compresses, and says first that nothing changed',
    connection.headers.get('content-type') === 'text/event-stream; charset=utf-8' &&
      connection.headers.get('content-encoding') === null &&
      firstWord === 'event: beat\ndata:\n\n',
    `${connection.headers.get('content-type')} ${connection.headers.get('content-encoding')} ${firstWord}`,
  )
  const adminBox = formOf(written, 'composer')
  adminBox.set('text', 'From the admin')
  await post(channelPath, adminBox, { cookie: admin })
  const then = await said()
  check(
    'then that something changed, the moment somebody else writes there',
    then === 'event: changed\ndata:\n\n',
    then,
  )
  // The pages around Messages (the vault's project ",implement messaging in the hub", Spec 31):
  // the project's page offers its channel to whoever has messaging and is in it, and nothing
  // of it to whoever has none; the tab's count stands on every page.
  const around = (await pageAs('/projects/social-media', second)).html
  check(
    'a project’s page offers its channel to whoever is in it and has messaging, and the tab counts what is unread there too',
    around.includes('data-testid="open-channel"') &&
      around.includes(`href="${channelPath}"`) &&
      around.includes('data-testid="unread-count"') &&
      !(await page('/projects/social-media')).html.includes('data-testid="open-channel"'),
  )
  const rendered = await fetch(`${base}${livePath}&since=1`, { headers: { cookie: second } })
  const renderedWords = rendered.body.getReader()
  const missed = new TextDecoder().decode((await renderedWords.read()).value)
  await renderedWords.cancel()
  check(
    'a page that was rendered before a change hears of it as it connects',
    missed === 'event: changed\ndata:\n\n',
    missed,
  )
  listening.abort()
  await until(
    'the hub lets go of a connection whose browser went',
    () => /\[live\] closed after \d+ s: the browser went; 0 open/.test(appLog()),
    10,
  )
  // A DM (rule 57): the account the switch names writes to the admin, without JavaScript, once
  // and again with the same form, and it is one message, which stands in the admin's list.
  const adminId = sql("select id from users where email = 'admin@example.com'")
  const dmPath = `/messages/dm/${adminId}`
  const dmBox = formOf((await pageAs(dmPath, second)).html, 'composer')
  dmBox.set('text', 'A direct one')
  const sentDm = await post(dmPath, dmBox, { cookie: second })
  await post(dmPath, dmBox, { cookie: second })
  check(
    'a DM is sent without JavaScript, the same form twice is one message, and the admin has it in their list',
    sentDm.status === 303 &&
      sentDm.headers.get('location') === dmPath &&
      sql("select count(*) from messages where text = 'A direct one'") === '1' &&
      (await pageAs('/messages', admin)).html.includes('A direct one'),
    `${sentDm.status} ${sentDm.headers.get('location')}`,
  )
  // A reply in a thread (the messaging prototype's Spec 7), sent without JavaScript and also to
  // the channel: it answers the admin's message, the answer leads back to the thread, and the
  // channel shows it under "replied to a thread".
  const firstId = sql("select id from messages where text = 'From the admin'")
  const threadPath = `${channelPath}?thread=${firstId}`
  const replyBox = formOf((await pageAs(threadPath, second)).html, 'composer')
  replyBox.set('thread', firstId)
  replyBox.set('also', 'on')
  replyBox.set('text', 'A reply in its thread')
  const replied = await post(threadPath, replyBox, { cookie: second })
  check(
    'a reply goes into its thread without JavaScript, and to the channel too, and the answer leads back to the thread',
    replied.status === 303 &&
      replied.headers.get('location') === threadPath &&
      sql(
        "select thread_id, also_in_channel from messages where text = 'A reply in its thread'",
      ) === `${firstId}|t` &&
      (await pageAs(channelPath, admin)).html.includes('replied to a thread:'),
    `${replied.status} ${replied.headers.get('location')}`,
  )

  // What is done to a message (rule 58), without JavaScript: a reaction from the menu of the
  // admin's message, an edit of one's own at its address, and its deletion; each answer leads
  // back to the channel.
  const mineId = sql("select id from messages where text like 'A smoke message%'")
  const from = (html, id) => html.slice(html.indexOf(`data-id="${id}"`))
  const reaction = formOf(
    from((await pageAs(channelPath, second)).html, firstId),
    'quick-reactions',
  )
  reaction.set('add', '👍')
  const reacted = await post(channelPath, reaction, { cookie: second })
  check(
    'a reaction from a message’s menu is stored without JavaScript, and the answer leads back to the channel',
    reacted.status === 303 &&
      reacted.headers.get('location') === channelPath &&
      sql(`select emoji from reactions where message_id = '${firstId}'`) === '👍',
    `${reacted.status} ${reacted.headers.get('location')}`,
  )
  const editing = `${channelPath}?edit=${mineId}`
  const edit = formOf((await pageAs(editing, second)).html, 'edit-form')
  edit.set('text', 'A smoke message, edited')
  const edited = await post(editing, edit, { cookie: second })
  check(
    'an edit at its address is saved without JavaScript, marked so, and the answer leads back to the channel',
    edited.status === 303 &&
      edited.headers.get('location') === channelPath &&
      sql(`select text, edited_at is not null from messages where id = '${mineId}'`) ===
        'A smoke message, edited|t' &&
      (await pageAs(channelPath, admin)).html.includes('(edited)'),
    `${edited.status} ${edited.headers.get('location')}`,
  )
  const deletion = formOf(from((await pageAs(channelPath, second)).html, mineId), 'delete-form')
  const deleted = await post(channelPath, deletion, { cookie: second })
  check(
    'a message of one’s own is deleted without JavaScript',
    deleted.status === 303 &&
      deleted.headers.get('location') === channelPath &&
      sql(`select count(*) from messages where id = '${mineId}'`) === '0',
    `${deleted.status} ${deleted.headers.get('location')}`,
  )
  // Actions sent by hand (rules 55 to 58): the forms of whoever has messaging, posted by a member
  // of the same project whom the switch does not name, and by a visitor who is signed out, send,
  // react to and delete nothing.
  const byHand = formOf((await pageAs(channelPath, second)).html, 'composer')
  byHand.set('text', 'Sent by hand')
  const dmByHand = formOf((await pageAs(dmPath, second)).html, 'composer')
  dmByHand.set('text', 'Sent by hand')
  const reactionByHand = formOf(
    from((await pageAs(channelPath, second)).html, firstId),
    'quick-reactions',
  )
  reactionByHand.set('add', '🎉')
  const deletionByHand = formOf(
    from((await pageAs(channelPath, admin)).html, firstId),
    'delete-form',
  )
  const answers = []
  for (const [form, path] of [
    [byHand, channelPath],
    [dmByHand, dmPath],
    [reactionByHand, channelPath],
    [deletionByHand, channelPath],
  ]) {
    answers.push((await post(path, form, { cookie })).status, (await post(path, form)).status)
  }
  check(
    'the forms of whoever has messaging, sent by somebody who has none or by nobody signed in, change nothing',
    sql("select count(*) from messages where text = 'Sent by hand'") === '0' &&
      sql(`select count(*) from reactions where emoji = '🎉'`) === '0' &&
      sql(`select count(*) from messages where id = '${firstId}'`) === '1',
    answers.join(' '),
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

  console.log('The pages somebody opens')
  // Only what is read from here on: each note is written after its page's response.
  const notedBefore = sql('select coalesce(max(id), 0) from page_views')
  const noted = () =>
    sql(
      `select coalesce(string_agg(path, ' ' order by id), '') from page_views where id > ${notedBefore}`,
    )
  await get('/projects/social-media/1?from=page', { cookie })
  await until(
    'a page a signed-in person reads is noted once, by its path without its query, for them',
    async () =>
      sql(
        `select path, (select email from users where id = user_id), now() - at < interval '1 minute' from page_views where id > ${notedBefore}`,
      ) === '/projects/social-media/1|smoke@example.com|t',
    10,
  )
  // As Next's router fetches a page: as data, at the address the server asks of such a request
  // (it answers one without its `_rsc` with the way there).
  const asData = async (path, headers = {}) => {
    const sent = { cookie, rsc: '1', ...headers }
    const first = await get(path, sent)
    const response = first.status === 307 ? await get(first.headers.get('location'), sent) : first
    return `${response.status} ${response.headers.get('content-type')}`
  }
  const opening = await asData('/projects')
  await until(
    'so is a page that is opened from another one, which the browser fetches as data',
    async () =>
      opening === '200 text/x-component' && noted() === '/projects/social-media/1 /projects',
    10,
  )
  // What leaves no note: a page fetched ahead, a page that renders again where it stands (its
  // own script asks for it, from its own address: Messages' signal), a form that is sent, a
  // route below /api, a direct link's page (its address is its secret), the file that a page
  // frames, and a page that nobody is signed in for.
  const ahead = await asData('/teams', { 'next-router-prefetch': '1' })
  const inPlace = await asData('/projects', {
    referer: `${base}/projects`,
    'sec-fetch-dest': 'empty',
  })
  const silent = [
    await post('/projects/social-media/1', formOf(taskPage.html), { cookie }),
    await get('/api/health', { cookie }),
    await get(`/join/${token}`, { cookie }),
    await get('/resources/comms-strategy/file', { cookie }),
    await get('/map'),
  ].map(({ status }) => status)
  // A page read after them: once its note is there, theirs would be too.
  await get('/me', { cookie })
  await until('the next page read is noted', async () => noted().endsWith(' /me'), 10)
  check(
    'nothing else is: no page fetched ahead, no page rendered again in place, no form that is sent, no route below /api, no direct link’s page, no file a page frames, no page signed out',
    ahead === '200 text/x-component' &&
      inPlace === '200 text/x-component' &&
      silent.join() === '303,200,307,200,307' &&
      noted() === '/projects/social-media/1 /projects /me',
    `${ahead} ${inPlace} ${silent} ${noted()}`,
  )

  console.log('Feedback')
  const feedback = formOf(taskPage.html, 'feedback-form')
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
