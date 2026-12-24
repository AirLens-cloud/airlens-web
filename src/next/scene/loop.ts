/** What a frame leaves to do: a change under way, slow drift, or nothing. */
export type Pace = 'moving' | 'drifting' | 'still'

/** Drift looks the same at half the frames, for half the power (ms). */
const DRIFT_FRAME = 30

/**
 * Calls `frame` with the seconds since the last one for as long as there is
 * something to do and `element` is on the screen. `kick` starts it again, and
 * `onSeen` hears when the element comes and goes.
 * A hidden tab needs no care of its own: the browser gives it no frames.
 */
export function startLoop(
  element: Element,
  frame: (dt: number) => Pace,
  onSeen?: (onScreen: boolean) => void,
) {
  let onScreen = true
  let pace: Pace = 'still'
  let last = 0
  let request = 0

  const tick = (now: number) => {
    request = 0
    if (!onScreen) return
    const passed = now - last
    if (pace !== 'drifting' || passed >= DRIFT_FRAME) {
      last = now
      // Back from a break, the drift goes on from where it was.
      pace = frame(Math.min(passed / 1000, 0.05))
    }
    if (pace !== 'still') request = requestAnimationFrame(tick)
  }

  const kick = () => {
    pace = 'moving' // or the drift might sit out the very next frame
    if (!request) request = requestAnimationFrame(tick)
  }

  const observer = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting
    if (onScreen) kick()
    onSeen?.(onScreen)
  })
  observer.observe(element)

  return {
    kick,
    stop() {
      observer.disconnect()
      cancelAnimationFrame(request)
      onScreen = false
    },
  }
}
