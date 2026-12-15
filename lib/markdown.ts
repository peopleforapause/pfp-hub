import { parser, RuleType, type MarkdownToJSX } from 'markdown-to-jsx'
import { videoOf, withScheme, type Video } from './videos'

// How the hub reads a text in markdown: one reading for the page that shows it
// (components/markdown.tsx) and for the line on a card, so that a card never shows as typed what
// its page shows as a heading, bold or a link.

export const READ_AS = {
  forceBlock: true,
  disableParsingRawHTML: true,
  // Lines between two --- at the top of a text are text, not settings to drop.
  preserveFrontmatter: true,
  // "##Heading" is a heading too, without the space that standard markdown asks for: people
  // forget it (Matilda's feedback of 2026-12-12). A line that starts with a hashtag is then one
  // as well, unless it is typed "\#hashtag".
  enforceAtxHeadings: false,
} satisfies MarkdownToJSX.Options

/** The words of a part of a text, as its page shows them; a picture's are its description. */
function wordsOf(node: MarkdownToJSX.ASTNode): string {
  if (node.type === RuleType.breakLine) return '\n'
  if (node.type === RuleType.image) return node.alt ?? ''
  if ('items' in node) return node.items.map((item) => item.map(wordsOf).join('')).join('\n')
  if ('children' in node) return (node.children ?? []).map(wordsOf).join('')
  return 'text' in node ? (node.text ?? '') : ''
}

/** A line of a paragraph as it was typed: its parts, and the break after it where one follows. */
export type Line = { parts: MarkdownToJSX.ASTNode[]; end?: MarkdownToJSX.ASTNode }

/** A line's end as it was typed, which the library keeps within the text around it. */
const TYPED_BREAK: MarkdownToJSX.TextNode = { type: RuleType.text, text: '\n' }

/** The lines of a paragraph's parts: it breaks at each line's end, typed or forced. */
export function linesOf(parts: readonly MarkdownToJSX.ASTNode[]): Line[] {
  const lines: Line[] = [{ parts: [] }]
  const end = (node: MarkdownToJSX.ASTNode) => {
    lines[lines.length - 1].end = node
    lines.push({ parts: [] })
  }
  for (const part of parts) {
    if (part.type === RuleType.breakLine) end(part)
    else if (part.type === RuleType.text && part.text.includes('\n')) {
      part.text.split('\n').forEach((text, index) => {
        if (index) end(TYPED_BREAK)
        if (text) lines[lines.length - 1].parts.push({ type: RuleType.text, text })
      })
    } else lines[lines.length - 1].parts.push(part)
  }
  return lines
}

/** Whether a part of a line shows nothing: spaces. */
export const blank = (part: MarkdownToJSX.ASTNode) =>
  part.type === RuleType.text && !part.text.trim()

/**
 * The video that a line shows as a player (lib/videos.ts): one whose line is a link to it and
 * nothing else but spaces. The link's words are its title, unless they are its address.
 */
export function videoIn(line: Line): (Video & { title: string }) | null {
  const shown = line.parts.filter((part) => !blank(part))
  const link = shown.length === 1 ? shown[0] : null
  if (link?.type !== RuleType.link || !link.target) return null
  const video = videoOf(link.target)
  if (!video) return null
  const words = link.children.map(wordsOf).join('').trim()
  return { ...video, title: videoOf(withScheme(words)) ? '' : words }
}

/** A paragraph's words but those of its videos, which a card does not show. */
function paragraphWords(parts: readonly MarkdownToJSX.ASTNode[]): string {
  return linesOf(parts)
    .filter((line) => !videoIn(line))
    .map((line) => line.parts.map(wordsOf).join(''))
    .join('\n')
    .trim()
}

/**
 * The line on a card: the first paragraph of a description, as plain text, since a card is one
 * link and shows no markdown. A heading before it is passed, and so is a paragraph that leaves
 * nothing, a picture without a description (rule 68) or a video (lib/videos.ts), whose lines a
 * card leaves out. A text the library cannot read gives no line, and the pages with its card stay
 * up, as its own does (components/markdown.tsx).
 */
export function lineOf(description: string): string {
  try {
    for (const block of parser(description, READ_AS)) {
      const line =
        block.type === RuleType.heading
          ? ''
          : block.type === RuleType.paragraph
            ? paragraphWords(block.children)
            : wordsOf(block).trim()
      if (line) return line
    }
    return ''
  } catch {
    return ''
  }
}
