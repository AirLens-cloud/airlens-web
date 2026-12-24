import { Fragment } from 'react'
import { useT } from '../lib/lang'
import { SCREEN_NAMES } from '../routes'
import { blocksOf, entryAt, langOf, leadOf, piecesOf, type List, type Piece } from './markup'

function Words({ pieces }: { pieces: Piece[] }) {
  const t = useT()
  return pieces.map((piece, at) => {
    if (typeof piece === 'string') return piece
    if ('bold' in piece) {
      return (
        <b key={at}>
          <Words pieces={piece.bold} />
        </b>
      )
    }
    if ('texts' in piece) return <small key={at}>[{piece.texts.join(', ')}]</small>
    // The model likes to write the address behind a name, or in the place of one.
    const name = piece.name.replace(`(${piece.to})`, '').trim()
    const lead = leadOf(piece.to)
    if (!lead) return name
    const own = entryAt(lead.to) ?? SCREEN_NAMES[lead.screen]
    return (
      <a key={at} href={lead.to}>
        {name && name !== piece.to ? name : t(...own)}
      </a>
    )
  })
}

/** The lines of a paragraph or an item. */
function Lines({ lines }: { lines: string[] }) {
  return lines.map((line, at) => (
    <Fragment key={at}>
      {at > 0 && <br />}
      <Words pieces={piecesOf(line)} />
    </Fragment>
  ))
}

function Items({ from, items }: List) {
  const rows = items.map(({ lines, list }, at) => (
    <li key={at}>
      <Lines lines={lines} />
      {list && <Items {...list} />}
    </li>
  ))
  return from === undefined ? <ul>{rows}</ul> : <ol start={from}>{rows}</ol>
}

/** What the assistant wrote, whole or as far as it has come. */
export default function Reply({ text }: { text: string }) {
  return (
    <div className="nx-reply" lang={langOf(text)}>
      {blocksOf(text).map((block, at) =>
        Array.isArray(block) ? (
          <p key={at}>
            <Lines lines={block} />
          </p>
        ) : (
          <Items key={at} {...block} />
        ),
      )}
    </div>
  )
}
