/** For the tests: whether the links of a text lead to something that is there. */
import { readdirSync, readFileSync } from 'node:fs'
import { WORDS } from '../methods/glossary'
import { resolve, type Screen } from '../routes'

/** The folders of the screens that share one with another. */
const FOLDERS: Partial<Record<Screen, string>> = { country: 'countries', article: 'story' }

/** The ids that a screen gives to its parts. */
function partsOf(screen: Screen): string[] {
  const folder = `src/next/${FOLDERS[screen] ?? screen}`
  return readdirSync(folder)
    .filter((file) => file.endsWith('.tsx') && !file.endsWith('.test.tsx'))
    .flatMap((file) => [...readFileSync(`${folder}/${file}`, 'utf8').matchAll(/ id="([\w-]+)"/g)])
    .map(([, id]) => id)
}
const TERMS = WORDS.flatMap(([, words]) => words.map(({ id }) => id))

/** Where each link leads as it stands there. Ours are to stay inside /next while the page is. */
export const asWritten = (text: Element): (string | null)[] =>
  [...text.querySelectorAll('a')].map((link) => link.getAttribute('href'))

/** Those of our own links that lead to no screen, or to a part that it does not have. */
export const lostLinks = (text: Element): string[] =>
  [...text.querySelectorAll('a')]
    .filter((link) => link.origin === window.location.origin)
    .filter((link) => {
      const place = resolve(link)
      const part = link.hash.slice(1)
      if (place.kind !== 'screen' || part === '') return place.kind !== 'screen'
      const parts = link.pathname === '/glossary' ? TERMS : partsOf(place.screen)
      return !parts.includes(part)
    })
    .map(({ href }) => href)
