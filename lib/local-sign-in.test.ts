import { describe, expect, it } from 'vitest'
import { localSignInAs } from './local-sign-in'

// Signing in without a link must never reach anything but `npm run local` on this machine.
describe('signing in at once, as npm run local does', () => {
  const local = {
    NODE_ENV: 'development',
    LOCAL_SIGN_IN_AS: 'renee@seed.example',
    BETTER_AUTH_URL: 'http://localhost:3000',
  }

  it('signs in as the person named, on this machine, in development', () => {
    expect(localSignInAs(local)).toBe('renee@seed.example')
    expect(localSignInAs({ ...local, BETTER_AUTH_URL: 'http://127.0.0.1:3200' })).toBe(
      'renee@seed.example',
    )
  })

  it('never in production', () => {
    expect(localSignInAs({ ...local, NODE_ENV: 'production' })).toBeNull()
  })

  it('never without the variable that npm run local sets, or with it off', () => {
    expect(localSignInAs({ ...local, LOCAL_SIGN_IN_AS: undefined })).toBeNull()
    expect(localSignInAs({ ...local, LOCAL_SIGN_IN_AS: '' })).toBeNull()
    expect(localSignInAs({ ...local, LOCAL_SIGN_IN_AS: 'off' })).toBeNull()
  })

  it('never at an address beyond this machine', () => {
    for (const url of [
      'https://hub.peopleforapause.net',
      'https://hub-production-0884.up.railway.app',
      'http://localhost.example.com',
      'http://192.168.1.5:3000',
      'not an address',
      undefined,
    ]) {
      expect(localSignInAs({ ...local, BETTER_AUTH_URL: url })).toBeNull()
    }
  })
})
