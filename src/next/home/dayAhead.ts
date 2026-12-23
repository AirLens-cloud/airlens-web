/** The next 24 hours of the city forecast, as the first screen tells them. */
import type { TodayCamsState } from '../../hooks/useTodayCams'
import type { ResolvedLocation } from '../../lib/location/resolveLocation'
import { tierFromPm25 } from '../../lib/reading/tier'
import { rangeOf, type Estimate } from '../lib/air'
import type { Both } from '../lib/lang'
import { cityName } from '../lib/place'
import { sunHeight } from '../lib/sun'
import { zoneOf } from '../lib/zone'
import type { Moment } from '../scene/skyState'
import { hidesHills, hourAt, risen } from './dayScroll'

const HOUR_MS = 3_600_000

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
  /** False where we do not know the city's time zone, and the clock is the reader's. */
  cityClock: boolean
}

/** `null` when the forecast is about to run out. */
export function dayAhead(cams: Extract<TodayCamsState, { status: 'ready' }>, now: number): DayAhead | null {
  const timeZone = zoneOf(cams.cityName, cams.countryCode)
  const clock = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  })
  const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'short', timeZone })

  // The forecast is loaded once: in a tab left open, its first hours are over.
  const left = cams.series24h
    .map((hour) => ({ ...hour, ms: Date.parse(hour.time) }))
    .filter(({ ms }) => ms + HOUR_MS > now)
  if (left.length < FEWEST) return null

  const today = date.format(left[0].ms)
  return {
    city: cityName(cams.cityName),
    hours: left.map(({ ms, p50, p10, p90 }) => ({
      ms,
      pm25: p50,
      tier: tierFromPm25(p50),
      range: rangeOf({ p10, p90 }),
      clock: clock.format(ms),
      tomorrow: date.format(ms) !== today,
    })),
    cityClock: timeZone !== undefined,
  }
}

/** From 0 at `from` to 1 at `to`, setting off and arriving gently. */
function ease(from: number, to: number, x: number): number {
  const part = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return part * part * (3 - 2 * part)
}

/**
 * What the sky shows for as far as the reader has scrolled into `section`.
 *
 * While the day comes in, the name of the city sinks behind the hills, and the
 * time rises in its place.
 */
export function momentOf(
  section: HTMLElement,
  { hours }: DayAhead,
  { lat, lon }: ResolvedLocation,
): Moment {
  const last = hours.length - 1
  const shown = risen(section, last)
  const at = hourAt(section, last)
  const nearest = Math.round(at)
  const { ms, clock, pm25 } = hours[nearest]
  const swapped = shown > 0.82
  const up = hidesHills(section) ? 0 : ease(0.84, 1.08, shown)
  return {
    light: ease(0.62, 1, shown),
    sun: sunHeight(ms + (at - nearest) * HOUR_MS, lat, lon),
    pm25,
    clock: swapped ? clock : null,
    sunk: swapped ? 1 - up : ease(0.5, 0.8, shown),
  }
}
