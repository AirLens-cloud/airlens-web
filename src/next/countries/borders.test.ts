import { describe, expect, it } from 'vitest'
import { neighborsOf } from './borders'
import { countriesOf, REGIONS } from './regions'

const ALL = REGIONS.flatMap(([region]) => countriesOf(region))

describe('the neighbors of a country', () => {
  it('are two at least, but for three countries that have no more than one', () => {
    expect(ALL.filter((code) => neighborsOf(code).length < 2).sort()).toEqual(['CA', 'MU', 'NZ'])
    expect(neighborsOf('NZ')).toEqual(['AU'])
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
    ['two from further away, where none is near', 'IS', 'NO GB'],
    ['also the one that lies inside of it', 'ZA', 'MZ ZW NA BW LS SZ'],
    ['set by hand, where the sea is wide', 'AU', 'ID PG NZ'],
  ])('are %s', (_, code, near) => {
    expect(neighborsOf(code)).toEqual(near.split(' '))
  })

  it('are none where the country is not in the record', () => {
    expect(neighborsOf('HK')).toEqual([])
  })
})
