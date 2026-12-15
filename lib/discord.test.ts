import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { takeOut } from '@/data/hub'
import { addGroup, setLead, updateSettings } from '@/data/manage'
import { applyTo, decide, joinOpen, leave } from '@/data/memberships'
import { prisma } from '@/data/prisma'
import { getProject } from '@/data/projects'
import { decideGroupRequest } from '@/data/requests'
import { createCommunity, getTeam, requestLocalGroup } from '@/data/teams'
import { createGroup, createMembership, createPerson } from '@/test/factories'
import {
  connectDiscord,
  setDiscordFetch,
  syncEverything,
  syncGroupLogged,
  syncRoles,
} from './discord'
import { added } from './manage'

// Discord stands in as a small fake: a server with roles, channels and members, answering the
// calls lib/discord.ts makes, and the calls that made a group's role and channel before
// 2026-12-01, so that a bot that made one again would be seen. Each test sees what the bot did
// to it.

const GUILD = '900000000000000001'
const BOT = '900000000000000002'
const OTHER_ROLE = '900000000000000003'
const USER = '800000000000000001'

type Channel = {
  id: string
  guild_id: string
  name: string
  type: number
  last_message_id: string | null
  overwrites: Record<string, unknown>
}
let roles: Set<string>
let channels: Map<string, Channel>
let members: Map<string, string[]>
let calls: string[]
let next: number

function fakeDiscord(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input))
  const method = init?.method ?? 'GET'
  const path = url.pathname.replace('/api/v10', '')
  calls.push(`${method} ${path}`)
  const body = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : null
  const json = (data: unknown, status = 200) => Promise.resolve(Response.json(data, { status }))
  const empty = (status = 204) => Promise.resolve(new Response(null, { status }))
  const id = () => String(700000000000000000n + BigInt(next++))
  let m: RegExpExecArray | null

  if (path === '/oauth2/token') return json({ access_token: 'person-token' })
  if (path === '/users/@me') {
    const auth = new Headers(init?.headers).get('authorization')
    return json(auth === 'Bearer person-token' ? { id: USER, username: 'jo_d' } : { id: BOT })
  }
  if (path === `/guilds/${GUILD}/roles` && method === 'POST') {
    const role = id()
    roles.add(role)
    return json({ id: role })
  }
  if ((m = /^\/guilds\/\d+\/roles\/(\d+)$/.exec(path)) && method === 'DELETE') {
    roles.delete(m[1])
    return empty()
  }
  if (path === `/guilds/${GUILD}/channels` && method === 'GET') return json([...channels.values()])
  if (path === `/guilds/${GUILD}/channels` && method === 'POST') {
    const channel = {
      id: id(),
      guild_id: GUILD,
      name: body.name,
      type: body.type,
      last_message_id: null,
      overwrites: {},
    }
    channels.set(channel.id, channel)
    return json(channel)
  }
  if ((m = /^\/channels\/(\d+)$/.exec(path))) {
    const channel = channels.get(m[1])
    if (!channel) return json({ message: 'Unknown Channel' }, 404)
    if (method === 'DELETE') channels.delete(m[1])
    return json(channel)
  }
  if ((m = /^\/channels\/(\d+)\/permissions\/(\d+)$/.exec(path))) {
    channels.get(m[1])!.overwrites[m[2]] = body
    return empty()
  }
  if ((m = /^\/guilds\/\d+\/members\/(\d+)$/.exec(path))) {
    if (method === 'PUT') {
      if (members.has(m[1])) return empty(204)
      members.set(m[1], body.roles)
      return json({}, 201)
    }
    const has = members.get(m[1])
    return has ? json({ roles: has }) : json({ message: 'Unknown Member' }, 404)
  }
  if ((m = /^\/guilds\/\d+\/members\/(\d+)\/roles\/(\d+)$/.exec(path))) {
    const has = members.get(m[1])!
    members.set(m[1], method === 'PUT' ? [...has, m[2]] : has.filter((r) => r !== m![2]))
    return empty()
  }
  throw new Error(`The fake has no ${method} ${path}`)
}

beforeEach(() => {
  process.env.DISCORD_CLIENT_ID = 'client'
  process.env.DISCORD_CLIENT_SECRET = 'secret'
  process.env.DISCORD_BOT_TOKEN = 'bot'
  process.env.DISCORD_GUILD_ID = GUILD
  roles = new Set([OTHER_ROLE])
  channels = new Map()
  members = new Map()
  calls = []
  next = 1
  setDiscordFetch(fakeDiscord as typeof fetch)
})

