'use client'

import { useRef, useState, type KeyboardEvent } from 'react'
import { videoOf, withScheme } from '@/lib/videos'
import { Icon } from './icon'
import { useScripts } from './messages/menu'
import { insert, useTouched } from './picture-button'
import { button, quietAction } from './ui'

// "Add a video" beside "Add a picture" (components/form.tsx; the vault's item "let project and
// team leads add an onboarding video to their hub page", Spec 3): it asks for a link to a video
// on YouTube, Loom or Vimeo and, optionally, a title, and puts them into the text as a line of
// their own where the cursor stood (`insert`), `[title](link)` or the link alone, which
// components/markdown.tsx shows as a player. The link it writes is the video's own, without what
// else the one pasted carried (lib/videos.ts). Its fields have no name and ask nothing of the
// browser (no `required`, no `type="url"`): they stand within the form of the text, whose Save
// they must neither send nor stop. Enter adds, as in a form of its own; a refusal goes once the link is
// changed. Without scripts there is no button.

const INPUT = 'input-box w-full px-3 py-2 font-normal'

/** A title as markdown takes it between a link's brackets. */
const escaped = (title: string) => title.replace(/[\\[\]]/g, '\\$&')

/** For the field whose id is `field`. */
export function VideoButton({ field }: { field: string }) {
  const scripts = useScripts()
  const touched = useTouched(field)
  const [open, setOpen] = useState(false)
  const [refused, setRefused] = useState(false)
  const link = useRef<HTMLInputElement>(null)
  const title = useRef<HTMLInputElement>(null)

  if (!scripts) return null

  const close = () => {
    setOpen(false)
    setRefused(false)
  }
  const add = () => {
    const video = videoOf(withScheme(link.current?.value.trim() ?? ''))
    if (!video) {
      setRefused(true)
      link.current?.focus()
      return
    }
    const words = title.current?.value.trim()
    close()
    insert(field, words ? `[${escaped(words)}](${video.link})` : video.link, !touched.current)
  }
  const onEnter = (event: KeyboardEvent) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    add()
  }

  return (
    <>
      <button
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        className={button.tool}
        data-testid="add-video"
      >
        <Icon name="video" />
        Add a video
      </button>
      {open && (
        <div
          className="order-last flex basis-full flex-col gap-3 panel p-4 text-[15px] font-bold"
          data-testid="video-form"
        >
          {/* The label names the three services up front, so that nobody tries another site's
              link first (Simon, 2026-12-15). */}
          <label className="flex flex-col gap-1.5">
            YouTube, Loom or Vimeo link
            <input
              ref={link}
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              autoFocus
              onKeyDown={onEnter}
              onChange={() => setRefused(false)}
              className={INPUT}
              data-testid="video-link"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span>
              Title<span className="font-normal text-muted"> (optional)</span>
            </span>
            <input
              ref={title}
              onKeyDown={onEnter}
              className={INPUT}
              data-testid="video-title-field"
            />
          </label>
          {refused && (
            <p role="status" className="border-l-4 border-red pl-3" data-testid="video-notice">
              Not added: that’s no link to a video on YouTube, Loom or Vimeo.
            </p>
          )}
          <div className="flex items-center gap-4">
            <button type="button" onClick={add} className={button.ink} data-testid="video-add">
              Add
            </button>
            <button type="button" onClick={close} className={quietAction}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  )
}
