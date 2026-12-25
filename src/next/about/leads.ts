/** For the tests: whether the links of a text lead to something that is there. */
import { readdirSync, readFileSync } from 'node:fs'
import { WORDS } from '../methods/glossary'
import { resolve } from '../routes'

/** The ids that the screens give to their parts. */
const PARTS = readdirSync('src/next', { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.tsx') && !file.endsWith('.test.tsx'))
  .flatMap((file) =>
    [...readFileSync(`src/next/${file}`, 'utf8').matchAll(/ id="([\w-]+)"/g)].map(([, id]) => id),
  )
const TERMS = WORDS.flatMap(([, words]) => words.map(({ id }) => id))

/** Where each link leads as it stands there. Ours are to stay inside /next while the page is. */
export const asWritten = (text: Element): (string | null)[] =>
  [...text.querySelectorAll('a')].map((link) => link.getAttribute('href'))

/** Those of our own links that lead to no screen, or to a part that it does not have. */
export const lostLinks = (text: Element): string[] =>
  [...text.querySelectorAll('a')]
    .filter((link) => link.origin === window.location.origin)
    .filter((link) => {
      const part = link.hash.slice(1)
      const parts = link.pathname === '/glossary' ? TERMS : PARTS
      return resolve(link).kind !== 'screen' || (part !== '' && !parts.includes(part))
    })
    .map(({ href }) => href)