afterEach(() => {
  for (const name of ['CLIENT_ID', 'CLIENT_SECRET', 'BOT_TOKEN', 'GUILD_ID']) {
    delete process.env[`DISCORD_${name}`]
  }
  setDiscordFetch(undefined)
})

const groupRow = (id: string) => prisma.group.findUniqueOrThrow({ where: { id } })
/** What the bot changed on the server: every call but those that only read. */
const changes = () => calls.filter((call) => !call.startsWith('GET'))
/** The calls that make a role or a channel on the server. */
const made = () =>
  calls.filter((call) =>
    [`POST /guilds/${GUILD}/roles`, `POST /guilds/${GUILD}/channels`].includes(call),
  )

/** A group's role and channel as the hub made them before 2026-12-01: on the server already. */
function fromBefore(n: number, slug: string) {
  const [role, channel] = [`50000000000000000${n}`, `60000000000000000${n}`]
  roles.add(role)
  channels.set(channel, {
    id: channel,
    guild_id: GUILD,
    name: slug,
    type: 0,
    last_message_id: '1',
    overwrites: { [GUILD]: { type: 0, allow: '0', deny: '1024' } },
  })
  return { discordRoleId: role, discordChannelId: channel }
}

describe('nothing new goes on Discord (Simon, 2026-12-01)', () => {
  it('gives no new team or project a Discord role or channel and links none: a national team an admin adds, a project listed for everyone, a local circle that becomes a local group, nor npm run discord-sync', async () => {
    const admin = await createPerson({ isAdmin: true })
    const person = await createPerson({ discordUserId: USER, zip: '28804', state: 'NC' })
    members.set(USER, [OTHER_ROLE])

    // An admin adds a national team and makes her its lead ("Make lead", whose action brings
    // her Discord roles up to date).
    const team = (await addGroup(admin, added('national_team'), { name: 'Comms' }))!
    await createMembership(person.id, team.id, 'member')
    expect(await setLead(admin, team.id, person.id)).toBe(true)
    await syncRoles(person.id)
    // Her project, which an admin lists for everyone in its Manage (the Save's `after()`).
    const project = await createGroup({
      kind: 'project',
      byApplication: false,
      listed: false,
      creatorId: person.id,
    })
    await createMembership(person.id, project.id, 'member')
    expect(await updateSettings(admin, project.id, { listed: true })).toMatchObject({
      slug: project.slug,
    })
    await syncGroupLogged(project.id)
    // Her local circle, which becomes a local group (the Accept's `after()`).
    const circle = (await createCommunity(person, { town: 'Asheville', description: '' }))!
    await syncGroupLogged(circle.id)
    expect(await requestLocalGroup(person, circle.slug, person.id, 'Two tables.')).toBe(true)
    const request = await prisma.request.findFirstOrThrow({ where: { groupId: circle.id } })
    expect(await decideGroupRequest(admin, request.id, 'accepted')).not.toBeNull()
    await syncGroupLogged(circle.id)
    // `npm run discord-sync`, which made what a team or a listed project lacked before.
    expect(await syncEverything()).toEqual({ people: 1, failed: [] })

    expect(changes()).toEqual([])
    expect([...roles]).toEqual([OTHER_ROLE])
    expect(channels.size).toBe(0)
    expect(members.get(USER)).toEqual([OTHER_ROLE])
    for (const { id } of [team, project, circle]) {
      expect(await groupRow(id)).toMatchObject({ discordRoleId: null, discordChannelId: null })
    }
    // Their pages have no Discord bar: neither "Connect Discord" nor a channel.
    expect(await getTeam(person, team.slug)).toMatchObject({ access: 'lead', discord: null })
    const group = await groupRow(circle.id)
    expect(group.kind).toBe('local_group')
    expect(await getTeam(person, group.slug)).toMatchObject({ discord: null })
    expect(await getProject(person, project.slug)).toMatchObject({ listed: true, discord: null })
  })

  it('keeps the role and channel of what has them from before: a national team, a project listed for everyone and a local group, with their members’ roles, through a Save, npm run discord-sync, and a channel deleted on Discord', async () => {
    const member = await createPerson({ discordUserId: USER })
    members.set(USER, [OTHER_ROLE])
    const sorts = [
      { kind: 'national_team', slug: 'comms-team' },
      { kind: 'project', slug: 'meet-with-congress' },
      { kind: 'local_group', slug: 'washington-dc', zip: '20001' },
    ] as const
    const groups = []
    for (const [n, sort] of sorts.entries()) {
      const group = await createGroup({ ...sort, ...fromBefore(n, sort.slug) })
      await createMembership(member.id, group.id, 'member')
      groups.push(group)
    }
    const kept = structuredClone([...channels.values()])

    for (const { id } of groups) await syncGroupLogged(id)
    expect(await syncEverything()).toEqual({ people: 1, failed: [] })

    const held = groups.map(({ discordRoleId }) => discordRoleId)
    // In the order of the memberships, which the database does not keep.
    expect(members.get(USER)!.sort()).toEqual([OTHER_ROLE, ...held].sort())
    expect([...roles]).toEqual([OTHER_ROLE, ...held])
    expect([...channels.values()]).toEqual(kept)
    const [team, project, local] = groups
    expect(await getTeam(member, team.slug)).toMatchObject({
      discord: { channelId: team.discordChannelId },
    })
    expect(await getTeam(member, local.slug)).toMatchObject({
      discord: { channelId: local.discordChannelId },
    })
    expect(await getProject(member, project.slug)).toMatchObject({
      discord: { name: project.name, channelId: project.discordChannelId },
    })

    // Where its channel is gone (deleted on Discord), none is made in its place.
    channels.clear()
    for (const { id } of groups) await syncGroupLogged(id)
    await syncEverything()
    expect(channels.size).toBe(0)
    expect(made()).toEqual([])
  })
})

