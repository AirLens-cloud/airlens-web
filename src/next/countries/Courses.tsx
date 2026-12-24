import { useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { partAt, useDrag, useMoved } from '../lib/drag'
import { useT, type Both } from '../lib/lang'
import { useOpen } from '../scene/useOpen'
import { placeNames } from './placeNames'
import { writeAverage } from './record'
import './courses.css'

/** How the averages of one country went, or a value they are set against. */
export interface Course {
  id: string
  name: Both
  /** One for each year. `undefined` where there is none: only what was measured has gaps. */
  years: (number | undefined)[]
  /** Its name leads there. */
  to?: string
  /** The one the picture is about, what stations measured, or a value that is not of a year.
      Without this it is there to be compared with. */
  as?: 'own' | 'measured' | 'limit'
}

interface CoursesProps {
  /** The first of them is drawn over the others. */
  courses: Course[]
  /** The first year. */
  from: number
  /** What someone who cannot see the picture is told. */
  label: string
}

type Years = Course['years']

/** The years of a course that are known, as points of its line. */
const points = (years: Years) =>
  years.flatMap((pm25, i) => (pm25 === undefined ? [] : `${i + 0.5} ${pm25}`))
const line = (years: Years) => `M${points(years).join('L')}`
/** So short that the round ends of the stroke are all there is of it. */
const dots = (years: Years) => points(years).map((point) => `M${point}h.001`).join('')

/** Yearly averages as lines, each with its name where it ends. */
export default function Courses({ courses, from, label }: CoursesProps) {
  const t = useT()
  const plot = useRef<HTMLDivElement>(null)
  const { picked, passed, pick, pass } = useOpen<number>()
  /** The name that the mouse or the focus is on. */
  const [named, setNamed] = useState<string>()

  const count = courses[0].years.length
  const last = count - 1
  const at = passed ?? picked ?? last
  const year = from + at
  const yearAt = ({ clientX }: MouseEvent) => partAt(plot.current!, clientX, count)
  const drag = useDrag((event) => pick(yearAt(event)))
  const hasMoved = useMoved()

  const most = 1.06 * Math.max(...courses.flatMap(({ years }) => years.map((pm25) => pm25 ?? 0)))
  const step = most > 60 ? 20 : most > 24 ? 10 : 5
  const measured = courses.find(({ as }) => as === 'measured')
  const limits = courses.flatMap(({ years, as }) => (as === 'limit' ? years[0] : []))
  /** What the averages are read against. A limit has a line of its own. */
  const heights = Array.from({ length: Math.floor(most / step) }, (_, i) => (i + 1) * step).filter(
    (height) => !limits.includes(height),
  )
  const share = (pm25: number) => 1 - pm25 / most
  /** The last year that each has. */
  const ends = courses.map(({ years }) => {
    const i = years.findLastIndex((pm25) => pm25 !== undefined)
    return { i, pm25: years[i]! }
  })
  const places = placeNames(ends.map(({ pm25 }) => share(pm25)))

  return (
    <div className="nx-courses">
      <div
        ref={plot}
        className="nx-courses-plot"
        role="presentation"
        {...drag}
        // It may be the page that came to the mouse.
        onPointerEnter={hasMoved}
        onPointerMove={(event) => {
          if (event.pointerType !== 'mouse' || event.buttons === 1) drag.onPointerMove(event)
          else if (hasMoved(event)) pass(yearAt(event))
        }}
        onPointerLeave={() => pass()}
      >
        {/* From where a line ends to its name. */}
        <svg
          className="nx-courses-leads"
          style={{ width: `calc(${50 / count}% + var(--gap))` }}
          viewBox="0 0 1 1"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {ends.map(({ pm25 }, i) => (
            <path
              key={courses[i].id}
              d={`M0 ${share(pm25)}C.5 ${share(pm25)} .5 ${places[i]} 1 ${places[i]}`}
            />
          ))}
        </svg>
        <svg
          viewBox={`0 0 ${count} ${most}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={label}
        >
          {/* From here on a value is a height. */}
          <g transform={`matrix(1 0 0 -1 0 ${most})`}>
            <path d={heights.map((height) => `M0 ${height}H${count}`).join('')} />
            {/* From one that ends before the last year, up to there. */}
            <path
              d={ends
                .flatMap(({ i, pm25 }) => (i < last ? `M${i + 0.5} ${pm25}H${last + 0.5}` : []))
                .join('')}
            />
            <g className="nx-courses-lines">
              {courses.toReversed().map(
                ({ id, years, as }) =>
                  as !== 'measured' && (
                    <path
                      key={id}
                      data-as={as}
                      data-named={id === named || undefined}
                      d={line(years)}
                    />
                  ),
              )}
            </g>
            {measured && (
              <g className="nx-courses-measured">
                {/* The first is wider, and keeps the line off the second. */}
                <path d={dots(measured.years)} />
                <path d={dots(measured.years)} />
              </g>
            )}
            {at < last && <path className="nx-courses-year" d={`M${at + 0.5} 0V${most}`} />}
            <g className="nx-courses-dots">
              {courses.toReversed().map(({ id, years, as }) => {
                const open = years.map((pm25, i) => (i === at && as !== 'limit' ? pm25 : undefined))
                return <path key={id} data-as={as} d={dots(open)} />
              })}
            </g>
          </g>
        </svg>
        <div aria-hidden="true">
          {heights.map((height) => (
            <small key={height} style={{ top: `${share(height) * 100}%` }}>
              {height}
            </small>
          ))}
          {courses[0].years.map((_, i) => (
            <b
              key={i}
              data-open={i === at || undefined}
              hidden={i !== at && i !== last && (i % 5 !== 0 || last - i < 5)}
              style={{ left: `${((i + 0.5) / count) * 100}%` }}
            >
              {from + i}
            </b>
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={last}
          value={at}
          aria-label={t('Year', '연도')}
          aria-valuetext={[
            `${year} (µg/m³)`,
            ...courses.flatMap(({ name, years: { [at]: pm25 }, as }) =>
              as === 'limit' || pm25 === undefined ? [] : `${t(...name)} ${writeAverage(pm25)}`,
            ),
          ].join(', ')}
          onChange={(event) => pick(Number(event.target.value))}
        />
      </div>
      <div className="nx-courses-names">
        <p>
          <b>{year}</b> µg/m³
        </p>
        <ul>
          {courses.map(({ id, name, years, to, as }, i) => (
            <li
              key={id}
              data-as={as}
              style={{ '--at': places[i] } as CSSProperties}
              onPointerEnter={() => setNamed(id)}
              onPointerLeave={() => setNamed(undefined)}
              onFocus={() => setNamed(id)}
              onBlur={() => setNamed(undefined)}
            >
              {to ? <a href={to}>{t(...name)}</a> : <span>{t(...name)}</span>}{' '}
              <b>
                {as === 'limit' ? years[at] : years[at] !== undefined && writeAverage(years[at])}
              </b>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
