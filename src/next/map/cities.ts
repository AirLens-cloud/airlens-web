/** The cities whose names are on the map, and in the list below it. */
import { useCachedResource } from '../../hooks/useCachedResource'
import { loadCityCatalog, type WeatherCity } from '../../lib/cityCatalog'
import { FEED_CACHE_TTL_MS } from '../../lib/config/feeds'
import type { ResolvedLocation } from '../../lib/location/resolveLocation'
import { cityOf } from '../lib/place'

/** Roughly by how many people live there. The map has no room for every name, and the
    catalog goes by the alphabet: Incheon would stand where Seoul belongs. */
const LARGEST = [
  'Tokyo', 'Delhi', 'Shanghai', 'São Paulo', 'Mexico City', 'Cairo', 'Mumbai', 'Beijing', 'Dhaka',
  'New York', 'Buenos Aires', 'Chongqing', 'Istanbul', 'Manila', 'Lagos', 'Rio de Janeiro',
  'Tianjin', 'Kinshasa', 'Guangzhou', 'Los Angeles', 'Moscow', 'Shenzhen', 'Paris', 'Jakarta',
  'Bangkok', 'Seoul', 'London', 'Chengdu', 'Nanjing', 'Ho Chi Minh City', 'Luanda', 'Hong Kong',
  'Hangzhou', 'Riyadh', 'Santiago', 'Toronto', 'Sydney', 'Nairobi', 'Hanoi', 'Rome', 'Montreal',
  'Kabul', 'Berlin', 'Busan', 'Vienna',
]

const rank = ({ name }: WeatherCity) => {
  const at = LARGEST.indexOf(name)
  return at < 0 ? LARGEST.length : at
}

const loadCities = () =>
  loadCityCatalog().then(
    (cities) => cities.sort((a, b) => rank(a) - rank(b)),
    // The map does without them.
    () => [],
  )

/** `null` until it is known whether they come. */
export const useCities = () =>
  useCachedResource<WeatherCity[] | null>('cities', loadCities, FEED_CACHE_TTL_MS, null)

/** The one that the reader is in. Its value is read where they are, as on every screen: that
    can be the next cell. */
export function ownOf(cities: WeatherCity[], location: ResolvedLocation | null) {
  const city = location && cityOf(location)
  if (!city) return
  // There is a London in Canada too.
  return cities.find(
    ({ name, lat, lon }) =>
      name === city[0] && Math.abs(lat - location.lat) < 1 && Math.abs(lon - location.lon) < 1,
  )
}
