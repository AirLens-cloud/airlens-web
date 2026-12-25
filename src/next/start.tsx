import { StrictMode, type ComponentProps, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { showAsked } from './lib/askedCity'
import { keepLang, startLang } from './lib/lang'
import { keptLetters } from './lib/letters'
import { scrollBack } from './lib/scrollBack'
import type { ScreenCode, ScreenProps } from './screens'

/** How long the page can stay empty for the code of the screen, before it says that it waits. */
const PATIENCE_MS = 100

export function start(place: ComponentProps<typeof App>['place'], code: Promise<ScreenCode>): void {
  const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  // The letters of the other language would still have to come, and hold up the values.
  if (startLang(visit?.type === 'back_forward')) keptLetters()
  const screen = place.kind === 'screen' ? place : undefined
  scrollBack(visit?.type, screen?.part)
  if (screen?.screen === 'today') void showAsked()
  // Back can also bring the whole page out of memory, just as it was left.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) startLang(true)
  })
  // Or only a place on this page, and the address that this had then.
  window.addEventListener('popstate', keepLang)

  const root = createRoot(document.getElementById('root')!)
  const show = (page?: ComponentType<ScreenProps>) =>
    root.render(
      <StrictMode>
        <App place={place} page={page} />
      </StrictMode>,
    )
  // Most often it is here before React is. Not with lazy(): that would say it waits all the same,
  // and React takes no such words away before 0.3 s.
  const late = window.setTimeout(() => {
    // The words from the server say more, if they show by now (plain/plain.css).
    const words = document.querySelector('.nx-plain')
    if (!words || getComputedStyle(words).visibility === 'hidden') show()
  }, PATIENCE_MS)
  void code
    .then(
      ({ default: page }) => page,
      (error: unknown) => () => {
        throw error
      },
    )
    .then((page) => {
      window.clearTimeout(late)
      show(page)
    })
}
