// Pictures in texts (rule 68; data/pictures.ts): "Add a picture" beside the label of a field of
// markdown (components/picture-button.tsx) stores one and puts it into the text as
// `![](/api/pictures/<id>)`, which components/markdown.tsx shows, and no other image. What the
// server, the browser and the renderer share of them; nothing here imports a `node:` module.

/** Its id: 16 random bytes in base64url. */
export const PICTURE_ID = /^[A-Za-z0-9_-]{22}$/

/** Its address, which app/api/pictures/[id]/route.ts serves: of a whole `src`, nothing else. */
const PICTURE_PATH = /^\/api\/pictures\/[A-Za-z0-9_-]{22}$/

/**
 * The most bytes a picture holds: a server action reads 1 MiB at most (components/size-check.tsx),
 * and the multipart around the picture takes some of it. The browser makes it smaller first.
 */
export const PICTURE_MAX = 1_000_000

/** Rule 68: how many pictures whoever is no admin adds in 24 hours (data/pictures.ts). */
export const PICTURES_PER_DAY = 50

/** What a picture is, as the hub serves it. */
export type PictureType = 'image/jpeg' | 'image/png' | 'image/webp'

/** The address of the picture `id`. */
export function picturePath(id: string): string {
  return `/api/pictures/${id}`
}

/** The address of the photo `id` across the head of a page (rule 74; data/page-photos.ts). */
export function pagePhotoPath(id: string): string {
  return `/api/page-photos/${id}`
}

/** Whether an image's `src` in a text is a picture of the hub's, by its address alone. */
export function isPicturePath(src: string): boolean {
  return PICTURE_PATH.test(src)
}

/**
 * What a picture is by its first bytes: a JPEG, a PNG or a WebP. Null for anything else, an SVG
 * (which could run a script), a GIF or an HTML page among it.
 */
export function pictureType(bytes: Uint8Array): PictureType | null {
  const has = (at: number, ...values: number[]) =>
    values.every((value, index) => bytes[at + index] === value)
  if (has(0, 0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (has(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png'
  // "RIFF", the length, "WEBP".
  if (has(0, 0x52, 0x49, 0x46, 0x46) && has(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp'
  return null
}

/**
 * The picture a form sent in `picture`: its bytes; `large` beyond `PICTURE_MAX`, read no further;
 * null where it sent no file, or one that is no picture the hub takes (`pictureType`).
 */
export async function readPicture(
  value: unknown,
): Promise<Uint8Array<ArrayBuffer> | 'large' | null> {
  if (!(value instanceof Blob) || value.size === 0) return null
  if (value.size > PICTURE_MAX) return 'large'
  const bytes = new Uint8Array(await value.arrayBuffer())
  return pictureType(bytes) ? bytes : null
}
