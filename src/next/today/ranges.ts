/** Our own forecast for a city: a few hours ahead, and a range for each. */
import type { ForecastBandResponse } from '../../types/forecastBand'
import { HOUR_MS } from '../lib/air'

export interface Range {
  ms: number
  /** How many hours from now. */
  hours: number
  low: number
  high: number
  /** Our best guess. */
  middle: number | null
  /** How often out of ten the value was in such a range on past days, or `null`
      where that has not been tested enough. */
  hits: number | null
}

export function rangesAhead(
  { cities, uncertainty }: ForecastBandResponse,
  city: string,
  now: number,
): Range[] {
  const horizons = cities.find(({ name }) => name === city)?.horizons ?? []
  return horizons.flatMap(({ lead_hours, valid_time, p10, p50, p90 }) => {
    const ms = Date.parse(valid_time)
    const hours = Math.round((ms - now) / HOUR_MS)
    // It is made every six hours, so the first of them may be over.
    if (!(hours >= 1) || p10 === null || p90 === null) return []
    const test = uncertainty?.picp80_claim_by_horizon[lead_hours]
    const share = test?.status === 'ok' ? test.picp80_holdout : null
    // Rounded down: 85 in 100 is not nine in ten.
    const hits = share === null ? null : Math.floor(share * 10)
    return [{ ms, hours, low: p10, high: p90, middle: p50, hits }]
  })
}
