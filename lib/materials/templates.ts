// Ported from PauseAI's materials maker by Harry Turnbull (pauseai.info/tools/materials; CC BY 4.0;
// README, Materials): its layouts, in PFP's typefaces, with PFP's wordmark and mark and its words.
import { hexToRgb } from './contrast'
import type { QrSize } from './design'
import {
  EVENTS_PAGE_URL,
  exampleEventDate,
  formatPickedDate,
  formatPickedTimeRange,
} from './eventText'
import { SANS, SERIF } from './fonts'
import { aspectClass, layoutMarginUnits, type AspectClass } from './formats'
import { isLumaEventLink, type LintCollector } from './lint'
import { QR_GAP_UNITS, qrPlan, qrTarget, usableQrCodes, type QrCode } from './qr'
import { displayLink } from './qrCaption'
import { drawMark, QR_INK, qrShape, type QrShape } from './qrShape'
import { coverRect, fitText, type FitResult, type Measure } from './text'
import { PAPER, type Band, type Theme } from './themes'

/** The address PFP gives out, which forwards to the website: the designs point to it unless the volunteer gives another. */
export const SITE = 'peopleforapause.net'
/** Its signup form, where a design's button sends people. */
export const JOIN_URL = `${SITE}/join`

/** Headlines as the website sets its display text: Schibsted Grotesk Black, tight. */
const HEADLINE_WEIGHT = 900
const HEADLINE_TRACKING = -0.035

export type Values = Record<string, string>

export interface Drawable {
  source: CanvasImageSource
  width: number
  height: number
}

export interface PhotoSettings {
  zoom: number
  focalX: number
  focalY: number
  /** 0..1, how much of the photo shows through the theme tint (see PHOTO_TINTS). */
  visible: number
}

export interface DrawArgs {
  ctx: CanvasRenderingContext2D
  width: number
  height: number
  /** Bleed on each edge in px. Backgrounds fill it, content stays out of it. */
  bleedPx: number
  /** Share of the trim width, from the left, to keep clear below the header. See DigitalFormat.safeLeft. */
  safeLeft?: number
  /** Canvas px per export px: 1 for downloads, below 1 for the live preview. */
  scale: number
  /** Print resolution at export size. Undefined for digital formats. */
  dpi?: number
  theme: Theme
  values: Values
  /** The wordmark in the style's colours (wordmark.ts). */
  logo: Drawable
  photo: Drawable | null
  photoSettings: PhotoSettings
  /** QR codes to draw in the footer, in order. Empty rows are ignored. */
  qrCodes: QrCode[]
  /** Preferred QR size. Medium when left out. */
  qrSize?: QrSize
  /** Multiplier on the title's automatic size range, from the title size nudge. 1 when left out. */
  headlineScale?: number
  /** Partner logos, drawn to the right of the wordmark. */
  partnerLogos?: Drawable[]
  /** Collects problems for the checks list. Only the live preview passes one. */
  lint?: LintCollector
}

export interface FieldDef {
  key: string
  label: string
  /** "date" and "time" hold what date and time inputs give ("2026-10-28", "18:30") and are formatted when drawn. */
  kind: 'text' | 'textarea' | 'date' | 'time'
  maxLength?: number
  /** May stay empty: its label says "(optional)". */
  optional?: boolean
  default: string
}

export interface Template {
  id: string
  label: string
  fields: FieldDef[]
  /** The label under the first QR code added to a design of it: none when left out. */
  qrLabel?: string
  /** A print design of it starts with a QR code to its web address (firstQrCode). */
  startsWithQr?: boolean
  draw: (args: DrawArgs) => void
}

// ---------------------------------------------------------------------------
// Shared drawing helpers

interface Geometry {
  /** Design unit: 1 at 1000px on a side, scales with the trim area. */
  u: number
  cls: AspectClass
  /** Left edge of the logo. Only differs from `left` when the format keeps a safe area clear below the header. */
  headerLeft: number
  left: number
  right: number
  top: number
  bottom: number
  cw: number
  logoW: number
}

/** Width of the wordmark, in design units: about as tall as PauseAI's logo was, which has its mark beside its name. */
function logoUnits(cls: AspectClass): number {
  return cls === 'banner' ? 420 : cls === 'story' ? 560 : 520
}

function geometry(a: DrawArgs): Geometry {
  const trimW = a.width - 2 * a.bleedPx
  const trimH = a.height - 2 * a.bleedPx
  const cls = aspectClass(trimW, trimH)
  const u = Math.sqrt(trimW * trimH) / 1000
  const marginUnits = layoutMarginUnits(cls)
  const m = a.bleedPx + marginUnits * u
  const left = a.safeLeft ? Math.max(m, a.bleedPx + trimW * a.safeLeft) : m
  const right = a.width - m
  return {
    u,
    cls,
    headerLeft: m,
    left,
    right,
    top: m,
    bottom: a.height - m,
    cw: right - left,
    logoW: Math.min(logoUnits(cls) * u, right - m),
  }
}

/** Width over height of a drawable, such as the wordmark. */
function aspectOf(d: Drawable): number {
  return d.width / d.height
}

/** The small-text colours to use: the style's own, or its darker on-photo ones when a photo is behind the text. */
function smallTextColours(a: DrawArgs): {
  muted: string
  accentText: string
  date: string
  subtitle: string
} {
  const onPhoto = a.photo ? a.theme.onPhoto : undefined
  return {
    muted: onPhoto?.muted ?? a.theme.muted,
    accentText: onPhoto?.accentText ?? a.theme.accentText,
    date: onPhoto?.date ?? a.theme.date,
    subtitle: onPhoto?.subtitle ?? a.theme.subtitle,
  }
}

/**
 * Text over a photo gets a soft halo in the style's own colour, so it blends into the tint rather than reading as
 * an outline, and lifts the text off busy or bright patches. Blur is a share of the font size.
 */
const HALO_BLUR = 0.35
const HALO_ALPHA = 0.85
/**
 * How much extra style colour the halo puts behind a line, for the contrast check. Deliberately below what the
 * halo gives right around the letters, since the check measures the line's whole box.
 */
const HALO_COVERAGE = 0.3

