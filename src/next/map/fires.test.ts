import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { loadFires } from './fires'

const FILE = {
  refTime: '2026-12-23T22:54:00Z',
  dayRange: 2,
  totalDetections: 9,
  fires: [
    { lat: 7.01, lon: 20.02, frp: 900 },
    { lat: 7.02, lon: 20.01, frp: 800 },
    { lat: -33.53, lon: 150.26, frp: 10 },
  ],
}

const answer = (file: object, status = 200) => {
  const fetch = vi.fn(async (_url: string) => new Response(JSON.stringify(file), { status }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 24, 6), toFake: ['Date'] })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('keeps the hot spots that can be told apart, and counts them all', async () => {
  const fetch = answer(FILE)
  expect(await loadFires()).toEqual({
    spots: [
      { lat: 7, lon: 20 },
      { lat: -33.55, lon: 150.25 },
    ],
    count: 3,
    // A day after it was made, its two days are not the last ones.
    until: Date.UTC(2026, 11, 24, 22, 54),
  })
  expect(fetch.mock.lastCall![0]).toMatch(/\/wind-data\/active-fires\.json$/)
})

it.each([
  ['are from the days before', { ...FILE, refTime: '2026-12-23T06:00:00Z' }],
  ['do not say when they burned', { ...FILE, refTime: '' }],
  ['are of one day', { ...FILE, dayRange: 1 }],
])('takes none that %s', async (_, file) => {
  answer(file)
  await expect(loadFires()).rejects.toThrow('not the last two days')
})

it('fails where there is no list of them', async () => {
  answer(FILE, 404)
  await expect(loadFires()).rejects.toThrow('status 404')
  answer({ ...FILE, fires: undefined })
  await expect(loadFires()).rejects.toThrow()
})
