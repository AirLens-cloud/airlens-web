/** Where a satellite has seen something burn in the last two days. */
import { HF_LIVE_BASE } from '../../lib/config/dataSources'
import { HOUR_MS } from '../lib/air'
import type { Spot } from '../lib/analysis'

/** NASA FIRMS, from the VIIRS instrument of the satellite NOAA-20. */
export const FIRES_FILE = `${HF_LIVE_BASE}/wind-data/active-fires.json`

/** So long after it was made, a file tells of the last two days (hours). */
const LASTS = 24

/** As fine as the map can show them: this many to a degree. */
const FINE = 20

export interface Fires {
  spots: Spot[]
  /** How many hot spots these are. Some lie too close together to be told apart. */
  count: number
  /** From then on (ms) their two days are not the last ones. */
  until: number
}

interface FiresFile {
  refTime: string
  dayRange: number
  /** The strongest of all that the satellite saw. */
  fires: Spot[]
}

export async function loadFires(): Promise<Fires> {
  const response = await fetch(FIRES_FILE, { signal: AbortSignal.timeout(30_000) })
  if (!response.ok) throw new Error(`status ${response.status}`)
  const { refTime, dayRange, fires } = (await response.json()) as FiresFile
  const until = Date.parse(refTime) + LASTS * HOUR_MS
  if (dayRange !== 2 || !(Date.now() < until)) throw new Error('not the last two days')
  const spots = new Map<string, Spot>()
  for (const fire of fires) {
    // Two thirds of them would lie on top of others.
    const [lat, lon] = [fire.lat, fire.lon].map((degrees) => Math.round(degrees * FINE) / FINE)
    spots.set(`${lat} ${lon}`, { lat, lon })
  }
  return { spots: [...spots.values()], count: fires.length, until }
}
