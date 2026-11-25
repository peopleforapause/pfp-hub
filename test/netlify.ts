import { createHmac } from 'node:crypto'

/** The secret test/setup.ts gives the hub as JOIN_SIGNING_SECRET. */
export const SIGNING_SECRET = 'the-signing-secret-of-the-tests'

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

/**
 * X-Nf-Sign as Netlify's proxy writes it: a JWS over the site and an expiry, signed with
 * HMAC-SHA256. Pass what the test is about: another secret, an expiry that has passed.
 */
export function netlifySignature({
  secret = SIGNING_SECRET,
  expiresInSeconds = 30,
  header = { alg: 'HS256', typ: 'JWT' } as unknown,
} = {}): string {
  const claims = {
    deploy_context: 'production',
    exp: Math.floor(Date.now() / 1000) + expiresInSeconds,
    iss: 'netlify',
    netlify_id: 'd27a8952-8c61-4a91-ac81-ebf882ec1a12',
    site_url: 'https://peopleforapause.net',
  }
  const signed = `${part(header)}.${part(claims)}`
  return `${signed}.${createHmac('sha256', secret).update(signed).digest('base64url')}`
}
