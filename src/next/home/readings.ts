/** What stations on the ground read, near the place a reader looks at. */
import { HF_LIVE_BASE } from '../../lib/config/dataSources'
import { isReportable, classifyPm25 } from '../../lib/config/gridPlausibility'
import type { ResolvedLocation } from '../../lib/location/resolveLocation'
import { logger } from '../../lib/logger'
import { haversineKm } from '../../lib/today/nearestCity'

/**
 * Our own prediction comes with the readings it started from, and they are
 * published nowhere else. Only the readings are taken from it.
 */
const FEED = `${HF_LIVE_BASE}/aq-data/predictions/grid_latest.json`

/** How far from the middle of a city its stations are looked for (km). */
export const REACH_KM = 20

interface Station {
  lat: number
  lon: number
  pm25: number
}

/** One hour, the last one published, at every station that had a value for it. */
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

export async function fetchReadings(): Promise<Readings | 'failed'> {
  try {
    const response = await fetch(FEED, { signal: AbortSignal.timeout(15_000) })
    if (!response.ok) throw new Error(`status ${response.status}`)
    const { observation_slot: slot, predictions } = (await response.json()) as {
      observation_slot: string
      predictions: Row[]
    }
    const hourMs = Date.parse(slot)
    if (Number.isNaN(hourMs)) throw new Error(`no hour: ${slot}`)
    return {
      hourMs,
      stations: predictions.flatMap(({ lat, lon, observed_pm25: pm25, input_updated_at: at }) =>
        typeof lat === 'number' &&
        typeof lon === 'number' &&
        typeof pm25 === 'number' &&
        pm25 >= 0 &&
        isReportable(classifyPm25(pm25)) &&
        // A station that has fallen silent keeps its last value in the file.
        Date.parse(String(at)) === hourMs
          ? [{ lat, lon, pm25 }]
          : [],
      ),
    }
  } catch (error) {
    logger.warn('station readings unavailable:', error)
    return 'failed'
  }
}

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
