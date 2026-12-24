import type { CSSProperties } from 'react'
import { veilOf } from './haze'

/** With the sun below this (degrees) a scene is dark. */
export const DUSK = -1.5
/** High enough to leave the picture in the light it was taken in. */
export const DAY = 30

/** What a part of the view (`nx-part`) lays over the still where there is no canvas for it:
    its haze, and how dark it is. */
export const airOf = (pm25: number, sun = DAY) =>
  ({
    '--haze': veilOf(pm25),
    '--night': Math.min(0.7, Math.max(0, (4 - sun) / 16)),
  }) as CSSProperties
