import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Camera } from './camera'
import { startNames, type Box, type Name, type Names } from './names'

/** Sees the world from Seoul, in the middle of a map 1000 by 600: 0.1 degrees to a pixel. */
const camera = new Camera()

let names: Names
let host: HTMLElement
/** The letters come: from now on a name is this wide, and one that begins with "Long" 40 more. */
let letters: (width: number) => void
let watched: Element[]
const onSize = vi.fn()

/** A city this many pixels to the east of the middle. */
const at = (text: string, x: number): Name => ({
  lat: 0,
  lon: x / 10,
  text,
  value: '5',
  city: { name: text, countryCode: 'XX', lat: 0, lon: x / 10 },
})
const place = (taken: Box[] = [], brightAt = (_: { x: number; y: number }) => 0) =>
  names.place(camera, taken, brightAt)
const element = (text: string) =>
  [...host.querySelectorAll('span')].find((e) => e.textContent!.startsWith(text))!
const written = () =>
  [...host.querySelectorAll('span')]
    .filter((e) => e.style.visibility === 'visible')
    .map((e) => e.textContent!.split(' ')[0])
/** How far from the left its box begins. */
const left = (text: string) => Number(/translate\((.+)px, /.exec(element(text).style.transform)![1])

beforeEach(() => {
  let width = 60
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.textContent!.startsWith('Long') ? width + 40 : width
  })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20)
  watched = []
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(tell: () => void) {
        letters = (next) => {
          width = next
          tell()
        }
      }
      observe = (each: Element) => watched.push(each)
      disconnect = () => (watched = [])
    },
  )
  camera.fit(1000, 600)
  camera.go({ x: 0, y: 0 }, 3.6)
  camera.step(Infinity)
  host = document.createElement('div')
  names = startNames(host, onSize)
})

afterEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('writes the first ones where there is no room for all', () => {
  names.write([at('First', 0), at('Second', 50), at('Third', 100)])
  place()
  // The second would lie on the first, and leaves its room to the third.
  expect(written()).toEqual(['First', 'Third'])
  expect(element('First').textContent).toBe('First 5')
  expect(left('First')).toBeCloseTo(500)
  // A little apart is enough.
  names.write([at('First', 0), at('Second', 66), at('Third', -72)])
  place()
  expect(written()).toEqual(['First', 'Third'])
  names.write([at('First', 0), { ...at('Second', 0), lat: -2.05 }, { ...at('Third', 0), lat: 2.2 }])
  place()
  expect(written()).toEqual(['First', 'Third'])
})

it('keeps their dots apart too', () => {
  // The dot of a name at the eastern edge is at its other end, next to that of the second.
  names.write([at('Long', 425), at('Second', 436)])
  letters(40)
  place()
  expect(element('Long').hasAttribute('data-turned')).toBe(true)
  expect(written()).toEqual(['Long'])
  names.write([at('Long', 425), at('Second', 442)])
  place()
  expect(written()).toEqual(['Long', 'Second'])
})

it('writes none on what else is there', () => {
  names.write([at('First', 0), at('Second', 200)])
  place([{ left: 520, right: 540, top: 305, bottom: 400 }])
  expect(written()).toEqual(['Second'])
  place()
  expect(written()).toEqual(['First', 'Second'])
})

it('stays on the map', () => {
  names.write([at('Outside', 495), at('East', 470), at('West', -480), { ...at('Beyond', -490), lat: 5 }])
  place()
  expect(written()).toEqual(['East', 'West'])
  // To the left of its city, whose dot is at that end then.
  expect(left('East')).toBeCloseTo(970 - 60)
  expect(element('East').hasAttribute('data-turned')).toBe(true)
  expect(element('West').hasAttribute('data-turned')).toBe(false)
  names.write([{ ...at('North', 0), lat: 28.5 }, { ...at('South', 200), lat: -28 }])
  place()
  expect(written()).toEqual([])
  // Nor one that would leave it on both sides.
  names.write([at('Long', 0)])
  letters(600)
  place()
  expect(written()).toEqual([])
})