describe('a project with its role from before that is listed no more, and listed again (Spec 17)', () => {
  it('takes its role from its members while it is unlisted or a template, and gives it back; its channel stays', async () => {
    const person = await createPerson({ discordUserId: USER })
    members.set(USER, [OTHER_ROLE])
    const project = await createGroup({
      kind: 'project',
      byApplication: false,
      ...fromBefore(1, 'flyers'),
    })
    const { discordRoleId, discordChannelId } = project
    await createMembership(person.id, project.id, 'member')
    await syncGroupLogged(project.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE, discordRoleId])

    // Unlisted: it carries no role, and its members lose it; the channel stays.
    await prisma.group.update({ where: { id: project.id }, data: { listed: false } })
    await syncGroupLogged(project.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE])
    expect(channels.has(discordChannelId!)).toBe(true)
    // Listed once more, whoever is in it gets the role it had.
    await prisma.group.update({ where: { id: project.id }, data: { listed: true } })
    await syncGroupLogged(project.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE, discordRoleId])

    // Made a template in its Manage, which nobody is in (since 2026-11-29): not while its member
    // is in it, who keeps the role; once they have left, which takes the role away, its listing
    // stays as it was, and carries nothing until it is no template again; the channel stays.
    const admin = await createPerson({ isAdmin: true })
    expect(await updateSettings(admin, project.id, { template: true })).toBe('has-people')
    expect(members.get(USER)).toEqual([OTHER_ROLE, discordRoleId])
    expect(await leave(person, project.slug, 'member')).not.toBeNull()
    await syncRoles(person.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE])
    expect(await updateSettings(admin, project.id, { template: true })).toMatchObject({
      template: true,
    })
    await syncGroupLogged(project.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE])
    expect(channels.has(discordChannelId!)).toBe(true)
    // No template again, it carries its role and channel again, with nobody in it to hold them.
    await updateSettings(admin, project.id, { template: false })
    await syncGroupLogged(project.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE])
    expect(await groupRow(project.id)).toMatchObject({ discordRoleId, discordChannelId })
    expect([...roles]).toEqual([OTHER_ROLE, discordRoleId])
    expect(made()).toEqual([])
  })
})

