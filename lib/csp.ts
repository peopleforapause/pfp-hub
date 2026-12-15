import { readBody } from './body'
import { peerOf } from './client-ip'
import { env } from './env'
import { allow } from './rate-limit'
import { PLAYER_SITES } from './videos'

/**
 * The response header the policy goes out in. As `Content-Security-Policy-Report-Only` a
 * browser blocks nothing and only reports what the policy would block: the way to try a
 * policy that has changed (README, Content security policy).
 */
export const CSP_HEADER: 'Content-Security-Policy' | 'Content-Security-Policy-Report-Only' =
  'Content-Security-Policy'

/** Where browsers post what the policy blocks: app/api/csp-report. */
const REPORT_PATH = '/api/csp-report'

/**
 * The Content-Security-Policy of a page (proxy.ts sends it with every page): what a browser
 * may load and run on it. Everything comes from the hub itself, forms post to the hub, and
 * nothing frames it. It frames a page of the hub, and the players of the three sites of videos
 * in texts (lib/videos.ts), which a page loads once somebody presses Play (components/video.tsx). A script runs only if it carries this request's `nonce`, or was loaded by
 * one that does ('strict-dynamic'): Next puts the nonce on its own scripts, and a script that
 * got into a page any other way does not run. No stylesheet but the hub's; `style` attributes
 * are let through, since a few elements size themselves with one (a text field's height, the
 * bar of tasks done, a table cell's alignment).
 *
 * In development Next's own tooling needs more: it evaluates code, and it writes styles into
 * the page.
 */
export function contentSecurityPolicy(nonce: string): string {
  const development = !env.isProduction
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ''}`,
    `style-src 'self'${development ? " 'unsafe-inline'" : ''}`,
    "style-src-attr 'unsafe-inline'",
    `frame-src 'self' ${PLAYER_SITES.join(' ')}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    `report-uri ${REPORT_PATH}`,
  ].join('; ')
}

/**
 * The addresses of an HTML file of its own, served as it was made instead of built by the hub,
 * and framed by a page of the hub: the comms strategy's (README, People and Resources, 7). Such
 * a file brings its script and styles inline and its fonts from Google Fonts, which the hub's
 * policy blocks.
 */
const FILE_PAGES: readonly string[] = ['/resources/comms-strategy/file']

/**
 * The policy of a file page: its own inline script and styles, Google Fonts' stylesheet and
 * fonts, `data:` images, and nothing else; only a page of the hub frames it, and it posts
 * nowhere. `sandbox` gives the page an origin of its own, so its script reaches nothing of the
 * hub: no cookie, no request with the session, no window of the hub but a message to the page
 * that frames it.
 */
export const FILE_PAGE_POLICY = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com',
  'img-src data:',
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
  'sandbox allow-scripts',
  `report-uri ${REPORT_PATH}`,
].join('; ')

/** Whether `path` is a file page's: a file that a page of the hub frames, no page of its own. */
export function isFilePage(path: string): boolean {
  return FILE_PAGES.includes(path)
}

/** The policy of the page at `path`: a file page's, else the hub's with this request's nonce. */
export function policyOf(path: string, nonce: string): string {
  return isFilePage(path) ? FILE_PAGE_POLICY : contentSecurityPolicy(nonce)
}

/** A report is a few hundred bytes plus the policy it quotes. */
const REPORT_MAX_BYTES = 8 * 1024
// A page that breaks sends a handful. More from one caller says nothing new.
const PER_PEER = { limit: 20, windowMs: 60 * 60 * 1000 }

/** What somebody sent, fit for one line of the log. */
const plain = (value: unknown, length = 120) =>
  (typeof value === 'string' || typeof value === 'number' ? String(value) : '')
    .replace(/[^\x21-\x7e]/g, ' ')
    .slice(0, length)

/**
 * An address without its query: a sign-in link's token is in one, and must not end up in a
 * log. What is no address (`inline`, `eval`) stays as it is.
 */
function withoutQuery(value: unknown): string {
  const text = plain(value, 300)
  return text.split(/[?#]/)[0]
}

/**
 * POST /api/csp-report: a browser tells what the policy blocked on a page, or would have
 * blocked while the policy only reports. Each becomes one line of the log, `[csp] …`: which
 * directive, what was blocked, on which page, and by which script. Anybody can post here, so
 * a report is read up to 8 KB, a caller's first 20 of an hour are logged, and every post gets
 * the same empty answer.
 */
export async function handleCspReport(request: Request): Promise<Response> {
  const answer = new Response(null, { status: 204 })
  if (!allow('csp-report', peerOf(request.headers), PER_PEER)) return answer
  const body = await readBody(request, REPORT_MAX_BYTES)
  let report: Record<string, unknown> = {}
  try {
    const sent = (JSON.parse(body?.toString('utf8') ?? '') as { 'csp-report'?: unknown })[
      'csp-report'
    ]
    if (sent && typeof sent === 'object') report = sent as Record<string, unknown>
  } catch {
    // Not a report.
  }
  const directive = plain(report['effective-directive'] ?? report['violated-directive'], 40)
  if (!directive) return answer
  const line = report['line-number'] ? `:${plain(report['line-number'], 8)}` : ''
  // Safari names no disposition: then it is the one the hub's header asks for.
  const disposition = CSP_HEADER.endsWith('Report-Only') ? 'report' : 'enforce'
  console.warn(
    `[csp] ${plain(report.disposition, 10) || disposition}: ${directive}` +
      ` blocked ${withoutQuery(report['blocked-uri']) || 'nothing named'}` +
      ` on ${withoutQuery(report['document-uri'])}` +
      ` (script ${withoutQuery(report['source-file']) || 'unknown'}${line};` +
      ` ${plain(request.headers.get('user-agent'))})`,
  )
  return answer
}
