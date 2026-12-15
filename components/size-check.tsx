'use client'

import { useEffect, useRef, useState } from 'react'

// What one Save takes at most: Next reads no more of a request to a server action than 1 MiB,
// and answers more with "This page couldn't load", the form and what was typed in it gone
// (measured 2026-11-29). So a form measures what it holds before it is sent, in UTF-8 as it
// goes, and keeps all of it in place, saying so, where that is more than a million bytes: what
// is left of the MiB is for the multipart around the fields. A form that comes back from its
// action keeps what was typed by lib/kept.ts; this is the one limit it cannot keep it past.
// Without a script the form is sent all the same, and the error comes.

const SAVE_MAX = 1_000_000

/**
 * At the top of a form: nothing, until a Save holds more than the hub takes at once.
 * `className` places it.
 */
export function SizeCheck({ className = '' }: { className?: string }) {
  const line = useRef<HTMLParagraphElement>(null)
  const [held, setHeld] = useState<number | null>(null)
  useEffect(() => {
    const form = line.current?.closest('form')
    if (!form) return
    const encoder = new TextEncoder()
    // In the capture phase, before React's own listener sends the form's action.
    const check = (event: SubmitEvent) => {
      let bytes = 0
      for (const [name, value] of new FormData(form, event.submitter)) {
        // A file, a page's photo (components/photo-field.tsx), counts as it is.
        bytes += encoder.encode(name).length
        bytes += typeof value === 'string' ? encoder.encode(value).length : value.size
      }
      if (bytes <= SAVE_MAX) {
        setHeld(null)
        return
      }
      event.preventDefault()
      event.stopPropagation()
      setHeld(bytes)
      line.current?.scrollIntoView({ block: 'center' })
    }
    form.addEventListener('submit', check, true)
    return () => form.removeEventListener('submit', check, true)
  }, [])
  return (
    <p
      ref={line}
      role="status"
      hidden={held === null}
      className={`border-l-4 border-red pl-3 font-bold ${className}`}
      data-testid="too-much"
    >
      Nothing was saved: this form holds {((held ?? 0) / SAVE_MAX).toFixed(1)} MB, and one Save
      takes 1 MB at most.
    </p>
  )
}
