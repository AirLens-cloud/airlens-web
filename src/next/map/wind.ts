/** The wind near the ground, which the haze on the map drifts with. */
import { HF_LIVE_BASE } from '../../lib/config/dataSources'

/** NOAA's GFS 10 m above the ground, every 2 degrees. airlens-data brings it every six hours. */
export const WIND_FILE = `${HF_LIVE_BASE}/wind-data/wind-surface-2deg.json`

export interface Wind {
  ms: number
  columns: number
  /** To the east and to the north (m/s) by turns: row by row from the north pole, each
      from 180° W. */
  pairs: Float32Array
}

interface Part {
  header: { nx: number; ny: number; lo1: number; la1: number; refTime: string }
  data: number[]
}

export async function loadWind(): Promise<Wind> {
  // After what the map cannot do without.
  const response = await fetch(WIND_FILE, { priority: 'low', signal: AbortSignal.timeout(15_000) })
  if (!response.ok) throw new Error(`status ${response.status}`)
  const [east, north] = (await response.json()) as Part[]
  const { nx, ny, lo1, la1, refTime } = east.header
  const cells = nx * ny
  const ms = Date.parse(refTime)
  // The shader counts on the whole world, in steps as large to the south as to the east.
  const whole = lo1 === -180 && la1 === 90 && nx === (ny - 1) * 2
  const full = east.data.length === cells && north.data.length === cells
  if (!whole || !full || Number.isNaN(ms)) throw new Error('not a wind')
  const pairs = new Float32Array(cells * 2)
  for (let i = 0; i < cells; i++) pairs.set([east.data[i], north.data[i]], i * 2)
  return { ms, columns: nx, pairs }
}
