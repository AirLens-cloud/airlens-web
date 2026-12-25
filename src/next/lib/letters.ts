import { allHere } from '../../lib/resourceCache'

/** Has the browser read the list. Without it the letters stay as they are. */
const read = () =>
  new Promise<void>((goOn) => {
    const done = () => goOn()
    const link = { rel: 'stylesheet', href: '/fonts/wanted-sans/WantedSansVariable.css', onload: done, onerror: done }
    document.head.append(Object.assign(document.createElement('link'), link))
  })

let list: Promise<void> | undefined

/**
 * The letters that the first piece of the font lacks, above all the Korean ones. A list of 12 KB
 * says which of 91 more files has which, and a story in Korean needs 330 KB of them. So they come
 * last, after the text and the values that the screen asks for: until then the browser writes them
 * in a font of the device.
 */
export function moreLetters(): Promise<void> {
  // Not at once: another part of the screen may be about to ask for its values.
  list ??= Promise.resolve().then(allHere).then(read)
  return list
}
