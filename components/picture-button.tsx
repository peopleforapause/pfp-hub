'use client'

import { useEffect, useRef, useState } from 'react'
import { uploadPicture, type Added } from '@/app/pictures/actions'
import { PICTURES_PER_DAY } from '@/lib/pictures'
import { Icon } from './icon'
import { useScripts } from './messages/menu'
import { button } from './ui'

// "Add a picture" beside the label of a field of markdown (components/form.tsx; rule 68; Simon's
// ask of 2026-12-07): it picks a picture on the device, which the browser makes at most 1600 px
// on its long side and writes anew, a WebP where it can and else a JPEG, so that it stays below
// the 1 MB the hub takes and carries nothing of the file's own data (where and with which phone
// it was taken). The hub stores it (app/pictures/actions.ts), and the button puts it into the
// text as a paragraph of its own, `![](/api/pictures/<id>)`, where the cursor is, else at the
// top; Save of the form saves it with the text. A button of the form, which sends nothing of its
// own: the file field has no name. Without scripts there is no button.

/** The long side of a picture, at most, in pixels. */
const LONGEST = 1600

/** What the browser aims at, below the hub's `PICTURE_MAX`. */
const AIM = 900_000

/** The qualities it tries, until the picture holds less than what it aims at. */
const QUALITIES = [0.85, 0.7, 0.55, 0.4]

type Refusal = Extract<Added, { refused: string }>['refused'] | 'read' | 'failed'

const NOTICE: Record<Refusal, string> = {
  kind: 'Not added: that file is no picture.',
  large: 'Not added: the picture is larger than 1 MB.',
  day: `Not added: that’s ${PICTURES_PER_DAY} pictures today. Try again tomorrow.`,
  read: 'Not added: this browser can’t read that picture. Try a JPEG or PNG.',
  failed: 'Not added: the hub couldn’t be reached. Try again.',
}

/** Whether this browser writes WebP: one that does not writes a PNG instead. */
function writesWebp(): boolean {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  return canvas.toDataURL('image/webp').startsWith('data:image/webp')
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

/**
 * The picture drawn anew, upright as the file says (`createImageBitmap` turns it): at most
 * `longest` px on its long side, and of one taller than wide, where `square` says so, the
 * square around its middle (a page's photo, which shows no more of it: rule 74). Null where the
 * browser cannot read it (a HEIC photo in a browser that reads none, an SVG).
 */
export async function draw(
  file: File,
  longest: number,
  square = false,
): Promise<HTMLCanvasElement | null> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return null
  }
  const height = square ? Math.min(bitmap.height, bitmap.width) : bitmap.height
  const top = (bitmap.height - height) / 2
  const scale = Math.min(1, longest / Math.max(bitmap.width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext('2d')
  if (!context) return null
  if (!writesWebp()) {
    // A JPEG has no transparency: what was transparent is white, not black. Pixels of the
    // picture, no color of the page's.
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
  }
  context.drawImage(bitmap, 0, top, bitmap.width, height, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas
}

/**
 * What `draw` drew, written as a WebP where the browser can and else as a JPEG, in the first of
 * `QUALITIES` that holds less than `aim` bytes, else the last: nothing of the file's own data
 * comes along. Null where the browser writes none.
 */
export async function written(canvas: HTMLCanvasElement, aim: number): Promise<Blob | null> {
  const type = writesWebp() ? 'image/webp' : 'image/jpeg'
  let blob: Blob | null = null
  for (const quality of QUALITIES) {
    blob = await encode(canvas, type, quality)
    if (!blob || blob.size <= aim) break
  }
  return blob
}

/**
 * Puts `line` (a picture, or a video: components/video-button.tsx) into the field whose id is
 * `id` as a paragraph of its own: after what is selected, whose text stays, or at the top where
 * nobody put the cursor into the field (`top`). The cursor then stands after it, so that a second
 * one comes below the first.
 */
export function insert(id: string, line: string, top: boolean) {
  const field = document.getElementById(id)
  if (!(field instanceof HTMLTextAreaElement)) return
  const at = top ? 0 : field.selectionEnd
  const before = field.value.slice(0, at).trimEnd()
  const after = field.value.slice(at).replace(/^\n+/, '')
  field.value = [before, line, after].filter(Boolean).join('\n\n')
  const caret = (before ? before.length + 2 : 0) + line.length
  field.focus()
  field.setSelectionRange(caret, caret)
  field.dispatchEvent(new Event('input', { bubbles: true }))
}

/** Whether the field whose id is `id` has had the cursor: until then what is added goes at the top. */
export function useTouched(id: string) {
  const touched = useRef(false)
  useEffect(() => {
    const textarea = document.getElementById(id)
    const mark = () => {
      touched.current = true
    }
    textarea?.addEventListener('focus', mark)
    return () => textarea?.removeEventListener('focus', mark)
  }, [id])
  return touched
}

/** For the field whose id is `field`. */
export function PictureButton({ field }: { field: string }) {
  const scripts = useScripts()
  const file = useRef<HTMLInputElement>(null)
  const touched = useTouched(field)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Refusal | null>(null)

  if (!scripts) return null

  const add = async (picked: File) => {
    setBusy(true)
    setNotice(null)
    try {
      const canvas = await draw(picked, LONGEST)
      const picture = canvas && (await written(canvas, AIM))
      if (!picture) return setNotice('read')
      const data = new FormData()
      data.set('picture', picture)
      let answer: Added
      try {
        answer = await uploadPicture(data)
      } catch {
        return setNotice('failed')
      }
      if ('refused' in answer) return setNotice(answer.refused)
      insert(field, `![](${answer.path})`, !touched.current)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {/* On a phone the label's row has no room for both buttons: they stand together below it. */}
      <span className="basis-full sm:hidden" />
      <button
        type="button"
        onClick={() => file.current?.click()}
        disabled={busy}
        className={`${button.tool} ml-auto disabled:cursor-wait disabled:opacity-60`}
        data-testid="add-picture"
      >
        <Icon name="image" />
        {busy ? 'Uploading…' : 'Add a picture'}
      </button>
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const picked = event.target.files?.[0]
          // Empty again, so that the same file can be picked once more.
          event.target.value = ''
          if (picked) void add(picked)
        }}
        data-testid="picture-file"
      />
      {notice && (
        <p
          role="status"
          className="order-last basis-full border-l-4 border-red pl-3 text-[15px] font-bold"
          data-testid="picture-notice"
        >
          {NOTICE[notice]}
        </p>
      )}
    </>
  )
}
