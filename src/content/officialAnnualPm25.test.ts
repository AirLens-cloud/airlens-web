/**
 * officialAnnualPm25 — the hand-copied government series (AAA).
 */
import { describe, it, expect } from 'vitest'
import { officialAnnualPm25 } from './officialAnnualPm25'

describe('officialAnnualPm25', () => {
  it('lists Korea year by year with no gap, so the last point is the latest', () => {
    // Act
    const years = officialAnnualPm25('kr')?.points.map((p) => p.year) ?? []
    // Assert — callers read `.at(-1)` as "latest"; a misordered or missing year
    // would put a wrong year beside the headline number.
    expect(years).toEqual(Array.from({ length: years.length }, (_, i) => years[0] + i))
    expect(years.length).toBeGreaterThan(1)
  })

  it('returns null for a country with no recorded government series', () => {
    expect(officialAnnualPm25('JP')).toBeNull()
  })
})
