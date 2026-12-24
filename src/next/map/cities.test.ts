import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { loadCityCatalog } from '../../lib/cityCatalog'
import { clearResourceCache } from '../../lib/resourceCache'
import { useCities } from './cities'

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
  expect(result.current).toEqual([])
  await waitFor(() =>
    expect(result.current.map(({ name }) => name)).toEqual([
      'Tokyo',
      'Seoul',
      'Andorra la Vella',
      'Incheon',
      'Yerevan',
    ]),
  )
})

it('has none where they do not come', async () => {
  vi.mocked(loadCityCatalog).mockRejectedValue(new Error('gone'))
  const { result } = renderHook(useCities)
  await Promise.resolve()
  expect(result.current).toEqual([])
})
