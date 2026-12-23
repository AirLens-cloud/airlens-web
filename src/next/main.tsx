import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './styles/base.css'
import './styles/shell.css'
import App from './App'
import { startLang } from './lib/lang'
import { resolve } from './routes'

const place = resolve(window.location)

if (place.kind === 'moved') {
  // replace, not assign: Back must not lead into the old address again.
  window.location.replace(place.to)
} else {
  startLang()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App place={place} />
    </StrictMode>,
  )
}
