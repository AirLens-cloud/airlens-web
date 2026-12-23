import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fetchAnalysis, valueAt, type Frame } from './analysis'

/** Two rows from 60°S on, a value every 90 degrees from the 180th meridian on. */
const HEAD = {
  latMin: -60,
  lonMin: -180,
  dLat: 90,
  dLon: 90,
  nLat: 2,
  nLon: 4,
  frames: [
    { validTime: '2026-12-23T15:00:00Z', leadHours: 3 },
    { validTime: '2026-12-23T18:00:00Z', leadHours: 0 },
  ],
}
const LINE = { frame: 1, base: null, steps: [12, 3, -16, 21, 0, 5, 380, -400] }

const answer = (head: object, line: object) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(`${JSON.stringify(head)}\n${JSON.stringify(line)}\n`)),
  )

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('adds up the steps to tenths, and keeps the cells without a value apart', async () => {
  answer(HEAD, LINE)
  expect(await fetchAnalysis()).toEqual({
    ms: Date.parse('2026-12-23T18:00:00Z'),
    south: -60,
    west: -180,
    size: 90,
    columns: 4,
    tenths: Int16Array.of(12, 15, -1, 20, 20, 25, 405, 5),
  })
})

it.each([
  ['a forecast', HEAD, { ...LINE, frame: 0 }],
  ['a frame without a time', { ...HEAD, frames: [HEAD.frames[0], { validTime: '', leadHours: 0 }] }, LINE],
  ['a part of the cells', HEAD, { ...LINE, steps: LINE.steps.slice(1) }],
  ['no such frame', HEAD, { ...LINE, frame: 2 }],
])('does not take %s for the newest analysis', async (_, head, line) => {
  answer(head, line)
  expect(await fetchAnalysis()).toBe('failed')
})

it('says that it could not be loaded', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('gone', { status: 404 })))
  expect(await fetchAnalysis()).toBe('failed')
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline'))))
  expect(await fetchAnalysis()).toBe('failed')
})

it('finds the cell that a place lies in, all around the world', async () => {
  const frame: Frame = {
    ms: 0,
    south: -60,
    west: -180,
    size: 1,
    columns: 360,
    tenths: Int16Array.from({ length: 145 * 360 }, (_, i) => i % 9000),
  }
  const cell = (lat: number, lon: number) => valueAt(frame, { lat, lon })! * 10
  const at = (row: number, column: number) => (row * 360 + column) % 9000
  expect(cell(-60, -180)).toBeCloseTo(at(0, 0))
  expect(cell(37.57, 126.98)).toBeCloseTo(at(98, 307))
  // The middle of a cell is a whole degree, so the last half goes to the first cell.
  expect(cell(10, 179.4)).toBeCloseTo(at(70, 359))
  expect(cell(10, 179.6)).toBeCloseTo(at(70, 0))
  expect(cell(10, 180)).toBeCloseTo(at(70, 0))
  expect(cell(84.4, 0)).toBeCloseTo(at(144, 180))
})

it('knows nothing beyond its rows, and nothing in an empty cell', async () => {
  answer(HEAD, LINE)
  const frame = (await fetchAnalysis()) as Frame
  expect(valueAt(frame, { lat: -60, lon: 0 })).toBeNull()
  expect(valueAt(frame, { lat: 30, lon: 90 })).toBe(0.5)
  expect(valueAt(frame, { lat: 80, lon: 90 })).toBeUndefined()
  expect(valueAt({ ...frame, south: 30 }, { lat: -60, lon: 90 })).toBeUndefined()
})
