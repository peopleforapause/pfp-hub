// Ported from PauseAI's materials maker (CC BY 4.0; README, Materials).
import { SANS } from './fonts'
import { normaliseUrl, QR_PANEL_PAD } from './qr'
import { wrapLines } from './text'

/**
 * Text printed under a standalone QR code: an optional label, like "Join us", and optionally the link the code
 * opens, so people without a camera can still type it.
 */
export interface QrCaption {
  label: string
  link: string
}

export type CaptionKind = 'label' | 'link'

/** The label is set like a button, the link like a link: both in the grotesk (fonts.ts). */
const CAPTION_WEIGHTS: Record<CaptionKind, number> = { label: 800, link: 600 }

/** Canvas and SVG font shorthand. */
export function captionFont(kind: CaptionKind, fontSize: number): string {
  return `${CAPTION_WEIGHTS[kind]} ${fontSize}px ${SANS}`
}

export interface CaptionLine {
  kind: CaptionKind
  text: string
  fontSize: number
  /** Alphabetic baseline, in px from the top of the whole image. Text is centred horizontally. */
  baseline: number
}

export interface CaptionLayout {
  /** Height of the whole image: the square code panel plus the caption under it. */
  height: number
  lines: CaptionLine[]
  /** True when some text only fits by going past the edges, even at its smallest size. */
  overflow: boolean
}

/** Width of `text` in the given caption font, in px. Injected so tests can run without a canvas. */
export type CaptionMeasure = (kind: CaptionKind, text: string, fontSize: number) => number

/**
 * How a link reads in print: "peopleforapause.net/join", not "https://peopleforapause.net/join/", and an email link
 * as its address.
 */
export function displayLink(input: string): string {
  const url = normaliseUrl(input)
  if (!url) return ''
  if (/^mailto:/i.test(url)) return url.slice('mailto:'.length).split('?')[0]
  return url
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/$/, '')
}

/** Where the baseline sits inside a line box, as a share of the line height. */
const BASELINE_IN_LINE = 0.8

/**
 * Lays the caption out under a `size` px square code panel. Everything scales with `size`, so the preview, the SVG and
 * the PNG all wrap the same way.
 */
export function captionLayout(
  size: number,
  caption: QrCaption,
  measure: CaptionMeasure,
): CaptionLayout {
  const label = caption.label.trim()
  const link = caption.link.trim()
  if (!label && !link) return { height: size, lines: [], overflow: false }

  // The code panel's own padding already leaves a gap under the code, so the caption starts right below the panel.
  const pad = size * QR_PANEL_PAD
  const maxWidth = size - pad * 2
  const lines: CaptionLine[] = []
  let overflow = false
  let y = size

  const block = (
    kind: CaptionKind,
    text: string,
    maxFont: number,
    minFont: number,
    maxLines: number,
  ) => {
    const lineHeight = 1.2
    const m = (t: string, f: number) => measure(kind, t, f)
    // The largest size, down to minFont, at which the text wraps to at most maxLines lines that each fit.
    let size = maxFont
    let wrapped = wrapLines(m, text.trim(), size, maxWidth)
    const fits = () =>
      wrapped.length <= maxLines && Math.max(0, ...wrapped.map((l) => m(l, size))) <= maxWidth
    while (!fits() && size > minFont) {
      size = Math.max(minFont, Math.floor(size * 0.96))
      wrapped = wrapLines(m, text.trim(), size, maxWidth)
    }
    const fit = {
      fontSize: size,
      lines: wrapped,
      lineHeightPx: size * lineHeight,
      height: wrapped.length * size * lineHeight,
    }
    overflow ||= !fits()
    fit.lines.forEach((line, i) => {
      lines.push({
        kind,
        text: line,
        fontSize: fit.fontSize,
        baseline: y + (i + BASELINE_IN_LINE) * fit.lineHeightPx,
      })
    })
    y += fit.height
  }

  if (label) block('label', label, size * 0.085, size * 0.05, 2)
  if (label && link) y += size * 0.01
  // Links have no spaces to wrap at, so they stay on one line and shrink instead.
  if (link) block('link', link, size * 0.055, size * 0.03, 1)

  return { height: Math.ceil(y + pad), lines, overflow }
}
