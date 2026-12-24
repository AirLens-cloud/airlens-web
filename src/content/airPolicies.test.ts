import { describe, expect, it } from 'vitest'
import { airPolicy } from './airPolicies'

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
const names = new Intl.DisplayNames('en', { type: 'region' })

/** All that are here, whatever their code. */
const all = LETTERS.flatMap((a) => LETTERS.map((b) => a + b)).flatMap((code) => {
  const policy = airPolicy(code)
  return policy ? [{ code, ...policy }] : []
})

describe('the policies on air', () => {
  it('are of countries, and none of a country where we confirmed none', () => {
    expect(all.length).toBe(30)
    expect(all.filter(({ code }) => names.of(code) === code)).toEqual([])
    // Its index entry is about mercury, that of Belgium about Brussels alone.
    expect(airPolicy('JP')).toBeNull()
    expect(airPolicy('BE')).toBeNull()
    expect(airPolicy('kr')).toEqual(airPolicy('KR'))
  })

  it('all have a name in both languages, a year that is over, and where they were read', () => {
    for (const { name, nameKo, from, url } of all) {
      expect(name).toMatch(/^[A-Z][^가-힣]{10,}$/)
      expect(nameKo).toMatch(/[가-힣]{2}/)
      expect(from).toBeGreaterThanOrEqual(1999)
      expect(from).toBeLessThan(2026)
      expect(new URL(url).protocol).toBe('https:')
      expect(url).not.toMatch(/[ ']/)
    }
  })

  it('have the same numbers in their name in both languages', () => {
    for (const { name, nameKo } of all) expect(nameKo.match(/\d+/g)).toEqual(name.match(/\d+/g))
  })

  it.each([
    ['KR', 2019, 'Special Act on the Reduction and Management of Fine Dust'],
    // Passed in 2008, in force from 2011.
    ['IL', 2011, 'Clean Air Law'],
    // Our index has 2021.
    ['PT', 2016, 'National Air Strategy (ENAR 2020)'],
  ])('has for %s what began in %i', (code, from, name) => {
    expect(airPolicy(code)).toMatchObject({ from, name })
  })
})