/** fillText, noting the text for the checks. Uses the context's current font and fill. */
function fillText(a: DrawArgs, text: string, x: number, y: number, maxWidth?: number) {
  const { ctx } = a
  const size = parseFloat(/([\d.]+)px/.exec(ctx.font)?.[1] ?? '0')
  if (a.lint) noteTextForLint(a, a.lint, text, x, y, size, maxWidth)
  const halo = a.photo ? hexToRgb(a.theme.bg) : null
  if (halo) {
    ctx.save()
    ctx.shadowColor = `rgba(${halo.join(', ')}, ${HALO_ALPHA})`
    ctx.shadowBlur = size * HALO_BLUR
  }
  if (maxWidth === undefined) ctx.fillText(text, x, y)
  else ctx.fillText(text, x, y, maxWidth)
  if (halo) ctx.restore()
}

/** Text this size or larger, in design units, counts as large for contrast (3:1 rather than 4.5:1). */
const LARGE_TEXT_UNITS = 40

/** Records a line's size for the print check and its box and colour for the contrast check. */
function noteTextForLint(
  a: DrawArgs,
  lint: LintCollector,
  text: string,
  x: number,
  y: number,
  size: number,
  maxWidth?: number,
) {
  lint.noteText(size / a.scale)
  if (!a.photo) return
  const { ctx } = a
  const m = ctx.measureText(text)
  const inkW = m.actualBoundingBoxLeft + m.actualBoundingBoxRight
  // A maxWidth narrower than the text squeezes it horizontally around the same anchor.
  const squeeze = maxWidth !== undefined && inkW > maxWidth ? maxWidth / inkW : 1
  const rect = {
    x: x - m.actualBoundingBoxLeft * squeeze,
    y: y - m.actualBoundingBoxAscent,
    w: inkW * squeeze,
    h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent,
  }
  const u = Math.sqrt(a.width * a.height) / 1000
  lint.noteTextBox(
    text,
    rect,
    hexToRgb(typeof ctx.fillStyle === 'string' ? ctx.fillStyle : ''),
    size >= LARGE_TEXT_UNITS * u,
    HALO_COVERAGE,
  )
}

/**
 * Sets the context's font, and its letter spacing in ems (0 unless given, so no spacing is left over from the text
 * before). A browser without letter spacing on canvases measures and draws without it alike.
 */
