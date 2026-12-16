// Ported from PauseAI's materials maker (CC BY 4.0; README, Materials).
import { describe, expect, it } from 'vitest'
import {
  CARD_FIELDS,
  CARD_SIDES,
  cardBox,
  cardDefaults,
  cardMissing,
  emailParts,
  isEmail,
  layoutCardFace,
  MIN_CARD_PT,
  SAFE_MM,
  TEXT_ASCENT,
  TEXT_DESCENT,
  type CardFace,
  type CardItem,
  type CardMeasure,
} from './businessCards'
import { cardFontCss } from './cardFonts'
import { SANS_FAMILY, SERIF_FAMILY } from './fonts'
import { CARD_FORMAT, renderSize } from './formats'
import { JOIN_URL, type Values } from './templates'

// The grotesk's bold is narrower than the serif, so the fake widths roughly follow the real faces.
const WIDTH: Record<string, number> = {
  display: 0.5,
  bodyLight: 0.5,
  link: 0.52,
}
const fakeMeasure: CardMeasure = (text, size, font) => text.length * size * WIDTH[font]
/** The wordmark's width over its height, about what the browser draws (wordmark.ts). */
const LOGO_ASPECT = 9.3

const layout = (face: CardFace, box: ReturnType<typeof cardBox>, values: Values, m = fakeMeasure) =>
  layoutCardFace(face, box, values, m, LOGO_ASPECT)

const FACES: CardFace[] = CARD_SIDES.map((side) => side.face)

const LONG: Values = {
  firstName: 'Maximiliana-Alexandra',
  lastName: 'Vanderbilt-Wolfeschlegelsteinhausen',
  title: 'National Coordinator for Policy, Lobbying and Volunteer Outreach',
  emailAbove: 'Write to me any time, day or night, at this address',
  email: 'maximiliana.vanderbilt-wolfeschlegelsteinhausen@peopleforapause.net',
  emailBelow: 'to connect in Greater Asheville and the Mountains',
  phone: '+1 (828) 555-0142 ext. 12345',
  qrHeading: 'Join People for a Pause today, please',
  qr: 'https://peopleforapause.net/join',
}

const FILLED: Values = {
  ...cardDefaults(),
  firstName: 'Jordan',
  lastName: 'Whitfield',
  title: 'Group lead',
  email: 'jordan@peopleforapause.net',
  emailBelow: 'to connect in the Asheville area',
}

const EMPTY: Values = cardDefaults()

/** The organisation's card: no name, and its own words around the email. */
const ORG: Values = {
  ...cardDefaults(),
  title: 'For a global pause on superhuman AI',
  emailAbove: 'Email us at',
  email: 'hello@peopleforapause.net',
  emailBelow: '',
}

/** A plain contact block: no sentence around a long email, and a phone number. */
const PLAIN: Values = {
  ...FILLED,
  emailAbove: '',
  emailBelow: '',
  email: 'maximiliana.vanderbilt@peopleforapause.net',
  phone: '+1 (212) 555-0199',
}

const textsOf = (items: CardItem[]) => items.flatMap((i) => (i.kind === 'text' ? [i.text] : []))

function boxFor(bleed = true) {
  return cardBox(CARD_FORMAT, renderSize(CARD_FORMAT, { bleed }))
}

/** Where an item's ink lands, using the same fake measure. */
function extent(item: CardItem): { x0: number; y0: number; x1: number; y1: number } | null {
  switch (item.kind) {
    case 'text': {
      const w = Math.min(fakeMeasure(item.text, item.size, item.font), item.maxWidth ?? Infinity)
      return {
        x0: item.x,
        x1: item.x + w,
        y0: item.y - item.size * TEXT_ASCENT,
        y1: item.y + item.size * TEXT_DESCENT,
      }
    }
    case 'logo':
      return { x0: item.x, x1: item.x + item.w, y0: item.y, y1: item.y + item.h }
    case 'qr':
      return { x0: item.x, x1: item.x + item.size, y0: item.y, y1: item.y + item.size }
    default:
      // Backgrounds and the faded mark run into the bleed on purpose.
      return null
  }
}

describe('the business card', () => {
  it('is US size, 3.5 × 2 in', () => {
    expect([CARD_FORMAT.widthMm, CARD_FORMAT.heightMm]).toEqual([88.9, 50.8])
  })

  it('prints at 300 dpi with ⅛ in of bleed on each edge', () => {
    expect(renderSize(CARD_FORMAT, { bleed: true })).toEqual({
      width: 1125,
      height: 675,
      bleedPx: 38,
      dpi: 300,
    })
  })
})

