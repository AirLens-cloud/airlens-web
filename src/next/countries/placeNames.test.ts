import { describe, expect, it } from 'vitest'
import { placeNames } from './placeNames'

const place = (...wanted: number[]) => placeNames(wanted, 0.1).map((at) => Number(at.toFixed(4)))

describe('names along an edge', () => {
  it('stay where they want to be while there is room', () => {
    expect(place(0.6, 0.2, 0.3)).toEqual([0.6, 0.2, 0.3])
  })

  it('make way for each other by the same amount', () => {
    expect(place(0.5, 0.5)).toEqual([0.45, 0.55])
    expect(place(0.52, 0.5, 0.48)).toEqual([0.6, 0.5, 0.4])
  })

  it('push on those that they come to stand on', () => {
    // The first two would end at 0.55, which is too near to the third.
    expect(place(0.5, 0.5, 0.6)).toEqual([0.4333, 0.5333, 0.6333])
    expect(place(0.5, 0.5, 0.65)).toEqual([0.45, 0.55, 0.65])
  })

  it('all stay above the end of the edge, and those above the lowest make way', () => {
    expect(place(0.99)).toEqual([0.95])
    expect(place(0.99, 0.9, 0.2)).toEqual([0.95, 0.85, 0.2])
  })

  it('all stay below its beginning, and those below the highest make way', () => {
    expect(place(0.01)).toEqual([0.05])
    expect(place(0.06, 0.8, 0.06, 0.07)).toEqual([0.05, 0.8, 0.15, 0.25])
  })
})
