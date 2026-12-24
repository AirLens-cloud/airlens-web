/** The scale that values of different origin stand on together (DESIGN.md §9-3-9). */
import { LEVEL_ENDS, LEVEL_NAMES } from './air'
import type { Both } from './lang'

/** It goes up to here at least (µg/m³), or a small difference would look big. */
const LEAST = 60

/** A level that begins further along than this has no room for its line and its name. */
const LAST = 0.94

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
