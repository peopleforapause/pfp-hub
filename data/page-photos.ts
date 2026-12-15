import { randomBytes } from 'node:crypto'
import { Prisma, type GroupKind } from '@/generated/prisma/client'
import { PROJECTS, TEAMS } from '@/lib/kinds'
import { PICTURE_ID, pagePhotoPath, pictureType, type PictureType } from '@/lib/pictures'
import type { Person } from './people'
import { prisma } from './prisma'
import { editedBy, inHub, OWN_CONTENT, visibleTo } from './rules'

// The photo across the head of a project's or a team's page (rule 74): whoever edits its texts
// uploads one in its Manage, in place of the one it had, or removes it; whoever may open the
// page sees it (components/head-photo.tsx). Stored as the pictures in texts are (lib/pictures.ts),
// but deleted once it is replaced or removed, and with its group.

/** What a page's query selects of its photo, for `photoPathOf`. */
export const PHOTO = { select: { id: true } } satisfies Prisma.Group$photoArgs

/** The address of a page's photo, as its query selected it (`PHOTO`); null for none. */
export function photoPathOf(photo: { id: string } | null): string | null {
  return photo && pagePhotoPath(photo.id)
}

/** A new photo's id: 16 random bytes in base64url, as a picture's (`PICTURE_ID`). */
export function newPhotoId(): string {
  return randomBytes(16).toString('base64url')
}

/** Rule 74: what has a page with a photo, of the kinds: a project and a team. */
const WITH_PHOTO: readonly GroupKind[] = [...PROJECTS, ...TEAMS]

/** Rule 74: whether a group of this kind has a photo: a project and a team, not the vacancy. */
export function takesPhoto(kind: GroupKind): boolean {
  return WITH_PHOTO.includes(kind)
}

/**
 * Rule 74: gives the page of a project or a team a photo, in place of the one it had, at a new
 * address; or, with `bytes` null, takes its photo off. The photo it had is deleted. False,
 * changing nothing, unless the person edits the group's texts (`editedBy`), and for anything
 * that is no JPEG, PNG or WebP; of a removal also where there was no photo.
 */
export async function setPagePhoto(
  person: Person,
  groupId: string,
  bytes: Uint8Array<ArrayBuffer> | null,
): Promise<boolean> {
  if (!inHub(person)) return false
  // What follows a template has the template's photo, which changes there alone (rule 67).
  const group = {
    id: groupId,
    kind: { in: [...WITH_PHOTO] },
    ...OWN_CONTENT,
    AND: [editedBy(person)],
  }
  if (!bytes) {
    const { count } = await prisma.pagePhoto.deleteMany({ where: { group } })
    if (count > 0) await toFollowers(groupId, null)
    return count > 0
  }
  const type = pictureType(bytes)
  if (!type) return false
  const photo = { id: newPhotoId(), bytes, type, createdAt: new Date() }
  try {
    await prisma.group.update({
      where: group,
      data: { photo: { upsert: { create: photo, update: photo } } },
    })
  } catch (error) {
    // P2025: the group, or the person's right to edit it, has gone in the meantime.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return false
    }
    throw error
  }
  await toFollowers(groupId, { bytes, type })
  return true
}

/**
 * Rule 67: the projects that follow a template take its photo as it changes, each at a new
 * address of its own; none where it has none.
 */
async function toFollowers(
  templateId: string,
  photo: { bytes: Uint8Array<ArrayBuffer>; type: string } | null,
) {
  const followers = await prisma.group.findMany({
    where: { followsId: templateId },
    select: { id: true },
  })
  for (const { id: groupId } of followers) {
    if (!photo) {
      await prisma.pagePhoto.deleteMany({ where: { groupId } })
      continue
    }
    const row = { id: newPhotoId(), ...photo, createdAt: new Date() }
    await prisma.pagePhoto.upsert({ where: { groupId }, create: { ...row, groupId }, update: row })
  }
}

/**
 * Rule 74: a page's photo, for whoever may open the page (`visibleTo`); null for anybody else
 * and for an unknown id.
 */
export async function getPagePhoto(
  person: Person,
  id: string,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; type: PictureType } | null> {
  if (!inHub(person) || !PICTURE_ID.test(id)) return null
  const photo = await prisma.pagePhoto.findFirst({
    where: { id, group: visibleTo(person) },
    select: { bytes: true, type: true },
  })
  return photo && { bytes: photo.bytes, type: photo.type as PictureType }
}
