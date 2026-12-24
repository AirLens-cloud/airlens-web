import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { loadCityCatalog } from '../../lib/cityCatalog'
import { clearResourceCache } from '../../lib/resourceCache'
import type { LocationSource } from '../../lib/location/resolveLocation'
import { ownOf, useCities } from './cities'

vi.mock('../../lib/cityCatalog', () => ({ loadCityCatalog: vi.fn() }))

beforeEach(clearResourceCache)

it('puts the largest cities first, and the others by the alphabet', async () => {
  vi.mocked(loadCityCatalog).mockResolvedValue(
    ['Andorra la Vella', 'Incheon', 'Seoul', 'Tokyo', 'Yerevan'].map((name) => ({
      name,
      countryCode: 'XX',
      lat: 0,
      lon: 0,
    })),
  )
  const { result } = renderHook(useCities)
  // Not none: that would be known.
  expect(result.current).toBeNull()
  await waitFor(() =>
    expect(result.current?.map(({ name }) => name)).toEqual([
      'Tokyo',
      'Seoul',
      'Andorra la Vella',
      'Incheon',
      'Yerevan',
    ]),
  )
})

it('knows the one that the reader is in', () => {
  const at = (name: string, countryCode: string, lat: number, lon: number) => ({ name, countryCode, lat, lon })
  const london = at('London', 'GB', 51.51, -0.13)
  const cities = [at('Seoul', 'KR', 37.57, 126.98), london]
  const own = (label: string, lat: number, lon: number, source: LocationSource = 'approx') =>
    ownOf(cities, { label, lat, lon, source })
  expect(own('London', 51.45, 0.2)).toBe(london)
  expect(own('London, GB', 51.51, -0.13, 'search')).toBe(london)
  // There is one in Canada, and more of them farther south and west.
  expect(own('London', 42.98, -81.25)).toBeUndefined()
  expect(own('London', 42.98, -0.13)).toBeUndefined()
  expect(own('London', 51.51, -81.25)).toBeUndefined()
  expect(own('Paris', 51.51, -0.13)).toBeUndefined()
  expect(own('My location', 51.51, -0.13, 'geolocation')).toBeUndefined()
  expect(ownOf(cities, null)).toBeUndefined()
})

it('has none where they do not come', async () => {
  vi.mocked(loadCityCatalog).mockRejectedValue(new Error('gone'))
  const { result } = renderHook(useCities)
  await waitFor(() => expect(result.current).toEqual([]))
})
