/** Our own forecast for a city: a few hours ahead, and a range for each. */
import { fetchForecastBand } from '../../api/forecastBand'
import { useCachedResource } from '../../hooks/useCachedResource'
import { FEED_CACHE_TTL_MS } from '../../lib/config/feeds'
import type { ForecastBandResponse } from '../../types/forecastBand'
import { HOUR_MS } from '../lib/air'

async function fetchRanges(): Promise<ForecastBandResponse | 'failed'> {
  const result = await fetchForecastBand()
  return result.ok ? result.data : 'failed'
}

/** Those of all cities come in one file, so another city does not ask for it again. */
export const useRanges = () =>
  useCachedResource<ForecastBandResponse | 'loading' | 'failed'>(
    'forecast-ranges',
    fetchRanges,
    FEED_CACHE_TTL_MS,
    'loading',
  )

export interface Range {
  ms: number
  /** How many hours from now. */
  hours: number
  low: number
  high: number
  /** Our best guess. */
  middle: number
  /** How often out of ten the value was in such a range on past days, or `null`
      where that has not been tested enough. */
  hits: number | null
}

export function rangesAhead(
  { generated_at, cities, uncertainty }: ForecastBandResponse,
  city: string,
  now: number,
): Range[] {
  // Next to a range stands when it was made (DESIGN.md §9-3-10).
  if (Number.isNaN(Date.parse(generated_at))) return []
  const horizons = cities.find(({ name }) => name === city)?.horizons ?? []
  return horizons.flatMap(({ lead_hours, valid_time, p10, p50, p90 }) => {
    const ms = Date.parse(valid_time)
    const hours = Math.round((ms - now) / HOUR_MS)
    // It is made every six hours, so the first of them may be over.
    if (!(hours >= 1) || p10 === null || p50 === null || p90 === null) return []
    const test = uncertainty?.picp80_claim_by_horizon[lead_hours]
    const share = test?.status === 'ok' ? test.picp80_holdout : null
    // Rounded down: 85 in 100 is not nine in ten.
    const hits = share === null ? null : Math.floor(share * 10)
    return [{ ms, hours, low: p10, high: p90, middle: p50, hits }]
  })
}
