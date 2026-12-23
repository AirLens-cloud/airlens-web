// forecastSource — the feed starts every city at 00:00 UTC of its generation
// day, while every reader takes `hourly[0]` as "now". The regression this file
// exists to catch: an evening visitor shown the midnight value as the current
// one (Tokyo, 2026-12-23: 84 shown while the current hour said 116).
import { describe, it, expect, vi, afterEach } from 'vitest'
import { fetchForecast, fromCurrentHour } from './forecastSource'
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
  it('hands readers the current hour first', async () => {
    // Arrange
    vi.useFakeTimers({ now: Date.parse('2026-12-23T12:05:00Z'), toFake: ['Date'] })
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(DAY), { headers: { 'content-type': 'application/json' } })),
    )
    // Act
    const result = await fetchForecast()
    // Assert
    expect(result?.cities[0].hourly[0].pm25).toBe(116)
  })
})
