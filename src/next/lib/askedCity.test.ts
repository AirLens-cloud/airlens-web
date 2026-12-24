import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { loadCityCatalog, type WeatherCity } from '../../lib/cityCatalog'
import { getApproxLocation } from '../../lib/geo/approxLocation'
import { resolveLocation } from '../../lib/location/resolveLocation'
import { useLocationChoiceStore as store, type LocationChoice } from '../../store/locationChoiceStore'
import { dayOf, showAsked } from './askedCity'

vi.mock('../../lib/cityCatalog', () => ({ loadCityCatalog: vi.fn() }))
vi.mock('../../lib/geo/approxLocation', () => ({ getApproxLocation: vi.fn() }))

const SAO_PAULO: WeatherCity = { name: 'São Paulo', countryCode: 'BR', lat: -23.55, lon: -46.63 }
const TOKYO: WeatherCity = { name: 'Tokyo', countryCode: 'JP', lat: 35.68, lon: 139.65 }
const SEOUL: LocationChoice = { label: 'Seoul, KR', lat: 37.57, lon: 126.98, source: 'search' }

/** Lets the list of cities come. */
let come: (cities: WeatherCity[]) => void
const setItem = vi.fn()

const place = () => {
  const { choice, approx } = store.getState()
  return resolveLocation(choice, approx)?.label ?? null
}
const go = (address: string) => window.history.replaceState(null, '', address)

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem, removeItem: vi.fn() })
  vi.mocked(loadCityCatalog).mockReturnValue(new Promise((resolve) => (come = resolve)))
  vi.mocked(getApproxLocation).mockResolvedValue({ city: 'Lyon', lat: 45.76, lon: 4.84 })
  store.setState({ choice: SEOUL, approx: { status: 'pending' }, approxRequested: false })
})

afterEach(() => {
  go('/')
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('writes the city so that it is found again', async () => {
  expect(dayOf(SAO_PAULO)).toBe('/today?city=sao-paulo')
  expect(dayOf({ name: 'Ho Chi Minh City' })).toBe('/today?city=ho-chi-minh-city')
  go('/next/globe')
  expect(dayOf(SAO_PAULO)).toBe('/next/today?city=sao-paulo')

  go(dayOf(SAO_PAULO))
  const shown = showAsked()
  come([TOKYO, SAO_PAULO])
  await shown
  expect(store.getState().choice).toEqual({ label: 'São Paulo, BR', lat: -23.55, lon: -46.63, source: 'search' })
})

it('shows no other place until it knows where the city is', async () => {
  go('/today?city=tokyo')
  const shown = showAsked()
  // This is what every screen does when it opens.
  store.getState().loadApprox()
  await Promise.resolve()
  expect(place()).toBeNull()
  expect(getApproxLocation).not.toHaveBeenCalled()
  come([TOKYO])
  await shown
  expect(place()).toBe('Tokyo, JP')
  // Some of them want to know that as well.
  expect(getApproxLocation).toHaveBeenCalledTimes(1)
})

it("leaves the reader's own city as it is", async () => {
  go('/today?city=tokyo&lang=ko')
  const shown = showAsked()
  come([TOKYO])
  await shown
  expect(setItem).not.toHaveBeenCalled()
  expect(window.location.search).toBe('?city=tokyo&lang=ko')
})

it('gives way for good to a city that they pick', async () => {
  go('/today?city=tokyo&lang=ko#scale')
  const shown = showAsked()
  come([TOKYO])
  await shown
  store.getState().setChoice(SEOUL)
  expect(place()).toBe('Seoul, KR')
  // Opened again, the address does not bring the other one back.
  expect(window.location.search + window.location.hash).toBe('?lang=ko#scale')
})

it('does so before the list has come, too', async () => {
  go('/today?city=tokyo')
  const shown = showAsked()
  store.getState().setChoice(SEOUL)
  expect(window.location.search).toBe('')
  come([TOKYO])
  await shown
  expect(place()).toBe('Seoul, KR')
})

it('shows their own place for a city that we do not have, and where the list does not come', async () => {
  go('/today?city=atlantis')
  for (const list of [Promise.resolve([TOKYO]), Promise.reject(new Error('gone'))]) {
    vi.mocked(loadCityCatalog).mockReturnValueOnce(list)
    await showAsked()
    expect(store.getState().choice).toBe(SEOUL)
  }
  store.setState({ choice: null, approxRequested: false })
  vi.mocked(loadCityCatalog).mockResolvedValue([TOKYO])
  await showAsked()
  await vi.waitFor(() => expect(place()).toBe('Lyon'))
})

it('does nothing without a city in the address', async () => {
  go('/today?lang=ko')
  await showAsked()
  expect(loadCityCatalog).not.toHaveBeenCalled()
  expect(store.getState()).toMatchObject({ choice: SEOUL, approxRequested: false })
})
