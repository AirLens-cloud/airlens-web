import { useState, type CSSProperties } from 'react'
import { known, LEVEL_NAMES, OFF, writeValue, type Estimate, type Silence } from '../lib/air'
import type { Frame } from '../lib/analysis'
import { partAt, useDrag } from '../lib/drag'
import { useLang, useT, type Both } from '../lib/lang'
import './hours.css'

/** The bars are drawn against at least this much, or clean air would look like a peak. */
const FULL_BAR = 30

/** Every so many bars there is room to write the time: half a day later. */
const WRITTEN = 4

interface HoursProps {
  hours: Frame[]
  at: number
  /** What the model says of the place at each of them. */
  along: (Estimate | Silence)[]
  /** Until these are here, there is only the newest analysis. */
  others: 'loading' | 'failed' | 'here'
  city: Both | null | undefined
  /** Without one the times are those of the reader's own clock. */
  timeZone: string | null | undefined
  running: boolean
  onToggle: () => void
  onPick: (at: number) => void
}

/** The value of a place at each time, to go along by hand or to let go by. */
export default function Hours(props: HoursProps) {
  const { hours, at, along, others, city, timeZone, running, onToggle, onPick } = props
  const t = useT()
  const lang = useLang((s) => s.lang)
  const here = others === 'here'

  const written = (options: Intl.DateTimeFormatOptions, locale = lang === 'ko' ? 'ko' : 'en-GB') =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: timeZone ?? undefined })
  const clock = written({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, 'en-GB')
  const date = written({ weekday: 'short', day: 'numeric', month: 'short' })
  const weekday = written({ weekday: 'short' })

  const newest = hours.findLastIndex(({ lead }) => lead === 0)
  const most = Math.max(FULL_BAR, ...along.map((said) => known(said)?.pm25 ?? 0))
  /** How high its bar is, from 0 to 1. Off the scale is as high as there is room for. */
  const share = (said: Estimate | Silence | undefined) =>
    said === 'beyond-scale' ? 1 : typeof said === 'object' ? said.pm25 / most : 0
  const levelOf = (said: Estimate | Silence | undefined) =>
    said === 'beyond-scale' ? 'hazardous' : typeof said === 'object' ? said.tier : undefined

  const open = hours[at]
  const whose =
    city && timeZone
      ? t(` in ${city[0]}`, `, ${city[1]} 시각`)
      : t(', your time', ', 내 시간대')
  const value = along[at] && known(along[at])
  const spoken = value
    ? `${writeValue(value.pm25)}, ${t(...LEVEL_NAMES[value.tier])}`
    : along[at] === 'beyond-scale'
      ? t(...OFF)
      : '–'
  const said =
    open &&
    `${clock.format(open.ms)} ${date.format(open.ms)}${whose}, ${
      open.lead > 0 ? t('forecast', '예보') : t('analysis', '분석')
    }, PM2.5 ${spoken}`
  /** Where the reader has stopped them. They go by without a word, and the slider tells of
      each time that it is moved to. */
  const [stoppedAt, setStoppedAt] = useState('')
  const press = () => {
    if (!here) return
    setStoppedAt(running ? said : '')
    onToggle()
  }
  const drag = useDrag(({ clientX, currentTarget }) =>
    onPick(partAt(currentTarget, clientX, hours.length)),
  )

  return (
    <div className="nx-hours">
      <button
        type="button"
        className="nx-hours-play"
        aria-label={running ? t('Stop', '멈추기') : t('Play the hours', '시간 흐름 재생')}
        aria-disabled={!here}
        onClick={press}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d={running ? 'M3 2h3.5v12H3zM9.5 2H13v12H9.5z' : 'M4 2v12l10-6z'} />
        </svg>
      </button>
      <p className="nx-spoken" role="status">
        {stoppedAt === said && said}
      </p>
      <p className="nx-hours-when">
        <b>{open ? clock.format(open.ms) : '–'}</b>{' '}
        {/* A space holds its line, or what is below would move when the time comes in. */}
        <span className="nx-hours-date">
          {open ? `${date.format(open.ms)}${whose}` : '\u00a0'}
        </span>{' '}
        {/* What the lines in a bar stand for, not what this time is. */}
        <span className="nx-hours-ahead" aria-hidden="true">
          {t('Forecast', '예보')}
        </span>
      </p>
      <div className="nx-hours-bars" role="presentation" {...(here && drag)}>
        {here ? (
          <>
            {hours.map(({ ms, lead }, i) => (
              <span
                key={ms}
                data-open={i === at || undefined}
                data-ahead={lead > 0 || undefined}
                data-level={levelOf(along[i])}
                aria-hidden="true"
              >
                <i style={{ '--share': share(along[i]) } as CSSProperties} />
                {(i - newest) % WRITTEN === 0 && (
                  <small>
                    {i !== newest && <span>{weekday.format(ms)} </span>}
                    {i === newest ? t('latest', '최근') : clock.format(ms)}
                  </small>
                )}
              </span>
            ))}
            <input
              type="range"
              min={0}
              max={hours.length - 1}
              value={at}
              aria-label={t('Time on the map', '지도의 시각')}
              aria-valuetext={said}
              onChange={(event) => onPick(Number(event.target.value))}
            />
          </>
        ) : (
          <p role="status">
            {others === 'failed'
              ? t('The other hours did not load.', '다른 시각을 불러오지 못했습니다.')
              : t('Loading the other hours…', '다른 시각을 불러오는 중입니다…')}
          </p>
        )}
      </div>
    </div>
  )
}
