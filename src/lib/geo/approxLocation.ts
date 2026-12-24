/**
 * approxLocation — client fetch for the IP-approximate location the edge
 * resolves per-request (`functions/edge-geo.ts`).
 *
 * One network call per tab, deduped across concurrent callers (Today, Home,
 * and the floating AqiCapsule can all mount `useResolvedLocation` — and so
 * this — around the same time) via a module-level in-flight promise, and
 * cached in
 * `sessionStorage` — deliberately NOT `localStorage`: a different network
 * (café wifi vs. home) resolves to a different approximate location, so
 * persisting the result past this browsing session would go stale in a way
 * a fresh IP lookup never does.
 *
 * `vite dev` has no Pages Functions at all — `/edge-geo` falls through to
 * the SPA catch-all and comes back `text/html` (the same trap
 * `functions/data/[[path]].ts`'s header guard exists for on the data side).
 * That response is rejected here by content-type before any `.json()`
 * call, same defense-in-depth pattern `src/api/weather.ts`/
 * `src/api/gridSnapshot.ts` use for their own fallback fetches.
 *
 * Every failure path (network error, non-2xx, `text/html`, `available:false`
 * from the edge, malformed JSON, or a request that outlasts
 * `FETCH_TIMEOUT_MS`) resolves to `null`, never throws — every caller
 * already has a real next fallback (an opt-in choice, or Seoul), so a
 * missed approximate location is never a hard error.
 */
const GEO_ENDPOINT = '/edge-geo'
const SESSION_CACHE_KEY = 'airlens-approx-location'
/** Caps how long `resolveLocation()`'s "still resolving" (`null`) state can
 * last — without this, a hung or slow edge request would leave every
 * caller's `ApproxState` stuck at `pending` indefinitely instead of
 * degrading to `failed` (Seoul). */
const FETCH_TIMEOUT_MS = 3000

export interface ApproxLocation {
  lat: number
  lon: number
  city: string | null
  /** Two letters. Absent from an entry that an earlier version cached. */
  country?: string | null
}

interface GeoApiResponse {
  available?: unknown
  lat?: unknown
  lon?: unknown
  city?: unknown
  country?: unknown
}

function isFiniteCoord(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

const asName = (v: unknown): string | null => (typeof v === 'string' ? v : null)

/** `undefined` = nothing cached yet (never fetched this session). `null` =
 * cached "unavailable" (fetched once, no location). Anything else = a
 * cached hit. */
function readCache(): ApproxLocation | null | undefined {
  try {
    if (typeof window === 'undefined') return undefined
    const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY)
    if (raw === null) return undefined
    if (raw === 'null') return null
    const parsed = JSON.parse(raw) as Partial<ApproxLocation>
    if (!isFiniteCoord(parsed.lat) || !isFiniteCoord(parsed.lon)) return null
    const { lat, lon, city, country } = parsed
    return { lat, lon, city: asName(city), country: asName(country) }
  } catch {
    return undefined
  }
}

function writeCache(value: ApproxLocation | null): void {
  try {
    if (typeof window === 'undefined') return
    window.sessionStorage.setItem(SESSION_CACHE_KEY, value === null ? 'null' : JSON.stringify(value))
  } catch {
    // Storage denied/unavailable — the in-flight dedupe below still covers this tab's life.
  }
}

async function fetchApprox(): Promise<ApproxLocation | null> {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(GEO_ENDPOINT, { signal: controller.signal })
    const contentType = res.headers?.get('content-type') ?? ''
    if (!res.ok || contentType.includes('text/html')) return null
    const body = (await res.json()) as GeoApiResponse
    if (body.available !== true || !isFiniteCoord(body.lat) || !isFiniteCoord(body.lon)) return null
    return { lat: body.lat, lon: body.lon, city: asName(body.city), country: asName(body.country) }
  } catch {
    // Covers a network error, a non-2xx/html rejection this try never
    // reaches (those return above), and an abort once FETCH_TIMEOUT_MS
    // elapses — all degrade the same way, to `null`.
    return null
  } finally {
    clearTimeout(timeoutId)
  }
}

let inFlight: Promise<ApproxLocation | null> | null = null

/** Resolves the visitor's IP-approximate location. Safe to call from many
 * components — the actual fetch happens at most once per tab session. */
export function getApproxLocation(): Promise<ApproxLocation | null> {
  const cached = readCache()
  if (cached !== undefined) return Promise.resolve(cached)
  if (inFlight) return inFlight
  inFlight = fetchApprox().then((result) => {
    writeCache(result)
    inFlight = null
    return result
  })
  return inFlight
}
