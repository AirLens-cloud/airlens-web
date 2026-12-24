/** The PM2.5 of the model over the whole world: its newest analysis, or a file of many times. */
import { useCachedResource } from '../../hooks/useCachedResource'
import { HF_LIVE_BASE } from '../../lib/config/dataSources'
import { FEED_CACHE_TTL_MS } from '../../lib/config/feeds'
import { logger } from '../../lib/logger'

/**
 * Made, and explained line by line, by `scripts/etl/pack_timeline.py` of airlens-data. The
 * current site reads a file six times this size, which can be a run behind the map.
 */
const SOURCES = [
  `${HF_LIVE_BASE}/aq-data/timeline/pm25-latest.v1.ndjson`,
  // As it was when this site was built (scripts/prefetch-fallback-data.mjs).
  '/data/pm25-latest.v1.ndjson',
]

export interface Spot {
  lat: number
  lon: number
}

/** The values of everywhere at one time. */
export interface Frame {
  ms: number
  /** How many hours before that the model began. Without any, these are its analysis. */
  lead: number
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

interface Line {
  frame: number
  /** The frame that the steps are to be added to, or none: each to the one before it. */
  base: number | null
  steps: number[]
}

/** The times that a file holds, in its order. */
export async function readFrames(source: string, request: RequestInit): Promise<Frame[]> {
  const response = await fetch(source, request)
  if (!response.ok) throw new Error(`status ${response.status}`)
  const [first, ...lines] = (await response.text()).trimEnd().split('\n')
  if (lines.length === 0) throw new Error('no times')
  const { latMin, lonMin, dLat, nLat, nLon, frames } = JSON.parse(first) as Head
  const read = new Map<number, Frame>()
  for (const line of lines) {
    // A phone takes a moment for each of them, and the page has to go on in between.
    if (read.size) await new Promise((goOn) => setTimeout(goOn))
    const { frame, base, steps } = JSON.parse(line) as Line
    const { validTime, leadHours } = frames[frame]
    const ms = Date.parse(validTime)
    const before = base === null ? null : read.get(base)
    if (Number.isNaN(ms) || steps.length !== nLat * nLon || before === undefined) {
      throw new Error('not all of a time')
    }
    const from = before?.tenths
    let value = 0
    read.set(frame, {
      ms,
      lead: leadHours,
      south: latMin,
      west: lonMin,
      size: dLat,
      columns: nLon,
      tenths: Int16Array.from(steps, from ? (step, i) => from[i] + step : (step) => (value += step)),
    })
  }
  return [...read.values()]
}

export async function fetchAnalysis(): Promise<Frame | 'failed'> {
  for (const source of SOURCES) {
    try {
      const [newest] = await readFrames(source, { signal: AbortSignal.timeout(5000) })
      // Without an analysis the file holds a forecast, which the screens would call an analysis.
      if (newest?.lead !== 0) throw new Error('not an analysis')
      return newest
    } catch (error) {
      logger.warn('analysis unavailable:', source, error)
    }
  }
  return 'failed'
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
