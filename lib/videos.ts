// Videos in texts (the vault's item "let project and team leads add an onboarding video to their
// hub page"): a link to a video on YouTube, Loom or Vimeo that stands alone on its line in a text
// of markdown shows as a player (components/video.tsx), which loads nothing of the video's site
// before Play; "Add a video" beside the field writes one (components/video-button.tsx). What the
// renderer, the button and the content security policy share; nothing here imports a `node:`
// module. No pattern here can backtrack: each is anchored and of fixed form, on a piece of an
// address that `URL` has already cut out.

export type Video = {
  /** The service, by the name its card says. */
  service: 'YouTube' | 'Loom' | 'Vimeo'
  /** The player that a frame loads on Play, which starts at once. */
  player: string
  /** The link to the video, as "Add a video" writes it into a text. */
  link: string
}

/**
 * The sites whose players a page may frame (lib/csp.ts). YouTube's without its cookies until
 * somebody plays a video; Vimeo's told not to track (`dnt=1`).
 */
export const PLAYER_SITES = [
  'https://www.youtube-nocookie.com',
  'https://www.loom.com',
  'https://player.vimeo.com',
] as const

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/
const LOOM_ID = /^[0-9a-f]{32}$/
const VIMEO_ID = /^[0-9]{1,12}$/
/** The key of an unlisted video on Vimeo, which its link carries after its number. */
const VIMEO_KEY = /^[0-9a-f]{6,32}$/

/** A link typed without its `https://`, as people copy it from the address bar: with it. */
export function withScheme(link: string): string {
  return /^https?:\/\//i.test(link) ? link : `https://${link}`
}

function youTube(id: string | null | undefined): Video | null {
  if (!id || !YOUTUBE_ID.test(id)) return null
  return {
    service: 'YouTube',
    // `rel=0`: at its end it suggests the same channel's videos, not anyone's.
    player: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
    link: `https://youtu.be/${id}`,
  }
}

/** Loom's id ends its link, after the video's title where the link has one ("My-call-<id>"). */
function loom(piece: string | undefined): Video | null {
  if (!piece || piece.length < 32) return null
  const id = piece.slice(-32)
  if (!LOOM_ID.test(id) || (piece.length > 32 && piece[piece.length - 33] !== '-')) return null
  return {
    service: 'Loom',
    player: `https://www.loom.com/embed/${id}?autoplay=1`,
    link: `https://www.loom.com/share/${id}`,
  }
}

function vimeo(id: string | undefined, key: string | null | undefined): Video | null {
  if (!id || !VIMEO_ID.test(id) || (key && !VIMEO_KEY.test(key))) return null
  const unlisted = key || null
  return {
    service: 'Vimeo',
    player: `https://player.vimeo.com/video/${id}?${unlisted ? `h=${unlisted}&` : ''}autoplay=1&dnt=1`,
    link: `https://vimeo.com/${id}${unlisted ? `/${unlisted}` : ''}`,
  }
}

/**
 * The video that `href` links to, if it is one on YouTube (`youtube.com/watch?v=`, `youtu.be/`,
 * `/shorts/`, `/live/`, `/embed/`), Loom (`loom.com/share/`, `/embed/`) or Vimeo (`vimeo.com/<n>`,
 * an unlisted one's `vimeo.com/<n>/<key>`, `player.vimeo.com/video/<n>`); else null, also for a
 * link to Google Drive or Zoom. What else the link carries (a sharer's `si`, a start time) is left.
 */
export function videoOf(href: string): Video | null {
  if (!URL.canParse(href)) return null
  const url = new URL(href)
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const host = url.hostname.replace(/^(?:www|m)\./, '')
  const [first, second, third] = url.pathname.split('/').slice(1)
  switch (host) {
    case 'youtu.be':
      return youTube(first)
    case 'youtube.com':
    case 'youtube-nocookie.com':
      if (first === 'watch') return youTube(url.searchParams.get('v'))
      return ['shorts', 'live', 'embed'].includes(first) ? youTube(second) : null
    case 'loom.com':
      return first === 'share' || first === 'embed' ? loom(second) : null
    case 'vimeo.com':
      return vimeo(first, second)
    case 'player.vimeo.com':
      return first === 'video' ? vimeo(second, url.searchParams.get('h') ?? third) : null
    default:
      return null
  }
}
