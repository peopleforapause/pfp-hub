import { describe, expect, it } from 'vitest'
import { applyPath, groupPath, movedPage, pageAfterSignIn, withNext } from './links'

// Anybody can write a link to the sign-in page with a `next` of their own, and mail it to
// somebody who trusts the hub's address: wherever it is read, `next` is a page of the hub or
// nothing.
describe('the page that signing in leads on to', () => {
  it('is the page that was asked for', () => {
    for (const page of [
      '/groups',
      '/s/town-halls',
      '/s/town-halls/2',
      '/manage/town-halls',
      '/manage/town-halls/step?id=0b0e7c0a-6d0c-4d2e-9a53-2f5d7c1b9e11',
      '/manage?kind=local_group',
      '/p/0b0e7c0a-6d0c-4d2e-9a53-2f5d7c1b9e11',
    ]) {
      expect(pageAfterSignIn(page)).toBe(page)
    }
  })

  it('is the main page for whatever a browser could read as another site', () => {
    for (const elsewhere of [
      'https://evil.example/',
      'http://evil.example',
      '//evil.example',
      '//evil.example/s/town-halls',
      '/\\evil.example',
      '\\\\evil.example',
      '/..//evil.example',
      '/./evil.example',
      '/s//evil.example',
      '/%2F/evil.example',
      '/%5Cevil.example',
      '/\t/evil.example',
      '/\n/evil.example',
      '/s/town-halls\n',
      ' /s/town-halls',
      'javascript:alert(1)',
      'data:text/html,x',
      '/s/town-halls@evil.example',
      '/s/town-halls?to=https://evil.example',
      's/town-halls',
      '',
    ]) {
      expect(pageAfterSignIn(elsewhere)).toBe('/')
    }
  })

  it('is no route that acts by being opened, and no sign-in link of somebody else', () => {
    for (const not of [
      '/api/discord/connect?back=/me',
      '/api/discord/connect',
      '/api',
      '/sign-in',
      '/sign-in?next=/groups',
      '/sign-in/link?token=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    ]) {
      expect(pageAfterSignIn(not)).toBe('/')
    }
    // Pages whose addresses only begin like those are pages.
    expect(pageAfterSignIn('/apply/town-halls')).toBe('/apply/town-halls')
    expect(pageAfterSignIn('/applications')).toBe('/applications')
  })

  it('is the main page for what is no text, or too long to be an address of the hub', () => {
    for (const not of [undefined, null, 7, ['/groups'], { next: '/groups' }, new File([], 'x')]) {
      expect(pageAfterSignIn(not)).toBe('/')
    }
    expect(pageAfterSignIn(`/s/${'a'.repeat(200)}`)).toBe('/')
  })
})

describe('an address that carries the page to go on to', () => {
  it('names it in `next`, escaped', () => {
    expect(withNext('/sign-in', '/manage/town-halls')).toBe('/sign-in?next=%2Fmanage%2Ftown-halls')
    expect(withNext('/sign-in/link?token=abc', '/manage/x/step?id=1')).toBe(
      '/sign-in/link?token=abc&next=%2Fmanage%2Fx%2Fstep%3Fid%3D1',
    )
  })

  it('names nothing where that is the main page, or no page of the hub', () => {
    expect(withNext('/sign-in', '/')).toBe('/sign-in')
    expect(withNext('/sign-in', undefined)).toBe('/sign-in')
    expect(withNext('/welcome?error=1', 'https://evil.example/')).toBe('/welcome?error=1')
  })
})

describe('the address of a group’s page', () => {
  it('is below Projects for a project and below Teams for a team, its apply page below it', () => {
    expect(groupPath({ kind: 'quest', slug: 'town-halls' })).toBe('/projects/town-halls')
    expect(groupPath({ kind: 'collab', slug: 'newsletter' })).toBe('/projects/newsletter')
    for (const kind of ['local_community', 'local_group', 'national_team'] as const) {
      expect(groupPath({ kind, slug: 'asheville' })).toBe('/teams/asheville')
      expect(applyPath({ kind, slug: 'asheville' })).toBe('/teams/asheville/apply')
    }
    expect(applyPath({ kind: 'quest', slug: 'town-halls' })).toBe('/projects/town-halls/apply')
  })

  it('is the application to lead a local group for its vacancy, and the admins’ list for any other', () => {
    const leading = { kind: 'vacancy', slug: 'start-a-local-group' } as const
    expect(groupPath(leading)).toBe('/teams/lead')
    expect(applyPath(leading)).toBe('/teams/lead')
    expect(groupPath({ kind: 'vacancy', slug: 'media-outreach-lead' })).toBe('/applications')
  })
})

describe('a page asked for at the hub’s old address', () => {
  const hub = 'https://hub.peopleforapause.net'

  it('is the same page at the hub’s address, its query kept', () => {
    const link = '/sign-in/link?token=abc'
    expect(movedPage('hub.peopleforapause.org', 'GET', link, hub)).toBe(hub + link)
    expect(movedPage('hub.peopleforapause.org', 'HEAD', '/', hub)).toBe(`${hub}/`)
    expect(movedPage('hub.peopleforapause.org', 'GET', '//evil.example/x', hub)).toBe(
      `${hub}//evil.example/x`,
    )
  })

  it('stays for a form’s POST, at any other address, and while the hub is at the old one', () => {
    expect(movedPage('hub.peopleforapause.org', 'POST', '/apply', hub)).toBeNull()
    expect(movedPage('hub.peopleforapause.net', 'GET', '/', hub)).toBeNull()
    expect(movedPage('hub-production-9076a61d.up.railway.app', 'GET', '/', hub)).toBeNull()
    expect(movedPage(null, 'GET', '/', hub)).toBeNull()
    expect(
      movedPage('hub.peopleforapause.org', 'GET', '/', 'https://hub.peopleforapause.org'),
    ).toBeNull()
  })
})
