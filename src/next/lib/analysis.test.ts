import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearResourceCache } from '../../lib/resourceCache'
import { fetchAnalysis, readFrames, useAnalysis, valueAt, type Frame } from './analysis'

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

const file = (...lines: object[]) => lines.map((line) => `${JSON.stringify(line)}\n`).join('')
const answer = (...given: Parameters<typeof file>) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(file(...given))))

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
    lead: 0,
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
  ['what to add to another frame', HEAD, { ...LINE, base: 0 }],
])('does not take %s for the newest analysis', async (_, head, line) => {
  answer(head, line)
  expect(await fetchAnalysis()).toBe('failed')
})

it('takes the copy that came with the site when the live file does not come', async () => {
  const asked = vi
    .fn()
    .mockResolvedValueOnce(new Response(file(HEAD, LINE), { status: 503 }))
    .mockResolvedValueOnce(new Response(file(HEAD, LINE)))
  vi.stubGlobal('fetch', asked)
  expect(await fetchAnalysis()).toMatchObject({ columns: 4 })
  expect(asked.mock.calls.map(([url]) => url)).toEqual([
    expect.stringMatching(/^https:.+\/timeline\/pm25-latest\.v1\.ndjson$/),
    '/data/pm25-latest.v1.ndjson',
  ])
})

it('does not take a web page for it, which some servers send for a missing file', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('<!doctype html>\n<title>AirLens</title>')))
  expect(await fetchAnalysis()).toBe('failed')
})

it('says that neither could be loaded', async () => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline'))))
  expect(await fetchAnalysis()).toBe('failed')
})

describe('a file of more than one time', () => {
  const NEXT = { frame: 0, base: 1, steps: [1, 0, 5, 0, -20, 0, 0, 5] }

  it('goes on from the time that a line names', async () => {
    answer(HEAD, LINE, NEXT)
    const frames = await readFrames('/pack', { priority: 'low' })
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/pack', { priority: 'low' })
    expect(frames).toEqual([
      expect.objectContaining({ ms: Date.parse('2026-12-23T18:00:00Z'), lead: 0 }),
      expect.objectContaining({ ms: Date.parse('2026-12-23T15:00:00Z'), lead: 3 }),
    ])
    expect(frames[1].tenths).toEqual(Int16Array.of(13, 15, 4, 20, 0, 25, 405, 10))
  })

  it('leaves the page its turn between two of them', async () => {
    answer(HEAD, LINE, NEXT)
    const turns: number[] = []
    const parse = vi.spyOn(JSON, 'parse')
    setTimeout(() => turns.push(parse.mock.calls.length))
    await readFrames('/pack', {})
    // The first line says what the others are.
    expect(turns).toEqual([2])
    expect(parse).toHaveBeenCalledTimes(3)
  })

  it.each([
    ['is broken off', `${file(HEAD, LINE)}{"frame":0,"ba`, /JSON/],
    ['has no time at all', file(HEAD), 'no times'],
    ['leaves out what a line goes on from', file(HEAD, NEXT), 'not all of a time'],
    ['has a time with a part of its cells', file(HEAD, LINE, { ...NEXT, steps: [1] }), 'not all of a time'],
  ])('is not read when it %s, and says why', async (_, text, why) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(text)))
    await expect(readFrames('/pack', {})).rejects.toThrow(why)
  })
})

it('is asked for once, however many parts of a page read it', async () => {
  clearResourceCache()
  answer(HEAD, LINE)
  const { result } = renderHook(() => [useAnalysis(), useAnalysis()])
  expect(result.current).toEqual(['loading', 'loading'])
  await waitFor(() => expect(result.current[0]).toMatchObject({ columns: 4 }))
  expect(result.current[1]).toBe(result.current[0])
  expect(fetch).toHaveBeenCalledOnce()
})

it('finds the cell that a place lies in, all around the world', async () => {
  const frame: Frame = {
    ms: 0,
    lead: 0,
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
