/** What the assistant writes: its language, and where its links lead (see lib/markup.ts). */
import type { Both, Lang } from '../lib/lang'
import { currentSiteHref, href, resolve, type Screen } from '../routes'
import { WORDS } from './glossary'
import { KINDS, NOTES } from './kinds'

const wordsWith = (text: string, letter: RegExp) =>
  text.split(/\s+/).filter((word) => letter.test(word)).length

/** Of what was typed, and of the reply: the model answers in the language of the question,
 *  whichever the page is in. English can quote a Korean word, and Korean is full of Latin ones. */
export const langOf = (text: string): Lang =>
  wordsWith(text, /[가-힣]/) * 3 > wordsWith(text, /[a-z]/i) ? 'ko' : 'en'

const HOME = 'https://airlens.cloud'

export interface Lead {
  to: string
  screen: Screen
}

const ENTRIES = [...KINDS, ...NOTES, ...WORDS.flatMap(([, words]) => words)]

/** What an entry of this screen is called, for a link like #pm25. */
export const entryAt = (to: string): Both | undefined =>
  ENTRIES.find(({ id }) => id && `#${id}` === to)?.name

/** The other places on this screen that a link can lead to. */
const PLACES = ['#main', '#nature-overview', '#reading', '#terms', '#ask', '#papers']

/** Where a link leads from here. Not every one does: the model can make an address up. */
export function leadOf(link: string): Lead | undefined {
  let url: URL
  try {
    url = new URL(link, HOME)
  } catch {
    return undefined
  }
  if (url.origin !== HOME) return undefined
  const place = resolve(url)
  if (place.kind === 'missing') return undefined
  if (place.kind === 'moved') return leadOf(place.to)
  const { screen, params, part = 'main' } = place
  if (screen === 'methods') {
    // This very screen stays open, and with it what was asked.
    const to = url.hash || `#${part}`
    return PLACES.includes(to) || entryAt(to) ? { to, screen } : undefined
  }
  // It is given the address of no story, and "/country/:code" as that of a country.
  if (params.slug || (params.code && !/^[a-z]{2}$/i.test(params.code))) return undefined
  return { to: href(currentSiteHref(url)), screen }
}
