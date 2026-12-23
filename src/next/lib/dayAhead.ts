/** The next 24 hours of the city forecast, as the screens tell them. */
import type { TodayCamsState } from '../../hooks/useTodayCams'
import { tierFromPm25 } from '../../lib/reading/tier'
import { hoursLeft, rangeOf, type Estimate } from './air'
import type { Both } from './lang'
import { cityName } from './place'
import { zoneOf } from './zone'

/** Fewer hours than this are not worth a screen of their own. */
const FEWEST = 3

export interface Hour extends Pick<Estimate, 'pm25' | 'tier' | 'range'> {
  ms: number
  /** What a clock in the city says: "14:00". */
  clock: string
  /** It is the next day there by then. */
  tomorrow: boolean
}

export interface DayAhead {
  /** The city the forecast is for. */
  city: Both
  /** From the current hour on: 25 of them, or as many as the forecast has left. */
  hours: Hour[]
  /** `undefined` where we do not know the city's, and the clock is the reader's. */
  timeZone: string | undefined
}

/** What clocks say there at a time. */
export function clocksIn(timeZone: string | undefined, now: number) {
  const clock = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  })
  const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'short', timeZone })
  const today = date.format(now)
  return (ms: number): Pick<Hour, 'clock' | 'tomorrow'> => ({
    clock: clock.format(ms),
    // Where clocks run half an hour off, the current hour may have begun yesterday.
    tomorrow: ms > now && date.format(ms) !== today,
  })
}

/** `null` when the forecast is about to run out. */
export function dayAhead(cams: Extract<TodayCamsState, { status: 'ready' }>, now: number): DayAhead | null {
  const timeZone = zoneOf(cams.cityName, cams.countryCode)
  const clockAt = clocksIn(timeZone, now)

  const left = hoursLeft(cams, now)
  if (left.length < FEWEST) return null

  return {
    city: cityName(cams.cityName),
    hours: left.map(({ ms, p50, p10, p90 }) => ({
      ms,
      pm25: p50,
      tier: tierFromPm25(p50),
      range: rangeOf({ p10, p90 }),
      ...clockAt(ms),
    })),
    timeZone,
  }
}
