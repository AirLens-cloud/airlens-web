/** A city in the address: /today?city=sao-paulo shows its day, and leaves the reader's own place. */
import { loadCityCatalog, type WeatherCity } from '../../lib/cityCatalog'
import { useLocationChoiceStore as store, type LocationChoice } from '../../store/locationChoiceStore'
import { href } from '../routes'

/** "São Paulo" as it stands in an address: sao-paulo. */
const slugOf = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[a-z0-9]+/g)
    ?.join('-')

/** The address of a city's day. */
export const dayOf = ({ name }: Pick<WeatherCity, 'name'>) => href(`/today?city=${slugOf(name)}`)

/** Run before the first render. The city stands in for the reader's choice, but is not kept:
    without it in the address, every screen is about their own place again. */
export async function showAsked(): Promise<void> {
  const asked = new URLSearchParams(window.location.search).get('city')
  if (!asked) return
  const own = store.getState().choice
  let shown: LocationChoice | null = null
  // Where the city is comes with the list of them. No other place is to be shown until then.
  store.setState({ choice: shown, approxRequested: true })
  const stop = store.subscribe(({ choice }) => {
    if (choice === shown) return
    stop()
    // They picked another one, which the address must not take back.
    const url = new URL(window.location.href)
    url.searchParams.delete('city')
    window.history.replaceState(null, '', url)
  })

  const cities = await loadCityCatalog().catch((): WeatherCity[] => [])
  if (!store.getState().choice) {
    const slug = slugOf(asked)
    const city = cities.find(({ name }) => slug && slugOf(name) === slug)
    shown = city
      ? { lat: city.lat, lon: city.lon, label: `${city.name}, ${city.countryCode}`, source: 'search' }
      : own
    store.setState({ choice: shown })
  }
  store.setState({ approxRequested: false })
  store.getState().loadApprox()
}
