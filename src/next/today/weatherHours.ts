/** The weather of the hours ahead, to go with their air. */
import { fetchWeather } from '../../api/weatherProxy'
import { HOUR_MS } from '../lib/air'

export interface WeatherHour {
  ms: number
  /** °C. Like the two below, `null` where the source has no value. */
  warmth: number | null
  /** Metres per second. */
  wind: number | null
  /** How likely it is to rain or snow (percent). */
  wet: number | null
}

/** The last of the 24 hours is still in there when the answer comes out of a cache,
    where it may have been for four. */
const HOURS = 30

/** The weather in the hour that begins at `ms`. Where clocks run half an hour off, that
    is the weather in the middle of it. */
export const weatherAt = (hours: WeatherHour[], ms: number) =>
  hours.find((hour) => hour.ms >= ms && hour.ms < ms + HOUR_MS)

export async function fetchWeatherHours(lat: number, lon: number): Promise<WeatherHour[] | 'failed'> {
  // As exact as weather gets: nobody needs to know which house it is for.
  const ask = () => fetchWeather(Math.round(lat * 100) / 100, Math.round(lon * 100) / 100, HOURS)
  // One in eight answers was an error, and the next one was fine (2026-12-24).
  const answer = (await ask()) ?? (await ask())
  const offset = answer?.utc_offset_seconds
  // The proxy also passes on an answer without hours.
  if (!answer?.hourly?.time || typeof offset !== 'number') return 'failed'
  const { time, temperature_2m, wind_speed_10m, precipitation_probability } = answer.hourly
  return time.map((at, i) => {
    const wind = wind_speed_10m?.[i] ?? null
    return {
      ms: Date.parse(`${at}Z`) - offset * 1000,
      warmth: temperature_2m?.[i] ?? null,
      wind: wind === null ? null : wind / 3.6, // it comes in km/h
      // This one is told for the hour before.
      wet: precipitation_probability?.[i + 1] ?? null,
    }
  })
}
