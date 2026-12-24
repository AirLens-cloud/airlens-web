import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fetchAllCountrySeries } from '../../api/countrySeries'
import { fetchRecord, latest } from './record'

vi.mock('../../api/countrySeries')

const series = (countryCode: string, values: number[], more = {}) => ({
  countryCode,
  points: values.map((pm25, i) => ({ year: 1998 + i, pm25, p10: null, p90: null })),
  calibrated: false,
  ...more,
})

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

it('has the countries from the clearest to the haziest in the last year', async () => {
  vi.mocked(fetchAllCountrySeries).mockResolvedValue([
    series('KR', [30, 28, 25.9], { calibrated: true }),
    series('FI', [9, 8, 4.57]),
    series('PK', [60, 70, 80.42]),
  ])
  expect(await fetchRecord()).toEqual({
    from: 1998,
    to: 2000,
    adjusted: 1,
    countries: [
      { code: 'FI', name: ['Finland', '핀란드'], years: [9, 8, 4.57] },
      { code: 'KR', name: ['South Korea', '대한민국'], years: [30, 28, 25.9] },
      { code: 'PK', name: ['Pakistan', '파키스탄'], years: [60, 70, 80.42] },
    ],
  })
})

it('takes the last year for now', () => {
  expect(latest({ code: 'FI', name: ['Finland', '핀란드'], years: [9, 8, 4.57] })).toBe(4.57)
})

it('has those with the same value by their names, so that they keep their places', async () => {
  vi.mocked(fetchAllCountrySeries).mockResolvedValue([
    series('SE', [5]),
    series('NO', [5]),
    series('AU', [5]),
  ])
  expect(await fetchRecord()).toMatchObject({
    countries: [{ code: 'AU' }, { code: 'NO' }, { code: 'SE' }],
  })
})

it('leaves out a country that has not all of the years, and does not count it', async () => {
  const { points } = series('TV', [6, 6, 6])
  vi.mocked(fetchAllCountrySeries).mockResolvedValue([
    series('FI', [9, 8, 4.57]),
    series('TV', [], { points: [points[0], points[2]], calibrated: true }),
  ])
  expect(await fetchRecord()).toMatchObject({ countries: [{ code: 'FI' }], adjusted: 0 })
})

it('says so when it could not be read', async () => {
  vi.mocked(fetchAllCountrySeries).mockRejectedValue(new Error('HTTP 503'))
  expect(await fetchRecord()).toBe('failed')
})
