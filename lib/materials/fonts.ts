// Ported from PauseAI's materials maker (CC BY 4.0; README, Materials): its canvasFonts.ts, with the hub's
// own typefaces in place of PauseAI's.

/**
 * The two typefaces the designs are drawn in: the website's and the hub's (public/fonts/, which
 * app/layout.tsx gives the pages under names of its own), Schibsted Grotesk for headings, buttons
 * and links, Source Serif 4 for running text, as on peopleforapause.net. Both are variable fonts:
 * one file each holds every weight. A canvas draws text in a font only once it has loaded (until
 * then in a fallback), so a tool loads them before it draws (`loadFonts`).
 */
export const SANS_FAMILY = 'PFP Grotesk'
export const SERIF_FAMILY = 'PFP Serif'

/** Where each family's file is served (public/fonts/), and the weights it holds. */
const FILES: Record<string, { url: string; weight: string }> = {
  [SANS_FAMILY]: { url: '/fonts/schibsted-grotesk.woff2', weight: '400 900' },
  [SERIF_FAMILY]: { url: '/fonts/source-serif-4.woff2', weight: '200 900' },
}

/** Font stacks for a canvas's `font`, with fallbacks for the moment before the fonts load. */
export const SANS = `"${SANS_FAMILY}", "Helvetica Neue", Arial, sans-serif`
export const SERIF = `"${SERIF_FAMILY}", Georgia, "Times New Roman", serif`

let loading: Promise<void> | null = null

/** Browser only: adds both faces to the page, once, and resolves when they have loaded. */
export function loadFonts(): Promise<void> {
  if (!loading) {
    loading = (async () => {
      const faces = Object.entries(FILES).map(
        ([family, { url, weight }]) =>
          new FontFace(family, `url("${url}") format("woff2")`, { weight, display: 'block' }),
      )
      for (const face of faces) document.fonts.add(face)
      await Promise.all(faces.map((face) => face.load()))
    })()
    // Let a later call try again (a network blip, say).
    loading.catch(() => (loading = null))
  }
  return loading
}

const inlined = new Map<string, Promise<string>>()

/**
 * Browser only: the @font-face rule of `family` with its file inlined, for an SVG that keeps its
 * font wherever it is opened (the QR code generator's). Fetched once.
 */
export function inlineFontCss(family: string): Promise<string> {
  let rule = inlined.get(family)
  if (!rule) {
    const { url, weight } = FILES[family]
    rule = (async () => {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`Could not load ${url}`)
      const bytes = new Uint8Array(await res.arrayBuffer())
      let binary = ''
      for (let i = 0; i < bytes.length; i += 0x8000)
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      return `@font-face{font-family:"${family}";font-weight:${weight};src:url(data:font/woff2;base64,${btoa(binary)}) format("woff2");}`
    })()
    rule.catch(() => inlined.delete(family))
    inlined.set(family, rule)
  }
  return rule
}
