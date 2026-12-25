/** The city forecast, of all the cities that we follow. */
import { useCachedResource } from '../../hooks/useCachedResource'
import { FEED_CACHE_TTL_MS } from '../../lib/config/feeds'
import { ageAt, staleAt } from '../../lib/reading/resolvePrimaryReading'
import { tierFromPm25 } from '../../lib/reading/tier'
import { fetchForecast } from '../../lib/today/forecastSource'
import type { ForecastCity, ForecastPayload } from '../../types/forecast'
import { HOUR_MS, type Estimate } from './air'

const load = () => fetchForecast().then((forecast) => forecast ?? 'failed')

export const useForecast = () =>
  useCachedResource<ForecastPayload | 'loading' | 'failed'>(
    'forecast',
    load,
    FEED_CACHE_TTL_MS,
    'loading',
  )

/** What it says of one of them for this hour: that with which the day of the city opens. */
export function forecastFor(
  { generated_at }: Pick<ForecastPayload, 'generated_at'>,
  { name, hourly }: Pick<ForecastCity, 'name' | 'hourly'>,
  nowMs: number,
): Estimate | 'no-hour' {
  const hour = hourly.find(
    ({ time, pm25 }) => Date.parse(time) + HOUR_MS > nowMs && Number.isFinite(pm25),
  )
  if (!hour) return 'no-hour'
  const ageMs = ageAt(generated_at, nowMs)
  return { pm25: hour.pm25, tier: tierFromPm25(hour.pm25), ageMs, stale: staleAt(false, ageMs), city: name }
}
