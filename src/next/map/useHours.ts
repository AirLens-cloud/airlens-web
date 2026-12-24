/** The times that the map can show, and which of them it does. */
import { useEffect, useMemo, useState, type RefObject } from 'react'
import { HF_LIVE_BASE } from '../../lib/config/dataSources'
import { readFrames, type Frame } from '../lib/analysis'
import { usePlaying } from '../lib/motion'

/** The model from 18 hours before its newest analysis to 30 after it, every three hours. It is
    made together with the file of `lib/analysis`. */
const SOURCE = `${HF_LIVE_BASE}/aq-data/timeline/pm25-pack.v1.ndjson`

/** Close to a megabyte, for what the map can do without at first. */
export const loadHours = () =>
  readFrames(SOURCE, { priority: 'low', signal: AbortSignal.timeout(60_000) })

/** While they go by, how long each of them stays, and how long the last one (ms). */
const STAY = 620
const LAST_STAY = 1700

/**
 * Starts with the newest analysis, which the other screens show too. They go by only once the
 * reader asks for it, and no longer than `section` can be seen.
 */
export function useHours<None extends string>(
  loaded: Frame | None,
  others: Frame[] | string,
  section: RefObject<Element | null>,
) {
  const playing = usePlaying()
  /** The time that is shown, and none for the newest. */
  const [picked, pick] = useState<number | null>(null)
  const [running, run] = useState(false)

  // The header's button stops them too. After that they go by when they are asked to again.
  const [could, setCould] = useState(playing)
  if (could !== playing) {
    setCould(playing)
    if (!playing) run(false)
  }

  const { hours, newest } = useMemo(() => {
    if (typeof loaded === 'string') return { hours: [], newest: loaded }
    const rest = typeof others === 'string' ? [] : others
    // Where the newest could not be loaded, it is the copy that came with the site: that can be
    // days older than all of these. Or a run has ended in between.
    const isBehind = rest.some(({ ms, lead }) => lead === 0 && ms > loaded.ms)
    const hours = isBehind ? [...rest] : [loaded, ...rest.filter(({ ms }) => ms !== loaded.ms)]
    hours.sort((a, b) => a.ms - b.ms)
    return { hours, newest: hours.findLast(({ lead }) => lead === 0)! }
  }, [loaded, others])
  const found = hours.findIndex(({ ms }) => ms === picked)
  const at = found < 0 ? hours.findIndex((hour) => hour === newest) : found
  const last = at === hours.length - 1
  const next = hours[last ? 0 : at + 1]

  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => pick(next.ms), last ? LAST_STAY : STAY)
    return () => clearTimeout(timer)
  }, [running, next, last])

  useEffect(() => {
    if (!running) return
    const stop = () => run(false)
    const observer = new IntersectionObserver((entries) => {
      if (!entries[entries.length - 1].isIntersecting) stop()
    })
    observer.observe(section.current!)
    document.addEventListener('visibilitychange', stop)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', stop)
    }
  }, [running, section])

  return {
    hours,
    newest,
    at,
    running,
    pick(at: number) {
      run(false)
      pick(hours[at].ms)
    },
    toggle() {
      run(!running)
      // At once, or the press would seem to have done nothing.
      if (!running) pick(next.ms)
    },
  }
}
