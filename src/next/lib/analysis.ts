/** The newest analysis of the model: its PM2.5 over the whole world at one time. */
import { useCachedResource } from '../../hooks/useCachedResource'
import { HF_LIVE_BASE } from '../../lib/config/dataSources'
import { FEED_CACHE_TTL_MS } from '../../lib/config/feeds'
import { logger } from '../../lib/logger'

/**
 * A sixth of the grid that the current site reads, which can also be a run behind. It is
 * made, and its lines are explained, by `scripts/etl/pack_timeline.py` of airlens-data.
 */
const FILE = `${HF_LIVE_BASE}/aq-data/timeline/pm25-latest.v1.ndjson`

export interface Spot {
  lat: number
  lon: number
}

/** The values of everywhere at one time. */
export interface Frame {
  ms: number
  /** The middle of the first cell, and how far it is to the next one (degrees). */
  south: number
  west: number
  size: number
  columns: number
  /** Tenths of a µg/m³, row by row from the south, each from the west. -1 is no value. */
  tenths: Int16Array
}

interface Head {
  latMin: number
  lonMin: number
  dLat: number
  nLat: number
  nLon: number
  frames: { validTime: string; leadHours: number }[]
}

export async function fetchAnalysis(): Promise<Frame | 'failed'> {
  try {
    const response = await fetch(FILE, { signal: AbortSignal.timeout(15_000) })
    if (!response.ok) throw new Error(`status ${response.status}`)
    const [first, second] = (await response.text()).split('\n')
    const { latMin, lonMin, dLat, nLat, nLon, frames } = JSON.parse(first) as Head
    const { frame, steps } = JSON.parse(second) as { frame: number; steps: number[] }
    const { validTime, leadHours } = frames[frame]
    const ms = Date.parse(validTime)
    // Without an analysis the file holds a forecast, and the screens would call it one.
    if (leadHours !== 0 || Number.isNaN(ms) || steps.length !== nLat * nLon) {
      throw new Error('not an analysis')
    }
    let value = 0
    return {
      ms,
      south: latMin,
      west: lonMin,
      size: dLat,
      columns: nLon,
      tenths: Int16Array.from(steps, (step) => (value += step)),
    }
  } catch (error) {
    logger.warn('analysis unavailable:', error)
    return 'failed'
  }
}

export const useAnalysis = () =>
  useCachedResource<Frame | 'loading' | 'failed'>(
    'analysis',
    fetchAnalysis,
    FEED_CACHE_TTL_MS,
    'loading',
  )

/** The value of the cell that a place lies in: `null` where the model has none, and
    `undefined` nearer to the poles than the file goes. */
export function valueAt(
  { south, west, size, columns, tenths }: Frame,
  { lat, lon }: Spot,
): number | null | undefined {
  const row = Math.round((lat - south) / size)
  const column = (Math.round((lon - west) / size) + columns) % columns
  const value = tenths[row * columns + column]
  return value === undefined ? undefined : value < 0 ? null : value / 10
}
