import type { CSSProperties, Ref } from 'react'
import { writeValue } from '../lib/air'
import type { Hour } from '../lib/dayAhead'
import { useT } from '../lib/lang'
import type { Nearby } from '../lib/readings'
import { airOf, DUSK } from '../scene/part'

const placed = ({ east, north }: Nearby) => ({ '--east': east, '--north': north }) as CSSProperties

/** Tells how long the longest of the numbers is: all of them get a size that has room for it. */
const longestOf = (values: number[]) =>
  ({
    '--count': values.length,
    '--chars': Math.max(1, ...values.map((pm25) => writeValue(pm25).length)),
  }) as CSSProperties

/** A cover with a hole at every station, placed as on a map, and what the lowest and the highest
    of them read. */
function Holes({ stations }: { stations: Nearby[] }) {
  const byValue = [...stations].sort((a, b) => a.pm25 - b.pm25)
  const ends = byValue.length > 1 ? [byValue[0], byValue[byValue.length - 1]] : byValue
  const west = Math.min(...ends.map(({ east }) => east))
  return (
    <div className="nx-how-holes">
      <svg>
        <mask id="nx-how-holes">
          <rect width="100%" height="100%" fill="#fff" />
          {stations.map((station, i) => (
            <circle key={i} className="nx-how-station" style={placed(station)} />
          ))}
        </mask>
        <rect width="100%" height="100%" mask="url(#nx-how-holes)" />
      </svg>
      {ends.map((station, i) => (
        <b
          key={i}
          className="nx-how-station"
          // On the side away from the other one, unless that is off the view.
          data-left={station.east > (station.east === west ? -0.7 : 0.7) || undefined}
          style={placed(station)}
        >
          <span>{writeValue(station.pm25)}</span>
        </b>
      ))}
    </div>
  )
}

interface MarksProps {
  pm25: number | null
  /** The number that the reader tries. */
  tried: number
  hours: (Pick<Hour, 'ms' | 'clock' | 'pm25'> & { sun: number })[]
  stations: Nearby[]
  range: [low: number, high: number] | null
  /** One of the squares that the picture is cut into. */
  square: Ref<HTMLElement>
}

/** The values on the view, each on the part that it is for. The steps tell them too. */
export default function Marks({ pm25, tried, hours, stations, range, square }: MarksProps) {
  const t = useT()
  return (
    <div className="nx-how-marks" aria-hidden="true">
      <div className="nx-part nx-how-whole" style={airOf(pm25 ?? 0)} />
      <div className="nx-part nx-how-tried" style={airOf(tried)} />
      {pm25 !== null && (
        <b ref={square} className="nx-how-square" style={longestOf([pm25])}>
          {writeValue(pm25)}
        </b>
      )}
      <div className="nx-how-hours" style={longestOf(hours.map((hour) => hour.pm25))}>
        {hours.map(({ ms, clock, pm25, sun }, i) => (
          <div key={ms} className="nx-part" style={airOf(pm25, sun)}>
            <p className="nx-shade" data-day={sun > DUSK || undefined}>
              <b>{writeValue(pm25)}</b>
              <span>{i === 0 ? t('now', '지금') : clock}</span>
            </p>
          </div>
        ))}
      </div>
      <Holes stations={stations} />
      <div className="nx-how-ends" style={longestOf(range ?? [])}>
        {range?.map((end, i) => (
          <div key={i} className="nx-part" style={airOf(end)}>
            <p>
              {i === 0 ? t('Low end', '낮은 쪽') : t('High end', '높은 쪽')}
              <b>{writeValue(end)}</b>
            </p>
          </div>
        ))}
      </div>
      <p className="nx-how-nothing">{t('No value', '값 없음')}</p>
    </div>
  )
}
