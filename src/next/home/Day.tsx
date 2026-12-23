import { useSyncExternalStore, type MouseEvent, type RefObject } from 'react'
import { HOUR_MS, LEVEL_NAMES, writeDoubt, writeValue } from '../lib/air'
import type { DayAhead } from '../lib/dayAhead'
import { useDrag } from '../lib/drag'
import { useT } from '../lib/lang'
import { hourAt, screensFor, scrollToHour } from './dayScroll'
import './day.css'

/** The bars are drawn against at least this much, or clean air would look like a peak. */
const FULL_BAR = 20

interface DayProps {
  ahead: DayAhead
  section: RefObject<HTMLElement | null>
}

/** A turned phone or a resized window moves the hours too: they are measured in screens. */
function onMove(tell: () => void) {
  window.addEventListener('scroll', tell, { passive: true })
  window.addEventListener('resize', tell)
  return () => {
    window.removeEventListener('scroll', tell)
    window.removeEventListener('resize', tell)
  }
}

/** The day ahead, hour by hour: scroll through it, or drag along its bars. */
export default function Day({ ahead: { city, hours, timeZone }, section }: DayProps) {
  const t = useT()
  const last = hours.length - 1
  const at = useSyncExternalStore(onMove, () =>
    section.current ? Math.round(hourAt(section.current, last)) : 0,
  )
  // An hour without a value has no bar, but it is still an hour.
  const span = Math.round((hours[last].ms - hours[0].ms) / HOUR_MS)
  const { pm25, tier, clock, tomorrow } = hours[at]
  const when = tomorrow ? t(`Tomorrow ${clock}`, `내일 ${clock}`) : clock
  const level = t(...LEVEL_NAMES[tier])
  const most = Math.max(FULL_BAR, ...hours.map((hour) => hour.pm25))

  const go = (hour: number) => scrollToHour(section.current!, last, hour)
  const goTo = ({ clientX, currentTarget }: MouseEvent) => {
    const { left, width } = currentTarget.getBoundingClientRect()
    const hour = Math.floor(((clientX - left) / width) * hours.length)
    go(Math.min(last, Math.max(0, hour)))
  }
  const drag = useDrag(goTo)

  return (
    <section
      ref={section}
      className="nx-day"
      aria-labelledby="nx-day-title"
      style={{ height: `${screensFor(last) * 100}svh` }}
    >
      <div className="nx-day-view">
        <div className="nx-day-shade nx-shade">
          <div className="nx-wrap nx-day-text">
            <div>
              <h2 id="nx-day-title">
                {t(`The next ${span}\u00a0hours over ${city[0]}`, `앞으로 ${span}시간, ${city[1]}의 하늘`)}
              </h2>
              <p>
                {t(
                  'City forecast (CAMS), hour by hour. Keep scrolling, or drag along the bars.',
                  '도시 예보(CAMS)를 한 시간씩 보여 줍니다. 계속 내리거나 막대를 끌어 보세요.',
                )}
                {!timeZone &&
                  t(
                    ' Times are in your own time zone.',
                    ' 시각은 내 기기의 시간대입니다.',
                  )}
              </p>
            </div>
            <div className="nx-day-value">
              <p className="nx-day-number">
                <b>{writeValue(pm25)}</b> µg/m³
              </p>
              <p className="nx-day-when">
                <b>{when}</b> <span>{level}</span>
              </p>
              <p>{t(...writeDoubt(hours[at]))}</p>
            </div>
            <div className="nx-bars" role="presentation" {...drag}>
              {hours.map(({ ms, clock, pm25 }, i) => (
                <span key={ms} data-now={i === at || undefined} aria-hidden="true">
                  <i style={{ height: `${10 + (pm25 / most) * 90}%` }} />
                  {i % 6 === 0 && <small>{clock}</small>}
                </span>
              ))}
              <input
                type="range"
                min={0}
                max={last}
                value={at}
                aria-label={t('Hour', '시각')}
                aria-valuetext={`${when}, PM2.5 ${writeValue(pm25)}, ${level}`}
                onChange={(event) => go(Number(event.target.value))}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
