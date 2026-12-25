/**
 * Forecast source — HF-first (cron-refreshed) with static fallback. Ported
 * verbatim from AirLens-platform apps/web `src/lib/today/forecastSource.ts`.
 *
 * The 24h PM2.5 forecast is server-collected upstream (GitHub Actions cron
 * fetches the Open-Meteo CAMS PM2.5 forecast into the HF live-data repo). The
 * browser never calls Open-Meteo directly (Server-Collect, Client-Display).
 */
import type { ForecastPayload } from '../../types/forecast'
import { FORECAST_URL } from '../config/dataSources'
import { FEED_CACHE_TTL_MS } from '../config/feeds'
import { readCached } from '../resourceCache'

const FORECAST_SOURCES: string[] = [
  // 1. HF live-data repo — cron refreshes the CAMS forecast every 6h
  FORECAST_URL,
  // 2. Static fallback — bundled cams_forecast.json, a verbatim mirror of
  //    source 1 refreshed on every build by scripts/prefetch-fallback-data.mjs
  //    (may lag by up to one build/deploy cycle if HF was briefly unreachable
  //    at build time — not a hand-curated "city seed").
  '/data/predictions/cams_forecast.json',
]

const FETCH_TIMEOUT_MS = 5000
const HOUR_MS = 3_600_000

/**
 * The feed starts every city at 00:00 UTC of the day it was generated, so by
 * evening its first hour is most of a day old. Readers take `hourly[0]` as the
 * current hour, so the hours that have already ended are dropped here, in one
 * place for all of them. A city with no hour left keeps an empty series: readers
 * then show "unavailable", never an old hour as the current one.
 */
export function fromCurrentHour(payload: ForecastPayload, nowMs: number): ForecastPayload {
  return {
    ...payload,
    cities: payload.cities.map((city) => ({
      ...city,
      hourly: (city.hourly ?? []).filter((hour) => Date.parse(hour.time) + HOUR_MS > nowMs),
    })),
  }
}

/**
 * Downloads the first of the sources whose `cities` can be read, as it was
 * published. Throws when there is none.
 */
export async function loadForecast(sources = FORECAST_SOURCES): Promise<ForecastPayload> {
  for (const src of sources) {
    if (!src || src.includes('undefined')) continue
    try {
      const res = await fetch(src, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
      if (!res.ok) continue
      // A missing static fallback file used to come back 200 + index.html
      // (the SPA catch-all in public/_redirects) — `functions/data/[[path]].ts`
      // now 404s that server-side; this guard is defense-in-depth for hosts
      // that don't run that Function (e.g. `vite preview`).
      const contentType = res.headers?.get('content-type') ?? ''
      if (contentType.includes('text/html')) continue
      const json = (await res.json()) as ForecastPayload
      if (!json?.cities?.length) continue
      // Throws on cities that no reader could use: such a feed must not be kept.
      fromCurrentHour(json, Date.now())
      return json
    } catch {
      continue
    }
  }
  throw new Error('forecast unavailable')
}

/**
 * The forecast payload, or null when every source fails — the caller then
 * renders an honest "unavailable" state, never fake data. The readers of a page
 * share one download: the feed is sent without a cache rule, so the browser
 * would ask for it again for each of them. The hours are cut per reader, not
 * per download, so a shared copy never opens with an hour that has ended.
 */
export function fetchForecast(): Promise<ForecastPayload | null> {
  const [live, ...bundled] = FORECAST_SOURCES
  const current = (feed: ForecastPayload) => fromCurrentHour(feed, Date.now())
  return (
    readCached('forecast-feed', () => loadForecast([live]), FEED_CACHE_TTL_MS)
      .then(current)
      // Shared but not kept: after one lost request the next reader is to try the live feed again.
      .catch(() => readCached('forecast-copy', () => loadForecast(bundled), 0).then(current))
      .catch(() => null)
  )
}
