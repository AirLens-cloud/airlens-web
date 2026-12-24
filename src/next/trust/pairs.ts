/** The cities that both models have a fresh value for, side by side. */
import type { ForecastCity, ForecastPayload } from '../../types/forecast'
import { analysisAt, gap, known, LEVEL_NAMES, type Estimate } from '../lib/air'
import type { Frame } from '../lib/analysis'
import { forecastFor } from '../lib/forecast'
import type { Both } from '../lib/lang'

export interface Pair {
  city: ForecastCity
  analysis: Estimate
  forecast: Estimate
  /** How far apart they are (µg/m³), by the numbers that are shown, and whether that is little. */
  diff: number
  agree: boolean
}

/** Those where the two are closest come first. */
export function pairsOf(frame: Frame, forecast: ForecastPayload, now: number): Pair[] {
  return forecast.cities
    .flatMap((city) => {
      const analysis = known(analysisAt(frame, city, now))
      const hour = known(forecastFor(forecast, city, now))
      // An old value is about another day. Next to one of today it says nothing of the models.
      if (!analysis || !hour || analysis.stale || hour.stale) return []
      return { city, analysis, forecast: hour, ...gap(analysis.pm25, hour.pm25) }
    })
    .sort((a, b) => a.diff - b.diff)
}

/** "76 apart", "차이 76". */
export const writeGap = ({ diff }: Pair): Both =>
  diff === 0 ? ['The same value', '같은 값'] : [`${diff} apart`, `차이 ${diff}`]

const writeTiers = (one: Estimate['tier'], other: Estimate['tier']): Both => {
  const [[a, aKo], [b, bKo]] = [LEVEL_NAMES[one], LEVEL_NAMES[other]]
  return one === other
    ? [`Both say ${a.toLowerCase()}`, `둘 다 ‘${aKo}’`]
    : [`${a} by the analysis, ${b.toLowerCase()} by the forecast`, `분석은 ‘${aKo}’, 예보는 ‘${bKo}’`]
}

/** What the two values mean: "Moderate by the analysis, unhealthy by the forecast". */
export const writeLevels = ({ analysis, forecast }: Pair): Both =>
  writeTiers(analysis.tier, forecast.tier)

/** The longest that this can be. */
export const LONGEST_LEVELS = writeTiers('usg', 'very-unhealthy')
