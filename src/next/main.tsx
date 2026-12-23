import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './styles/base.css'
import './styles/shell.css'
import App from './App'
import { startLang } from './lib/lang'
import { scrollBack } from './lib/scrollBack'
import { resolve } from './routes'

const place = resolve(window.location)

if (place.kind === 'moved') {
  // replace, not assign: Back must not lead into the old address again.
  window.location.replace(place.to)
} else {
  const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  startLang(visit?.type === 'back_forward')
  scrollBack(visit?.type === 'reload' || visit?.type === 'back_forward')
  // Back can also bring the whole page out of memory, just as it was left.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) startLang(true)
  })
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App place={place} />
    </StrictMode>,
  )
}
