import { expect, it } from 'vitest'
import { lineOf } from './useRead'

const box = (top: number, bottom: number, left = 0, right = 600) => ({ top, bottom, left, right })

it('goes down a list that is longer than the view next to it, from its start to its end', () => {
  const list = (top: number) => box(top, top + 1500, 700, 1300)
  const view = box(84, 684)
  expect(lineOf(list(84), view)).toBe(85)
  expect(lineOf(list(84 - 450), view)).toBe(84 - 450 + 750 + 1)
  // Both end at the same place.
  expect(lineOf(list(684 - 1500), view)).toBe(685)
})

it('stays at the start of a list that is not', () => {
  expect(lineOf(box(100, 400, 700, 1300), box(100, 700))).toBe(101)
  expect(lineOf(box(100, 700, 700, 1300), box(100, 700))).toBe(101)
})

it('is a little below a view that lies over the list', () => {
  expect(lineOf(box(-500, 1000, 20, 370), box(0, 340, 0, 390))).toBe(430)
})

it('is near the top of the window once such a view has gone by', () => {
  expect(lineOf(box(-560, 940, 20, 370), box(-900, -560, 0, 390))).toBe(90)
})
