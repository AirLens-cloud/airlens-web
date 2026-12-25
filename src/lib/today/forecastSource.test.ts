// forecastSource — the feed starts every city at 00:00 UTC of its generation
// day, while every reader takes `hourly[0]` as "now". The regression this file
// exists to catch: an evening visitor shown the midnight value as the current
// one (Tokyo, 2026-12-23: 84 shown while the current hour said 116).
import { describe, it, expect, vi, afterEach } from 'vitest'
import { fetchForecast, fromCurrentHour, loadForecast } from './forecastSource'
import { allHere, clearResourceCache } from '../resourceCache'
import type { ForecastPayload } from '../../types/forecast'

function payload(hours: Array<[time: string, pm25: number]>): ForecastPayload {
  return {
    generated_at: '2026-12-23T06:10:00Z',
    model_version: 'cams',
    cities: [
      {
        name: 'Tokyo',
        lat: 35.68,
        lon: 139.65,
        country_code: 'JP',
        hourly: hours.map(([time, pm25]) => ({ time, pm25 })),
      },
    ],
  }
}

const DAY = payload([
  ['2026-12-23T00:00:00Z', 84],
  ['2026-12-23T11:00:00Z', 110],
  ['2026-12-23T12:00:00Z', 116],
  ['2026-12-23T13:00:00Z', 98],
])

const hoursAt = (p: ForecastPayload, now: string) =>
  fromCurrentHour(p, Date.parse(now)).cities[0].hourly.map((h) => h.pm25)

