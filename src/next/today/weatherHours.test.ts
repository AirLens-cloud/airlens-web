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
  precipitation_probability: [15, 40],
})

afterEach(() => vi.mocked(fetchWeather).mockReset())

describe('fetchWeatherHours', () => {
  it('reads the local hours of the place, and its wind in metres per second', async () => {
    vi.mocked(fetchWeather).mockResolvedValue(SEOUL)
    expect(await fetchWeatherHours(37.57, 126.98)).toEqual([
      // The 40 percent of ten o'clock are for the hour from nine to ten.
      { ms: Date.parse('2026-12-24T00:00Z'), warmth: -3.4, wind: 2, wet: 40 },
      { ms: Date.parse('2026-12-24T01:00Z'), warmth: 0, wind: 0, wet: null },
    ])
  })

  it('asks for enough of them that the last of a day is still there in an old answer', async () => {
    vi.mocked(fetchWeather).mockResolvedValue(SEOUL)
    await fetchWeatherHours(37.57, 126.98)
    expect(vi.mocked(fetchWeather).mock.calls).toEqual([[37.57, 126.98, 30]])
  })

  it('asks once more after an error, and only once', async () => {
    vi.mocked(fetchWeather).mockResolvedValueOnce(null).mockResolvedValueOnce(SEOUL)
    expect(await fetchWeatherHours(37.57, 126.98)).toHaveLength(2)
    vi.mocked(fetchWeather).mockReset().mockResolvedValue(null)
    expect(await fetchWeatherHours(37.57, 126.98)).toBe('failed')
    expect(fetchWeather).toHaveBeenCalledTimes(2)
  })

  it.each([undefined, null])('does not guess at the clock of the place: %s', async (offset) => {
    vi.mocked(fetchWeather).mockResolvedValue({
      hourly: SEOUL.hourly,
      utc_offset_seconds: offset as never,
    })
    expect(await fetchWeatherHours(37.57, 126.98)).toBe('failed')
  })

  it.each([undefined, {}])('says so when an answer comes without hours: %j', async (hourly) => {
    vi.mocked(fetchWeather).mockResolvedValue(answer(hourly as never))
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

  it('finds the hour', () => {
    const hours = [at(0), at(HOUR), at(2 * HOUR)]
    expect(weatherAt(hours, HOUR)).toBe(hours[1])
    expect(weatherAt(hours, 3 * HOUR)).toBeUndefined()
    expect(weatherAt(hours, -HOUR)).toBeUndefined()
  })

  it('takes the middle of it where clocks run half an hour off', () => {
    // An hour of the forecast is 05:30 to 06:30 in Delhi. Its weather is for 05:00, 06:00…
    const hours = [at(-HOUR / 2), at(HOUR / 2), at(1.5 * HOUR)]
    expect(weatherAt(hours, 0)).toBe(hours[1])
    expect(weatherAt(hours, HOUR)).toBe(hours[2])
  })
})
