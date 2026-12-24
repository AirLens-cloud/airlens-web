/**
 * City catalog for the location search. Reads the city list off the live
 * forecast feed (`fetchForecast()`, `src/lib/today/forecastSource.ts`) — the
 * same feed the capsule takes its reading from — so every city a visitor can
 * pick is one the site has a value for.
 *
 * It used to read a 50-city snapshot committed in April 2026, which had none
 * of Seoul, Tokyo, London, Paris, New York or Delhi.
 */
import type { ForecastCity } from '../types/forecast'
import { CITY_ALIASES } from './cityAliases'
import { fetchForecast } from './today/forecastSource'

export interface WeatherCity {
  name: string
  lat: number
  lon: number
  countryCode: string
  /** Other names the search accepts — the Korean name first (`cityAliases.ts`). */
  aliases?: readonly string[]
}

/** A city of the forecast as the search knows it. */
export function toWeatherCity(c: Omit<ForecastCity, 'hourly'>): WeatherCity {
  const city: WeatherCity = { name: c.name, lat: c.lat, lon: c.lon, countryCode: c.country_code }
  const aliases = CITY_ALIASES[c.name]
  return aliases ? { ...city, aliases } : city
}

/** Throws when no forecast source answers — the caller decides the fallback. */
export async function loadCityCatalog(): Promise<WeatherCity[]> {
  const forecast = await fetchForecast()
  if (!forecast) throw new Error('city catalog unavailable: no forecast source answered')
  return forecast.cities.map(toWeatherCity).sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

/** Lower-case with accents dropped, so "sao paulo" finds "São Paulo". Put back
 * together at the end: with Korean syllables left in pieces, "서" would also
 * start "성도" and take Enter to Chengdu instead of Seoul. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').toLowerCase()
}

/** What the search can find: a city, or a country. */
type Named = Pick<WeatherCity, 'name' | 'countryCode' | 'aliases'>

/** 0 = the query is a whole name, 1 = a name starts with it, 2 = it is the
 * country code, 3 = found elsewhere, null = no match. */
function matchRank(city: Named, q: string): number | null {
  const names = [city.name, ...(city.aliases ?? [])].map(fold)
  const country = fold(city.countryCode)
  if (names.includes(q)) return 0
  if (names.some((n) => n.startsWith(q))) return 1
  if (country === q) return 2
  if (names.some((n) => n.includes(q)) || country.includes(q)) return 3
  return null
}

/**
 * Match against city name, alias or country code, best match first (the search
 * highlights the first row, and Enter picks it). Empty query = no filter.
 */
export function filterCities<T extends Named>(cities: T[], query: string): T[] {
  const q = fold(query.trim())
  if (!q) return cities
  return cities
    .map((city) => ({ city, rank: matchRank(city, q) }))
    .filter((m): m is { city: T; rank: number } => m.rank !== null)
    .sort((a, b) => a.rank - b.rank)
    .map((m) => m.city)
}
