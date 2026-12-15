'use client'

import { useEffect, useRef, useState } from 'react'
import type { Video as Linked } from '@/lib/videos'
import { Icon } from './icon'
import { useScripts } from './messages/menu'

// A video in a text (components/markdown.tsx; lib/videos.ts): a card with a play button, the
// link's words as its title where it has some, and the service's name. Nothing comes from the
// video's site until somebody presses Play: then its player takes the card's place and starts.
// The frame may run the player's scripts and open a new tab ("Watch on YouTube"), but not lead
// the hub's page anywhere (`sandbox`, without `allow-top-navigation`). Its request names the
// hub's origin, never the page's path, as the hub's `Referrer-Policy` has it too: YouTube's
// player refuses to play without a referrer ("Error 153").
// Without scripts the card is a link that opens the video in a new tab.

const FRAME_ALLOWS = 'autoplay; fullscreen; picture-in-picture; encrypted-media'
const FRAME_SANDBOX =
  'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation'

export function Video({ service, player, link, title }: Linked & { title: string }) {
  const scripts = useScripts()
  const [playing, setPlaying] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)

  // The keyboard's focus goes on to the player, where the card was.
  useEffect(() => {
    if (playing) frame.current?.focus()
  }, [playing])

  if (playing) {
    return (
      <iframe
        ref={frame}
        src={player}
        title={title || `${service} video`}
        allow={FRAME_ALLOWS}
        allowFullScreen
        sandbox={FRAME_SANDBOX}
        referrerPolicy="strict-origin-when-cross-origin"
        className="block aspect-video w-full rounded-box border-0 bg-ink"
        data-testid="video-player"
      />
    )
  }

  const card = (
    <>
      <span className="flex aspect-video w-full items-center justify-center bg-blue-tint">
        <span className="flex size-14 items-center justify-center rounded-full bg-red text-[22px] text-paper group-hover:bg-red-deep">
          <Icon name="play" className="ml-1 fill-current" />
        </span>
      </span>
      <span className="flex flex-col gap-0.5 px-4 py-3 text-left font-sans">
        {title && (
          <span className="leading-tight font-bold" data-testid="video-title">
            <span className="sr-only">Play: </span>
            {title}
          </span>
        )}
        <span className="text-[15px] text-muted" data-testid="video-service">
          {!title && <span className="sr-only">Play: </span>}
          <Icon name="video" className="mr-1.5 text-blue" />
          {service}
          {!scripts && <Icon name="external" className="ml-1 text-red" />}
        </span>
      </span>
    </>
  )
  const box =
    'group panel block w-full cursor-pointer overflow-hidden font-normal no-underline hover:border-ink'
  return scripts ? (
    <button type="button" onClick={() => setPlaying(true)} className={box} data-testid="video">
      {card}
    </button>
  ) : (
    <a href={link} target="_blank" rel="noopener noreferrer" className={box} data-testid="video">
      {card}
    </a>
  )
}