afterEach(() => {
  clearResourceCache()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('fromCurrentHour', () => {
  it('drops the hours that have ended, so the first hour is the current one', () => {
    expect(hoursAt(DAY, '2026-12-23T12:34:00Z')).toEqual([116, 98])
  })

  it('keeps an hour until its last minute and drops it when the next one starts', () => {
    expect(hoursAt(DAY, '2026-12-23T12:59:59Z')[0]).toBe(116)
    expect(hoursAt(DAY, '2026-12-23T13:00:00Z')[0]).toBe(98)
  })

  it('leaves an empty series, not an old hour, once every hour has passed', () => {
    expect(hoursAt(DAY, '2026-12-25T00:00:00Z')).toEqual([])
  })

  it('drops an hour whose time cannot be read rather than treating it as now', () => {
    expect(hoursAt(payload([['not a time', 5]]), '2026-12-23T12:00:00Z')).toEqual([])
  })

  it('keeps every city in the list, so city search still finds one with no hour left', () => {
    const late = fromCurrentHour(DAY, Date.parse('2026-12-25T00:00:00Z'))
    expect(late.cities.map((c) => c.name)).toEqual(['Tokyo'])
  })
})

describe('fetchForecast', () => {
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })
  const answer: (url: string) => Promise<Response> = async () => json(DAY)
  const isLive = (url: string) => url.includes('aq-data/forecast.json')
  const unreadable = { ...DAY, cities: [null] }
  const bundled = { ...DAY, generated_at: '2026-12-21T06:10:00Z' }

  function openAt(now: string, download = vi.fn(answer)) {
    vi.useFakeTimers({ now: Date.parse(now), toFake: ['Date'] })
    vi.stubGlobal('fetch', download)
    return download
  }

  it('hands readers the current hour first', async () => {
    // Arrange
    openAt('2026-12-23T12:05:00Z')
    // Act
    const result = await fetchForecast()
    // Assert
    expect(result?.cities[0].hourly[0].pm25).toBe(116)
  })

  it('downloads once for all the readers of a page', async () => {
    // Arrange
    const download = openAt('2026-12-23T12:05:00Z')
    // Act: two parts of the page open together, and a third one later
    const [first, second] = await Promise.all([fetchForecast(), fetchForecast()])
    first!.cities.length = 0
    const third = await fetchForecast()
    // Assert
    expect(download).toHaveBeenCalledTimes(1)
    for (const read of [second, third]) expect(read?.cities.map((c) => c.name)).toEqual(['Tokyo'])
  })

  it('cuts the hours for each reader, also when the copy is from the hour before', async () => {
    // Arrange
    const download = openAt('2026-12-23T12:58:00Z')
    await fetchForecast()
    // Act
    vi.setSystemTime(Date.parse('2026-12-23T13:01:00Z'))
    const later = await fetchForecast()
    // Assert
    expect(later?.cities[0].hourly[0].pm25).toBe(98)
    expect(download).toHaveBeenCalledTimes(1)
  })

  it('asks for a new copy after five minutes', async () => {
    // Arrange
    const download = openAt('2026-12-23T12:05:00Z')
    await fetchForecast()
    // Act
    vi.setSystemTime(Date.parse('2026-12-23T12:10:00Z'))
    await fetchForecast()
    // Assert
    expect(download).toHaveBeenCalledTimes(2)
  })

  it('does not keep a failure: the next reader asks again', async () => {
    // Arrange
    const download = openAt('2026-12-23T12:05:00Z', vi.fn(answer).mockRejectedValue(new Error('offline')))
    expect(await fetchForecast()).toBeNull()
    // Act
    download.mockImplementation(answer)
    const result = await fetchForecast()
    // Assert
    expect(result?.cities.map((c) => c.name)).toEqual(['Tokyo'])
  })

  it('shares the download of the bundled copy, which others wait for as for the live feed', async () => {
    // Arrange: the copy takes longer than the answer that there is no live feed
    let come = () => {}
    const download = openAt('2026-12-23T12:05:00Z', vi.fn(async (url: string) => {
      if (isLive(url)) throw new Error('offline')
      await new Promise<void>((goOn) => (come = goOn))
      return json(bundled)
    }))
    const here = vi.fn()
    // Act
    const both = Promise.all([fetchForecast(), fetchForecast()])
    void allHere().then(here)
    await new Promise((goOn) => setTimeout(goOn, 250))
    // Assert
    expect(here).not.toHaveBeenCalled()
    come()
    for (const read of await both) expect(read?.generated_at).toBe(bundled.generated_at)
    expect(download).toHaveBeenCalledTimes(2)
    await vi.waitFor(() => expect(here).toHaveBeenCalledOnce())
  })

  it('does not keep the bundled copy: the next reader tries the live feed again', async () => {
    // Arrange: the live feed drops the first request
    let dropped = false
    openAt('2026-12-23T12:05:00Z', vi.fn(async (url: string) => {
      if (!isLive(url)) return json(bundled)
      if (dropped) return json(DAY)
      dropped = true
      throw new Error('connection lost')
    }))
    // Act
    const [first, second] = [await fetchForecast(), await fetchForecast()]
    // Assert
    expect(first?.generated_at).toBe(bundled.generated_at)
    expect(second?.generated_at).toBe(DAY.generated_at)
  })

  it('does not keep a live feed that cannot be read: the next reader gets it repaired', async () => {
    // Arrange
    const live = vi.fn().mockReturnValueOnce(unreadable).mockReturnValue(DAY)
    openAt('2026-12-23T12:05:00Z', vi.fn(async (url: string) => json(isLive(url) ? live() : bundled)))
    // Act
    const [first, second] = [await fetchForecast(), await fetchForecast()]
    // Assert
    expect(first?.generated_at).toBe(bundled.generated_at)
    expect(second?.generated_at).toBe(DAY.generated_at)
  })

  it('does not hand a live feed that cannot be read to the data sources page', async () => {
    // Arrange
    openAt('2026-12-23T12:05:00Z', vi.fn(async (url: string) => json(isLive(url) ? unreadable : bundled)))
    // Act
    const polled = await loadForecast()
    // Assert
    expect(polled.generated_at).toBe(bundled.generated_at)
  })
})
