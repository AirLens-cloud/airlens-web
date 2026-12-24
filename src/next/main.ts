/**
 * Small and without React, so that everything else can be asked for at once: what all screens
 * are made of and, next to it instead of after it, the code of the screen at this address.
 */
import './styles/tokens.css'
import './styles/base.css'
import './styles/shell.css'
import { resolve } from './routes'
import { LATER } from './screens'

// Cloudflare's visitor counter takes a change of the address for another page: the `#` of a
// link, or the language that we put there. Here every page is a document of its own.
Object.assign(window, { __cfBeacon: { spa: false } })

const place = resolve(window.location)

if (place.kind === 'moved') {
  // replace, not assign: Back must not lead into the old address again.
  window.location.replace(place.to)
} else {
  // If it does not come, App says so.
  if (place.kind === 'screen') LATER[place.screen]?.().catch(() => {})
  void import('./start').then(({ start }) => start(place))
}
