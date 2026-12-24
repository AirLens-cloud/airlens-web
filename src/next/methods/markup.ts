/**
 * What the assistant writes is a small kind of Markdown: paragraphs, lists, bold words, links to
 * our pages, and the numbers of the texts that it was given, like [1, 2]. Whatever else comes
 * stays the text that it is: nothing of it ever becomes HTML.
 */
import type { Both, Lang } from '../lib/lang'
import { currentSiteHref, href, resolve, type Screen } from '../routes'
import { WORDS } from './glossary'
import { KINDS, NOTES } from './kinds'

const wordsWith = (text: string, letter: RegExp) =>
  text.split(/\s+/).filter((word) => letter.test(word)).length

/** Of what was typed, and of the reply: the model answers in the language of the question,
 *  whichever the page is in. English can quote a Korean word, and Korean is full of Latin ones. */
export const langOf = (text: string): Lang =>
  wordsWith(text, /[가-힣]/) * 3 > wordsWith(text, /[a-z]/i) ? 'ko' : 'en'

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

const HOME = 'https://airlens.cloud'

export interface Lead {
  to: string
  screen: Screen
}

const ENTRIES = [...KINDS, ...NOTES, ...WORDS.flatMap(([, words]) => words)]

/** What an entry of this screen is called, for a link like #pm25. */
export const entryAt = (to: string): Both | undefined =>
  ENTRIES.find(({ id }) => id && `#${id}` === to)?.name

/** The other places on this screen that a link can lead to. */
const PLACES = ['#main', '#nature-overview', '#reading', '#terms', '#ask', '#papers']

/** Where a link leads from here. Not every one does: the model can make an address up. */
export function leadOf(link: string): Lead | undefined {
  let url: URL
  try {
    url = new URL(link, HOME)
  } catch {
    return undefined
  }
  if (url.origin !== HOME) return undefined
  const place = resolve(url)
  if (place.kind === 'missing') return undefined
  if (place.kind === 'moved') return leadOf(place.to)
  const { screen, params, part = 'main' } = place
  if (screen === 'methods') {
    // This very screen stays open, and with it what was asked.
    const to = url.hash || `#${part}`
    return PLACES.includes(to) || entryAt(to) ? { to, screen } : undefined
  }
  // It is given the address of no story, and "/country/:code" as that of a country.
  if (screen === 'story' || (params.code && !/^[a-z]{2}$/i.test(params.code))) return undefined
  return { to: href(currentSiteHref(url)), screen }
}
