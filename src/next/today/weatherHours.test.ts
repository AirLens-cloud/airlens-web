import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchWeather } from '../../api/weatherProxy'
import type { OpenMeteoWeatherProxyResponse } from '../../types/forecast'
import { fetchWeatherHours, weatherAt } from './weatherHours'

vi.mock('../../api/weatherProxy', () => ({ fetchWeather: vi.fn() }))

const HOUR = 3_600_000

const answer = (
  hourly: OpenMeteoWeatherProxyResponse['hourly'],
  offset: number | undefined = 9 * 3600,
): OpenMeteoWeatherProxyResponse => ({ hourly, utc_offset_seconds: offset })

const SEOUL = answer({
  time: ['2026-12-24T09:00', '2026-12-24T10:00'],
  temperature_2m: [-3.4, 0],
  wind_speed_10m: [7.2, 0],
  precipitation_probability: [0, 40],
})

afterEach(() => vi.mocked(fetchWeather).mockReset())

describe('fetchWeatherHours', () => {
  it('reads the local hours of the place, and its wind in metres per second', async () => {
    vi.mocked(fetchWeather).mockResolvedValue(SEOUL)
    expect(await fetchWeatherHours(37.57, 126.98)).toEqual([
      { ms: Date.parse('2026-12-24T00:00Z'), warmth: -3.4, wind: 2, wet: 0 },
      { ms: Date.parse('2026-12-24T01:00Z'), warmth: 0, wind: 0, wet: 40 },
    ])
  })

  it('tells nobody more than the neighbourhood', async () => {
    vi.mocked(fetchWeather).mockResolvedValue(SEOUL)
    await fetchWeatherHours(37.566535, 126.977969)
    expect(vi.mocked(fetchWeather).mock.calls).toEqual([[37.57, 126.98, 26]])
  })

  it('asks once more after an error, and only once', async () => {
    vi.mocked(fetchWeather).mockResolvedValueOnce(null).mockResolvedValueOnce(SEOUL)
    expect(await fetchWeatherHours(37.57, 126.98)).toHaveLength(2)
    vi.mocked(fetchWeather).mockReset().mockResolvedValue(null)
    expect(await fetchWeatherHours(37.57, 126.98)).toBe('failed')
    expect(fetchWeather).toHaveBeenCalledTimes(2)
  })

  it('does not guess at the clock of the place', async () => {
    vi.mocked(fetchWeather).mockResolvedValue({ hourly: SEOUL.hourly })
    expect(await fetchWeatherHours(37.57, 126.98)).toBe('failed')
  })

  it('has no value where the source has none', async () => {
    vi.mocked(fetchWeather).mockResolvedValue(
      answer({ time: ['2026-12-24T09:00'], temperature_2m: [null as never] }),
    )
    expect(await fetchWeatherHours(37.57, 126.98)).toEqual([
      { ms: Date.parse('2026-12-24T00:00Z'), warmth: null, wind: null, wet: null },
    ])
  })
})

describe('weatherAt', () => {
  const at = (ms: number) => ({ ms, warmth: 1, wind: 1, wet: 1 })

  it('finds the hour, also where clocks run half an hour off', () => {
    const hours = [at(0), at(HOUR), at(2 * HOUR)]
    expect(weatherAt(hours, HOUR)).toBe(hours[1])
    // The weather of Delhi is for 05:30 UTC, the forecast for 05:00.
    expect(weatherAt([at(HOUR / 2), at(1.5 * HOUR)], HOUR)?.ms).toBe(HOUR / 2)
    expect(weatherAt(hours, 3 * HOUR)).toBeUndefined()
  })
})
