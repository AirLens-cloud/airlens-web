/**
 * Small and without React, so that everything else can be asked for at once: what all screens
 * are made of and, next to it instead of after it, the code of the screen at this address.
 */
import './styles/tokens.css'
import './styles/base.css'
import './styles/shell.css'
import './plain/plain.css'
import { ANALYSIS_URL, BLOG_FEED_URL, FORECAST_URL, NEWS_FEED_URL } from '../lib/config/dataSources'
import { resolve } from './routes'
import { SCREENS } from './screens'

// Cloudflare's visitor counter takes a change of the address for another page: the `#` of a
// link, or the language that we put there. Here every page is a document of its own.
Object.assign(window, { __cfBeacon: { spa: false } })

/** The file with the text that a screen opens with. */
const TEXTS: Partial<Record<keyof typeof SCREENS, string>> = {
  stories: BLOG_FEED_URL,
  story: BLOG_FEED_URL,
  article: NEWS_FEED_URL,
}

/** Has a file come before the screen asks for it. */
function early(href: string) {
  const link = { rel: 'preload', as: 'fetch', crossOrigin: 'anonymous', href }
  document.head.append(Object.assign(document.createElement('link'), link))
}

const place = resolve(window.location)

if (place.kind === 'moved') {
  // replace, not assign: Back must not lead into the old address again.
  window.location.replace(place.to)
} else {
  const screen = place.kind === 'screen' ? place.screen : place.kind
  const code = SCREENS[screen]()
  const text = TEXTS[screen]
  // The server puts it into the page, if it can read it in time (lib/lookup.ts).
  if (text && !document.getElementById('given')) early(text)
  code.then(
    // The values of now stand next to a text. Asked for any sooner, they would hold it up.
    () => text && [ANALYSIS_URL, FORECAST_URL].forEach(early),
    // It says so where the screen would be (start.tsx).
    () => {},
  )
  void import('./start').then(({ start }) => start(place, code))
  if (new URLSearchParams(window.location.search).has('fps')) void import('./frames')
}
