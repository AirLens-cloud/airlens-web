import { recall, remember } from './memory'

/** Once back, how long the page has to keep its height before it is left alone. */
const CALM_MS = 2000

/**
 * Takes the reader back to where they were on a page that is loaded `again`: a
 * reload, or a tab the phone had dropped. The browser tries once, when the page
 * has loaded. Ours is still short then: it grows when the forecast is in, and
 * again when the reader comes near its lower part.
 */
export function scrollBack(again: boolean): void {
  const key = `airlens-scroll:${window.location.pathname}`
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      remember(key, String(Math.round(window.scrollY)), 'sessionStorage')
    }
  })

  const top = again ? Number(recall(key, 'sessionStorage')) : 0
  if (!top) return
  let calm = 0
  const growth = new ResizeObserver(() => {
    window.scrollTo({ top, behavior: 'instant' })
    window.clearTimeout(calm)
    if (Math.round(window.scrollY) >= top) calm = window.setTimeout(stop, CALM_MS)
  })
  growth.observe(document.documentElement)
  function stop() {
    growth.disconnect()
  }
  // From the first move on it is the reader who scrolls.
  for (const move of ['wheel', 'touchstart', 'mousedown', 'keydown']) {
    window.addEventListener(move, stop, { once: true, passive: true })
  }
}
