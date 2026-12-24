/**
 * Scrolling goes through the steps of the methods screen. The view stays put, and what it
 * shows goes by how far the texts of the steps have come.
 */
import { ease } from '../lib/ease'
import { DAY } from '../scene/part'

/** What the view shows, step by step. */
const STEPS = ['whole', 'nothing', 'squares', 'hours', 'stations', 'range', 'tried'] as const

type Step = (typeof STEPS)[number]

/**
 * How many steps have gone by: 2 once the text of the third one stands at the foot of the
 * screen, 2.5 when that of the fourth is halfway up.
 */
export function goneBy(steps: Iterable<Element>, foot = window.innerHeight): number {
  let at = 0
  for (const step of steps) {
    const { bottom, height } = step.getBoundingClientRect()
    if (bottom > foot) return Math.max(0, at - (bottom - foot) / height)
    at++
  }
  return Math.max(0, at - 1)
}

/** How much of each step is in view, 0 to 1. Together they make 1. */
export function shares(at: number): Record<Step, number> {
  const come = (i: number) => ease(i - 0.42, i - 0.1, at)
  return Object.fromEntries(STEPS.map((step, i) => [step, come(i) * (1 - come(i + 1))])) as Record<
    Step,
    number
  >
}

/** What there is to draw. */
export interface Given {
  /** The value that the view is of. */
  pm25: number
  /** The number that the reader tries. */
  tried: number
  hours: { pm25: number; sun: number }[]
  range: [low: number, high: number] | null
}

/** Between the hours and the range the view is whole, and one cut makes way for the other. */
const NEXT_CUT = 4.2

/**
 * The view in slices, from left to right: its hours, or the two ends of its range. The squares
 * and the stations have clear air: they show how much a source knows (DESIGN.md §9-1-6).
 */
export function slicesAt(at: number, { pm25, tried, hours, range }: Given) {
  const share = shares(at)
  const all = pm25 * share.whole + tried * share.tried
  if (at < NEXT_CUT) {
    return hours.length
      ? hours.map((hour) => ({ pm25: all + hour.pm25 * share.hours, sun: hour.sun }))
      : [{ pm25: all, sun: DAY }]
  }
  return (range ?? [0, 0]).map((end) => ({ pm25: all + end * share.range, sun: DAY }))
}

/** The side of the squares as they come in: half as many across each time, up to `side`. */
export function squareAt(share: number, side: number): number {
  return share < 0.02 ? 0 : side / 2 ** (6 - Math.ceil(share * 6))
}

/** The highest number that can be tried (µg/m³). */
const MOST = 350

/**
 * The numbers along the slider, 0 to 100. The low ones, where most days are, have more of it.
 * Every step is another number, or an arrow key would get stuck.
 */
export const toNumber = (along: number) =>
  Math.round(1 + along + (MOST - 101) * (along / 100) ** 3)

/** Where a number is on it. */
export function toPlace(pm25: number): number {
  let along = 0
  while (along < 100 && toNumber(along + 1) <= pm25) along++
  return along
}
