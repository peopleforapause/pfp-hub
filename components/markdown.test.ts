import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Markdown } from './markdown'

const html = (text: string) => renderToStaticMarkup(createElement(Markdown, null, text))

// The texts of streams, groups and steps are written by leads and shown to every volunteer:
// whatever a text holds, the page gets text, a few elements and safe links, never script.
describe('Markdown', () => {
  it('renders paragraphs, emphasis, lists and headings below the page’s own', () => {
    const out = html('# Title\n\nSome **bold** text.\n\n1. One\n2. Two\n\n- A\n- B')

    expect(out).toContain('<h3')
    expect(out).not.toContain('<h1')
    expect(out).toContain('<p>Some <strong>bold</strong> text.</p>')
    expect(out).toMatch(/<ol[^>]*><li>One<\/li><li>Two<\/li><\/ol>/)
    expect(out).toContain('<ul><li>A</li><li>B</li></ul>')
  })

  it('reads a heading typed without the space after its hashes (Matilda, 2026-12-12)', () => {
    expect(html('##Press\n- Op-eds\n\n#Team\n\n###Roles\nMany.')).toBe(
      '<div class="prose"><h3>Press</h3><ul><li>Op-eds</li></ul><h3>Team</h3><h4>Roles</h4><p>Many.</p></div>',
    )
    // A number and a hashtag within a line are none, nor is a hashtag typed with a backslash.
    expect(html('We are #1, says #PauseAI.')).toContain('<p>We are #1, says #PauseAI.</p>')
    expect(html('\\#PauseAI #StopAI')).toContain('<p>#PauseAI #StopAI</p>')
  })

  it('wraps a single line too', () => {
    expect(html('One line.')).toBe('<div class="prose"><p>One line.</p></div>')
  })

  it('opens a link to the web in a new tab, written or bare', () => {
    const out = html('[The tool](https://act.controlai.org/) and https://example.org/page')

    expect(out).toContain(
      '<a href="https://act.controlai.org/" target="_blank" rel="noopener noreferrer">The tool',
    )
    expect(out).toContain('<a href="https://example.org/page" target="_blank"')
  })

  it('links a page of the hub and an email address', () => {
    expect(html('[Getting started](/s/getting-started)')).toContain('href="/s/getting-started"')
    expect(html('[Step 2](/s/town-halls/2)')).toContain('href="/s/town-halls/2"')
    expect(html('[Your hub](/)')).toContain('href="/"')
    expect(html('[Write us](mailto:hello@peopleforapause.org)')).toContain(
      'href="mailto:hello@peopleforapause.org"',
    )
  })

  it('links nothing else: the words stay, the link goes', () => {
    for (const target of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      '//evil.example/path',
      '/..//evil.example/path',
      '/./evil.example',
      '/s//evil.example',
      '/%2F/evil.example',
      'ftp://example.org/file',
    ]) {
      const out = html(`[click me](${target})`)
      expect(out).toContain('click me')
      expect(out).not.toContain('<a')
      expect(out).not.toContain('href')
    }
    // A backslash, which a browser may read as a slash.
    expect(html('[click me](/\\evil.example)')).not.toContain('<a')
  })

  it('shows raw HTML as the text it is', () => {
    const out = html(
      'Hello <script>alert(1)</script> <img src=x onerror=alert(1)> <b onclick="x()">bold</b>\n\n<iframe src="https://evil.example"></iframe>',
    )

    // No element but the paragraphs, a link and its mark; no attribute that runs anything.
    expect(
      out.match(/<[a-z]+/g)?.filter((tag) => !['<div', '<p', '<a', '<svg', '<path'].includes(tag)),
    ).toEqual([])
    expect(out).not.toMatch(/<[a-z][^>]*\son\w+=/i)
    expect(out).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  })

  it('loads no image but a picture of the hub’s: its description stands instead', () => {
    for (const src of [
      'https://example.org/photo.jpg',
      '/photos/dc-crowd-wide.jpg',
      '/api/pictures/aPictureOfTheHub_12345?x',
      'https://hub.peopleforapause.org/api/pictures/aPictureOfTheHub_12345',
    ]) {
      const out = html(`![A group photo](${src})`)
      expect(out, src).not.toContain('<img')
      expect(out).toContain('A group photo')
    }
  })

  it('shows a picture of the hub’s (rule 68), by its address and description alone', () => {
    expect(html('![](/api/pictures/aPictureOfTheHub_12345)\n\nCome along.')).toBe(
      '<div class="prose"><p><img src="/api/pictures/aPictureOfTheHub_12345" alt="" loading="lazy"/></p><p>Come along.</p></div>',
    )
    expect(
      html('![Our rally](/api/pictures/aPictureOfTheHub_12345 "A title"){onerror=alert(1)}'),
    ).toContain('<img src="/api/pictures/aPictureOfTheHub_12345" alt="Our rally" loading="lazy"/>')
  })

  // The vault's item "let project and team leads add an onboarding video to their hub page".
  it('shows a link to a video alone on its line as a card that loads nothing before Play', () => {
    const out = html('[Our briefing](https://www.youtube.com/watch?v=udDZDFlZW8U&si=Ab12)')

    // As the server sends it, and as it stays without scripts: a link that opens the video in a
    // new tab, with its title and its service. No frame, no picture, nothing of YouTube's.
    expect(out).toMatch(
      /^<div class="prose"><a href="https:\/\/youtu.be\/udDZDFlZW8U" target="_blank" rel="noopener noreferrer" class="[^"]*" data-testid="video">/,
    )
    expect(out).toContain('<span class="sr-only">Play: </span>Our briefing</span>')
    expect(out).toContain('</svg>YouTube<svg')
    expect(out).not.toMatch(/<iframe|<img|youtube-nocookie|<p>/)
    // A bare link has no title: the service's name says what it is.
    const bare = html('https://www.loom.com/share/e5b8c04bca094dd8a5507925ab887002')
    expect(bare).toMatch(/<span class="sr-only">Play: <\/span><svg[^]*?<\/svg>Loom<svg/)
    expect(bare).not.toContain('data-testid="video-title"')
    expect(html('www.youtube.com/watch?v=udDZDFlZW8U')).not.toContain('data-testid="video-title"')
  })

  it('splits a paragraph at a video’s line, and keeps its other lines and their breaks', () => {
    const out = html(
      'Watch this first:\nhttps://vimeo.com/76979871  \nThen *come* back.  \nAnd more.\n\nThe end.',
    )

    expect(out).toMatch(
      /^<div class="prose"><p>Watch this first:<\/p><a href="https:\/\/vimeo.com\/76979871"[^]*<\/a><p>Then <em>come<\/em> back.<br\/>And more.<\/p><p>The end.<\/p><\/div>$/,
    )
  })

  it('leaves every other link a link: within a line, in a list or a quote, and to any other site', () => {
    for (const text of [
      'See https://youtu.be/udDZDFlZW8U for more.',
      '- https://youtu.be/udDZDFlZW8U',
      '1. One\n\n   https://youtu.be/udDZDFlZW8U',
      '> https://youtu.be/udDZDFlZW8U',
      '| a |\n|---|\n| https://youtu.be/udDZDFlZW8U |',
      '**[Bold](https://youtu.be/udDZDFlZW8U)**',
      'https://drive.google.com/file/d/1AbCdEfGh/view',
      'https://us02web.zoom.us/rec/share/AbCdEf',
    ]) {
      const out = html(text)
      expect(out, text).not.toContain('data-testid="video"')
      expect(out, text).toMatch(
        /<a href="https:\/\/[^"]+" target="_blank" rel="noopener noreferrer">/,
      )
    }
  })

  it('gives an element nothing a writer set: not what follows a code block’s language', () => {
    // The library makes attributes of <code> of these: a style of the writer's own on the
    // page, and with a lower-case `style` a page that fails to render.
    for (const opening of [
      '~~~x STYLE="position:fixed;inset:0;background:url(https://evil.example/seen)"',
      '```js style="color:red"',
      '```js style=""',
      '```js title="a" data-x="1" class="k" id="steps" onclick="x()"',
    ]) {
      const fence = opening.slice(0, 3)
      expect(html(`${opening}\nthe code\n${fence}`)).toBe(
        '<div class="prose"><pre><code>the code</code></pre></div>',
      )
    }
  })

  it('keeps what the library itself gives: a list’s start, check marks, a cell’s alignment', () => {
    expect(html('3. Three\n4. Four')).toContain('<ol start="3">')
    expect(html('- [x] Done\n- [ ] Open')).toContain(
      '<input type="checkbox" readOnly="" checked=""/>',
    )
    expect(html('| a | b |\n|:--|--:|\n| 1 | 2 |')).toContain('<td style="text-align:right">2</td>')
    // And no ids, which a page's own links end at.
    expect(html('# Steps\n\nText[^1]\n\n[^1]: A note')).not.toContain('id=')
  })

  it('shows lines between two --- at the top instead of dropping them', () => {
    const out = html('---\nWhen: Thursdays, 7 pm\nWhere: the library\n---\n\nCome by.')

    expect(out).toContain('When: Thursdays, 7 pm')
    expect(out).toContain('<p>Come by.</p>')
  })

  it('carries no attribute but those it is known for, whatever the text', () => {
    const known =
      /^(class|href|target|rel|start|type|checked|readOnly|style|src|alt|loading|data-testid)$/
    const texts = [
      '# T {#id .class key=value}\n\n[a](https://example.org "title"){target=_self}',
      '```js {style="color:red"} onclick=alert(1)\nx\n```',
      '~~~ x y="1" z=\'2\' w=3\nx\n~~~',
      '| a |\n|:-:|\n| <td style="position:fixed"> |',
      '<p style="position:fixed">x</p>\n\n<Foo bar="1" />\n\n<a href="https://example.org" onclick="x()">y</a>',
      '[x]: https://example.org "title"\n\n[x] and ![i](https://example.org/i.png "t")',
      '- [x] <input type="text" value="x">',
      '![a "b" onerror=alert(1)](/api/pictures/aPictureOfTheHub_12345 "t" style="x")',
      '[a "b" onclick=x()](https://youtu.be/udDZDFlZW8U "t"){style="x"}',
    ]
    for (const text of texts) {
      // The icon after a link to the web is ours, not the text's.
      const out = html(text).replace(/<svg[^]*?<\/svg>/g, '')
      const tags = (out.match(/<[a-z][^>]*>/g) ?? []).join(' ')
      const names = [...tags.matchAll(/\s([A-Za-z:-]+)=/g)].map((match) => match[1])
      expect(names.filter((name) => !known.test(name))).toEqual([])
      expect(tags).not.toMatch(/style="(?!text-align:(left|center|right)")/)
    }
  })
})
