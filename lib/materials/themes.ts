// Ported from PauseAI's materials maker (CC BY 4.0; README, Materials), in PFP's colors.
import { contrastOf, hexToRgb, luminance } from './contrast'

export type ThemeId = 'white' | 'navy'

/** The wordmark's two parts, "People for" and "a Pause.", as the hub's top bar has them. */
export interface WordmarkColors {
  first: string
  second: string
}

/** What a band is filled with, and what stands on it. */
export interface Band {
  fill: string
  text: string
  /** The button on the band. */
  accent: string
  onAccent: string
}

export interface Theme {
  id: ThemeId
  label: string
  bg: string
  text: string
  /** Secondary text, e.g. blurbs and footers. */
  muted: string
  /** The line below the title: on White red, for more of its red beside the navy title (README, Materials). */
  subtitle: string
  /** Fill colour for the button and rules. */
  accent: string
  /** Text colour to use on top of `accent`. */
  onAccent: string
  /** Accent colour that is safe to use as text on `bg`. */
  accentText: string
  /** An event's day and time, below its title. */
  date: string
  /**
   * A bar along the top edge, as the website has its red top bar: on White, the red in balance with the navy title
   * (README, Materials).
   */
  bar?: string
  /** The wordmark in colours that read where it stands: on `bg`, or on the band. */
  wordmark: WordmarkColors
  /**
   * Bands across the top and the foot, behind the wordmark and behind the button, web address and QR codes: the
   * website's red top bar, and the red in balance with a ground of navy (README, Materials).
   */
  band?: Band
  /**
   * Darker small-text colours for when a photo sits behind the text. A tinted photo is darker and busier than the
   * plain style colour, so colours that pass on `bg` alone can fail over it (measured by the contrast check).
   */
  onPhoto?: { muted?: string; accentText?: string; date?: string; subtitle?: string }
}

// The website's and the hub's colours (peopleforapause.net; app/globals.css). Navy and red in about equal parts,
// never black and red, which reads as radical (Matilda, 2026-11-27).
export const NAVY = '#173a8f'
export const RED = '#d7263d'
/** Red lightened until it reads as small text on navy (4.7:1), as the website's accent-light. */
const RED_LIGHT = '#ff8e9b'
export const INK = '#1b2232'
export const PAPER = '#FFFFFF'
/** The hub's muted text, and a darker one for over a photo. */
export const MUTED = '#5a6172'
const MUTED_ON_PHOTO = '#343a48'

export const THEMES: Theme[] = [
  {
    id: 'white',
    label: 'White',
    bg: PAPER,
    text: NAVY,
    bar: RED,
    muted: MUTED,
    subtitle: RED,
    accent: RED,
    onAccent: PAPER,
    accentText: RED,
    date: RED,
    wordmark: { first: NAVY, second: RED },
    // Red reads on plain white only, so small text and the date turn to navy over a photo.
    onPhoto: { muted: MUTED_ON_PHOTO, accentText: NAVY, date: NAVY, subtitle: NAVY },
  },
  {
    id: 'navy',
    label: 'Navy',
    bg: NAVY,
    text: PAPER,
    muted: '#d3dbf0',
    subtitle: '#d3dbf0',
    accent: RED,
    onAccent: PAPER,
    accentText: RED_LIGHT,
    date: PAPER,
    // On the red band: the website's red top bar has its name in white.
    wordmark: { first: PAPER, second: PAPER },
    band: { fill: RED, text: PAPER, accent: PAPER, onAccent: RED },
  },
]

export const DEFAULT_THEME_ID: ThemeId = 'white'

/** The wordmark drawn straight onto an untinted photo: light lettering, which reads on most photos with a shadow. */
export const CLEAR_PHOTO_WORDMARK: WordmarkColors = { first: PAPER, second: RED_LIGHT }

export function getTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES.find((t) => t.id === DEFAULT_THEME_ID)!
}

/** WCAG contrast ratio between two "#rrggbb" colours. */
export function contrastRatio(a: string, b: string): number {
  return contrastOf(luminance(hexToRgb(a) ?? [0, 0, 0]), luminance(hexToRgb(b) ?? [0, 0, 0]))
}
