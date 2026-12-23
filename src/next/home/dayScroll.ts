/**
 * Scrolling is the clock of the day ahead. Its section is much taller than the
 * screen, and what it shows stays put while the section goes by.
 */

/** Screens of scrolling from one hour to the next. */
const STEP = 0.1
/** Screens the first hour stays once the day has come in. */
const FIRST = 0.02
/** Screens the last hour stays before the day leaves. */
const LAST = 0.25

/** How many screens tall the section has to be for hours 0 to `last`. */
export const screensFor = (last: number) => 1 + FIRST + last * STEP + LAST

/** In a frame that is not shown nothing has a height, and this must not divide by it. */
const screenOf = (section: HTMLElement, last: number) =>
  section.offsetHeight / screensFor(last) || 1

/** How much of the section has come in from below, in screens: at 1 it fills the screen. */
export const risen = (section: HTMLElement, last: number) =>
  1 - section.getBoundingClientRect().top / screenOf(section, last)

/** The hour the reader has scrolled to, with a fraction on the way to the next. */
export const hourAt = (section: HTMLElement, last: number) =>
  Math.min(last, Math.max(0, (risen(section, last) - 1 - FIRST) / STEP))

/** On a small screen the text reaches up to the hills, and a time there would stand behind it. */
export function hidesHills(section: HTMLElement): boolean {
  const view = section.firstElementChild as HTMLElement
  const shade = view.firstElementChild as HTMLElement
  return shade.offsetHeight > view.offsetHeight * 0.75
}

/** Scrolls the page to an hour. */
export function scrollToHour(section: HTMLElement, last: number, hour: number): void {
  const top = section.getBoundingClientRect().top + window.scrollY
  window.scrollTo({
    top: top + (FIRST + hour * STEP) * screenOf(section, last),
    behavior: 'instant',
  })
}