describe('npm run discord-sync', () => {
  it('brings the Discord roles up to the hub: people get the roles of what they are in, of what has one, and lose the others; it makes none', async () => {
    const person = await createPerson({ discordUserId: USER })
    const team = await createGroup({ kind: 'national_team', ...fromBefore(1, 'comms') })
    const listed = await createGroup({
      kind: 'project',
      byApplication: false,
      ...fromBefore(2, 'merch'),
    })
    // Since 2026-12-01: a new national team, and a project listed since, carry none.
    const newTeam = await createGroup({ kind: 'national_team', slug: 'outreach' })
    const newListed = await createGroup({ kind: 'project', byApplication: false, slug: 'flyers' })
    const community = await createGroup({ kind: 'local_community', byApplication: false })
    const unlisted = await createGroup({ kind: 'project', listed: false, slug: 'a-talk' })
    const ofTeam = await createGroup({ kind: 'project', listed: false, teamId: team.id })
    const start = await createGroup({ kind: 'project', enrolls: 'everyone', slug: 'get-started' })
    // Listed once, and no more: its role is still the hub's, and nobody's to hold.
    const once = await createGroup({ kind: 'project', listed: false, ...fromBefore(3, 'once') })
    const all = [team, listed, newTeam, newListed, community, unlisted, ofTeam, start, once]
    for (const group of all) await createMembership(person.id, group.id, 'member')
    members.set(USER, [OTHER_ROLE, once.discordRoleId!])

    expect(await syncEverything()).toEqual({ people: 1, failed: [] })

    for (const group of [newTeam, newListed, community, unlisted, ofTeam, start]) {
      expect((await groupRow(group.id)).discordRoleId).toBeNull()
    }
    expect(made()).toEqual([])
    expect([...channels.keys()].sort()).toEqual(
      [team, listed, once].map(({ discordChannelId }) => discordChannelId).sort(),
    )
    expect(members.get(USER)!.sort()).toEqual(
      [OTHER_ROLE, team.discordRoleId, listed.discordRoleId].sort(),
    )

    // Run again, it changes nothing; out of the hub, the memberships have ended, and the roles go.
    const before = changes().length
    expect(await syncEverything()).toEqual({ people: 1, failed: [] })
    expect(changes()).toHaveLength(before)
    await prisma.membership.deleteMany({ where: { userId: person.id } })
    await syncEverything()
    expect(members.get(USER)).toEqual([OTHER_ROLE])
  })
})

describe('Connect Discord', () => {
  it('links the account and adds the person to the server with the roles of their groups', async () => {
    const person = await createPerson()
    const group = await createGroup({ discordRoleId: '500000000000000001' })
    const other = await createGroup({ discordRoleId: '500000000000000002' })
    await createMembership(person.id, group.id, 'member')
    await createMembership(person.id, other.id, 'pending')

    expect(await connectDiscord(person, 'code')).toBe('connected')

    expect(await prisma.user.findUniqueOrThrow({ where: { id: person.id } })).toMatchObject({
      discordUserId: USER,
      discordName: 'jo_d',
    })
    expect(members.get(USER)).toEqual(['500000000000000001'])
  })

  it('gives one who is on the server already the roles, and leaves their others alone', async () => {
    const person = await createPerson()
    const group = await createGroup({ discordRoleId: '500000000000000001' })
    await createGroup({ discordRoleId: '500000000000000002' })
    await createMembership(person.id, group.id, 'member')
    members.set(USER, [OTHER_ROLE, '500000000000000002'])

    await connectDiscord(person, 'code')

    expect(members.get(USER)).toEqual([OTHER_ROLE, '500000000000000001'])
  })

  it('links no account that another person has linked', async () => {
    await createPerson({ discordUserId: USER })
    const person = await createPerson()

    expect(await connectDiscord(person, 'code')).toBe('taken')
    expect(members.has(USER)).toBe(false)
  })

  it('takes the hub’s roles from the account the person had connected before', async () => {
    const before = '800000000000000002'
    const person = await createPerson({ discordUserId: before, discordName: 'jo_before' })
    const group = await createGroup({ discordRoleId: '500000000000000001' })
    await createMembership(person.id, group.id, 'member')
    members.set(before, [OTHER_ROLE, '500000000000000001'])

    expect(await connectDiscord(person, 'code')).toBe('connected')

    expect(members.get(before)).toEqual([OTHER_ROLE])
    expect(members.get(USER)).toEqual(['500000000000000001'])
  })

  it('leaves the account they had its roles when the other one is somebody else’s', async () => {
    const before = '800000000000000002'
    await createPerson({ discordUserId: USER })
    const person = await createPerson({ discordUserId: before })
    const group = await createGroup({ discordRoleId: '500000000000000001' })
    await createMembership(person.id, group.id, 'member')
    members.set(before, ['500000000000000001'])

    expect(await connectDiscord(person, 'code')).toBe('taken')

    expect(members.get(before)).toEqual(['500000000000000001'])
    expect((await prisma.user.findUniqueOrThrow({ where: { id: person.id } })).discordUserId).toBe(
      before,
    )
  })
})

