/** When a file is from whose values only the map needs. */
import { useCachedResource } from '../../hooks/useCachedResource'
import { FEED_CACHE_TTL_MS } from '../../lib/config/feeds'
import { logger } from '../../lib/logger'

/** Says when it is from in its first bytes: the hundreds of kB behind them are not asked for. */
export async function fetchTime(file: string): Promise<number | 'failed'> {
  try {
    const response = await fetch(file, {
      headers: { Range: 'bytes=0-499' },
      signal: AbortSignal.timeout(15_000),
    })
    if (!response.ok) throw new Error(`status ${response.status}`)
    const [, time] = /"refTime": ?"([^"]+)"/.exec(await response.text()) ?? []
    const ms = Date.parse(time)
    if (Number.isNaN(ms)) throw new Error('no time')
    return ms
  } catch (error) {
    logger.warn('age unavailable:', file, error)
    return 'failed'
  }
}

export const useTime = (file: string) =>
  useCachedResource<number | 'loading' | 'failed'>(
    `time:${file}`,
    () => fetchTime(file),
    FEED_CACHE_TTL_MS,
    'loading',
  )
