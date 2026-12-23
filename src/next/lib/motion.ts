/**
 * Whether the landscape behind a screen moves (DESIGN.md §9-2).
 *
 * The pause button in the header and the system's reduced-motion setting both
 * stop it. The button is offered only while there is something to stop.
 */
import { create } from 'zustand'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { recall, remember } from './memory'

const STORAGE_KEY = 'airlens-motion'

interface MotionState {
  paused: boolean
  setPaused: (paused: boolean) => void
  /** A landscape that can move is on the screen. */
  onScreen: boolean
}

export const useMotion = create<MotionState>((set) => ({
  paused: recall(STORAGE_KEY) === 'paused',
  setPaused: (paused) => {
    remember(STORAGE_KEY, paused ? 'paused' : null)
    set({ paused })
  },
  onScreen: false,
}))

export function useReducedMotion(): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)')
}

/** True while the landscape may move. */
export function usePlaying(): boolean {
  const paused = useMotion((s) => s.paused)
  return !useReducedMotion() && !paused
}
