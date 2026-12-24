import { useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { writeValue } from '../lib/air'
import { partAt, useDrag, useMoved } from '../lib/drag'
import { usePlaying } from '../lib/motion'
import { HILLS_KM, lightLeft } from './haze'
import type { PictureName } from './pictures'
import Sky from './Sky'
import './slices.css'

/** A part of the view: an hour, a country. */
export interface Slice {
  /** Tells it from the others. */
  id: number | string
  /** Its value, or that of its left half. */
  pm25: number
  /** That of its right half, where it has two. */
  right?: number
  /** The height of the sun (degrees). Without one it is the day of the picture. */
  sun?: number
  /** What its value is for: "14:00", "South Korea". */
  name: string
  /** What is said under its value. */
  note?: string
  /** The colour of its bar. */
  level?: string
  /** What stands under its bar. Without it, its value does not stand above it either. */
  foot?: string
}

/** A value that the bars are set against. */
export interface Line {
  pm25: number
  /** Drawn through, to tell it from another one. */
  solid?: true
  /** Stands on it, where that is clear of the bars. */
  name?: string
}

interface SlicesProps {
  slices: Slice[]
  /** The one that is open. */
  at: number
  onOpen: (at: number) => void
  /** Where the mouse is passing, and `null` once it has left. Without this, what it passes
      is opened and stays open. */
  onPass?: (at: number | null) => void
  picture: PictureName
  /** The big name behind the hills. */
  word: string
  /** What these are slices of: those of something else come in under the cover. */
  of: string
  /** They are to be compared by their haze. */
  even?: boolean
  /** The bars are drawn against at least this much, or clean air would look like a peak. */
  fullBar?: number
  /** How a value is written. */
  write?: (pm25: number) => string
  /** What the two halves of each are, where they have them. */
  halves?: [left: string, right: string]
  /** What stands under the view instead of the bars, also under one that is not cut. */
  chart?: ReactNode
  /** Across the bars, each at its value. */
  lines?: Line[]
  /** What someone who cannot see the picture is told. */
  label: string
  /** What the keys go along, and where they are. */
  step: string
  said?: string
  /** What the covered sky says while there are no slices. */
  children: ReactNode
}

/** With the sun below this (degrees) a scene is dark. */
const DUSK = -1.5
/** High enough to leave the picture in the light it was taken in. */
const DAY = 30

/** More than this are too narrow to point at. */
const MOST_TO_POINT_AT = 30

/** What the still gets where there is no canvas for it: its haze, and how dark it is. */
const airOf = (pm25: number, sun: number) =>
  ({
    '--haze': 1 - lightLeft(pm25, HILLS_KM),
    '--night': Math.min(0.7, Math.max(0, (4 - sun) / 16)),
  }) as CSSProperties

interface SliceTextProps {
  name: string
  value: string
  note?: string
  /** It is dark in the slice. */
  night?: boolean
}

/** What stands in a slice. */
export function SliceText({ name, value, note, night }: SliceTextProps) {
  return (
    <div className="nx-slices-text nx-shade" data-day={!night || undefined}>
      <p>{name}</p>
      <p className="nx-slices-value">
        <b>{value}</b> µg/m³
      </p>
      {note && <p>{note}</p>}
    </div>
  )
}

interface HalvesTextProps {
  name: string
  halves: string[]
  values: string[]
}

/** The same in one that has two halves. */
function HalvesText({ name, halves, values }: HalvesTextProps) {
  return (
    <div className="nx-slices-text nx-slices-halves nx-shade" data-day>
      <p>
        {name} <small>PM2.5, µg/m³</small>
      </p>
      {halves.map((half, i) => (
        <p key={half} className="nx-slices-value">
          <span>{half}</span> <b>{values[i]}</b>
        </p>
      ))}
    </div>
  )
}

/** One view cut into slices: point at one, drag along them, or use the arrow keys. */
export default function Slices({
  slices,
  at,
  onOpen,
  onPass,
  picture,
  word,
  of,
  even,
  fullBar = 0,
  write = writeValue,
  halves,
  chart,
  lines = [],
  label,
  step,
  said,
  children,
}: SlicesProps) {
  const playing = usePlaying()
  const room = useRef<HTMLDivElement>(null)
  const row = useRef<HTMLDivElement>(null)
  const open: Slice | undefined = slices[at]
  const last = slices.length - 1
  const most = Math.max(fullBar, ...slices.map(({ pm25 }) => pm25))

  /** The values of one, from left to right. */
  const valuesOf = ({ pm25, right }: Slice) => (right === undefined ? [pm25] : [pm25, right])
  /** Where each of them is. */
  const places = () => {
    const { left } = row.current!.getBoundingClientRect()
    return Array.from(row.current!.children, (slice) => {
      const place = slice.getBoundingClientRect()
      return { from: place.left - left, width: place.width }
    })
  }
  const hasMoved = useMoved()
  /** All of them from one edge to the other, however wide the open one is. A finger, or a
      mouse on narrow ones, stays on the slice it opens either way. */
  const openAlong = ({ clientX }: MouseEvent, go: (at: number) => void = onOpen) =>
    go(partAt(row.current!, clientX, slices.length))
  /** Opens the slice that is under the mouse, or that was pressed. */
  const openUnder = (event: MouseEvent, go: (at: number) => void = onOpen) => {
    if (slices.length > MOST_TO_POINT_AT) return openAlong(event, go)
    const x = event.clientX - row.current!.getBoundingClientRect().left
    go(Math.max(0, places().filter(({ from }) => from <= x).length - 1))
  }
  const drag = useDrag((event) => (event.type === 'click' ? openUnder(event) : openAlong(event)))
  const areMany = last > 0

  return (
    <div
      className="nx-slices"
      style={
        {
          '--others': last,
          '--chars': open && Math.max(...valuesOf(open).map((pm25) => write(pm25).length)),
        } as CSSProperties
      }
      data-still={!playing || undefined}
      role="presentation"
      {...(areMany && {
        ...drag,
        // It may be the page that came to the mouse.
        onPointerEnter: hasMoved,
        onPointerMove: (event) => {
          // One that only passes opens nothing for good, unless it was pressed here.
          const drags = event.pointerType !== 'mouse' || (onPass && event.buttons === 1)
          if (drags) drag.onPointerMove(event)
          else if (hasMoved(event)) openUnder(event, onPass)
        },
        onPointerLeave: () => onPass?.(null),
      })}
    >
      <div className="nx-slices-view">
        <Sky
          picture={picture}
          word={word}
          pm25={open?.pm25 ?? null}
          // A new one every time: the slices have moved, and a scene that stands
          // still is only drawn again when it is shown something new.
          cut={
            open && {
              of,
              even,
              slices: slices.flatMap((slice) =>
                valuesOf(slice).map((pm25) => ({ pm25, sun: slice.sun ?? DAY })),
              ),
              edges: () =>
                places().flatMap(({ from, width }, i) =>
                  slices[i]?.right === undefined ? [from] : [from, from + width / 2],
                ),
            }
          }
          text={room}
          label={label}
        />
        <div ref={room} className="nx-slices-room" />
        <div ref={row} className="nx-slices-row">
          {slices.map(({ id, pm25, right, sun = DAY, name, note }, i) => (
            <div key={id} data-open={i === at || undefined} style={airOf(pm25, sun)}>
              {right !== undefined && <i style={airOf(right, sun)} />}
              {i === at &&
                (halves && right !== undefined ? (
                  <HalvesText name={name} halves={halves} values={[pm25, right].map(write)} />
                ) : (
                  <SliceText name={name} value={write(pm25)} note={note} night={sun <= DUSK} />
                ))}
            </div>
          ))}
        </div>
        {!open && <div className="nx-slices-blank">{children}</div>}
      </div>
      {open && chart}
      {areMany && (
        <>
          {!chart && (
            <div className="nx-slices-row nx-slices-bars" aria-hidden="true">
              {slices.map(({ id, pm25, level, foot }, i) => (
                <div key={id} data-open={i === at || undefined} data-level={level}>
                  {foot && <b>{write(pm25)}</b>}
                  <i style={{ '--share': pm25 / most } as CSSProperties} />
                  {foot && <small>{foot}</small>}
                </div>
              ))}
            </div>
          )}
          {lines.map(({ pm25, solid, name }, i) => (
            <p
              key={i}
              className="nx-slices-line"
              data-solid={solid}
              style={{ '--share': pm25 / most } as CSSProperties}
              aria-hidden="true"
            >
              {name}
            </p>
          ))}
          <input
            type="range"
            min={0}
            max={last}
            value={at}
            aria-label={step}
            aria-valuetext={said}
            onChange={(event) => onOpen(Number(event.target.value))}
          />
        </>
      )}
    </div>
  )
}
