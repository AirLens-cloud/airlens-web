import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fetchAllCountrySeries } from '../../api/countrySeries'
import { fetchRecord, latest, writeAverage } from './record'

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

it('has the years that most of them have, whatever a few of them say', async () => {
  const from1997 = { ...series('KR', [40, 30, 28, 25.9]) }
  from1997.points = from1997.points.map((point) => ({ ...point, year: point.year - 1 }))
  vi.mocked(fetchAllCountrySeries).mockResolvedValue([
    from1997,
    series('FI', [9, 8, 4.57]),
    series('AU', [9, 8, 5.18]),
    // The first to have the year after.
    series('PK', [60, 70, 80.42, 99]),
    series('TV', [6]),
  ])
  expect(await fetchRecord()).toMatchObject({
    from: 1998,
    to: 2000,
    countries: [
      { code: 'FI', years: [9, 8, 4.57] },
      { code: 'AU', years: [9, 8, 5.18] },
      { code: 'KR', years: [30, 28, 25.9] },
      { code: 'PK', years: [60, 70, 80.42] },
    ],
  })
})

it('says so when none has all of the years', async () => {
  const { points } = series('FI', [9, 8, 4.57])
  vi.mocked(fetchAllCountrySeries).mockResolvedValue([
    series('FI', [], { points: [points[0], points[2]] }),
  ])
  expect(await fetchRecord()).toBe('failed')
})

it.each([
  [4.57, '4.6'],
  [4.96, '5'],
  [5, '5'],
  [5.01, '5.1'],
  [5.04, '5.1'],
  [5.18, '5.2'],
  [25.94, '26'],
])('writes %d as %s: none above the guideline as if it met it', (pm25, written) => {
  expect(writeAverage(pm25)).toBe(written)
})

it('says so when it could not be read', async () => {
  vi.mocked(fetchAllCountrySeries).mockRejectedValue(new Error('HTTP 503'))
  expect(await fetchRecord()).toBe('failed')
})
