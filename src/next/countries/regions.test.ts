import { expect, it } from 'vitest'
import { countriesOf, REGIONS } from './regions'

it('has each of the 163 countries of the record in one region', () => {
  const all = REGIONS.flatMap(([region]) => countriesOf(region))
  expect(all.every((code) => /^[A-Z]{2}$/.test(code))).toBe(true)
  expect(new Set(all).size).toBe(all.length)
  expect(all).toHaveLength(163)
})
