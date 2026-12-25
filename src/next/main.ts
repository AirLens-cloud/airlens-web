/**
 * Small and without React, so that everything else can be asked for at once: what all screens
 * are made of and, next to it instead of after it, the code of the screen at this address.
 */
import './styles/tokens.css'
import './styles/base.css'
import './styles/shell.css'
import './plain/plain.css'
import { BLOG_FEED_URL, NEWS_FEED_URL } from '../lib/config/dataSources'
import { resolve } from './routes'
import { LATER } from './screens'

// Cloudflare's visitor counter takes a change of the address for another page: the `#` of a
// link, or the language that we put there. Here every page is a document of its own.
Object.assign(window, { __cfBeacon: { spa: false } })

/** The file with the text that a screen opens with. */
const TEXTS: Partial<Record<keyof typeof LATER, string>> = {
  stories: BLOG_FEED_URL,
  story: BLOG_FEED_URL,
  article: NEWS_FEED_URL,
}

const place = resolve(window.location)

if (place.kind === 'moved') {
  // replace, not assign: Back must not lead into the old address again.
  window.location.replace(place.to)
} else {
  const screen = place.kind === 'screen' ? place.screen : place.kind
  if (screen !== 'home') {
    // If it does not come, App says so.
    LATER[screen]().catch(() => {})
    const text = TEXTS[screen]
    // The server puts a single story into the page, if it can read it in time (lib/lookup.ts).
    if (text && !document.getElementById('given')) {
      const early = { rel: 'preload', as: 'fetch', crossOrigin: 'anonymous', href: text }
      document.head.append(Object.assign(document.createElement('link'), early))
    }
  }
  void import('./start').then(({ start }) => start(place))
  if (new URLSearchParams(window.location.search).has('fps')) void import('./frames')
}
