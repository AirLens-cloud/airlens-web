/**
 * The small kind of Markdown that our stories and the assistant are written in: paragraphs, lists,
 * bold words, links, and the numbers of texts, like [1, 2]. Whatever else comes stays the text that
 * it is: nothing of it ever becomes HTML.
 */
export interface Item {
  lines: string[]
  /** One inside it. */
  list?: List
}

export interface List {
  /** The number that it starts with. Bullets have none. */
  from?: number
  items: Item[]
}

/** The lines of a paragraph, or a list. */
export type Block = string[] | List

/** How far in a line stands, what marks it as an item, and its words. */
const LINE = /^(\s*)(?:([*+-]|\d{1,2}[.)])(?:\s+|$))?(.*)$/

/** A heading is a bold line here, and a rule nothing at all. */
const plain = (line: string) =>
  line
    .replace(/^\s*([-*_])(?:\s*\1){2,}\s*$/, '')
    .replace(/^\s*#{1,6}\s+(.*)$/, (_, title: string) => `**${title.replaceAll('**', '')}**`)

export function blocksOf(text: string): Block[] {
  const blocks: Block[] = []
  // The list that the next line may go on with, its last item, and how far in that stands.
  let list: List | undefined
  let item: Item | undefined
  let room = 0
  let gap = false

  // At whatever ends a line for a regular expression, or LINE would not match them all.
  for (const line of text.split(/\r\n|[\n\r\u2028\u2029]/)) {
    const [, { length: indent }, mark, words] = LINE.exec(plain(line))!
    if (!mark && !words) {
      gap = true
      continue
    }
    const last = blocks.at(-1)
    if (mark) {
      const next: Item = { lines: [words] }
      const from = /\d/.test(mark) ? Number.parseInt(mark, 10) : undefined
      if (item && indent > room + 1) {
        item.list ??= { from, items: [] }
        item.list.items.push(next)
      } else {
        if (list && (list.from === undefined) === (from === undefined)) list.items.push(next)
        else {
          list = { from, items: [next] }
          blocks.push(list)
        }
        item = next
        room = indent
      }
    } else if (item && (!gap || indent > room)) {
      ;(item.list?.items.at(-1) ?? item).lines.push(words)
    } else {
      if (!gap && Array.isArray(last)) last.push(words)
      else blocks.push([words])
      list = undefined
      item = undefined
    }
    gap = false
  }
  return blocks
}

export type Piece = string | { bold: Piece[] } | { name: string; to: string } | { texts: number[] }

/** Bold words, a link, or the numbers of texts. */
const PIECE =
  /\*\*(.+?)(?:\*\*|$)|\[([^[\]]+)\]\(([^()\s]+)\)|\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\]/g

export function piecesOf(line: string): Piece[] {
  const pieces: Piece[] = []
  let from = 0
  for (const match of line.matchAll(PIECE)) {
    const [whole, bold, name, to, texts] = match
    if (match.index > from) pieces.push(line.slice(from, match.index))
    if (bold) pieces.push({ bold: piecesOf(bold) })
    else if (texts) pieces.push({ texts: texts.split(',').map(Number) })
    else pieces.push({ name: name.replaceAll('**', ''), to })
    from = match.index + whole.length
  }
  if (from < line.length) pieces.push(line.slice(from))
  return pieces
}

/** What has come so far, without a mark at the end that is still half written. */
export const soFar = (text: string) =>
  text
    .replace(/\[[^\]\n]*(?:\](?:\([^)\n]*)?)?$/, '')
    .replace(/(?:\n\s*\d{1,2}|\*+)$/, '')
