import { describe, expect, it } from 'vitest'
import { lineOf } from './markdown'

describe('lineOf', () => {
  it('is the first paragraph of a description', () => {
    expect(lineOf('\n One line.\nStill the first.\n \nThe second paragraph.')).toBe(
      'One line.\nStill the first.',
    )
    expect(lineOf('One line.  \nThe next.')).toBe('One line.\nThe next.')
    expect(lineOf('')).toBe('')
  })

  it('passes a heading, typed with the space after its hashes or without', () => {
    expect(lineOf('## About the team\n\nHelps volunteers.\n\n## More')).toBe('Helps volunteers.')
    expect(lineOf('##About the team\nHelps volunteers.')).toBe('Helps volunteers.')
    expect(lineOf('# One\n\n### Two\n\nWords.')).toBe('Words.')
    expect(lineOf('## About the team')).toBe('')
  })

  it('shows the words alone of what is bold, italic, struck or code', () => {
    expect(lineOf('**Two *new* rallies**, _one_ in `DC`, ~~three~~ soon.')).toBe(
      'Two new rallies, one in DC, three soon.',
    )
    // What is none of these stays as it was typed.
    expect(lineOf('5 * 3, snake_case, a*b and 2 ** 3')).toBe('5 * 3, snake_case, a*b and 2 ** 3')
  })

  it('shows a list’s lines without their bullets, and raw HTML as the text it is', () => {
    expect(lineOf('- **When:** Thursday\n- **Where:** the library\n\nCome by.')).toBe(
      'When: Thursday\nWhere: the library',
    )
    expect(lineOf('Bring <b>water</b> & a hat.')).toBe('Bring <b>water</b> & a hat.')
  })

  it('shows a markdown link as its words alone', () => {
    expect(
      lineOf('Our other local project, [Set Up a Table in Your Town](/s/set-up-a-table), is one.'),
    ).toBe('Our other local project, Set Up a Table in Your Town, is one.')
    expect(
      lineOf('[One](https://a.example/x_(y)) and [two](/teams "Teams"), ![a map](/m.png).'),
    ).toBe('One and two, a map.')
    // What is no link stays as it was typed.
    expect(lineOf('See [1] (above), [the list] and a(b).')).toBe(
      'See [1] (above), [the list] and a(b).',
    )
  })

  it('passes a paragraph that leaves nothing, a picture without a description (rule 68)', () => {
    const picture = '![](/api/pictures/aPictureOfTheHub_12345)'
    expect(lineOf(`${picture}\n\n${picture}\n\nCome to the rally.\n\nMore.`)).toBe(
      'Come to the rally.',
    )
    expect(lineOf(picture)).toBe('')
  })

  it('passes a video’s line, which its page shows as a player', () => {
    expect(lineOf('[Our briefing](https://youtu.be/udDZDFlZW8U)\n\nWe write and publish.')).toBe(
      'We write and publish.',
    )
    expect(lineOf('Watch this first:\nhttps://vimeo.com/76979871\nThen come back.')).toBe(
      'Watch this first:\nThen come back.',
    )
    // A link within a line is no player: its words stay.
    expect(lineOf('See [the briefing](https://youtu.be/udDZDFlZW8U) first.')).toBe(
      'See the briefing first.',
    )
  })

  it('reads a long text once, and gives no line of one that cannot be read', () => {
    const started = Date.now()
    expect(lineOf('[a]('.repeat(200_000))).toHaveLength(800_000)
    expect(lineOf(`${'['.repeat(400_000)}a](b)`)).toBe(`${'['.repeat(399_999)}a`)
    expect(lineOf(`[a](${'(b)'.repeat(200_000)}`)).toHaveLength(600_004)
    expect(lineOf('**a '.repeat(200_000)).length).toBeGreaterThan(700_000)
    expect(typeof lineOf(`${'> '.repeat(400_000)}a`)).toBe('string')
    expect(Date.now() - started).toBeLessThan(4000)
  })
})
