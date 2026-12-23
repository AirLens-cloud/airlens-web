import { describe, expect, it } from 'vitest'
import type { PrimaryReading, PrimaryReadingReady } from '../../lib/reading/resolvePrimaryReading'
import { tierFromPm25 } from '../../lib/reading/tier'
import { readingHere, writeAge, writeValue } from './air'

it.each([
  [0, '0'],
  [7.34, '7.3'],
  [9.97, '10'],
  [12.4, '12'],
  [255.5, '256'],
])('writes a PM2.5 value of %d as %s', (pm25, written) => {
  expect(writeValue(pm25)).toBe(written)
})

it.each([15, 35, 55, 75, 150])('never writes a value above %d as if it were on the limit', (limit) => {
  for (const over of [0.01, 0.2, 0.49, 0.5, 1]) {
    const written = Number(writeValue(limit + over))
    expect(tierFromPm25(written), `${limit + over}`).toBe(tierFromPm25(limit + over))
    expect(Math.abs(written - limit - over)).toBeLessThanOrEqual(0.5)
  }
  expect(writeValue(limit)).toBe(String(limit))
  expect(writeValue(limit - 0.4)).toBe(String(limit))
})

describe('readingHere', () => {
  const from = (distanceKm: number | null) =>
    ({ status: 'ready', place: { distanceKm } }) as PrimaryReadingReady

  it.each<[string, PrimaryReading]>([
    ['a value from close by', from(100)],
    ['a value from an unknown distance', from(null)],
    ['no reading yet', { status: 'loading' }],
  ])('keeps %s', (_, given) => expect(readingHere(given)).toBe(given))

  it('takes a value from far away for no value at all', () => {
    expect(readingHere(from(101))).toEqual({ status: 'unavailable' })
  })
})

it.each([
  [0.1, '1 hour ago', '1시간 전'],
  [5.4, '5 hours ago', '5시간 전'],
  [47, '47 hours ago', '47시간 전'],
  [50, '2 days ago', '2일 전'],
])('writes an age of %d hours in both languages', (hours, en, ko) => {
  const age = hours * 3_600_000
  expect([writeAge(age, 'en'), writeAge(age, 'ko')]).toEqual([en, ko])
})
