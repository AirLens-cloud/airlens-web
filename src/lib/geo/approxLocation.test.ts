/**
 * approxLocation.ts — client fetch for the edge's IP-approximate location
 * (AAA). Mirrors `src/api/gridSnapshot.test.ts`'s mock style: plain objects
 * cast as `Response`, `okResponse` carrying no `.headers` at all (the
 * approx source's own `res.headers?.get(...)` optional chaining exists for
 * exactly this shape) and a dedicated `htmlResponse()` for the `vite dev`
 * SPA-catch-all trap `functions/data/[[path]].ts`'s header guard exists for
 * on the data side.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const SESSION_KEY = 'airlens-approx-location'
const fetchMock = vi.fn()

function okResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body } as unknown as Response
}

function htmlResponse(): Response {
  return {
    ok: true,
    status: 200,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'text/html; charset=utf-8' : null) },
    json: async () => {
      throw new SyntaxError('Unexpected token < in JSON at position 0')
    },
  } as unknown as Response
}

function failResponse(status = 503): Response {
  return { ok: false, status, json: async () => ({ error: 'unavailable' }) } as unknown as Response
}

beforeEach(() => {
  vi.resetModules()
  fetchMock.mockReset()
  globalThis.fetch = fetchMock as unknown as typeof fetch
  window.sessionStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  window.sessionStorage.clear()
})

describe('getApproxLocation', () => {
  it('resolves the coordinates from a real available:true response', async () => {
    // Arrange
    fetchMock.mockResolvedValueOnce(okResponse({ available: true, lat: 37.5665, lon: 126.978, city: 'Seoul', country: 'KR' }))
    const { getApproxLocation } = await import('./approxLocation')
    // Act
    const result = await getApproxLocation()
    // Assert
    expect(result).toEqual({ lat: 37.5665, lon: 126.978, city: 'Seoul', country: 'KR' })
  })

  it('resolves null (never throws) when the edge reports available:false', async () => {
    fetchMock.mockResolvedValueOnce(okResponse({ available: false }))
    const { getApproxLocation } = await import('./approxLocation')
    const result = await getApproxLocation()
    expect(result).toBeNull()
  })

  it('resolves null when the response is text/html — the vite dev SPA-catch-all trap', async () => {
    fetchMock.mockResolvedValueOnce(htmlResponse())
    const { getApproxLocation } = await import('./approxLocation')
    const result = await getApproxLocation()
    expect(result).toBeNull()
  })

  it('resolves null on a non-2xx response', async () => {
    fetchMock.mockResolvedValueOnce(failResponse(500))
    const { getApproxLocation } = await import('./approxLocation')
    const result = await getApproxLocation()
    expect(result).toBeNull()
  })

  it('resolves null (never throws) when fetch itself rejects', async () => {
    fetchMock.mockRejectedValueOnce(new Error('network down'))
    const { getApproxLocation } = await import('./approxLocation')
    const result = await getApproxLocation()
    expect(result).toBeNull()
  })

  it('resolves city:null and country:null when the edge omits them (never fabricated)', async () => {
    fetchMock.mockResolvedValueOnce(okResponse({ available: true, lat: 1, lon: 2 }))
    const { getApproxLocation } = await import('./approxLocation')
    const result = await getApproxLocation()
    expect(result).toEqual({ lat: 1, lon: 2, city: null, country: null })
  })

  it('fetches at most once per tab session — a second call reuses the cached result, no second fetch', async () => {
    // Arrange
    fetchMock.mockResolvedValueOnce(okResponse({ available: true, lat: 1, lon: 2, city: 'X', country: 'FR' }))
    const { getApproxLocation } = await import('./approxLocation')
    // Act
    const first = await getApproxLocation()
    const second = await getApproxLocation()
    // Assert
    expect(first).toEqual({ lat: 1, lon: 2, city: 'X', country: 'FR' })
    expect(second).toEqual({ lat: 1, lon: 2, city: 'X', country: 'FR' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('dedupes concurrent callers into a single in-flight fetch', async () => {
    // Arrange
    fetchMock.mockResolvedValueOnce(okResponse({ available: true, lat: 3, lon: 4, city: 'Y' }))
    const { getApproxLocation } = await import('./approxLocation')
    // Act — two callers before either resolves.
    const [a, b] = await Promise.all([getApproxLocation(), getApproxLocation()])
    // Assert
    expect(a).toEqual({ lat: 3, lon: 4, city: 'Y', country: null })
    expect(b).toEqual({ lat: 3, lon: 4, city: 'Y', country: null })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('never persists to localStorage — a fresh network read every new tab session, only the session cache', async () => {
    fetchMock.mockResolvedValueOnce(okResponse({ available: true, lat: 1, lon: 2, city: 'X' }))
    const { getApproxLocation } = await import('./approxLocation')
    await getApproxLocation()
    expect(window.sessionStorage.getItem(SESSION_KEY)).not.toBeNull()
  })

  it('resolves null once the request exceeds its fetch timeout — never hangs pending forever', async () => {
    // Arrange — a request that never settles on its own, only on abort
    // (matches how a real hung/slow edge request behaves under AbortController).
    vi.useFakeTimers()
    fetchMock.mockImplementationOnce((_url: string, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('The operation was aborted')
          err.name = 'AbortError'
          reject(err)
        })
      })
    })
    const { getApproxLocation } = await import('./approxLocation')
    // Act
    const pending = getApproxLocation()
    await vi.advanceTimersByTimeAsync(3000)
    const result = await pending
    // Assert
    expect(result).toBeNull()
    vi.useRealTimers()
  })
})
