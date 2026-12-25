import { afterEach, describe, expect, it, vi } from 'vitest'
import { REPORTABLE_MAX_UGM3 } from '../../lib/config/gridPlausibility'
import { fetchReadings, REACH_KM, stationsNear, type Readings } from './readings'

const HOUR = '2026-12-23T09:00:00Z'
const SEOUL = { lat: 37.5665, lon: 126.978 }
/** One degree of latitude (km), on the globe the distances are taken on. */
const DEGREE = (6371 * Math.PI) / 180

/** A row of the published file. The prediction in it is not for us. */
const row = (more: object = {}) => ({
  ...SEOUL,
  predicted_p50: 99,
  observed_pm25: 20,
  input_updated_at: HOUR,
  ...more,
})

function publish(answer: () => Response | Promise<Response>) {
  const get = vi.fn(async (_url: string, _init: RequestInit) => answer())
  vi.stubGlobal('fetch', get)
  return get
}

const file = (predictions: unknown, status = 200) =>
  publish(() => Response.json({ predictions }, { status }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('fetchReadings', () => {
  it('takes what the stations measured, and the hour of it', async () => {
    const get = file([row(), row({ lat: 37.6, observed_pm25: 41.5 })])
    expect(await fetchReadings()).toEqual({
      hourMs: Date.parse(HOUR),
      stations: [
        { ...SEOUL, pm25: 20 },
        { lat: 37.6, lon: 126.978, pm25: 41.5 },
      ],
    })
    const [url, { signal }] = get.mock.calls[0]
    expect(url).toMatch(/\/aq-data\/predictions\/grid_latest\.json$/)
    expect(signal).toBeInstanceOf(AbortSignal)
  })

  it('goes by the hour of most stations, not by the first or the latest', async () => {
    const at = (time: string) => row({ input_updated_at: `2026-12-23T${time}Z` })
    const never = Array.from({ length: 4 }, () => at('unknown'))
    file([...never, at('08:00:00'), at('08:00:00'), row(), row(), row(), at('09:02:24')])
    const { hourMs, stations } = (await fetchReadings()) as Readings
    expect(hourMs).toBe(Date.parse(HOUR))
    expect(stations).toHaveLength(3)
  })

  it.each([
    ['of an earlier hour', { input_updated_at: '2026-12-23T07:00:00Z' }],
    ['of a later one', { input_updated_at: '2026-12-23T09:02:24Z' }],
    ['of no hour', { input_updated_at: undefined }],
    ['below zero', { observed_pm25: -1 }],
    ['off the top of our scale', { observed_pm25: REPORTABLE_MAX_UGM3 + 1 }],
    ['that is missing', { observed_pm25: null }],
    ['that is not a number', { observed_pm25: '20' }],
    ['without a latitude', { lat: null }],
    ['without a longitude', { lon: undefined }],
  ])('leaves out a value %s', async (_what, wrong) => {
    file([row(wrong), row({ observed_pm25: 0 }), row({ observed_pm25: REPORTABLE_MAX_UGM3 })])
    expect(await fetchReadings()).toMatchObject({
      stations: [{ pm25: 0 }, { pm25: REPORTABLE_MAX_UGM3 }],
    })
  })

  it.each<[string, () => void]>([
    ['cannot be reached', () => publish(() => Promise.reject(new TypeError('offline')))],
    ['comes with an error', () => file([row()], 503)],
    ['is not what it was', () => publish(() => new Response('<!doctype html>'))],
    ['has no rows', () => file(undefined)],
  ])('says so when the file %s', async (_what, set) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    set()
    expect(await fetchReadings()).toBe('failed')
    expect(warn).toHaveBeenCalledOnce()
  })

  it('says so when there are readings, and not one that it can read', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    file([row({ input_updated_at: undefined }), row({ observed_pm25: null })])
    expect(await fetchReadings()).toBe('failed')
    expect(warn).toHaveBeenCalledOnce()
  })

  it.each([
    ['from any station', [row({ observed_pm25: null }), row({ observed_pm25: undefined })]],
    ['because it has no stations', []],
  ])('does not take it for a failure when the file has no reading %s', async (_why, rows) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    file(rows)
    expect(await fetchReadings()).toBe('none')
    expect(warn).not.toHaveBeenCalled()
  })
})

describe('stationsNear', () => {
  const near = (...places: { lat?: number; lon?: number }[]) =>
    stationsNear(
      { hourMs: 0, stations: places.map((place) => ({ ...SEOUL, pm25: 20, ...place })) },
      SEOUL,
    )

  it('puts each one where it is, seen from the middle of the city', () => {
    const half = REACH_KM / 2 / DEGREE
    const wide = half / Math.cos((SEOUL.lat * Math.PI) / 180)
    const [here, northeast, southwest] = near(
      {},
      { lat: SEOUL.lat + half, lon: SEOUL.lon + wide },
      { lat: SEOUL.lat - half, lon: SEOUL.lon - wide },
    )
    expect(here).toEqual({ east: 0, north: 0, pm25: 20 })
    expect(northeast.east).toBeCloseTo(0.5)
    expect(northeast.north).toBeCloseTo(0.5)
    expect(southwest.east).toBeCloseTo(-0.5)
    expect(southwest.north).toBeCloseTo(-0.5)
  })

  it('leaves out the ones too far away', () => {
    const at = (km: number) => ({ lat: SEOUL.lat + km / DEGREE })
    expect(near(at(REACH_KM - 0.1), at(REACH_KM + 0.1))).toHaveLength(1)
  })
})
