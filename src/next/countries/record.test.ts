import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fetchAllCountrySeries } from '../../api/countrySeries'
import type { Both } from '../lib/lang'
import { changeOf, fetchRecord, latest, writeAverage, writeChange } from './record'

vi.mock('../../api/countrySeries')

const series = (countryCode: string, values: number[], more = {}) => ({
  countryCode,
  points: values.map((pm25, i) => ({ year: 1998 + i, pm25, p10: pm25 - 1, p90: pm25 + 1 })),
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
    series('KR', [30, 28, 26], { calibrated: true }),
    series('FI', [9, 8, 4.5]),
    series('PK', [60, 70, 80]),
  ])
  expect(await fetchRecord()).toEqual({
    from: 1998,
    to: 2000,
    countries: [
      {
        code: 'FI',
        name: ['Finland', '핀란드'],
        years: [9, 8, 4.5],
        ranges: [[8, 10], [7, 9], [3.5, 5.5]],
        adjusted: false,
      },
      {
        code: 'KR',
        name: ['South Korea', '대한민국'],
        years: [30, 28, 26],
        ranges: [[29, 31], [27, 29], [25, 27]],
        adjusted: true,
      },
      {
        code: 'PK',
        name: ['Pakistan', '파키스탄'],
        years: [60, 70, 80],
        ranges: [[59, 61], [69, 71], [79, 81]],
        adjusted: false,
      },
    ],
  })
})

it('takes the last year for now, and the first for how it changed', () => {
  const finland = {
    code: 'FI',
    name: ['Finland', '핀란드'] as Both,
    years: [9, 12, 4.5],
    ranges: [],
    adjusted: false,
  }
  expect(latest(finland)).toBe(4.5)
  expect(changeOf(finland)).toBe(-4.5)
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

it('leaves out a country that has not all of the years', async () => {
  const { points } = series('TV', [6, 6, 6])
  vi.mocked(fetchAllCountrySeries).mockResolvedValue([
    series('FI', [9, 8, 4.57]),
    series('TV', [], { points: [points[0], points[2]] }),
  ])
  expect(await fetchRecord()).toMatchObject({ countries: [{ code: 'FI' }] })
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
  [4.96, '5.0'],
  [5, '5.0'],
  [5.01, '5.1'],
  [5.04, '5.1'],
  [5.18, '5.2'],
  [8.98, '9.0'],
  [9.94, '9.9'],
  [9.95, '10'],
  // Not a level of the day, which would have it as 15.2.
  [15.2, '15'],
  [25.94, '26'],
])('writes %d as %s: none above the guideline as if it met it', (pm25, written) => {
  expect(writeAverage(pm25)).toBe(written)
})

it.each([
  [5.04, '5.1'],
  [9, '9.0'],
  [9.04, '9.1'],
  [15, '15'],
  [15.3, '15.3'],
  [15.02, '15.1'],
  [15.6, '16'],
  [24.8, '25'],
])('writes %d as %s where 9 and 15 are limits as well', (pm25, written) => {
  expect(writeAverage(pm25, [5, 9, 15])).toBe(written)
})

it.each([
  [-13.96, '−14'],
  [-9.02, '−9.0'],
  [0.36, '+0.4'],
  [31.02, '+31'],
  [0, '0'],
  [-0.04, '0'],
])('writes a change of %d as %s', (by, written) => {
  expect(writeChange(by)).toBe(written)
})

it('says so when it could not be read', async () => {
  vi.mocked(fetchAllCountrySeries).mockRejectedValue(new Error('HTTP 503'))
  expect(await fetchRecord()).toBe('failed')
})
