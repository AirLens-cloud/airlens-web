import { recall, remember } from './memory'

/** How long the page has to keep its height before it is left alone. */
const CALM_MS = 2000
/** The same while the reader's place is still out of reach. */
const PATIENCE_MS = 20_000

/**
 * Takes the reader back to where they were on a page that is loaded again: a
 * reload, or a tab the phone had dropped. On a first visit it takes them to the
 * part that the address names (/trust#api), or to the one that the page opens at.
 * The browser tries once, when the page has loaded. Ours is still short then: it
 * grows when the forecast is in, and again when the reader comes near its lower part.
 */
export function scrollBack(visit: NavigationTimingType | undefined, opensAt = ''): void {
  // The documents of /legal change the address without a new page.
  const key = () => `airlens-scroll:${window.location.pathname}`
  const again = visit === 'reload' || visit === 'back_forward'
  const { hash } = window.location
  // A reload goes without the :target, too: its mark is for finding the part on arrival.
  const named = again ? '' : hash.slice(1) || opensAt
  // Where to go; 0 once the reader is there, or goes their own way.
  let top = again ? Number(recall(key(), 'sessionStorage')) : 0

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      remember(key(), String(top || Math.round(window.scrollY)), 'sessionStorage')
    }
  })

  if (!top && !named) return
  let calm = 0
  const growth = new ResizeObserver(() => {
    const part = document.getElementById(named)
    if (part) {
      // For its :target the browser, too, has to be sent there again.
      if (hash && !part.matches(':target')) window.location.replace(hash)
      part.scrollIntoView({ behavior: 'instant' })
    } else if (!named) window.scrollTo({ top, behavior: 'instant' })
    window.clearTimeout(calm)
    const there = named ? part : Math.round(window.scrollY) >= top
    calm = window.setTimeout(stop, there ? CALM_MS : PATIENCE_MS)
  })
  growth.observe(document.documentElement)
  function stop() {
    growth.disconnect()
    top = 0
  }
  // From the first move on it is the reader who scrolls.
  for (const move of ['wheel', 'touchstart', 'mousedown', 'keydown']) {
    window.addEventListener(move, stop, { once: true, passive: true })
  }
}
