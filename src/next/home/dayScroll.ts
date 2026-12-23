/**
 * Scrolling is the clock of the day ahead. Its section is much taller than the
 * screen, and what it shows stays put while the section goes by.
 */
import type { ResolvedLocation } from '../../lib/location/resolveLocation'
import { HOUR_MS } from '../lib/air'
import type { DayAhead } from '../lib/dayAhead'
import { sunHeight } from '../lib/sun'
import type { Moment } from '../scene/skyState'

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

/** From 0 at `from` to 1 at `to`, setting off and arriving gently. */
function ease(from: number, to: number, x: number): number {
  const part = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return part * part * (3 - 2 * part)
}

/**
 * What the sky shows for as far as the reader has scrolled into `section`.
 *
 * While the day comes in, the name of the city sinks behind the hills, and the
 * time rises in its place.
 */
export function momentOf(
  section: HTMLElement,
  { hours }: DayAhead,
  { lat, lon }: ResolvedLocation,
): Moment {
  const last = hours.length - 1
  const shown = risen(section, last)
  const at = hourAt(section, last)
  const nearest = Math.round(at)
  const { ms, clock, pm25 } = hours[nearest]
  const swapped = shown > 0.82
  const up = hidesHills(section) ? 0 : ease(0.84, 1.08, shown)
  return {
    light: ease(0.62, 1, shown),
    sun: sunHeight(ms + (at - nearest) * HOUR_MS, lat, lon),
    pm25,
    clock: swapped ? clock : null,
    sunk: swapped ? 1 - up : ease(0.5, 0.8, shown),
  }
}
