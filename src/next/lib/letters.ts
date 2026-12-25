import { allHere } from '../../lib/resourceCache'

const FILES = '/fonts/wanted-sans/'

/** Has the browser read the list. Without it the letters stay as they are. */
const read = () =>
  new Promise<void>((goOn) => {
    const link = document.createElement('link')
    link.rel = 'preload'
    link.as = 'style'
    link.href = `${FILES}WantedSansVariable.css`
    link.onload = () => {
      // Safari shows nothing new while a style sheet is on its way, so it is none until it is here.
      link.onload = () => goOn()
      link.rel = 'stylesheet'
    }
    link.onerror = () => goOn()
    document.head.append(link)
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

/**
 * After another page of the site they are still in the browser, as is the piece that next.html asks
 * for at once: next to nothing of it came over the line. Then there is nothing to wait for.
 */
export function keptLetters(): void {
  const files = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
  if (files.some(({ name, transferSize }) => name.includes(FILES) && transferSize < 1000)) {
    list ??= read()
  }
}
