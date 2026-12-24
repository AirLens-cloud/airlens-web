import { afterEach, expect, it, vi } from 'vitest'
import { loadWind } from './wind'

/** Three rows of four, as grib2json writes them. */
const header = { nx: 4, ny: 3, lo1: -180, la1: 90, refTime: '2026-12-24T00:00:00Z' }
const EAST = { header, data: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }
const NORTH = { header, data: EAST.data.map((speed) => -speed) }

const answer = (parts: unknown, status = 200) => {
  const fetch = vi.fn(async (_url: string, _how: RequestInit) => new Response(JSON.stringify(parts), { status }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

afterEach(() => vi.unstubAllGlobals())

it('puts the two parts of the wind side by side', async () => {
  const fetch = answer([EAST, NORTH])
  const wind = await loadWind()
  expect(wind.ms).toBe(Date.UTC(2026, 11, 24))
  expect(wind.columns).toBe(4)
  expect([...wind.pairs]).toEqual(EAST.data.flatMap((speed) => [speed, -speed]))
  expect(fetch.mock.lastCall![0]).toMatch(/\/wind-data\/wind-surface-2deg\.json$/)
  // The values and the ground go first.
  expect(fetch.mock.lastCall![1].priority).toBe('low')
  // The map waits for it to know what to say of the haze.
  expect(fetch.mock.lastCall![1].signal).toBeInstanceOf(AbortSignal)
})

it.each([
  ['does not begin at 180° W', [{ ...EAST, header: { ...header, lo1: 0 } }, NORTH]],
  ['does not begin at the north pole', [{ ...EAST, header: { ...header, la1: -90 } }, NORTH]],
  ['has other steps to the south than to the east', [{ ...EAST, header: { ...header, nx: 6, ny: 2 } }, NORTH]],
  ['lacks some of its eastern part', [{ ...EAST, data: [1, 2] }, NORTH]],
  ['lacks some of its northern part', [EAST, { ...NORTH, data: [1, 2] }]],
  ['does not say when it blew', [{ ...EAST, header: { ...header, refTime: '' } }, NORTH]],
])('takes no wind that %s', async (_, parts) => {
  answer(parts)
  await expect(loadWind()).rejects.toThrow('not a wind')
})

it('fails where there is none', async () => {
  answer([EAST, NORTH], 404)
  await expect(loadWind()).rejects.toThrow('status 404')
})