describe('card fields', () => {
  it('have unique keys and defaults within their limits', () => {
    const keys = CARD_FIELDS.map((f) => f.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const f of CARD_FIELDS)
      if (f.maxLength) expect(f.default.length).toBeLessThanOrEqual(f.maxLength)
  })

  it('print side 1 (name) then side 2 (connect)', () => {
    expect(FACES).toEqual(['name', 'connect'])
  })

  // A field no side reads would sit in the form doing nothing.
  it.each(CARD_FIELDS.map((f) => f.key))('prints the %s field on one of the sides', (key) => {
    const box = boxFor()
    const out = (values: Values) =>
      JSON.stringify(FACES.map((face) => layout(face, box, values).items))
    expect(out({ ...FILLED, [key]: `${FILLED[key] || 'x'}changed` })).not.toEqual(out(FILLED))
  })

  it("default the QR code to the website's signup, as the other designs' buttons do", () => {
    expect(cardDefaults().qr).toBe(JOIN_URL)
  })

  it('start with the details blank, and the sentence around the email', () => {
    expect(EMPTY).toMatchObject({
      firstName: '',
      lastName: '',
      title: '',
      emailAbove: 'Email me at',
      email: '',
      emailBelow: 'to connect',
      phone: '',
    })
  })
})

describe('emailParts', () => {
  it.each([
    ['', { local: '', domain: '' }],
    ['jordan', { local: 'jordan', domain: '' }],
    ['  jordan@peopleforapause.net ', { local: 'jordan', domain: '@peopleforapause.net' }],
    ['sam@pfp-dc.org', { local: 'sam', domain: '@pfp-dc.org' }],
  ])('splits %j', (email, parts) => {
    expect(emailParts(email)).toEqual(parts)
  })
})

describe('isEmail', () => {
  it.each([
    'jordan@peopleforapause.net',
    'anne@pfp.example',
    'sam@pfp-dc.org',
    'me.too+cards@gmail.com',
  ])('accepts %s, whatever the domain', (email) => expect(isEmail(email)).toBe(true))

  it.each(['', 'jordan', 'jordan@', '@peopleforapause.net', 'jordan@pfp', 'jor dan@pfp.org'])(
    'rejects %j',
    (email) => expect(isEmail(email)).toBe(false),
  )
})

describe('cardMissing', () => {
  it('asks for an email address alone before download', () => {
    expect(cardMissing(EMPTY)).toBe('To download, add an email address.')
    expect(cardMissing({ ...FILLED, email: 'jordan' })).toBe(
      'To download, add a full email address, like name@peopleforapause.net.',
    )
  })

  it('lets a card with an email download, everything else being optional', () => {
    expect(cardMissing(FILLED)).toBeNull()
    expect(cardMissing(ORG)).toBeNull()
    const bare = Object.fromEntries(CARD_FIELDS.map((f) => [f.key, '']))
    expect(cardMissing({ ...bare, email: 'hello@peopleforapause.net' })).toBeNull()
  })
})

