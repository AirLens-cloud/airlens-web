import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { evenLight } from './even'

const WIDE = 48
const HIGH = 27

/** A picture that has the same colours in every row, from its column to red, green and blue. */
const rows = (colour: (x: number) => [number, number, number]) =>
  ({
    data: Uint8ClampedArray.from({ length: WIDE * HIGH * 4 }, (_, i) =>
      i % 4 < 3 ? colour(Math.floor(i / 4) % WIDE)[i % 4] : 255,
    ),
  }) as unknown as CanvasImageSource & ImageData
const grey = (value: number): [number, number, number] => [value, value, value]

const SKY = rows(() => [255, 255, 0])
const MIDDLE = 13

beforeEach(() => {
  let drawn: ImageData
  const pen = {
    drawImage: (image: ImageData) => (drawn = image),
    getImageData: () => ({ ...drawn, data: drawn.data.slice() }),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as never)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('evenLight', () => {
  /** What the picture looks like in it, along a row. */
  const seen = (picture: ImageData, even: ImageData) =>
    Array.from({ length: WIDE }, (_, x) => {
      const i = (MIDDLE * WIDE + x) * 4
      return (picture.data[i] * even.data[i] * 2) / 255
    })

  it('gives both sides of a picture the light of the whole row', () => {
    const picture = rows((x) => grey(x < WIDE / 2 ? 120 : 180))
    const row = seen(picture, evenLight(picture, SKY))
    // As far from the middle as nothing of the other side counts.
    for (const x of [0, 8, 16, 31, 40, 47]) expect(Math.abs(row[x] - 150)).toBeLessThan(1.5)
  })

  it('does so for each colour', () => {
    const picture = rows((x) => (x < WIDE / 2 ? [120, 150, 180] : [180, 150, 120]))
    const { data } = evenLight(picture, SKY)
    const [red, green, blue] = data.slice(MIDDLE * WIDE * 4).map((half) => Math.round(half / 1.275))
    expect([red, green, blue]).toEqual([125, 100, 83])
  })

  it('leaves a picture alone that has the same light all across', () => {
    const { data } = evenLight(rows(() => [90, 120, 150]), SKY)
    // Half of nothing more and nothing less.
    expect(data.filter((value) => value !== 255).every((value) => Math.abs(value - 127.5) < 1)).toBe(true)
  })

  it.each([
    ['the sky', [255, 255, 0]],
    ['far hills', [200, 0, 0]],
  ] as const)('does not count what is near, for haze does not hide it: beside %s', (_, far) => {
    // A wall in the shade on the left, as near as things get.
    const picture = rows((x) => grey(x < 12 ? 20 : 200))
    const depth = rows((x) => (x < 12 ? [0, 0, 0] : [...far]))
    const row = seen(picture, evenLight(picture, depth))
    for (const x of [14, 30, 47]) expect(Math.abs(row[x] - 200)).toBeLessThan(2)
  })

  it('goes no further than what a picture can bear', () => {
    const picture = rows((x) => grey(x < WIDE / 2 ? 10 : 250))
    const { data } = evenLight(picture, SKY)
    const at = (x: number) => data[(MIDDLE * WIDE + x) * 4] / 127.5
    expect(at(0)).toBeCloseTo(1.8, 1)
    expect(at(47)).toBeCloseTo(0.55, 1)
  })
})