function setFont(
  ctx: CanvasRenderingContext2D,
  weight: number,
  size: number,
  family: string,
  trackingEm = 0,
) {
  ctx.font = `${weight} ${size}px ${family}`
  ;(ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing =
    `${size * trackingEm}px`
}

function measurer(
  ctx: CanvasRenderingContext2D,
  weight: number,
  family: string,
  trackingEm = 0,
): Measure {
  return (text, size) => {
    setFont(ctx, weight, size, family, trackingEm)
    return ctx.measureText(text).width
  }
}

/** Measures headline text: the display face, tight. */
function headlineMeasure(ctx: CanvasRenderingContext2D): Measure {
  return measurer(ctx, HEADLINE_WEIGHT, SANS, HEADLINE_TRACKING)
}

function setHeadlineFont(ctx: CanvasRenderingContext2D, size: number) {
  setFont(ctx, HEADLINE_WEIGHT, size, SANS, HEADLINE_TRACKING)
}

function paintBackground(a: DrawArgs) {
  const { ctx, width, height, theme, photo, photoSettings } = a
  ctx.fillStyle = theme.bg
  ctx.fillRect(0, 0, width, height)
  if (!photo) return
  const r = coverRect(
    photo.width,
    photo.height,
    width,
    height,
    photoSettings.zoom,
    photoSettings.focalX,
    photoSettings.focalY,
  )
  ctx.drawImage(photo.source, r.x, r.y, r.w, r.h)
  a.lint?.captureBackdrop(ctx.canvas, {
    bg: hexToRgb(theme.bg) ?? [255, 255, 255],
    visible: photoSettings.visible,
  })
  if (photoSettings.visible >= 1) return
  ctx.globalAlpha = 1 - photoSettings.visible
  ctx.fillStyle = theme.bg
  ctx.fillRect(0, 0, width, height)
  ctx.globalAlpha = 1
}

/** Spacing of small capitals, in ems: the website's eyebrow (P4P's src/styles/global.css). */
const CAPS_TRACKING = 0.08

/** Share of the row the wordmark may take beside partner logos. */
const LOGO_SHARE_WITH_PARTNERS = 0.55

/**
 * The wordmark top-left, any partner logos to its right, and the local group below it ("ASHEVILLE"), as a local
 * group's name stands under its organisation's: either left out when blank. Returns the y of the header's bottom
 * edge.
 */
function drawHeader(a: DrawArgs, g: Geometry): number {
  const { values, theme } = a
  drawBar(a, g.u)
  const partners = (a.partnerLogos ?? []).length > 0
  // The wordmark is wide: beside partner logos it gives up some of its width, so that they have room.
  const logoW = partners
    ? Math.min(g.logoW, (g.right - g.headerLeft) * LOGO_SHARE_WITH_PARTNERS)
    : g.logoW
  const logoH = logoW / aspectOf(a.logo)
  const label = (values.group ?? '').trim().toUpperCase()
  const size = (g.cls === 'banner' ? 22 : 26) * g.u
  // A band reaches as far below the header as the margin above it: partner logos, taller than the wordmark, are
  // centred on its row.
  let bandBottom = 0
  if (theme.band) {
    const row = partners ? logoH / 2 + (logoH * PARTNER_HEIGHT) / 2 : logoH
    bandBottom = g.top + bandPad(a, g) + row + (label ? 12 * g.u + size : 0)
    a.ctx.fillStyle = theme.band.fill
    a.ctx.fillRect(0, 0, a.width, bandBottom)
  }
  const h = theme.band ? onBand(a, theme.band) : a
  h.ctx.drawImage(a.logo.source, g.headerLeft, g.top, logoW, logoH)
  const rowBottom = Math.max(g.top + logoH, drawPartnerLogos(h, g, logoW, logoH))
  if (!label) return Math.max(rowBottom, bandBottom)
  const { ctx } = h
  const top = rowBottom + 12 * g.u
  ctx.save()
  setFont(ctx, 700, size, SANS, CAPS_TRACKING)
  ctx.fillStyle = smallTextColours(h).accentText
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  fillText(h, label, g.headerLeft, top, g.right - g.headerLeft)
  ctx.restore()
  return Math.max(top + size, bandBottom)
}

/**
 * Height of a style's bar along the top edge, in design units, below the bleed: more on a tall format, whose title
 * grows into its height.
 */
function barUnits(cls: AspectClass): number {
  return cls === 'story' ? 56 : cls === 'portrait' ? 38 : 28
}

/** The style's bar along the top edge (`bar` in themes.ts), through the bleed. */
function drawBar(a: DrawArgs, u: number) {
  if (!a.theme.bar) return
  const cls = aspectClass(a.width - 2 * a.bleedPx, a.height - 2 * a.bleedPx)
  a.ctx.fillStyle = a.theme.bar
  a.ctx.fillRect(0, 0, a.width, a.bleedPx + barUnits(cls) * u)
}

/**
 * How far a band reaches beyond what stands on it: the margin, and more on a story, whose bands would otherwise be
 * too small a share of it to hold the navy in balance.
 */
function bandPad(a: DrawArgs, g: Geometry): number {
  return (g.top - a.bleedPx) * (g.cls === 'story' ? 1.4 : g.cls === 'portrait' ? 1.15 : 1)
}

/** What draws on a band: its colours, and no photo behind it, which the band covers. */
function onBand(a: DrawArgs, band: Band): DrawArgs {
  const theme: Theme = {
    ...a.theme,
    bg: band.fill,
    text: band.text,
    muted: band.text,
    accent: band.accent,
    onAccent: band.onAccent,
    accentText: band.text,
    date: band.text,
    onPhoto: undefined,
    band: undefined,
  }
  return { ...a, theme, photo: null }
}

/** Longest title that still reads at Luma's ~280px on a logo cover. Longer ones are flagged, not cut. */
export const LOGO_COVER_TITLE_CHARS = 20

/** Share of the width the wordmark spans on a logo cover (see DigitalFormat.logoCover). */
const LOGO_COVER_WIDTH = 0.8

/** Where a logo cover puts the wordmark: bottom-left, inside the usual margin, spanning LOGO_COVER_WIDTH of the width. */
function logoCoverRect(
  width: number,
  height: number,
  aspect: number,
): { x: number; y: number; w: number; h: number } {
  const cls = aspectClass(width, height)
  const m = layoutMarginUnits(cls) * (Math.sqrt(width * height) / 1000)
  const w = width * LOGO_COVER_WIDTH
  const h = w / aspect
  return { x: m, y: height - m - h, w, h }
}

/** A soft dark shadow, so light lettering holds up on a bright or busy patch of an untinted photo. */
function darkShadow(ctx: CanvasRenderingContext2D, size: number) {
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'
  ctx.shadowBlur = size * 0.18
  ctx.shadowOffsetY = size * 0.03
}

/**
 * A logo cover: the photo and the wordmark, and the title above it when `title` is given. Over an untinted photo
 * both are light, with a dark shadow; over a tinted one the title takes the style's text colour.
 */
export function drawLogoCover(a: DrawArgs, title = '') {
  paintBackground(a)
  const { ctx } = a
  const clear = !!a.photo && a.photoSettings.visible >= 1
  const r = logoCoverRect(a.width, a.height, aspectOf(a.logo))
  const text = title.trim()
  const length = text.length
  if (length > LOGO_COVER_TITLE_CHARS) {
    a.lint?.add({
      id: 'cover-title-long',
      level: 'info',
      message: `On the Luma cover, a title of ${LOGO_COVER_TITLE_CHARS} characters or fewer reads best. This one is ${length}.`,
    })
  }
  const u = Math.sqrt(a.width * a.height) / 1000
  const gap = 44 * u
  const fit = text
    ? fitText(headlineMeasure(ctx), title, {
        maxWidth: a.width - 2 * r.x,
        maxHeight: Math.max(0, r.y - gap - r.x),
        maxFont: 130 * u,
        minFont: 56 * u,
        lineHeight: 1,
      })
    : null
  const y = fit ? r.y - gap - fit.height : r.y
  // A style with bands has the wordmark and the title on one, reaching as far above them as the edge is below.
  const band = clear ? undefined : a.theme.band
  const on = band ? onBand(a, band) : a
  if (band) {
    // Without a title, the band still reaches up two fifths of the cover, so that the navy above it stays in balance.
    const top = Math.min(y - (a.height - r.y - r.h), a.height * 0.6)
    ctx.fillStyle = band.fill
    ctx.fillRect(0, top, a.width, a.height - top)
  }
  // The bar holds the red in balance with the title: without one the wordmark is in balance on its own.
  if (fit) drawBar(a, u)
  ctx.save()
  if (clear) darkShadow(ctx, r.h)
  ctx.drawImage(a.logo.source, r.x, r.y, r.w, r.h)
  ctx.restore()
  if (!fit) return

  ctx.save()
  setHeadlineFont(ctx, fit.fontSize)
  if (clear) {
    // Drawn directly rather than through fillText, whose halo is in the style's colour, for a tinted photo.
    ctx.fillStyle = PAPER
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    darkShadow(ctx, fit.fontSize)
    fit.lines.forEach((line, i) => ctx.fillText(line, r.x, y + i * fit.lineHeightPx))
  } else {
    drawTitle(on, fit.lines, r.x, y, fit.lineHeightPx)
  }
  ctx.restore()
}

/** Partner logos may shrink to this share of their height before one is left out. */
const MIN_PARTNER_SCALE = 0.6
/** Partner logos stand this much taller than the wordmark, whose letters fill its height. */
const PARTNER_HEIGHT = 1.6

/**
 * Partner logos to the right of the wordmark, `logoW` wide, each after a thin divider, centred on it. They shrink to
 * fit before the right margin, and any that still do not fit are left out. Returns the y of their bottom edge.
 */
function drawPartnerLogos(a: DrawArgs, g: Geometry, logoW: number, logoH: number): number {
  const logos = a.partnerLogos ?? []
  if (logos.length === 0) return g.top
  const { ctx, theme } = a
  const gap = 26 * g.u
  const rule = Math.max(1, 3 * g.u)
  const start = g.headerLeft + logoW
  const height = logoH * PARTNER_HEIGHT
  // A very wide logo is capped, so it cannot dominate the wordmark.
  const widths = logos.map((l) => Math.min((height * l.width) / l.height, logoW * 0.6))
  const fixed = (n: number) => n * (2 * gap + rule)

  let shown = logos.length
  let k = 1
  for (; shown > 0; shown--) {
    const room = g.right - start - fixed(shown)
    const need = widths.slice(0, shown).reduce((s, w) => s + w, 0)
    k = Math.min(1, room / need)
    if (k >= MIN_PARTNER_SCALE) break
  }
  if (shown < logos.length) {
    a.lint?.add({
      id: 'partner-logo-dropped',
      level: 'warn',
      message:
        shown === 0
          ? 'The partner logo does not fit on this format, so it is left out.'
          : 'Not every partner logo fits on this format, so the last one is left out.',
    })
  }

  // Centred on the wordmark: taller than it, they reach a little into the margin above.
  const mid = g.top + logoH / 2
  let x = start
  let bottom = g.top
  for (let i = 0; i < shown; i++) {
    const w = widths[i] * k
    const h = (w * logos[i].height) / logos[i].width
    x += gap
    ctx.save()
    ctx.globalAlpha = 0.35
    ctx.fillStyle = theme.text
    ctx.fillRect(x, mid - logoH * 0.5, rule, logoH)
    ctx.restore()
    x += rule + gap
    ctx.drawImage(logos[i].source, x, mid - h / 2, w, h)
    bottom = Math.max(bottom, mid + h / 2)
    x += w
  }
  return bottom
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/**
 * A QR code as qrShape lays it out, from (x, y): on a white panel, round-cornered unless `square`, with round dots,
 * ring-and-square corner marks, and PFP's mark in the middle when the shape has room for it.
 */
export function paintQr(
  ctx: CanvasRenderingContext2D,
  shape: QrShape,
  x: number,
  y: number,
  square = false,
) {
  ctx.fillStyle = PAPER
  if (square) ctx.fillRect(x, y, shape.size, shape.size)
  else {
    roundRect(ctx, x, y, shape.size, shape.size, shape.panelRadius)
    ctx.fill()
  }

  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = QR_INK
  ctx.beginPath()
  for (const d of shape.dots) {
    ctx.moveTo(d.x + d.r, d.y)
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2)
  }
  ctx.fill()
  ctx.fill(new Path2D(shape.finderRings), 'evenodd')
  for (const e of shape.finderEyes) {
    roundRect(ctx, e.x, e.y, e.s, e.s, e.r)
    ctx.fill()
  }
  if (shape.logoRadius !== null) drawMark(ctx, shape.centre, shape.logoRadius)
  ctx.restore()
}

/** A scannable code on a design: on a light panel, with PFP's mark in the middle. */
export function drawQr(
  ctx: CanvasRenderingContext2D,
  target: string,
  x: number,
  y: number,
  size: number,
) {
  paintQr(ctx, qrShape(target, size, true), x, y)
}

interface QrLayout {
  codes: QrCode[]
  size: number
  gap: number
  labelFont: number
  /** Height of the label strip under the panels, 0 when no code has a label. */
  labelH: number
  blockW: number
  blockH: number
  /** True when the codes sit beside the button, false when they get their own row above it. */
  side: boolean
}

function qrLayout(a: DrawArgs, g: Geometry): QrLayout | null {
  const codes = usableQrCodes(a.qrCodes)
  if (codes.length === 0) return null
  // Plan at export size (the preview is scaled down), then scale back to this canvas.
  const plan = qrPlan({
    width: (a.width - 2 * a.bleedPx) / a.scale,
    height: (a.height - 2 * a.bleedPx) / a.scale,
    dpi: a.dpi,
    urls: codes.map((c) => c.url),
    sizePref: a.qrSize,
  })
  if (plan.reason)
    a.lint?.add({ id: 'qr-plan', level: plan.ok ? 'info' : 'warn', message: plan.reason })
  lintQrTargets(a, codes)
  if (!plan.ok) return null
  const shown = codes.slice(0, plan.shown)
  const size = plan.size * a.scale
  const gap = QR_GAP_UNITS * g.u
  const labelFont = 22 * g.u
  const labelH = shown.some((c) => c.label.trim()) ? labelFont * 1.7 : 0
  const blockW = shown.length * size + (shown.length - 1) * gap
  return {
    codes: shown,
    size,
    gap,
    labelFont,
    labelH,
    blockW,
    blockH: size + labelH,
    side: shown.length === 1 || blockW <= g.cw * 0.42,
  }
}

/** Flags codes that repeat each other, or that all open somewhere other than the web address printed on the design. */
function lintQrTargets(a: DrawArgs, codes: QrCode[]) {
  if (!a.lint) return
  // Compared as printed, so http://, https:// and www. don't make the same site look like another.
  const key = (url: string) => displayLink(url).toLowerCase()
  const targets = codes.map((c) => key(c.url))
  if (new Set(targets).size < targets.length) {
    a.lint.add({
      id: 'qr-duplicate',
      level: 'warn',
      message: 'Two of your QR codes open the same address.',
    })
  }
  const shownUrl = a.values.url?.trim()
  const printed = shownUrl ? key(shownUrl) : ''
  // An events page lists every event, so printing it while a code opens one event is intended.
  const hub = printed === key(EVENTS_PAGE_URL) || codes.some((c) => isLumaEventLink(c.url))
  if (printed && !hub && !targets.includes(printed)) {
    a.lint.add({
      id: 'qr-mismatch',
      level: 'info',
      message: `No QR code opens ${shownUrl}, the web address on the design. Check that is intended.`,
    })
  }
}

function drawQrBlock(a: DrawArgs, q: QrLayout, x: number, y: number) {
  const { ctx, theme } = a
  const measure = measurer(ctx, 700, SANS)
  q.codes.forEach((code, i) => {
    const px = x + i * (q.size + q.gap)
    drawQr(ctx, qrTarget(code.url), px, y, q.size)
    const label = code.label.trim()
    if (!label) return
    let size = q.labelFont
    while (measure(label, size) > q.size && size > q.labelFont * 0.6) size *= 0.94
    ctx.fillStyle = theme.text
    setFont(ctx, 700, size, SANS)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    fillText(a, label, px + q.size / 2, y + q.size + q.labelFont * 0.4, q.size)
  })
}

/** A long web address may shrink to this share of the footer font before the layout changes to make room. */
const MIN_URL_SCALE = 0.75

/** Button plus URL and optional QR codes along the bottom margin. Returns the y of the footer's top edge. */
function drawFooter(a: DrawArgs, g: Geometry): number {
  const { ctx, values } = a
  const cta = values.cta?.trim()
  const url = values.url?.trim()
  const fs = (g.cls === 'banner' ? 26 : 30) * g.u
  const pillH = cta || url ? fs * 1.9 : 0
  const gap = 26 * g.u

  const pillText = cta ?? ''
  const pillW = cta ? measurer(ctx, 700, SANS)(pillText, fs) + fs * 1.8 : 0
  const urlW = url ? measurer(ctx, 700, SANS)(url, fs) : 0

  // Codes beside the text only get that spot if the button and the URL (shrunk no further than
  // MIN_URL_SCALE) fit in what is left of the row. Otherwise they take their own row, so nothing overlaps.
  const planned = qrLayout(a, g)
  const besideRoom = planned ? g.right - planned.blockW - gap - g.left : g.cw
  const fitsBeside = pillW <= besideRoom && urlW * MIN_URL_SCALE <= besideRoom
  const q = planned?.side && !fitsBeside ? { ...planned, side: false } : planned
  const textRight = q?.side ? g.right - q.blockW - gap : g.right

  const stacked = Boolean(cta && url && g.left + pillW + gap + urlW > textRight)
  // When stacked, the URL sits on its own line below the button, so the button always comes first.
  const stackH = stacked ? fs * 1.7 : 0
  const urlX = cta && !stacked ? g.left + pillW + gap : g.left
  const urlRoom = Math.max(0, textRight - urlX)
  const urlFs = urlW > urlRoom ? Math.max(fs * MIN_URL_SCALE, (fs * urlRoom) / urlW) : fs
  const textH = pillH + stackH

  let textBottom = g.bottom
  let top = g.bottom - textH
  let qrAt = { x: g.left, y: 0 }
  if (q) {
    if (q.side) {
      qrAt = { x: g.right - q.blockW, y: g.bottom - q.blockH }
      // Centre the text block on the QR panels.
      textBottom = Math.min(g.bottom, qrAt.y + q.size / 2 + textH / 2)
      top = Math.min(qrAt.y, textBottom - textH)
    } else {
      qrAt = { x: g.left, y: g.bottom - textH - (textH ? gap : 0) - q.blockH }
      top = qrAt.y
    }
  }
  // A band reaches as far above the footer as the margin below it.
  const band = a.theme.band && top < g.bottom ? a.theme.band : undefined
  const bandTop = top - bandPad(a, g)
  if (band) {
    ctx.fillStyle = band.fill
    ctx.fillRect(0, bandTop, a.width, a.height - bandTop)
  }
  const f = band ? onBand(a, band) : a
  const { theme } = f
  if (q) drawQrBlock(f, q, qrAt.x, qrAt.y)

  const pillX = g.left
  const pillY = textBottom - textH
  const urlY = stacked ? pillY + pillH + fs * 0.85 : pillY + pillH / 2
  if (cta) {
    // The website's and the hub's button: red, its corners a little round.
    ctx.fillStyle = theme.accent
    roundRect(ctx, pillX, pillY, pillW, pillH, pillH * 0.2)
    ctx.fill()
    ctx.fillStyle = theme.onAccent
    setFont(ctx, 700, fs, SANS)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(pillText, pillX + fs * 0.9, pillY + pillH / 2 + fs * 0.04)
  }
  if (url) {
    ctx.fillStyle = theme.text
    setFont(ctx, 700, urlFs, SANS)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    // maxWidth squeezes a URL that is still too long at the smallest size, rather than letting it run under a QR code.
    fillText(f, url, urlX, urlY, urlRoom)
  }
  return band ? bandTop : top
}

/** Lines of text from the top-left of a block. */
function drawLines(a: DrawArgs, lines: string[], x: number, y: number, lineHeightPx: number) {
  a.ctx.textAlign = 'left'
  a.ctx.textBaseline = 'top'
  lines.forEach((line, i) => fillText(a, line, x, y + i * lineHeightPx))
}

/** A title, in the font set: one colour, the style's text (README, Materials). */
function drawTitle(a: DrawArgs, lines: string[], x: number, y: number, lineHeightPx: number) {
  a.ctx.fillStyle = a.theme.text
  drawLines(a, lines, x, y, lineHeightPx)
}

function drawKicker(a: DrawArgs, g: Geometry, text: string, y: number): number {
  const { ctx } = a
  const size = 30 * g.u
  setFont(ctx, 700, size, SANS, CAPS_TRACKING)
  ctx.fillStyle = smallTextColours(a).accentText
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  fillText(a, text.toUpperCase(), g.left, y)
  return size * 1.3
}

/** The title's automatic size range, scaled by the title size nudge. */
function headlineRange(
  a: DrawArgs,
  maxFont: number,
  minFont: number,
): { maxFont: number; minFont: number } {
  const k = a.headlineScale ?? 1
  return { maxFont: maxFont * k, minFont: minFont * k }
}

/** Checks list entries for a fitted title. */
function lintHeadline(a: DrawArgs, fit: FitResult, maxFont: number) {
  if (!a.lint || fit.lines.every((l) => !l)) return
  if (fit.overflow) {
    a.lint.add({
      id: 'text-overflow',
      level: 'warn',
      message:
        'The text does not fit. Shorten it, turn the title size down, or pick a bigger format.',
    })
  } else if (fit.fontSize < maxFont * 0.4) {
    a.lint.add({
      id: 'title-small',
      level: 'info',
      message: 'The title had to shrink a lot to fit. Shorter text will read better.',
    })
  }
}

interface Zone {
  top: number
  bottom: number
  height: number
}

function bodyZone(a: DrawArgs, g: Geometry): Zone {
  const headerBottom = drawHeader(a, g)
  const footerTop = drawFooter(a, g)
  const gap = (g.cls === 'banner' ? 24 : 44) * g.u
  const top = headerBottom + gap
  const bottom = footerTop - gap
  return { top, bottom, height: Math.max(0, bottom - top) }
}

function maxHeadlineFont(cls: AspectClass, u: number): number {
  const units = { square: 150, portrait: 160, story: 180, landscape: 140, banner: 100 }[cls]
  return units * u
}

// ---------------------------------------------------------------------------
// Templates

const FOOTER_FIELDS: FieldDef[] = [
  {
    key: 'cta',
    label: 'Button text',
    kind: 'text',
    maxLength: 28,
    optional: true,
    default: 'Join us',
  },
  {
    key: 'url',
    label: 'Web address',
    kind: 'text',
    maxLength: 60,
    optional: true,
    default: JOIN_URL,
  },
  {
    key: 'group',
    label: 'Local group',
    kind: 'text',
    maxLength: 24,
    optional: true,
    default: '',
  },
]

/**
 * The general flyer, the first layout, in the team's words (README, Materials). On paper it starts with a QR code to
 * the web address beside the button, without a label: the button and the address say what it is.
 */
const announcement: Template = {
  id: 'announcement',
  label: 'Announcement',
  fields: [
    {
      key: 'kicker',
      label: 'Line above the title',
      kind: 'text',
      maxLength: 40,
      optional: true,
      default: '',
    },
    {
      key: 'headline',
      label: 'Title',
      kind: 'textarea',
      maxLength: 90,
      default: 'Americans don’t want machines to be smarter than us.',
    },
    {
      key: 'sub',
      label: 'Line below the title',
      kind: 'textarea',
      maxLength: 140,
      default: 'Together, we will pause AI development before it’s too late.',
    },
    {
      key: 'body',
      label: 'Text above the button',
      kind: 'textarea',
      maxLength: 160,
      optional: true,
      default:
        'People from all walks of life are using their effort and talents to help us get to a pause. You can too.',
    },
    { ...FOOTER_FIELDS[0], default: 'Join the cause' },
    ...FOOTER_FIELDS.slice(1),
  ],
  startsWithQr: true,
  draw(a) {
    const g = geometry(a)
    paintBackground(a)
    const zone = bodyZone(a, g)
    const { ctx, values } = a

    const kicker = values.kicker?.trim()
    const kickerH = kicker ? 30 * g.u * 1.3 + 22 * g.u : 0
    const sub = values.sub?.trim()
    const subReserve = sub ? Math.min(zone.height * 0.3, 200 * g.u) : 0
    // The text above the button is a flyer's and a post's: a wide format, with room for little more than the
    // title, leaves it out.
    const wide = g.cls === 'banner' || g.cls === 'landscape'
    const body = wide ? '' : (values.body?.trim() ?? '')
    const headlineText = values.headline ?? ''
    const range = headlineRange(a, maxHeadlineFont(g.cls, g.u), 34 * g.u)
    const bodyGap = 44 * g.u

    // The text above the button stands at the foot of the space, by the button. When it or the title would not
    // fit, it is left out.
    const fitAll = (withBody: boolean) => {
      const bodyFit =
        withBody && body
          ? fitText(measurer(ctx, 400, SERIF), body, {
              maxWidth: g.cw * 0.92,
              maxHeight: Math.max(0, Math.min(zone.height * 0.22, 170 * g.u)),
              maxFont: 34 * g.u,
              minFont: 22 * g.u,
              lineHeight: 1.3,
            })
          : null
      const bodyH = bodyFit ? bodyFit.height + bodyGap : 0
      const headline = fitText(headlineMeasure(ctx), headlineText, {
        maxWidth: g.cw,
        maxHeight: Math.max(0, zone.height - kickerH - subReserve - bodyH),
        ...range,
        lineHeight: 1,
      })
      return { bodyFit, bodyH, headline }
    }
    let fit = fitAll(true)
    if (fit.bodyFit && (fit.headline.overflow || fit.bodyFit.overflow)) {
      fit = fitAll(false)
      a.lint?.add({
        id: 'body-dropped',
        level: 'info',
        message: 'The text above the button was left out to make room.',
      })
    }
    const { bodyFit, bodyH, headline } = fit
    lintHeadline(a, headline, range.maxFont)
    const subFit = sub
      ? fitText(measurer(ctx, 400, SERIF), sub, {
          maxWidth: g.cw * (g.cls === 'banner' ? 0.8 : 0.92),
          maxHeight: Math.max(0, subReserve - 22 * g.u),
          maxFont: 44 * g.u,
          minFont: 24 * g.u,
          lineHeight: 1.3,
        })
      : null

    const subH = subFit ? subFit.height + 22 * g.u : 0
    const total = kickerH + headline.height + subH
    let y = zone.top + Math.max(0, (zone.height - bodyH - total) / 2)

    if (subFit?.overflow) lintHeadline(a, subFit, subFit.fontSize)

    if (kicker) {
      drawKicker(a, g, kicker, y)
      y += kickerH
    }
    setHeadlineFont(ctx, headline.fontSize)
    drawTitle(a, headline.lines, g.left, y, headline.lineHeightPx)
    y += headline.height
    if (subFit) {
      y += 22 * g.u
      ctx.fillStyle = smallTextColours(a).subtitle
      setFont(ctx, 400, subFit.fontSize, SERIF)
      drawLines(a, subFit.lines, g.left, y, subFit.lineHeightPx)
    }
    if (bodyFit) {
      ctx.fillStyle = smallTextColours(a).muted
      setFont(ctx, 400, bodyFit.fontSize, SERIF)
      drawLines(a, bodyFit.lines, g.left, zone.bottom - bodyFit.height, bodyFit.lineHeightPx)
    }
  },
}

const event: Template = {
  id: 'event',
  label: 'Event',
  fields: [
    {
      key: 'kicker',
      label: 'Line above the title',
      kind: 'text',
      maxLength: 40,
      default: 'Join us',
    },
    {
      key: 'headline',
      label: 'Event title',
      kind: 'textarea',
      maxLength: 80,
      default: 'Letter writing night',
    },
    { key: 'date', label: 'Date', kind: 'date', default: exampleEventDate() },
    { key: 'start', label: 'Start time', kind: 'time', default: '19:00' },
    { key: 'end', label: 'End time', kind: 'time', optional: true, default: '' },
    { key: 'venue', label: 'Venue', kind: 'text', maxLength: 60, default: 'Venue name, City' },
    {
      key: 'blurb',
      label: 'Short description',
      kind: 'textarea',
      maxLength: 120,
      optional: true,
      default:
        'Meet local volunteers and write to your members of Congress about superintelligent AI.',
    },
    { ...FOOTER_FIELDS[0], default: 'RSVP on Luma' },
    { ...FOOTER_FIELDS[1], default: EVENTS_PAGE_URL },
    ...FOOTER_FIELDS.slice(2),
  ],
  qrLabel: 'Scan to RSVP',
  draw(a) {
    const g = geometry(a)
    paintBackground(a)
    const zone = bodyZone(a, g)
    const { ctx, values } = a
    const compact = g.cls === 'banner'

    const kicker = values.kicker?.trim()
    const kickerH = kicker ? 30 * g.u * 1.3 + 22 * g.u : 0
    const whenParts = [
      formatPickedDate(values.date ?? ''),
      formatPickedTimeRange(values.start ?? '', values.end ?? ''),
    ].filter(Boolean)
    const venue = values.venue?.trim()
    const blurb = compact ? '' : (values.blurb?.trim() ?? '')

    const headlineText = values.headline ?? ''

    // Lays the body out with the date and venue at `detailScale` of their full size, with or without the description.
    const fitBody = (detailScale: number, withBlurb: boolean) => {
      const dateSize = (compact ? 34 : 50) * g.u * detailScale
      const venueSize = (compact ? 28 : 38) * g.u * detailScale
      const venueFit = venue
        ? fitText(measurer(ctx, 600, SANS), venue, {
            maxWidth: g.cw - 30 * g.u,
            maxHeight: 2 * venueSize * 1.25,
            maxFont: venueSize,
            minFont: Math.min(venueSize, 22 * g.u),
            lineHeight: 1.25,
          })
        : null
      // "Date · time" on one line. When that would wrap, the time takes its own line instead, so no line starts with a dot.
      const fitWhen = (text: string) =>
        fitText(measurer(ctx, 800, SANS), text, {
          maxWidth: g.cw - 30 * g.u,
          maxHeight: dateSize * 1.3 * 2,
          maxFont: dateSize,
          minFont: Math.min(dateSize, 24 * g.u),
          lineHeight: 1.25,
        })
      const oneLine = whenParts.length ? fitWhen(whenParts.join(' · ')) : null
      const whenFit = oneLine && oneLine.lines.length > 1 ? fitWhen(whenParts.join('\n')) : oneLine
      const detailsH = (whenFit?.height ?? 0) + (venueFit ? venueFit.height + 6 * g.u : 0)
      const detailsBlock = detailsH ? detailsH + 30 * g.u : 0

      const blurbReserve = withBlurb && blurb ? Math.min(zone.height * 0.2, 130 * g.u) : 0
      const blurbFit = blurbReserve
        ? fitText(measurer(ctx, 400, SERIF), blurb, {
            maxWidth: g.cw * 0.92,
            maxHeight: Math.max(0, blurbReserve - 18 * g.u),
            maxFont: 34 * g.u,
            minFont: 22 * g.u,
            lineHeight: 1.3,
          })
        : null
      const blurbH = blurbFit ? blurbFit.height + 18 * g.u : 0

      // The title always stays bigger than the date, so the hierarchy survives a crowded layout.
      const range = headlineRange(a, maxHeadlineFont(g.cls, g.u) * 0.9, 34 * g.u)
      const headline = fitText(headlineMeasure(ctx), headlineText, {
        maxWidth: g.cw,
        maxHeight: Math.max(0, zone.height - kickerH - detailsBlock - blurbH),
        maxFont: range.maxFont,
        minFont: Math.max(range.minFont, (whenFit?.fontSize ?? 0) * 1.15),
        lineHeight: 1,
      })
      return {
        venueFit,
        whenFit,
        detailsH,
        detailsBlock,
        blurbFit,
        blurbH,
        headline,
        maxFont: range.maxFont,
      }
    }

    // When space runs out, shrink the date and venue a little, then drop the description, then shrink them further.
    // The last step is used even if it still overflows.
    const steps: [number, boolean][] = [
      [1, true],
      [0.8, true],
      [1, false],
      [0.8, false],
      [0.65, false],
    ]
    let body = fitBody(...steps[0])
    for (const step of steps.slice(1)) {
      if (!body.headline.overflow) break
      body = fitBody(...step)
    }
    const { venueFit, whenFit, detailsH, detailsBlock, blurbFit, blurbH, headline, maxFont } = body
    lintHeadline(a, headline, maxFont)
    if (blurb && !blurbFit) {
      a.lint?.add({
        id: 'blurb-dropped',
        level: 'info',
        message: 'The short description was left out to make room.',
      })
    }

    const total = kickerH + headline.height + detailsBlock + blurbH
    let y = zone.top + Math.max(0, (zone.height - total) / 2)

    if (kicker) {
      drawKicker(a, g, kicker, y)
      y += kickerH
    }
    setHeadlineFont(ctx, headline.fontSize)
    drawTitle(a, headline.lines, g.left, y, headline.lineHeightPx)
    y += headline.height

    if (detailsH) {
      y += 30 * g.u
      // The details hang off an accent rule.
      const textX = g.left + 30 * g.u
      ctx.fillStyle = smallTextColours(a).accentText
      ctx.fillRect(g.left, y, 8 * g.u, detailsH)
      let ty = y
      if (whenFit) {
        ctx.fillStyle = smallTextColours(a).date
        setFont(ctx, 800, whenFit.fontSize, SANS)
        drawLines(a, whenFit.lines, textX, ty, whenFit.lineHeightPx)
        ty += whenFit.height + 6 * g.u
      }
      if (venueFit) {
        ctx.fillStyle = smallTextColours(a).muted
        setFont(ctx, 600, venueFit.fontSize, SANS)
        drawLines(a, venueFit.lines, textX, ty, venueFit.lineHeightPx)
      }
      y += detailsH
    }
    if (blurbFit) {
      y += 18 * g.u
      ctx.fillStyle = smallTextColours(a).muted
      setFont(ctx, 400, blurbFit.fontSize, SERIF)
      drawLines(a, blurbFit.lines, g.left, y, blurbFit.lineHeightPx)
    }
  },
}

const quote: Template = {
  id: 'quote',
  label: 'Quote',
  fields: [
    {
      key: 'quote',
      label: 'Quote or statistic',
      kind: 'textarea',
      maxLength: 220,
      default: 'Americans from all walks of life need to work together to protect our future.',
    },
    {
      key: 'name',
      label: 'Name or source',
      kind: 'text',
      maxLength: 40,
      default: 'Volunteer name',
    },
    {
      key: 'role',
      label: 'Role or detail',
      kind: 'text',
      maxLength: 48,
      optional: true,
      default: 'People for a Pause volunteer',
    },
    { ...FOOTER_FIELDS[0], default: 'Join us' },
    { ...FOOTER_FIELDS[1], default: JOIN_URL },
    ...FOOTER_FIELDS.slice(2),
  ],
  qrLabel: 'Scan to join',
  draw(a) {
    const g = geometry(a)
    paintBackground(a)
    const zone = bodyZone(a, g)
    const { ctx, values } = a
    const compact = g.cls === 'banner'

    const name = values.name?.trim()
    const role = values.role?.trim()
    const attrH =
      name || role ? (name ? 34 * g.u * 1.3 : 0) + (role ? 28 * g.u * 1.4 : 0) + 30 * g.u : 0
    // The big opening quote mark, measured, so that the gap below it is the same in any face.
    const markSize = 240 * g.u
    setFont(ctx, 900, markSize, SANS)
    ctx.textBaseline = 'alphabetic'
    const mark = ctx.measureText('“')
    const markInk = mark.actualBoundingBoxAscent + mark.actualBoundingBoxDescent
    const markH = compact ? 0 : markInk + 34 * g.u

    const range = headlineRange(
      a,
      (g.cls === 'story' ? 96 : g.cls === 'banner' ? 64 : 84) * g.u,
      28 * g.u,
    )
    const q = fitText(measurer(ctx, 800, SANS), values.quote ?? '', {
      maxWidth: g.cw,
      maxHeight: Math.max(0, zone.height - attrH - markH),
      ...range,
      lineHeight: 1.12,
    })
    lintHeadline(a, q, range.maxFont)

    const total = markH + q.height + attrH
    let y = zone.top + Math.max(0, (zone.height - total) / 2)
    if (markH) {
      ctx.fillStyle = smallTextColours(a).accentText
      setFont(ctx, 900, markSize, SANS)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      fillText(a, '“', g.left - 6 * g.u, y + mark.actualBoundingBoxAscent)
      y += markH
    }
    setFont(ctx, 800, q.fontSize, SANS)
    drawTitle(a, q.lines, g.left, y, q.lineHeightPx)
    y += q.height

    if (attrH) {
      y += 30 * g.u
      ctx.textAlign = 'left'
      if (name) {
        setFont(ctx, 800, 34 * g.u, SANS, CAPS_TRACKING)
        ctx.fillStyle = smallTextColours(a).accentText
        ctx.textBaseline = 'top'
        fillText(a, name.toUpperCase(), g.left, y)
        y += 34 * g.u * 1.3
      }
      if (role) {
        setFont(ctx, 400, 28 * g.u, SERIF)
        ctx.fillStyle = smallTextColours(a).muted
        ctx.textBaseline = 'top'
        fillText(a, role, g.left, y)
      }
    }
  },
}

/**
 * The back of a print format, which the front brings along when asked (README, Materials): the wordmark, a title and
 * a paragraph on what PFP wants, and a big QR code with the button and the web address, which it opens. Its words
 * are the website's (peopleforapause.net).
 */
export const BACK: Template = {
  id: 'back',
  label: 'Back side',
  fields: [
    {
      key: 'headline',
      label: 'Title',
      kind: 'textarea',
      maxLength: 80,
      default: 'Superhuman AI threatens us all.',
    },
    {
      key: 'sub',
      label: 'Text',
      kind: 'textarea',
      maxLength: 320,
      default:
        'The race to build smarter-than-human AI threatens the lives of every person on Earth. The US, China, and other nations must agree to pause AI development and ban superhuman AI, before it’s too late.',
    },
    { ...FOOTER_FIELDS[0], default: 'Join us' },
    { ...FOOTER_FIELDS[1], default: JOIN_URL },
  ],
  draw(a) {
    const url = a.values.url?.trim()
    // One code, big, to the web address: the back is what people take home and scan.
    const b: DrawArgs = { ...a, qrCodes: url ? [{ label: '', url }] : [], qrSize: 'l' }
    const g = geometry(b)
    paintBackground(b)
    const zone = bodyZone(b, g)
    const { ctx } = b
    const sub = b.values.sub?.trim()
    const subReserve = sub ? zone.height * 0.5 : 0
    const range = headlineRange(b, maxHeadlineFont(g.cls, g.u) * 0.75, 34 * g.u)
    const headline = fitText(headlineMeasure(ctx), b.values.headline ?? '', {
      maxWidth: g.cw,
      maxHeight: Math.max(0, zone.height - subReserve),
      ...range,
      lineHeight: 1,
    })
    lintHeadline(b, headline, range.maxFont)
    const subFit = sub
      ? fitText(measurer(ctx, 400, SERIF), sub, {
          maxWidth: g.cw,
          maxHeight: Math.max(0, subReserve - 26 * g.u),
          maxFont: 40 * g.u,
          minFont: 22 * g.u,
          lineHeight: 1.35,
        })
      : null
    if (subFit?.overflow) lintHeadline(b, subFit, subFit.fontSize)
    const subH = subFit ? subFit.height + 26 * g.u : 0
    let y = zone.top + Math.max(0, (zone.height - headline.height - subH) / 2)
    setHeadlineFont(ctx, headline.fontSize)
    drawTitle(b, headline.lines, g.left, y, headline.lineHeightPx)
    y += headline.height
    if (subFit) {
      y += 26 * g.u
      ctx.fillStyle = smallTextColours(b).subtitle
      setFont(ctx, 400, subFit.fontSize, SERIF)
      drawLines(b, subFit.lines, g.left, y, subFit.lineHeightPx)
    }
  },
}

export const TEMPLATES: Template[] = [announcement, event, quote]
export const DEFAULT_TEMPLATE_ID = 'announcement'

export function getTemplate(id: string): Template {
  return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0]
}

/** A layout's default text. */
export function defaultValues(template: Template): Values {
  return Object.fromEntries(template.fields.map((f) => [f.key, f.default]))
}

/** The first QR code of a design: to its web address, with its layout's label. */
export function firstQrCode(template: Template, values: Values): QrCode {
  return { label: template.qrLabel ?? '', url: values.url?.trim() || JOIN_URL }
}
