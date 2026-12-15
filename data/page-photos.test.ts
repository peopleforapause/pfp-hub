import { beforeEach, describe, expect, it } from 'vitest'
import { createGroup, createMembership, createPerson } from '@/test/factories'
import { getManaged } from './manage'
import { getPagePhoto, setPagePhoto } from './page-photos'
import type { Person } from './people'
import { prisma } from './prisma'
import { createProject, getProject } from './projects'
import { getTeam } from './teams'

// Rule 74 of data/rules.ts: the photo across the head of a project's or a team's page (since
// 2026-12-14), on a small world: a national team with its lead and a member, a local circle
// with a member, a project with its creator and a member, an admin, and somebody in nothing.

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const WEBP = new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ')
const idOf = (path: string | null) => path?.split('/').pop() ?? ''

let admin: Person, lead: Person, inTeam: Person, inCircle: Person, creator: Person
let inProject: Person, stranger: Person
let team: { id: string; slug: string }, circle: { id: string; slug: string }
let project: { id: string; slug: string }

beforeEach(async () => {
  admin = await createPerson({ isAdmin: true })
  lead = await createPerson()
  inTeam = await createPerson()
  inCircle = await createPerson()
  creator = await createPerson()
  inProject = await createPerson()
  stranger = await createPerson()
  team = await createGroup({ kind: 'national_team', leadId: lead.id })
  await createMembership(lead.id, team.id, 'member')
  await createMembership(inTeam.id, team.id, 'member')
  circle = await createGroup({ kind: 'local_community', byApplication: false })
  await createMembership(inCircle.id, circle.id, 'member')
  project = await createGroup({ byApplication: false, creatorId: creator.id })
  await createMembership(creator.id, project.id, 'member')
  await createMembership(inProject.id, project.id, 'member')
})

/** The address its page shows, as Manage reads it. */
const photoOf = async (groupId: string) => (await getManaged(admin, { id: groupId }))?.photo

describe('rule 74: whoever edits a project’s or a team’s texts gives its page a photo', () => {
  it('lets its lead, its creator, a local circle’s member and an admin, and nobody else', async () => {
    for (const [person, groupId] of [
      [lead, team.id],
      [creator, project.id],
      [inCircle, circle.id],
      [admin, team.id],
    ] as const) {
      expect(await setPagePhoto(person, groupId, JPEG)).toBe(true)
      expect(await photoOf(groupId)).toMatch(/^\/api\/page-photos\/[A-Za-z0-9_-]{22}$/)
    }
    await prisma.pagePhoto.deleteMany()
    for (const [person, groupId] of [
      [inTeam, team.id],
      [inProject, project.id],
      [stranger, circle.id],
      [lead, project.id],
    ] as const) {
      expect(await setPagePhoto(person, groupId, JPEG)).toBe(false)
    }
    // A hidden circle's member edits nothing of it (rule 39), outside the hub nobody anything.
    await prisma.group.update({ where: { id: circle.id }, data: { hidden: true } })
    expect(await setPagePhoto(inCircle, circle.id, JPEG)).toBe(false)
    const outside = await createPerson({ standing: 'applied', isAdmin: true })
    expect(await setPagePhoto(outside, team.id, JPEG)).toBe(false)
    expect(await prisma.pagePhoto.count()).toBe(0)
  })

  it('replaces the one it had at a new address, deletes it, and removes it', async () => {
    await setPagePhoto(lead, team.id, JPEG)
    const first = await photoOf(team.id)
    await setPagePhoto(lead, team.id, WEBP)
    const second = await photoOf(team.id)
    expect(second).not.toBe(first)
    expect(await prisma.pagePhoto.findMany({ select: { id: true, type: true } })).toEqual([
      { id: idOf(second!), type: 'image/webp' },
    ])
    // Nobody else takes it off; its lead does.
    expect(await setPagePhoto(inTeam, team.id, null)).toBe(false)
    expect(await setPagePhoto(lead, team.id, null)).toBe(true)
    expect(await photoOf(team.id)).toBeNull()
    expect(await prisma.pagePhoto.count()).toBe(0)
  })

  it('takes a JPEG, a PNG and a WebP, and nothing else, of a project or a team alone', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])
    expect(await setPagePhoto(lead, team.id, png)).toBe(true)
    for (const text of ['<svg onload="alert(1)"/>', 'GIF89a', '']) {
      expect(await setPagePhoto(lead, team.id, new TextEncoder().encode(text))).toBe(false)
    }
    const vacancy = await createGroup({ kind: 'vacancy' })
    expect(await setPagePhoto(admin, vacancy.id, JPEG)).toBe(false)
    expect((await getManaged(admin, { id: vacancy.id }))?.takesPhoto).toBe(false)
    expect((await prisma.pagePhoto.findFirst())?.type).toBe('image/png')
  })

  it('shows it to whoever may open the page, and to nobody else', async () => {
    await setPagePhoto(lead, team.id, JPEG)
    await setPagePhoto(creator, project.id, JPEG)
    const teamPhoto = (await getTeam(stranger, team.slug))?.photo ?? null
    const projectPhoto = (await getProject(stranger, project.slug))?.photo ?? null
    expect(teamPhoto).toBe(await photoOf(team.id))
    expect(projectPhoto).toBe(await photoOf(project.id))
    expect(await getPagePhoto(stranger, idOf(teamPhoto))).toEqual({
      bytes: JPEG,
      type: 'image/jpeg',
    })
    // Hidden (rule 14): its lead and admins open its page, and see its photo; nobody else.
    await prisma.group.update({ where: { id: team.id }, data: { hidden: true } })
    expect(await getPagePhoto(lead, idOf(teamPhoto))).not.toBeNull()
    expect(await getPagePhoto(admin, idOf(teamPhoto))).not.toBeNull()
    expect(await getPagePhoto(inTeam, idOf(teamPhoto))).toBeNull()
    expect(await getPagePhoto(stranger, idOf(teamPhoto))).toBeNull()
    // Outside the hub nobody sees one, nor anything by an id that is none.
    const outside = await createPerson({ standing: 'signed_up', isAdmin: true })
    expect(await getPagePhoto(outside, idOf(projectPhoto))).toBeNull()
    for (const other of ['', 'x', `${idOf(projectPhoto)}x`, `../${idOf(projectPhoto)}`]) {
      expect(await getPagePhoto(stranger, other)).toBeNull()
    }
  })

  it('goes with its group, and names nobody: it stays when whoever uploaded it goes', async () => {
    await setPagePhoto(inCircle, circle.id, JPEG)
    await prisma.user.delete({ where: { id: inCircle.id } })
    expect(await photoOf(circle.id)).not.toBeNull()
    await prisma.group.delete({ where: { id: circle.id } })
    expect(await prisma.pagePhoto.count()).toBe(0)
  })

  it('gives a project made from a template a copy of the template’s', async () => {
    const template = await createGroup({ template: true, slug: 'a-template' })
    await setPagePhoto(admin, template.id, JPEG)
    const made = await createProject(creator, {
      name: 'From the template',
      description: '',
      list: false,
      byApplication: false,
      template: 'a-template',
      team: null,
    })
    const copy = await photoOf(made!.id)
    expect(copy).not.toBeNull()
    expect(copy).not.toBe(await photoOf(template.id))
    // Its own: replaced, the template's stays.
    await setPagePhoto(creator, made!.id, null)
    expect(await photoOf(template.id)).not.toBeNull()
  })
})
