/** What is outside the window while our story about smoke is read, part by part. */
import { useEffect, useState, type RefObject } from 'react'
import type { Both } from '../lib/lang'
import { onMove } from '../lib/onMove'

export interface Stage {
  /** What there is to see. It is written below the window. */
  name: Both
  /** How much of it is in smoke, cut into squares, or covered but for a few holes, 0 to 1. */
  smoke: number
  squares: number
  stations: number
  /** What lies over all of the view. */
  haze: number
  /** How warm the light is that comes in. */
  warmth: number
}

/** One for each part of the story, for what that is about. */
export const STAGES: readonly Stage[] = [
  { name: ['clear air', '맑은 공기'], smoke: 0, squares: 0, stations: 0, haze: 0.06, warmth: 0 },
  { name: ['smoke and heat', '연기와 열기'], smoke: 1, squares: 0, stations: 0, haze: 0.1, warmth: 1 },
  {
    name: ['what a wide model grid can tell', '넓은 격자로 아는 만큼'],
    smoke: 1,
    squares: 1,
    stations: 0,
    haze: 0.06,
    warmth: 0.7,
  },
  {
    name: ['what a few stations can tell', '몇 안 되는 지점이 아는 만큼'],
    smoke: 1,
    squares: 0,
    stations: 1,
    haze: 0,
    warmth: 0,
  },
  { name: ['clearing', '다시 맑아짐'], smoke: 0, squares: 0, stations: 0, haze: 0.16, warmth: 0 },
]

/** How far down the screen a part is when it is being read, 0 to 1. */
const LINE = 0.66

/** Which of its sections the reader of a text has come to, from 0. */
export function useReached(text: RefObject<HTMLElement | null>): number {
  const [reached, setReached] = useState(0)
  useEffect(() => {
    const look = () => {
      const tops = [...text.current!.querySelectorAll(':scope > section')].map(
        (section) => section.getBoundingClientRect().top,
      )
      setReached(Math.max(0, tops.findLastIndex((top) => top < window.innerHeight * LINE)))
    }
    // Also once at the start, and when the text comes.
    const resizing = new ResizeObserver(look)
    resizing.observe(text.current!)
    const stop = onMove(look)
    return () => {
      stop()
      resizing.disconnect()
    }
  }, [text])
  return reached
}
