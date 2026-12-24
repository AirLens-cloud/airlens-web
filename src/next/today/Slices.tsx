import { useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { LEVEL_ENDS, LEVEL_NAMES, writeValue, type Estimate } from '../lib/air'
import { useDrag } from '../lib/drag'
import { useT, type Both } from '../lib/lang'
import { usePlaying } from '../lib/motion'
import { HILLS_KM, lightLeft } from '../scene/haze'
import type { PictureName } from '../scene/pictures'
import Sky from '../scene/Sky'

/** The bars are drawn against at least this much, or clean air would look like a peak. */
const FULL_BAR = 30

/** A part of the view: an hour of the forecast, or the only value there is. */
export interface Slice extends Pick<Estimate, 'pm25' | 'tier'> {
  ms: number
  /** The height of the sun (degrees). */
  sun: number
  /** What its value is for: "14:00", "Model analysis, 5 hours ago". */
  when: string
  /** What stands under its bar. */
  clock?: string
}

interface SlicesProps {
  slices: Slice[]
  /** The one that is open. */
  at: number
  onOpen: (at: number) => void
  city: Both | null
  picture: PictureName
  /** Tells one place from another. */
  place: string
  /** What someone who cannot see the picture is told. */
  label: string
  /** What the covered sky says while there are no slices. */
  children: ReactNode
}

/** With the sun below this (degrees) a scene is dark. */
const DUSK = -1.5

/** How dark the still gets where there is no canvas to light it. */
const nightOf = (sun: number) => Math.min(0.7, Math.max(0, (4 - sun) / 16))

/** The part of the scale that a level takes up: "15 to 35". */
function writeSpan(from: number | undefined, to: number): Both {
  if (from === undefined) return [`up to ${to}`, `${to}까지`]
  return to === Infinity ? [`over ${from}`, `${from} 초과`] : [`${from} to ${to}`, `${from}~${to}`]
}

/** One view cut into hours: point at one, drag along them, or use the arrow keys. */
export default function Slices({
  slices,
  at,
  onOpen,
  city,
  picture,
  place,
  label,
  children,
}: SlicesProps) {
  const t = useT()
  const playing = usePlaying()
  const room = useRef<HTMLDivElement>(null)
  const row = useRef<HTMLDivElement>(null)
  const open: Slice | undefined = slices[at]
  const last = slices.length - 1
  const most = Math.max(FULL_BAR, ...slices.map(({ pm25 }) => pm25))

  const edges = () => {
    const { left } = row.current!.getBoundingClientRect()
    return Array.from(row.current!.children, (slice) => slice.getBoundingClientRect().left - left)
  }
  /** Where the mouse was last. Safari also reports one that rests while the page scrolls
      under it. */
  const spot = useRef('')
  const hasMoved = ({ clientX, clientY }: MouseEvent) => {
    const last = spot.current
    spot.current = `${clientX} ${clientY}`
    return spot.current !== last
  }
  /** Opens the slice that is under the mouse, or that was pressed. */
  const openUnder = ({ clientX }: MouseEvent) => {
    const x = clientX - row.current!.getBoundingClientRect().left
    onOpen(Math.max(0, edges().filter((edge) => edge <= x).length - 1))
  }
  /** All the hours from one edge to the other, however wide the open one is. A finger
      stays on the slice it opens either way. */
  const openAlong = ({ clientX }: MouseEvent) => {
    const { left, width } = row.current!.getBoundingClientRect()
    onOpen(Math.min(last, Math.max(0, Math.floor(((clientX - left) / width) * slices.length))))
  }
  const drag = useDrag((event) => (event.type === 'click' ? openUnder(event) : openAlong(event)))
  const hasHours = last > 0

  return (
    <div
      className="nx-slices"
      style={{ '--others': last, '--chars': open && writeValue(open.pm25).length } as CSSProperties}
      data-still={!playing || undefined}
    >
      <div
        className="nx-slices-hours"
        role="presentation"
        {...(hasHours && {
          ...drag,
          // It may be the page that came to the mouse.
          onPointerEnter: hasMoved,
          onPointerMove: (event) => {
            if (event.pointerType !== 'mouse') drag.onPointerMove(event)
            else if (hasMoved(event)) openUnder(event)
          },
        })}
      >
        <div className="nx-slices-view">
          <Sky
            picture={picture}
            word={city ? t(...city) : t('Here', '여기')}
            pm25={open?.pm25 ?? null}
            // A new one every time: the slices have moved, and a scene that stands
            // still is only drawn again when it is shown something new.
            cut={open && { place, hours: slices, edges }}
            text={room}
            label={label}
          />
          <div ref={room} className="nx-slices-room" />
          <div ref={row} className="nx-slices-row">
            {slices.map(({ ms, pm25, tier, sun, when }, i) => (
              <div
                key={ms}
                data-open={i === at || undefined}
                style={
                  { '--haze': 1 - lightLeft(pm25, HILLS_KM), '--night': nightOf(sun) } as CSSProperties
                }
              >
                {i === at && (
                  <div className="nx-slices-text nx-shade" data-day={sun > DUSK || undefined}>
                    <p>{when}</p>
                    <p className="nx-slices-value">
                      <b>{writeValue(pm25)}</b> µg/m³
                    </p>
                    <p>{t(...LEVEL_NAMES[tier])}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
          {!open && <div className="nx-slices-blank">{children}</div>}
        </div>
        {hasHours && (
          <>
            <div className="nx-slices-row nx-slices-bars" aria-hidden="true">
              {slices.map(({ ms, pm25, tier, clock }, i) => (
                <div key={ms} data-open={i === at || undefined} data-level={tier}>
                  <b>{writeValue(pm25)}</b>
                  <i style={{ '--share': pm25 / most } as CSSProperties} />
                  <small>{clock}</small>
                </div>
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={last}
              value={at}
              aria-label={t('Hour', '시각')}
              aria-valuetext={`${open.when}, PM2.5 ${writeValue(open.pm25)}, ${t(...LEVEL_NAMES[open.tier])}`}
              onChange={(event) => onOpen(Number(event.target.value))}
            />
          </>
        )}
      </div>
      {hasHours && (
        <ul className="nx-slices-levels">
          {LEVEL_ENDS.map(
            ([level, end], i) =>
              slices.some(({ tier }) => tier === level) && (
                <li key={level} className="nx-level" data-level={level}>
                  {t(...LEVEL_NAMES[level])}, {t(...writeSpan(LEVEL_ENDS[i - 1]?.[1], end))}
                </li>
              ),
          )}
        </ul>
      )}
    </div>
  )
}
