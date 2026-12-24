import { describe, expect, it } from 'vitest'
import { annualPm25Standard } from './annualPm25Standards'

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
const names = new Intl.DisplayNames('en', { type: 'region' })

/** All that are here, whatever their code. */
const all = LETTERS.flatMap((a) => LETTERS.map((b) => a + b)).flatMap((code) => {
  const standard = annualPm25Standard(code)
  return standard ? [{ code, ...standard }] : []
})

describe('the yearly standards for PM2.5', () => {
  it('are of countries, and none of a country we have not read', () => {
    expect(all.length).toBeGreaterThan(80)
    expect(all.filter(({ code }) => names.of(code) === code)).toEqual([])
    expect(annualPm25Standard('KE')).toBeNull()
    // Its parts have standards of their own.
    expect(annualPm25Standard('GB')).toBeNull()
    expect(annualPm25Standard('kr')).toEqual(annualPm25Standard('KR'))
  })

  it('all say where and when they were read', () => {
    for (const { law, url, checkedOn } of all) {
      expect(law.trim().length).toBeGreaterThan(5)
      expect(new URL(url).protocol).toBe('https:')
      expect(url).not.toMatch(/[ ']/)
      expect(checkedOn).toMatch(/^20\d\d-[01]\d-[0-3]\d$/)
      expect(Date.parse(checkedOn)).not.toBeNaN()
    }
  })

  it('are no lower than the guideline and no higher than any that was read', () => {
    for (const { pm25 } of all) {
      if (pm25 === null) continue
      expect(pm25).toBeGreaterThanOrEqual(5)
      expect(pm25).toBeLessThanOrEqual(40)
    }
  })

  it('only ever get lower, and later than the day they were read', () => {
    const later = all.filter(({ next }) => next)
    expect(later.length).toBeGreaterThan(27)
    for (const { pm25, next, checkedOn } of later) {
      expect(next!.pm25).toBeLessThan(pm25!)
      expect(next!.from).toBeGreaterThan(Number(checkedOn.slice(0, 4)))
    }
  })

  it('are the same for the 27 members of the EU, and only for them', () => {
    const shared = all.filter(({ eu }) => eu)
    expect(shared.length).toBe(27)
    expect(new Set(shared.map(({ pm25, next, url }) => `${pm25} ${next?.pm25} ${url}`)).size).toBe(1)
    expect(annualPm25Standard('NO')?.eu).toBeUndefined()
  })

  it.each([
    ['KR', 15, undefined],
    ['US', 9, undefined],
    ['DE', 25, { pm25: 10, from: 2030 }],
    ['CN', 30, { pm25: 25, from: 2031 }],
    ['CA', 8.8, { pm25: 8, from: 2030 }],
    ['IN', 40, undefined],
    ['TW', 12, undefined],
    ['TR', null, undefined],
    ['AU', 8, undefined],
  ])('%s: %s', (code, pm25, next) => {
    expect(annualPm25Standard(code)).toMatchObject(next ? { pm25, next } : { pm25 })
    expect(annualPm25Standard(code)?.next).toEqual(next)
  })
})
