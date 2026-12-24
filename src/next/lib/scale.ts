/** The scales that values of different origin stand on together (DESIGN.md §9-3-9). */
import { LEVEL_ENDS, LEVEL_NAMES } from './air'
import type { Both } from './lang'

/** It goes up to here at least (µg/m³), or a small difference would look big. */
const LEAST = 60

/** A level that begins further along than this has no room for its line and its name. */
const LAST = 0.94

/** Where the last level ends (µg/m³) on a scale that has all of them. */
const END = 500

/** How far up a value stands, 0 to 1, where each level is as high as the others. The values of
    cities all over the world go from 1 to some hundreds: a straight scale would press most of
    them together at its foot. */
export function riseOf(pm25: number): number {
  const at = LEVEL_ENDS.findIndex(([, end]) => pm25 <= end)
  const from = LEVEL_ENDS[at - 1]?.[1] ?? 0
  const end = Math.min(END, LEVEL_ENDS[at][1])
  return (at + Math.min(1, (pm25 - from) / (end - from))) / LEVEL_ENDS.length
}

/** The scale on which `highest` stands `share` of the way along: where it ends, and the levels
    on it, each with what is short for it. */
export function scaleFor(highest: number, share: number) {
  const top = Math.max(LEAST, highest / share)
  // Without the line that it is just past, the highest value would look one level better.
  const last = Math.max(highest, top * LAST)
  const shown = LEVEL_ENDS.map(([level, end], i) => ({
    level,
    name: level === 'usg' ? (['Sensitive', '민감군 주의'] satisfies Both) : LEVEL_NAMES[level],
    from: LEVEL_ENDS[i - 1]?.[1] ?? 0,
    end,
  })).filter(({ from }) => from < last)
  return { top, levels: shown.map((level, i) => ({ ...level, to: shown[i + 1]?.from ?? top })) }
}
