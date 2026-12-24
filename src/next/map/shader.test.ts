import { expect, it } from 'vitest'
import { covering } from './shader'

it('tells the levels apart by how much of the ground they cover', () => {
  expect(covering(0)).toBe(0)
  expect(covering(5)).toBeCloseTo(0.13, 2)
  expect(covering(15)).toBeCloseTo(0.34, 2)
  expect(covering(35)).toBeCloseTo(0.62, 2)
  expect(covering(75)).toBeGreaterThan(0.85)
  expect(covering(150)).toBeGreaterThan(covering(75))
  expect(covering(150)).toBeLessThan(1)
})

it('covers all of it where there is no value', () => {
  expect(covering(null)).toBe(1)
})
