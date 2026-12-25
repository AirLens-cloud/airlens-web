/** HTML made of text. Whatever goes into it is escaped, unless it is HTML itself. */
import { escapeHtml } from '../../lib/seo/jsonld'
import { blocksOf, piecesOf, type List, type Piece as Marked } from '../lib/markup'

export class Html {
  readonly text: string
  constructor(text: string) {
    this.text = text
  }
}

export type Piece = Html | string | number | false | null | undefined | Piece[]

function write(piece: Piece): string {
  if (Array.isArray(piece)) return piece.map(write).join('')
  if (piece instanceof Html) return piece.text
  return piece === false || piece == null ? '' : escapeHtml(String(piece))
}

export const html = (texts: TemplateStringsArray, ...pieces: Piece[]): Html =>
  new Html(texts.map((text, at) => (at > 0 ? write(pieces[at - 1]) : '') + text).join(''))

/** Writes a link. */
export type Link = (to: string, name: string) => Piece

const words = (pieces: Marked[], link: Link): Piece[] =>
  pieces.map((piece) => {
    if (typeof piece === 'string') return piece
    if ('bold' in piece) return html`<b>${words(piece.bold, link)}</b>`
    return 'texts' in piece ? `[${piece.texts.join(', ')}]` : link(piece.to, piece.name)
  })

const lines = (all: string[], link: Link): Piece[] =>
  all.map((line, at) => [at > 0 && html`<br>`, words(piecesOf(line), link)])

function list({ from, items }: List, link: Link): Html {
  const rows = items.map(
    (item) => html`<li>${lines(item.lines, link)}${item.list && list(item.list, link)}</li>`,
  )
  return from === undefined ? html`<ul>${rows}</ul>` : html`<ol start="${from}">${rows}</ol>`
}

/** The same text as `Marked` draws, with its paragraphs, lists, bold words and links. */
export const marked = (text: string, link: Link): Html[] =>
  blocksOf(text).map((block) =>
    Array.isArray(block) ? html`<p>${lines(block, link)}</p>` : list(block, link),
  )
