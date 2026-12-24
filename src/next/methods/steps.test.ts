import { describe, expect, it } from 'vitest'
import { goneBy, shares, slicesAt, squareAt, toNumber, toPlace } from './steps'

/** Texts as high as this on a screen of 800, whose foot is `scrolled` further down the page. */
const texts = (scrolled: number, heights = [800, 800, 1200, 800]) =>
  heights.map((height, i) => {
    const bottom = heights.slice(0, i + 1).reduce((sum, one) => sum + one) - scrolled
    return { getBoundingClientRect: () => ({ bottom, height }) } as Element
  })

describe('how many steps have gone by', () => {
  it.each([
    [0, 0],
    [400, 0.5],
    [800, 1],
    // One that is taller than the screen takes longer.
    [1400, 1.5],
    [2000, 2],
    [2800, 3],
  ])('goes by how far their texts have come: %d down is %d', (scrolled, at) => {
    expect(goneBy(texts(scrolled), 800)).toBeCloseTo(at)
  })

  it('stays at the ends beyond them', () => {
    expect(goneBy(texts(-90), 800)).toBe(0)
    expect(goneBy(texts(3700), 800)).toBe(3)
  })

  it('is a number where nothing has a height, and where there is nothing', () => {
    expect(goneBy(texts(0, [0, 0]), -1)).toBeGreaterThanOrEqual(0)
    expect(goneBy([], 800)).toBe(0)
  })
})

describe('how much of each step is in view', () => {
  const STEPS = ['whole', 'nothing', 'squares', 'hours', 'stations', 'range', 'tried'] as const

  it.each(STEPS.map((step, i) => [step, i] as const))('is all of %s once its text is in', (step, at) => {
    expect(shares(at)).toEqual(Object.fromEntries(STEPS.map((one) => [one, one === step ? 1 : 0])))
  })

  it('makes 1 in all wherever the reader is, from one to the next', () => {
    for (let at = 0; at <= 6; at += 0.01) {
      const all = Object.values(shares(at))
      expect(all.reduce((sum, one) => sum + one)).toBeCloseTo(1)
      expect(all.filter((one) => one > 0).length).toBeLessThanOrEqual(2)
    }
    expect(shares(2.74).squares).toBeCloseTo(0.5)
    expect(shares(2.74).hours).toBeCloseTo(0.5)
  })
})

describe('the slices of the view', () => {
  const given = {
    pm25: 16,
    tried: 90,
    hours: [
      { pm25: 65, sun: -50 },
      { pm25: 20, sun: 28 },
      { pm25: 8, sun: -5 },
    ],
    range: [31, 74] as [number, number],
  }
  const air = (at: number, more = {}) => slicesAt(at, { ...given, ...more }).map(({ pm25 }) => pm25)

  it('have the haze of the value, then that of each hour, of each end, and of the number tried', () => {
    expect(air(0)).toEqual([16, 16, 16])
    expect(air(3)).toEqual([65, 20, 8])
    expect(air(5)).toEqual([31, 74])
    expect(air(6)).toEqual([90, 90])
  })

  it('have clear air where they show how much a source knows', () => {
    for (const at of [1, 2, 4]) expect(new Set(air(at))).toEqual(new Set([0]))
  })

  it('have the sun of their hours, and that of the picture at the ends', () => {
    expect(slicesAt(3, given).map(({ sun }) => sun)).toEqual([-50, 28, -5])
    expect(slicesAt(5, given).map(({ sun }) => sun)).toEqual([30, 30])
  })

  it('make way for others only where the view is whole', () => {
    for (let at = 0; at <= 6; at += 0.01) {
      if (air(at).length === air(at + 0.01).length) continue
      expect(new Set([...air(at), ...air(at + 0.01)])).toEqual(new Set([0]))
      expect(shares(at)).toMatchObject({ hours: 0, range: 0 })
      return
    }
    expect.unreachable()
  })

  it('are one, or clear, where a source has nothing', () => {
    expect(air(0, { hours: [] })).toEqual([16])
    expect(air(3, { hours: [] })).toEqual([0])
    expect(air(5, { range: null })).toEqual([0, 0])
  })
})

it('has the squares come in smaller first, and none before', () => {
  const sides = [0, 0.01, 0.1, 0.3, 0.5, 0.6, 0.8, 1].map((share) => squareAt(share, 128))
  expect(sides).toEqual([0, 0, 4, 8, 16, 32, 64, 128])
})

describe('the numbers to try', () => {
  it('go from 1 to 350, with half of the slider for the first quarter of them', () => {
    expect([0, 50, 100].map(toNumber)).toEqual([1, 82, 350])
  })

  it('are others at every step, and found again where they are', () => {
    for (let along = 0; along <= 100; along++) {
      expect(toPlace(toNumber(along))).toBe(along)
    }
    expect([0, 0.4, 16.4, 900].map(toPlace)).toEqual([0, 0, 14, 100])
  })
})
