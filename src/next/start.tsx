import { StrictMode, type ComponentProps } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { showAsked } from './lib/askedCity'
import { startLang } from './lib/lang'
import { scrollBack } from './lib/scrollBack'

export function start(place: ComponentProps<typeof App>['place']): void {
  const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  startLang(visit?.type === 'back_forward')
  const screen = place.kind === 'screen' ? place : undefined
  scrollBack(visit?.type, screen?.part)
  if (screen?.screen === 'today') void showAsked()
  // Back can also bring the whole page out of memory, just as it was left.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) startLang(true)
  })
  // Or only a place on this page, and the address that this had then.
  window.addEventListener('popstate', () => startLang(true))
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App place={place} />
    </StrictMode>,
  )
}
