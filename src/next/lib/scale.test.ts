import { expect, it } from 'vitest'
import { riseOf, scaleFor } from './scale'

const begins = (highest: number, share: number) =>
  scaleFor(highest, share).levels.map(({ from }) => from)

it('goes up to 60 at least, and further for a value that needs it', () => {
  expect(scaleFor(0, 0.96).top).toBe(60)
  expect(scaleFor(57, 0.96).top).toBe(60)
  expect(scaleFor(96, 0.96).top).toBe(100)
  expect(scaleFor(70, 0.7).top).toBe(100)
})

it('has the levels one after another, up to where it ends', () => {
  const { levels } = scaleFor(12, 0.96)
  expect(levels.map(({ from, to }) => [from, to])).toEqual([
    [0, 15],
    [15, 35],
    [35, 55],
    [55, 60],
  ])
})

it('leaves out a level at its very end, but not the one of the highest value', () => {
  // On both of the first two there is no room for a level that begins at 75, but 76 is in it.
  expect(begins(75, 0.96).at(-1)).toBe(55)
  expect(begins(76, 0.96).at(-1)).toBe(75)
  expect(begins(150, 0.96).at(-1)).toBe(75)
  expect(begins(151, 0.96).at(-1)).toBe(150)
})

it('has another one on which each level is as high as the others', () => {
  expect([0, 15, 35, 55, 75, 150, 500].map(riseOf)).toEqual(
    [0, 1, 2, 3, 4, 5, 6].map((levels) => expect.closeTo(levels / 6, 9)),
  )
  expect(riseOf(7.5)).toBeCloseTo(0.5 / 6)
  expect(riseOf(112.5)).toBeCloseTo(4.5 / 6)
  // Nothing stands above it.
  expect(riseOf(900)).toBe(1)
})
