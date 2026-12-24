import { expect, it } from 'vitest'
import { airOf, DAY, DUSK } from './part'

const over = (pm25: number, sun?: number) => airOf(pm25, sun) as Record<string, number>

it('has the haze of its value, and none in clean air', () => {
  expect([0, 5, 35, 350].map((pm25) => over(pm25)['--haze'])).toEqual(
    [0, 0.152, 0.685, 1].map((veil) => expect.closeTo(veil, 3)),
  )
})

it('is darker the lower the sun, and never black', () => {
  const night = (sun?: number) => over(20, sun)['--night']
  expect([undefined, DAY, 4, 0, DUSK, -50].map(night)).toEqual([0, 0, 0, 0.25, 0.34375, 0.7])
})
