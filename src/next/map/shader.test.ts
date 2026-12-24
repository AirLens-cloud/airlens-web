import { describe, expect, it } from 'vitest'
import { blend, brightnessOf, covering, HAZE, hazeOver, makeSpots, SPOTS } from './shader'

it('tells the levels apart by how much of the ground they cover', () => {
  expect(covering(0)).toBe(0)
  expect(covering(5)).toBeCloseTo(0.13, 2)
  expect(covering(15)).toBeCloseTo(0.34, 2)
  expect(covering(35)).toBeCloseTo(0.62, 2)
  expect(covering(75)).toBeGreaterThan(0.85)
  expect(covering(150)).toBeGreaterThan(covering(75))
  expect(covering(150)).toBeLessThan(1)
})

it('covers all of it where there is no value, and only there', () => {
  expect(covering(null)).toBe(1)
  // The shader tells the two apart in half precision, which has steps of 0.0005 here.
  expect(covering(2000)).toBeLessThan(0.9995)
})

it('goes from one air to another, but never through what is not known', () => {
  const [from, to] = [Float32Array.of(0, 0.5, 1, 0.25, 1), Float32Array.of(0.5, 0, 0.5, 1, 1)]
  expect([...blend(from, to, 0)]).toEqual([0, 0.5, 1, 1, 1])
  expect([...blend(from, to, 0.5)]).toEqual([0.25, 0.25, 1, 1, 1])
  expect([...blend(from, to, 1)]).toEqual([...to])
})

describe('the haze as a colour for a page', () => {
  const read = (pm25: number) =>
    /^rgb\((\d+) (\d+) (\d+) \/ (.+)\)$/.exec(hazeOver(pm25))!.slice(1).map(Number)

  it('covers as much as the haze on the map', () => {
    for (const pm25 of [5, 15, 35, 75, 150]) expect(read(pm25)[3]).toBeCloseTo(covering(pm25), 3)
  })

  it('is a little brown only where it is worst', () => {
    const plain = [215, 222, 225]
    expect(read(5).slice(0, 3)).toEqual(plain)
    expect(read(35).slice(0, 3)).toEqual(plain)
    const [red, green, blue] = read(250)
    expect(red).toBe(215)
    expect(green).toBeLessThan(214)
    expect(blue).toBeLessThan(196)
    // As bright as the names on the map take it to be.
    expect(brightnessOf(plain) / 255).toBeCloseTo(HAZE, 2)
  })
})

describe('the spots that the wind draws out', () => {
  const spots = makeSpots()
  const row = (y: number) => spots.slice(y * SPOTS, (y + 1) * SPOTS)

  it('make as much of the haze thicker as they make thinner', () => {
    expect(spots.length).toBe(SPOTS * SPOTS)
    expect(spots.reduce((sum, value) => sum + value) / spots.length).toBeCloseTo(0.5, 5)
    expect(Math.min(...spots)).toBeLessThan(0.2)
    expect(Math.max(...spots)).toBeGreaterThan(0.8)
  })

  it('fit together at the edges of the tile', () => {
    const step = (a: Float32Array, b: Float32Array) =>
      Math.max(...a.map((value, i) => Math.abs(value - b[i])))
    const inside = Math.max(...Array.from({ length: SPOTS - 1 }, (_, y) => step(row(y), row(y + 1))))
    // They are soft.
    expect(inside).toBeLessThan(0.2)
    expect(step(row(SPOTS - 1), row(0))).toBeLessThanOrEqual(inside)
    const column = (x: number) => Float32Array.from({ length: SPOTS }, (_, y) => spots[y * SPOTS + x])
    expect(step(column(SPOTS - 1), column(0))).toBeLessThanOrEqual(inside)
  })

  it('are the same each time', () => {
    expect(makeSpots()).toEqual(spots)
  })
})
