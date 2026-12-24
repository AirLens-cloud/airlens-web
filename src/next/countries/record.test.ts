import { expect, it } from 'vitest'
import type { Both } from '../lib/lang'
import { changeOf, latest, LIKELY, RECORD, SOURCE, writeAverage, writeChange } from './record'
import { countriesOf, REGIONS } from './regions'
import { measuredOf } from './years'

const { from, to, countries } = RECORD

it('has every country of the regions, each with all of the years', () => {
  const all = REGIONS.flatMap(([region]) => countriesOf(region))
  expect(countries.map(({ code }) => code).sort()).toEqual(all.sort())
  for (const { code, years } of countries) {
    expect(years, code).toHaveLength(to - from + 1)
    // Those of whole years, in µg/m³.
    expect(Math.min(...years), code).toBeGreaterThan(1)
    expect(Math.max(...years), code).toBeLessThan(120)
  }
})

it('has them from the clearest to the haziest in the last year, by name where two are the same', () => {
  countries.slice(1).forEach((country, i) => {
    const before = countries[i]
    const by = latest(country) - latest(before) || country.name[0].localeCompare(before.name[0])
    expect(by, `${before.code} ${country.code}`).toBeGreaterThan(0)
  })
})

it('is as near to what stations measured in South Korea as it says it mostly is', () => {
  const measured = measuredOf(countries.find(({ code }) => code === 'KR')!, from)
  expect(measured.length).toBeGreaterThan(9)
  for (const { year, pm25, estimate } of measured) {
    expect(pm25 / estimate!, String(year)).toBeGreaterThan(LIKELY[0])
    expect(pm25 / estimate!, String(year)).toBeLessThan(LIKELY[1])
  }
})

it('leads to the page of the very edition that it is from', () => {
  const [, edition] = /^WashU SatPM V([\d.GL]+)$/.exec(SOURCE.name)!
  expect(SOURCE.url).toContain(edition.toLowerCase().replaceAll('.', '-'))
})

it('takes the last year for now, and the first for how it changed', () => {
  const finland = { code: 'FI', name: ['Finland', '핀란드'] as Both, years: [9, 12, 4.5] }
  expect(latest(finland)).toBe(4.5)
  expect(changeOf(finland)).toBe(-4.5)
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