describe('cards', () => {
  const box = boxFor()
  const inset = SAFE_MM * box.pxPerMm
  const safe = {
    left: box.bleedPx + inset,
    top: box.bleedPx + inset,
    right: box.width - box.bleedPx - inset,
    bottom: box.height - box.bleedPx - inset,
  }
  const minFont = MIN_CARD_PT * (25.4 / 72) * box.pxPerMm

  describe.each([
    ['blank', EMPTY],
    ['filled', FILLED],
    ['very long', LONG],
    ["the organisation's", ORG],
    ['plain', PLAIN],
  ])('with %s details', (_, values) => {
    it.each(FACES)('keeps everything on the %s side inside the crop-safe area', (face) => {
      const { items } = layout(face, box, values)
      for (const item of items) {
        const e = extent(item)
        if (!e) continue
        const label = item.kind === 'text' ? item.text : item.kind
        expect(e.x0, label).toBeGreaterThanOrEqual(safe.left - 0.5)
        expect(e.x1, label).toBeLessThanOrEqual(safe.right + 0.5)
        expect(e.y0, label).toBeGreaterThanOrEqual(safe.top - 0.5)
        expect(e.y1, label).toBeLessThanOrEqual(safe.bottom + 0.5)
      }
    })

    it.each(FACES)('never prints text on the %s side below the smallest size', (face) => {
      const { items } = layout(face, box, values)
      for (const item of items) {
        if (item.kind === 'text')
          expect(item.size, item.text).toBeGreaterThanOrEqual(minFont - 0.01)
      }
    })

    it('keeps the Connect text clear of the QR panel', () => {
      const { items } = layout('connect', box, values)
      const panel = items.find((i) => i.kind === 'rect' && i.fill === '#FFFFFF')
      if (panel?.kind !== 'rect') throw new Error('no QR panel')
      const qr = items.find((i) => i.kind === 'qr')
      if (qr?.kind === 'qr') expect(qr.x).toBeGreaterThanOrEqual(panel.x)
      for (const item of items) {
        const e = extent(item)
        // The heading above the code and the address under it are in the panel; everything else stays left of it.
        if (item.kind !== 'text' || !e || e.x0 >= panel.x) continue
        expect(e.x1, item.text).toBeLessThanOrEqual(panel.x)
      }
    })
  })

  /** The navy side's lines: the text left of the QR panel, below the bar. */
  const navyLines = (values: Values) => {
    const { items } = layout('connect', box, values)
    const panel = items.find((i) => i.kind === 'rect' && i.fill === '#FFFFFF')
    if (panel?.kind !== 'rect') throw new Error('no QR panel')
    return items.flatMap((i) =>
      i.kind === 'text' && i.x < panel.x && i.size > 0 && i.text !== ' ' ? [i] : [],
    )
  }

  it('prints the email the volunteer typed, on any domain, with the lines above and below it', () => {
    const texts = (values: Values) => navyLines(values).map((i) => i.text)
    expect(texts(FILLED)).toEqual([
      'Email me at',
      'jordan@peopleforapause.net',
      'to connect in the',
      'Asheville area',
    ])
    const other = texts({ ...FILLED, email: 'anne@pfp.example' })
    expect(other).toContain('anne@pfp.example')
    expect(other.join(' ')).not.toContain('peopleforapause.net')
  })

  it('prints whatever is typed above and below the email, and nothing where they are empty', () => {
    expect(navyLines(ORG).map((i) => i.text)).toEqual(['Email us at', 'hello@peopleforapause.net'])
    const plain = { ...FILLED, emailAbove: '', emailBelow: '' }
    expect(navyLines(plain).map((i) => i.text)).toEqual(['jordan@peopleforapause.net'])
  })

  it('wraps a long line above or below the email evenly, with no word left alone', () => {
    const lines = navyLines(FILLED).map((i) => i.text)
    expect(lines.slice(-2)).toEqual(['to connect in the', 'Asheville area'])
  })

  it.each([
    ['filled', FILLED],
    ['very long', LONG],
    ["the organisation's", ORG],
    ['plain', PLAIN],
  ])("prints the navy side's lines with %s details in one size", (_, values) => {
    const sizes = new Set(navyLines(values).map((i) => i.size))
    expect(sizes.size).toBe(1)
  })

  it('sets the phone number a little apart below the email', () => {
    const lines = navyLines(PLAIN)
    const phone = lines.find((i) => i.text === PLAIN.phone)
    const above = lines[lines.indexOf(phone!) - 1]
    expect(above.text).toBe('@peopleforapause.net')
    // Half a line more than the lines above it are apart.
    expect(phone!.y - above.y).toBeGreaterThan(above.size * 1.5 * 1.25)
  })

  it.each([
    'firstname.lastname@peopleforapause.net',
    'christopher.montgomery-wellington@pfp-dc.org',
    'a.very.long.personal.address.for.cards@some-long-provider-name.example.org',
  ])('fits the long address %s inside the card', (email) => {
    const { items } = layout('connect', box, { ...FILLED, email })
    const printed = items.flatMap((i) => (i.kind === 'text' ? [i.text] : [])).join('')
    expect(printed).toContain(email)
    for (const item of items) {
      const e = extent(item)
      if (!e) continue
      expect(e.x0).toBeGreaterThanOrEqual(safe.left - 0.5)
      expect(e.x1).toBeLessThanOrEqual(safe.right + 0.5)
      expect(e.y1).toBeLessThanOrEqual(safe.bottom + 0.5)
      if (item.kind === 'text') expect(item.size).toBeGreaterThanOrEqual(minFont - 0.01)
    }
  })

  it('keeps an email on one line as long as it fits at the smallest size', () => {
    for (const email of ['felix@peopleforapause.net', 'organizing@peopleforapause.net']) {
      const lines = navyLines({ ...FILLED, email }).map((i) => i.text)
      expect(lines).toContain(email)
    }
  })

  it('breaks an email too long for one line before the @', () => {
    const { items } = layout('connect', box, LONG)
    const local = items.find((i) => i.kind === 'text' && LONG.email.startsWith(i.text + '@'))
    const domain = items.find((i) => i.kind === 'text' && i.text === '@peopleforapause.net')
    expect(local?.kind === 'text' && domain?.kind === 'text' && domain.y > local.y).toBe(true)
  })

  it('draws the QR code with the link it was given', () => {
    const { items } = layout('connect', box, FILLED)
    expect(items).toContainEqual(expect.objectContaining({ kind: 'qr', url: JOIN_URL }))
    // Big enough to scan easily: well over 2 cm.
    const qr = items.find((i) => i.kind === 'qr')
    expect(qr?.kind === 'qr' && qr.size / box.pxPerMm).toBeGreaterThan(30)
  })

  it('sets the heading over the QR code on the middle line of the wordmark beside it', () => {
    const { items } = layout('connect', box, FILLED)
    const logo = items.find((i) => i.kind === 'logo')
    const heading = items.find((i) => i.kind === 'text' && i.text === 'Join us')
    const e = heading && extent(heading)
    if (logo?.kind !== 'logo' || !e) throw new Error('no wordmark or heading')
    const offMm = Math.abs((e.y0 + e.y1) / 2 - (logo.y + logo.h / 2)) / box.pxPerMm
    expect(offMm).toBeLessThan(0.1)
  })

  it('prints the address the code opens under it, as the designs print one', () => {
    const under = (qr: string) => {
      const { items } = layout('connect', box, { ...FILLED, qr })
      const code = items.find((i) => i.kind === 'qr')
      const caption = items.find((i) => i.kind === 'text' && i.font === 'link')
      if (code?.kind !== 'qr' || caption?.kind !== 'text') throw new Error('no code or address')
      expect(caption.y).toBeGreaterThan(code.y + code.size)
      return caption.text
    }
    expect(under(JOIN_URL)).toBe('peopleforapause.net/join')
    expect(under('https://www.peopleforapause.net/events/')).toBe('peopleforapause.net/events')
  })

  it('leaves the QR code and its address out, and says so, when there is no link', () => {
    const { items, issues } = layout('connect', box, { ...FILLED, qr: '' })
    expect(items.some((i) => i.kind === 'qr')).toBe(false)
    expect(items.some((i) => i.kind === 'text' && i.font === 'link')).toBe(false)
    expect(issues.map((i) => i.id)).toContain('card-no-qr')
  })

  it('prints the name in one weight, bold, and the title in the serif', () => {
    const { items } = layout('name', box, FILLED)
    expect(items).toContainEqual(
      expect.objectContaining({ text: 'Jordan Whitfield', font: 'display' }),
    )
    expect(items).toContainEqual(expect.objectContaining({ text: 'Group lead', font: 'bodyLight' }))
    const long = layout('name', box, LONG).items
    const fonts = (text: string) =>
      long.flatMap((i) => (i.kind === 'text' && i.text === text ? [i.font] : []))
    expect([...fonts(LONG.firstName), ...fonts(LONG.lastName)]).toEqual(['display', 'display'])
  })

  it.each([
    ['filled', FILLED],
    ["the organisation's", ORG],
    ['plain', PLAIN],
  ])("centres each column's content on side 2 within that column, with %s details", (_, values) => {
    const { items } = layout('connect', box, values)
    const panel = items.find((i) => i.kind === 'rect' && i.fill === '#FFFFFF')
    if (panel?.kind !== 'rect') throw new Error('no QR panel')
    // The columns as they are cut: the navy from the trim to the panel, the panel from there to the trim.
    const navyMiddle = (box.bleedPx + panel.x) / 2
    const panelMiddle = (panel.x + box.width - box.bleedPx) / 2
    const placed = items.flatMap((i) => {
      const e = extent(i)
      return e && !(i.kind === 'text' && i.text === ' ') ? [{ item: i, e }] : []
    })
    expect(placed.length).toBeGreaterThan(4)
    for (const { item, e } of placed) {
      const label = item.kind === 'text' ? item.text : item.kind
      const middle = e.x0 < panel.x ? navyMiddle : panelMiddle
      expect(Math.abs((e.x0 + e.x1) / 2 - middle) / box.pxPerMm, label).toBeLessThan(0.05)
    }
  })

  it('prints the email once, on side 2, so it never repeats', () => {
    const texts = (face: CardFace) =>
      layout(face, box, FILLED).items.flatMap((i) => (i.kind === 'text' ? [i.text] : []))
    expect(texts('name').some((t) => t.includes('@'))).toBe(false)
    expect(texts('connect').join('')).toContain('jordan@peopleforapause.net')
  })

  it("is the organisation's card without a name: no bar, and the wordmark bigger, in the middle", () => {
    const logoOf = (values: Values) => {
      const logo = layout('name', box, values).items.find((i) => i.kind === 'logo')
      if (logo?.kind !== 'logo') throw new Error('no wordmark')
      return logo
    }
    const { items } = layout('name', box, EMPTY)
    expect(items.map((i) => i.kind)).toEqual(['rect', 'logo'])
    const org = logoOf(EMPTY)
    expect(org.w).toBeGreaterThan(logoOf(FILLED).w * 1.3)
    expect(org.x + org.w / 2).toBeCloseTo(box.width / 2)
    expect(org.y + org.h / 2).toBeCloseTo(box.height / 2)
  })

  it("prints the title below the organisation's wordmark, in the middle", () => {
    const { items } = layout('name', box, ORG)
    const logo = items.find((i) => i.kind === 'logo')
    const title = items.find((i) => i.kind === 'text' && i.text === ORG.title)
    if (logo?.kind !== 'logo' || title?.kind !== 'text') throw new Error('no wordmark or title')
    expect(title.y).toBeGreaterThan(logo.y + logo.h)
    expect(title.x + fakeMeasure(title.text, title.size, title.font) / 2).toBeCloseTo(box.width / 2)
  })

  it('breaks a long name onto two lines rather than shrinking it a long way', () => {
    const { items } = layout('name', box, LONG)
    const first = items.find((i) => i.kind === 'text' && i.text === LONG.firstName)
    const last = items.find((i) => i.kind === 'text' && i.text === LONG.lastName)
    expect(first?.kind === 'text' && last?.kind === 'text' && last.y > first.y).toBe(true)
  })

  it('warns when text has to be squeezed', () => {
    const { issues } = layout('connect', box, LONG)
    expect(issues.some((i) => i.id.startsWith('card-long'))).toBe(true)
    expect(layout('connect', box, FILLED).issues).toEqual([])
    expect(layout('name', box, FILLED).issues).toEqual([])
  })

  it("doesn't squeeze text that fits, though browsers measure tiny text roughly", () => {
    // Like a browser's canvas, which measures text at a pixel or two narrower than it draws it.
    const rough: CardMeasure = (text, size, font) =>
      fakeMeasure(text, size, font) * (size < 4 ? 0.8 : 1)
    for (const face of FACES) {
      const { items, issues } = layout(face, box, FILLED, rough)
      expect(issues, face).toEqual([])
      expect(items.filter((i) => i.kind === 'text' && i.maxWidth !== undefined)).toEqual([])
    }
  })

  it('leaves out a blank title', () => {
    expect(textsOf(layout('name', box, { ...FILLED, title: '' }).items)).toEqual([
      'Jordan Whitfield',
    ])
    expect(textsOf(layout('name', box, EMPTY).items)).toEqual([])
  })

  it('warns about a QR link that is not a web address, or too long to scan', () => {
    const ids = (qr: string) => layout('connect', box, { ...FILLED, qr }).issues.map((i) => i.id)
    expect(ids('peopleforapause org')).toContain('card-qr-link')
    expect(ids(`peopleforapause.net/${'ж'.repeat(120)}`)).toContain('card-qr-long')
    // Short enough to encode, but its dots would be too small at the size the card has for the code.
    expect(ids(`peopleforapause.net/${'a'.repeat(150)}`)).toContain('card-qr-long')
    expect(ids(JOIN_URL)).toEqual([])
  })

  it('lays the preview out the same way at a smaller scale', () => {
    const small = cardBox(CARD_FORMAT, renderSize(CARD_FORMAT, { bleed: false }), 0.5)
    const { items } = layout('name', small, FILLED)
    const name = items.find((i) => i.kind === 'text' && i.text === 'Jordan Whitfield')
    expect(name?.kind === 'text' && name.x).toBeGreaterThanOrEqual(SAFE_MM * small.pxPerMm)
  })
})

describe('card fonts', () => {
  // Canvas text in a face that isn't loaded is drawn in a fallback: every face is one of the two fonts.ts loads.
  it.each(['display', 'bodyLight', 'link'] as const)('draws %s text in a loaded face', (font) => {
    const css = cardFontCss(font, 10)
    expect(css.includes(`"${SANS_FAMILY}"`) || css.includes(`"${SERIF_FAMILY}"`)).toBe(true)
  })
})
