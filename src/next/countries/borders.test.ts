import { describe, expect, it } from 'vitest'
import { neighborsOf } from './borders'
import { countriesOf, REGIONS } from './regions'

const ALL = REGIONS.flatMap(([region]) => countriesOf(region))

describe('the neighbors of a country', () => {
  it('are there for every country of the record, two of them at least', () => {
    expect(ALL.filter((code) => neighborsOf(code).length < 2)).toEqual([])
  })

  it('are others of the record, each of them once', () => {
    for (const code of ALL) {
      const near = neighborsOf(code)
      expect(near.filter((one) => one === code || !ALL.includes(one)), code).toEqual([])
      expect(new Set(near).size, code).toBe(near.length)
    }
  })

  it.each([
    ['those with the most people first', 'DE', 'FR PL NL BE CZ AT CH DK LU'],
    ['the nearest across the sea, where it has none on land', 'JP', 'RU KR CN'],
    // The one that it borders is not in the record.
    ['those across the sea from South Korea', 'KR', 'JP CN'],
    ['two at least, however far', 'IS', 'NO GB'],
    ['set by hand, where the sea is wide', 'AU', 'ID PG NZ'],
  ])('are %s', (_, code, near) => {
    expect(neighborsOf(code)).toEqual(near.split(' '))
  })

  it('are none where the country is not in the record', () => {
    expect(neighborsOf('HK')).toEqual([])
  })
})