it('makes room for the ring next to the place that is shown', () => {
  names.write([{ ...at('Here', 0), city: undefined }, at('There', 200)])
  place()
  expect(left('Here')).toBeCloseTo(518)
  expect(element('Here').hasAttribute('data-here')).toBe(true)
  expect(element('There').hasAttribute('data-here')).toBe(false)
  names.write([{ ...at('Here', 420), city: undefined }])
  place()
  expect(left('Here')).toBeCloseTo(920 - 18 - 60)
})

it('has dark letters where most of what lies under them is bright', () => {
  names.write([at('First', 0), at('Second', 200)])
  place([], ({ x }) => (x > 515 && x < 600 ? 1 : 0))
  expect(element('First').hasAttribute('data-dark')).toBe(true)
  expect(element('Second').hasAttribute('data-dark')).toBe(false)
  place([], ({ x }) => (x > 545 ? 1 : 0))
  expect(element('First').hasAttribute('data-dark')).toBe(false)
  expect(element('Second').hasAttribute('data-dark')).toBe(true)
})

it('finds their places again once their letters are in', () => {
  names.write([at('First', 0), at('Second', 80)])
  place()
  expect(written()).toEqual(['First', 'Second'])
  letters(90)
  expect(onSize).toHaveBeenCalledOnce()
  place()
  expect(written()).toEqual(['First'])
})

describe('a press', () => {
  it('finds the name under it, or right next to it', () => {
    names.write([at('First', 0), at('Second', 100)])
    place()
    expect(names.at({ x: 530, y: 300 })?.text).toBe('First')
    expect(names.at({ x: 497, y: 306 })?.text).toBe('First')
    expect(names.at({ x: 655, y: 314 })?.text).toBe('Second')
    expect(names.at({ x: 530, y: 320 })).toBeUndefined()
    expect(names.at({ x: 580, y: 300 })).toBeUndefined()
  })

  it('finds the one it is on, however close another one stands', () => {
    names.write([at('First', 0), { ...at('Second', 0), lat: -2.2 }])
    place()
    expect(names.at({ x: 530, y: 309 })?.text).toBe('First')
    expect(names.at({ x: 530, y: 313 })?.text).toBe('Second')
  })

  it('finds the place that is shown on its ring too', () => {
    names.write([{ ...at('Here', 0), city: undefined }])
    place()
    expect(names.at({ x: 490, y: 300 })?.text).toBe('Here')
    expect(names.at({ x: 515, y: 300 })?.text).toBe('Here')
    expect(names.at({ x: 487, y: 300 })).toBeUndefined()
    // Its name is on the other side here.
    names.write([{ ...at('Here', 420), city: undefined }])
    place()
    expect(names.at({ x: 930, y: 300 })?.text).toBe('Here')
    expect(names.at({ x: 933, y: 300 })).toBeUndefined()
  })

  it('does not find a name that is not to be seen', () => {
    names.write([at('First', 0), at('Second', 40)])
    expect(names.at({ x: 530, y: 300 })).toBeUndefined()
    place()
    expect(names.at({ x: 590, y: 300 })).toBeUndefined()
    place([{ left: 0, right: 1000, top: 0, bottom: 600 }])
    expect(names.at({ x: 530, y: 300 })).toBeUndefined()
  })
})

it('is not for a screen reader, which has the list', () => {
  expect(host.firstElementChild!.getAttribute('aria-hidden')).toBe('true')
})

it('watches only the names that are there, and none in the end', () => {
  names.write([at('First', 0), at('Second', 100)])
  names.write([at('Third', 0)])
  expect(watched).toEqual([element('Third')])
  expect(host.querySelectorAll('span')).toHaveLength(1)
  names.stop()
  expect(watched).toEqual([])
})
