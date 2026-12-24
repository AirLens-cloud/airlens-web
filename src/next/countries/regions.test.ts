import { expect, it } from 'vitest'
import { fullCountryName } from '../lib/place'
import { countriesOf, REGIONS } from './regions'

it('has 163 countries, each in one region', () => {
  const all = REGIONS.flatMap(([region]) => countriesOf(region))
  // What is not a country has no name of its own.
  expect(all.filter((code) => fullCountryName(code)[0] === code)).toEqual([])
  expect(new Set(all).size).toBe(all.length)
  expect(all).toHaveLength(163)
})
