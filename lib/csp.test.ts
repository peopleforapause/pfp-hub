import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  contentSecurityPolicy,
  CSP_HEADER,
  FILE_PAGE_POLICY,
  handleCspReport,
  policyOf,
} from './csp'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

const directive = (policy: string, name: string) =>
  policy.split('; ').find((part) => part.startsWith(`${name} `)) ?? ''

describe('the Content-Security-Policy of a page', () => {
  it('runs a script only with the request’s nonce, or loaded by one that has it', () => {
    vi.stubEnv('NODE_ENV', 'production')

    const policy = contentSecurityPolicy('bm9uY2U=')

    expect(directive(policy, 'script-src')).toBe(
      "script-src 'self' 'nonce-bm9uY2U=' 'strict-dynamic'",
    )
    expect(directive(policy, 'style-src')).toBe("style-src 'self'")
    expect(policy).toContain("default-src 'self'")
    expect(policy).toContain("form-action 'self'")
    expect(policy).toContain("frame-ancestors 'none'")
    expect(policy).toContain("object-src 'none'")
    expect(policy).toContain("base-uri 'none'")
    expect(policy).toContain('report-uri /api/csp-report')
    expect(policy).not.toContain('unsafe-eval')
    // No site but the hub, save the players of videos in texts, which a page frames on Play.
    expect(directive(policy, 'frame-src')).toBe(
      "frame-src 'self' https://www.youtube-nocookie.com https://www.loom.com https://player.vimeo.com",
    )
    expect(policy.replace(directive(policy, 'frame-src'), '')).not.toContain('http')
  })

  it('lets Next’s tooling evaluate code and write styles in development only', () => {
    const policy = contentSecurityPolicy('bm9uY2U=')

    expect(directive(policy, 'script-src')).toContain("'unsafe-eval'")
    expect(directive(policy, 'style-src')).toBe("style-src 'self' 'unsafe-inline'")
  })
})

describe('the policy of a page that is a file of its own', () => {
  it('is the comms strategy’s file’s alone; every other page has the hub’s, with its nonce', () => {
    vi.stubEnv('NODE_ENV', 'production')

    expect(policyOf('/resources/comms-strategy/file', 'bm9uY2U=')).toBe(FILE_PAGE_POLICY)
    for (const path of [
      '/resources',
      '/resources/edit',
      '/resources/comms-strategy',
      '/resources/comms-strategy/file/x',
      '/',
    ]) {
      expect(policyOf(path, 'bm9uY2U=')).toBe(contentSecurityPolicy('bm9uY2U='))
    }
  })

  it('runs the file’s own script sandboxed, loads Google Fonts and nothing else, framed by the hub alone', () => {
    expect(FILE_PAGE_POLICY.split('; ')).toEqual([
      "default-src 'none'",
      "script-src 'unsafe-inline'",
      "style-src 'unsafe-inline' https://fonts.googleapis.com",
      'font-src https://fonts.gstatic.com',
      'img-src data:',
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'self'",
      'sandbox allow-scripts',
      'report-uri /api/csp-report',
    ])
  })
})

describe('a report of what the policy blocked', () => {
  const report = (body: unknown, peer = '203.0.113.1') =>
    handleCspReport(
      new Request('https://hub.test/api/csp-report', {
        method: 'POST',
        headers: {
          'content-type': 'application/csp-report',
          'x-forwarded-for': peer,
          'user-agent': 'Mozilla/5.0 (Test)',
        },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      }),
    )
  const logged = () => vi.spyOn(console, 'warn').mockImplementation(() => {})

  it('becomes one line of the log, without the query of any address', async () => {
    const warn = logged()

    const response = await report({
      'csp-report': {
        'document-uri': 'https://hub.test/sign-in/link?token=SECRET&next=%2Fgroups',
        'effective-directive': 'script-src-elem',
        'blocked-uri': 'https://evil.example/x.js?with=query',
        'source-file': 'https://hub.test/_next/static/chunks/abc.js?dpl=1',
        'line-number': 12,
        disposition: 'report',
      },
    })

    expect(response.status).toBe(204)
    expect(warn.mock.calls).toEqual([
      [
        '[csp] report: script-src-elem blocked https://evil.example/x.js' +
          ' on https://hub.test/sign-in/link' +
          ' (script https://hub.test/_next/static/chunks/abc.js:12; Mozilla/5.0 (Test))',
      ],
    ])
  })

  it('names what is no address as it is, and takes line breaks out', async () => {
    const warn = logged()

    // As Safari sends it: wrapped, and without a disposition, which is then the header's.
    await report({
      type: 'csp-violation',
      'csp-report': {
        'document-uri': 'https://hub.test/s/town-halls',
        'violated-directive': 'script-src-attr\n[join] forged line',
        'blocked-uri': 'inline',
      },
    })

    const disposition = CSP_HEADER.endsWith('Report-Only') ? 'report' : 'enforce'
    expect(warn.mock.calls).toEqual([
      [
        `[csp] ${disposition}: script-src-attr [join] forged line blocked inline` +
          ' on https://hub.test/s/town-halls (script unknown; Mozilla/5.0 (Test))',
      ],
    ])
  })

  it('is answered the same and logged nowhere when it is no report', async () => {
    const warn = logged()

    for (const not of [
      '',
      'not json',
      'null',
      '[]',
      '{}',
      '{"csp-report":"x"}',
      '{"csp-report":{}}',
    ]) {
      expect((await report(not)).status).toBe(204)
    }
    expect(
      (await report({ 'csp-report': { 'effective-directive': 'x'.repeat(9000) } })).status,
    ).toBe(204)

    expect(warn).not.toHaveBeenCalled()
  })

  it('is logged for a caller’s first twenty of an hour', async () => {
    const warn = logged()
    const one = { 'csp-report': { 'effective-directive': 'img-src', 'blocked-uri': 'data' } }

    for (let n = 0; n < 25; n++) expect((await report(one)).status).toBe(204)
    await report(one, '203.0.113.2')

    expect(warn).toHaveBeenCalledTimes(21)
  })
})
