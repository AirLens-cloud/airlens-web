import { Fragment, type ComponentType } from 'react'
import { blocksOf, piecesOf, type List, type Piece } from '../lib/markup'
import './marked.css'

export interface LinkProps {
  name: string
  to: string
}

interface Way {
  /** Where a link leads is for the one to say who knows the text. */
  Link: ComponentType<LinkProps>
}

function Words({ pieces, Link }: Way & { pieces: Piece[] }) {
  return pieces.map((piece, at) => {
    if (typeof piece === 'string') return piece
    if ('bold' in piece) {
      return (
        <b key={at}>
          <Words pieces={piece.bold} Link={Link} />
        </b>
      )
    }
    if ('texts' in piece) return <small key={at}>[{piece.texts.join(', ')}]</small>
    return <Link key={at} {...piece} />
  })
}

/** The lines of a paragraph or an item. */
function Lines({ lines, Link }: Way & { lines: string[] }) {
  return lines.map((line, at) => (
    <Fragment key={at}>
      {at > 0 && <br />}
      <Words pieces={piecesOf(line)} Link={Link} />
    </Fragment>
  ))
}

function Items({ from, items, Link }: Way & List) {
  const rows = items.map(({ lines, list }, at) => (
    <li key={at}>
      <Lines lines={lines} Link={Link} />
      {list && <Items {...list} Link={Link} />}
    </li>
  ))
  return from === undefined ? <ul>{rows}</ul> : <ol start={from}>{rows}</ol>
}

interface MarkedProps extends Way {
  text: string
  /** Of the text, where that is another one than that of the page. */
  lang?: string
}

/** A text with its paragraphs, lists, bold words and links. */
export default function Marked({ text, lang, Link }: MarkedProps) {
  return (
    <div className="nx-marked" lang={lang}>
      {blocksOf(text).map((block, at) =>
        Array.isArray(block) ? (
          <p key={at}>
            <Lines lines={block} Link={Link} />
          </p>
        ) : (
          <Items key={at} {...block} Link={Link} />
        ),
      )}
    </div>
  )
}
