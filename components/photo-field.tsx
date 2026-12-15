'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './icon'
import { useScripts } from './messages/menu'
import { draw, written } from './picture-button'
import { button } from './ui'

// "Photo" at the top of Manage's content (rule 74; Simon's feedback of 2026-12-14): the photo
// across the head of the project's or the team's page. The one there shows as the band a laptop
// shows of it. "Upload a photo", or "Replace photo", picks one on the device, which the browser
// draws anew as it does a picture in a text (components/picture-button.tsx): taller than wide
// cut to the square around its middle, which is all a page shows of it, at most 2400 px wide, a
// WebP or a JPEG under `AIM`, with nothing of the file's own data (where and with which phone
// it was taken). That goes into the form's field `photo`, and shows here in place of the one
// there; Save stores it, as any button of the form does. "Remove photo" (`remove`) is a button
// of the form too. Without scripts nothing is picked: a phone's photo, as it is, is more than one
// Save takes (components/size-check.tsx).

/** The width of a page's photo, at most, in pixels: a laptop's whole window, sharp enough. */
const WIDEST = 2400

/** What the browser aims at: well below the 1 MB one Save takes, which the texts share. */
const AIM = 600_000

/** The band a laptop shows of a page's photo, as wide as it is high. */
const BAND = 3

/** Draws `source` into `target` as `object-cover` shows it: its middle, filling it. */
function cover(source: HTMLCanvasElement, target: HTMLCanvasElement) {
  const scale = Math.max(target.width / source.width, target.height / source.height)
  const [width, height] = [target.width / scale, target.height / scale]
  target
    .getContext('2d')
    ?.drawImage(
      source,
      (source.width - width) / 2,
      (source.height - height) / 2,
      width,
      height,
      0,
      0,
      target.width,
      target.height,
    )
}

const PREVIEW = `aspect-[3/1] w-full rounded-lg object-cover`

export function PhotoField({ current, remove }: { current: string | null; remove: ReactNode }) {
  const scripts = useScripts()
  const picker = useRef<HTMLInputElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const preview = useRef<HTMLCanvasElement>(null)
  const [picked, setPicked] = useState<HTMLCanvasElement | null>(null)
  const [busy, setBusy] = useState(false)
  const [unread, setUnread] = useState(false)

  // The photo picked, as the preview shows it (no address of its own: the policy loads none).
  useEffect(() => {
    if (picked && preview.current) cover(picked, preview.current)
  }, [picked])

  const pick = async (file: File) => {
    setBusy(true)
    setUnread(false)
    try {
      const canvas = await draw(file, WIDEST, true)
      const photo = canvas && (await written(canvas, AIM))
      if (!canvas || !photo || !field.current) return setUnread(true)
      const files = new DataTransfer()
      files.items.add(new File([photo], `photo.${photo.type.split('/')[1]}`, { type: photo.type }))
      field.current.files = files.files
      setPicked(canvas)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div id="photo" className="flex scroll-mt-20 flex-col gap-1.5" data-testid="photo-field">
      <span className="text-[17px] font-bold">
        Photo<span className="font-normal text-muted"> (optional)</span>
      </span>
      {picked ? (
        <canvas
          ref={preview}
          width={1200}
          height={1200 / BAND}
          className={PREVIEW}
          data-testid="photo-preview"
        />
      ) : (
        current && (
          // Not Next's <Image>: its optimizer fetches a photo without the reader's session, which
          // the photo needs (app/api/page-photos/[id]/route.ts).
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current} alt="" className={PREVIEW} data-testid="photo-preview" />
        )
      )}
      <div className="flex flex-wrap items-center gap-2">
        {scripts && (
          <button
            type="button"
            onClick={() => picker.current?.click()}
            disabled={busy}
            className={`${button.tool} gap-2 disabled:cursor-wait disabled:opacity-60`}
            data-testid="upload-photo"
          >
            <Icon name="image" />
            {current || picked ? 'Replace photo' : 'Upload a photo'}
          </button>
        )}
        {current && remove}
      </div>
      {scripts && (
        <>
          <input
            ref={picker}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              // Empty again, so that the same file can be picked once more.
              event.target.value = ''
              if (file) void pick(file)
            }}
            data-testid="photo-file"
          />
          <input ref={field} type="file" name="photo" hidden />
        </>
      )}
      {unread && (
        <p
          role="status"
          className="border-l-4 border-red pl-3 text-[15px] font-bold"
          data-testid="photo-notice"
        >
          Not added: this browser can’t read that photo. Try a JPEG or PNG.
        </p>
      )}
    </div>
  )
}
