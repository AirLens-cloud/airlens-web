/** The scale that values of different origin stand on together (DESIGN.md §9-3-9). */
import { LEVEL_ENDS, LEVEL_NAMES } from './air'
import type { Both } from './lang'

/** It goes up to here at least (µg/m³), or a small difference would look big. */
export const LEAST = 60

/** A level that begins further along than this has no room for its line and its name. */
const LAST = 0.94

/** The levels that there is room for on one that ends at `top`, each with what is short for it. */
export function levelsUpTo(top: number) {
  const shown = LEVEL_ENDS.map(([level, end], i) => ({
    level,
    name: level === 'usg' ? (['Sensitive', '민감군 주의'] satisfies Both) : LEVEL_NAMES[level],
    from: LEVEL_ENDS[i - 1]?.[1] ?? 0,
    end,
  })).filter(({ from }) => from < top * LAST)
  return shown.map((level, i) => ({ ...level, to: shown[i + 1]?.from ?? top }))
}
