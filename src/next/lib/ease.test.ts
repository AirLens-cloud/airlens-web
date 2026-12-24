import { expect, it } from 'vitest'
import { ease } from './ease'

it('sets off and arrives gently, and stays at the ends', () => {
  expect([0, 2, 3, 4, 5, 6, 9].map((x) => ease(2, 6, x))).toEqual([
    0, 0, 0.15625, 0.5, 0.84375, 1, 1,
  ])
})