describe('the roles follow the memberships', () => {
  it('adds the role of an acceptance and takes away that of an Undo', async () => {
    const person = await createPerson({ discordUserId: USER })
    const group = await createGroup({ discordRoleId: '500000000000000001' })
    const membership = await createMembership(person.id, group.id, 'member')
    members.set(USER, [OTHER_ROLE])

    await syncRoles(person.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE, '500000000000000001'])

    await prisma.membership.update({ where: { id: membership.id }, data: { status: 'pending' } })
    await syncRoles(person.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE])
  })

  it('does nothing for one who has not connected or has left the server', async () => {
    const person = await createPerson()
    await syncRoles(person.id)
    const gone = await createPerson({ discordUserId: USER })
    await syncRoles(gone.id)
    expect(calls).toEqual([`GET /guilds/${GUILD}/members/${USER}`])
  })
})

describe('Spec 17 as a whole: one volunteer’s way through the hub', () => {
  it('gives the roles of what carries one, as each part of the hub begins and ends a membership', async () => {
    // What each step's action does: the data function, then the call to Discord in its `after()`.
    const admin = await createPerson({ isAdmin: true })
    const lead = await createPerson()
    const laura = await createPerson({ zip: '28804', state: 'NC' })
    members.set(USER, [OTHER_ROLE])
    const held = () =>
      members
        .get(USER)!
        .filter((role) => role !== OTHER_ROLE)
        .sort()

    // Anyone in the hub connects; nothing of the hub carries a role for her yet.
    expect(await connectDiscord(laura, 'code')).toBe('connected')
    expect(held()).toEqual([])

    // She creates a local circle: it gets no role or channel.
    const community = (await createCommunity(laura, { town: 'Asheville', description: '' }))!
    await syncGroupLogged(community.id)
    expect(held()).toEqual([])

    // A national team with its role from before; its lead accepts her application: a trial team
    // member, with the role.
    const team = await createGroup({
      kind: 'national_team',
      slug: 'comms',
      leadId: lead.id,
      ...fromBefore(1, 'comms'),
    })
    await createMembership(lead.id, team.id, 'member')
    expect(await applyTo(laura, team.id, 'I write.')).not.toBeNull()
    const application = await prisma.membership.findFirstOrThrow({
      where: { userId: laura.id, groupId: team.id },
    })
    const decision = (await decide(lead, application.id, 'member'))!
    await syncRoles(decision.applicant.id)
    expect(
      (await prisma.membership.findUniqueOrThrow({ where: { id: application.id } })).trial,
    ).toBe(true)
    expect(held()).toEqual([team.discordRoleId])

    // A project listed for everyone with its role from before gives it; the team's own project
    // none.
    const listed = await createGroup({
      kind: 'project',
      byApplication: false,
      slug: 'merch',
      ...fromBefore(2, 'merch'),
    })
    const ofTeam = await createGroup({
      kind: 'project',
      byApplication: false,
      listed: false,
      teamId: team.id,
      slug: 'newsletter',
    })
    for (const slug of ['merch', 'newsletter']) {
      expect(await joinOpen(laura, slug)).not.toBeNull()
      await syncRoles(laura.id)
    }
    expect((await groupRow(ofTeam.id)).discordRoleId).toBeNull()
    const two = [team.discordRoleId, listed.discordRoleId].sort()
    expect(held()).toEqual(two)

    // It becomes a local group: still without a role or channel, and hers are as they were.
    expect(await requestLocalGroup(laura, community.slug, laura.id, 'Two tables.')).toBe(true)
    const request = await prisma.request.findFirstOrThrow({ where: { groupId: community.id } })
    expect(await decideGroupRequest(admin, request.id, 'accepted')).not.toBeNull()
    await syncGroupLogged(community.id)
    expect(await groupRow(community.id)).toMatchObject({
      kind: 'local_group',
      discordRoleId: null,
      discordChannelId: null,
    })
    expect(held()).toEqual(two)

    // She leaves the national team: its role goes, and with it its project.
    expect(await leave(laura, 'comms', 'member')).not.toBeNull()
    await syncRoles(laura.id)
    expect(held()).toEqual([listed.discordRoleId])

    // Taken out of the hub, she holds none of the hub's roles; the server's others stay.
    // (A lead hands the group over first.)
    await prisma.group.update({ where: { id: community.id }, data: { leadId: lead.id } })
    expect(await takeOut(admin, laura.id)).toBe(true)
    await syncRoles(laura.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE])
    expect(made()).toEqual([])
  })
})
