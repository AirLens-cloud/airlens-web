/** What stations on the ground read, near the place a reader looks at. */
import { useCachedResource } from '../../hooks/useCachedResource'
import { HF_LIVE_BASE } from '../../lib/config/dataSources'
import { FEED_CACHE_TTL_MS } from '../../lib/config/feeds'
import { isReportable, classifyPm25 } from '../../lib/config/gridPlausibility'
import type { ResolvedLocation } from '../../lib/location/resolveLocation'
import { logger } from '../../lib/logger'
import { haversineKm } from '../../lib/today/nearestCity'

/**
 * Our own prediction comes with the readings it started from, and they are
 * published nowhere else. Only the readings are taken from it. For now they are
 * from South Korea only, and `Sources` says so.
 */
const FEED = `${HF_LIVE_BASE}/aq-data/predictions/grid_latest.json`

/** How far from the middle of a city its stations are looked for (km). */
export const REACH_KM = 20

interface Station {
  lat: number
  lon: number
  pm25: number
}

/** The last hour that was published, at every station that had a value for it. */
export interface Readings {
  hourMs: number
  stations: Station[]
}

interface Row {
  lat?: unknown
  lon?: unknown
  observed_pm25?: unknown
  input_updated_at?: unknown
}

/** `none` while the file has its stations, but no reading from any. */
export async function fetchReadings(): Promise<Readings | 'none' | 'failed'> {
  try {
    const response = await fetch(FEED, { signal: AbortSignal.timeout(15_000) })
    if (!response.ok) throw new Error(`status ${response.status}`)
    const { predictions } = (await response.json()) as { predictions: Row[] }
    const hours = new Map<number, Station[]>()
    for (const { lat, lon, observed_pm25: pm25, input_updated_at: at } of predictions) {
      const hourMs = Date.parse(String(at))
      if (
        typeof lat === 'number' &&
        typeof lon === 'number' &&
        typeof pm25 === 'number' &&
        pm25 >= 0 &&
        isReportable(classifyPm25(pm25)) &&
        !Number.isNaN(hourMs)
      ) {
        hours.set(hourMs, [...(hours.get(hourMs) ?? []), { lat, lon, pm25 }])
      }
    }
    if (hours.size === 0) {
      const isNone =
        predictions.length > 0 && predictions.every(({ observed_pm25: pm25 }) => pm25 == null)
      if (!isNone) throw new Error('none of the readings can be read')
      return 'none'
    }
    // The hour of most of them. A few can be minutes ahead of all the others, and
    // one that has fallen silent keeps its last value in the file.
    const [[hourMs, stations]] = [...hours].sort(([, a], [, b]) => b.length - a.length)
    return { hourMs, stations }
  } catch (error) {
    logger.warn('station readings unavailable:', error)
    return 'failed'
  }
}

/** Asked for once, however many parts of a page tell them. */
export const useReadings = () =>
  useCachedResource<Readings | 'loading' | 'none' | 'failed'>(
    'station-readings',
    fetchReadings,
    FEED_CACHE_TTL_MS,
    'loading',
  )

/** A station seen from the middle of the city: -1 to 1 at the edge of its reach. */
export interface Nearby {
  east: number
  north: number
  pm25: number
}

export function stationsNear(
  { stations }: Readings,
  { lat, lon }: Pick<ResolvedLocation, 'lat' | 'lon'>,
): Nearby[] {
  return stations
    .filter((station) => haversineKm(lat, lon, station.lat, station.lon) <= REACH_KM)
    .map((station) => ({
      east: (haversineKm(lat, lon, lat, station.lon) / REACH_KM) * Math.sign(station.lon - lon),
      north: (haversineKm(lat, lon, station.lat, lon) / REACH_KM) * Math.sign(station.lat - lat),
      pm25: station.pm25,
    }))
}
