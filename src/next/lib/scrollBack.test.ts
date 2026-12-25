import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { scrollBack } from './scrollBack'

const watching = new Set<() => void>()
/** How far down the page can be scrolled for now. */
let room: number

function scrollTo(y: number) {
  vi.stubGlobal('scrollY', Math.min(y, room))
}

/** The page gets taller. */
function growTo(y: number) {
  room = y
  watching.forEach((grown) => grown())
}

function leave() {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  document.dispatchEvent(new Event('visibilitychange'))
}

/** Loads the page: short at first, and at its top. */
function load(visit?: NavigationTimingType, opensAt?: string) {
  watching.clear()
  room = 0
  scrollTo(0)
  scrollBack(visit, opensAt)
}

beforeEach(() => {
  vi.useFakeTimers()
  window.history.replaceState(null, '', '/next')
  const kept = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  })
  // Any other way there is a slow glide: base.css asks for one.
  vi.stubGlobal('scrollTo', ({ top, behavior }: ScrollToOptions) => {
    if (behavior === 'instant') scrollTo(top!)
  })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      grown: () => void
      constructor(grown: () => void) {
        this.grown = grown
      }
      observe() {
        watching.add(this.grown)
      }
      disconnect() {
        watching.delete(this.grown)
      }
    },
  )
  // A first visit, left 6000 px down the page.
  load('navigate')
  growTo(9000)
  scrollTo(6000)
  leave()
})

afterEach(() => {
  watching.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('a page that is loaded again', () => {
  it.each(['reload', 'back_forward'] as const)('goes back to the place after a %s', (visit) => {
    load(visit)
    growTo(800)
    expect(window.scrollY).toBe(800)
    vi.advanceTimersByTime(19_000)
    growTo(6200)
    expect(window.scrollY).toBe(6000)
  })

  it('gives up once the page has stopped growing short of it', () => {
    load('reload')
    growTo(800)
    vi.advanceTimersByTime(20_000)
    growTo(6200)
    expect(window.scrollY).toBe(800)
  })

  it('still knows the place when it is left on the way there', () => {
    load('reload')
    growTo(800)
    leave()
    load('reload')
    growTo(6200)
    expect(window.scrollY).toBe(6000)
  })

  it.each([
    ['is back', () => vi.advanceTimersByTime(2000)],
    ['has moved', () => window.dispatchEvent(new Event('wheel'))],
  ])('remembers the new place of a reader who %s and reads on', (_what, letGo) => {
    load('reload')
    growTo(6200)
    letGo()
    scrollTo(1500)
    leave()
    load('reload')
    growTo(6200)
    expect(window.scrollY).toBe(1500)
  })

  it('holds that place while the page settles, and then leaves it alone', () => {
    load('reload')
    growTo(6200)
    for (const wait of [1900, 1900]) {
      vi.advanceTimersByTime(wait)
      // The browser itself moves along when something above the screen grows.
      scrollTo(6050)
      growTo(room + 50)
      expect(window.scrollY).toBe(6000)
    }
    vi.advanceTimersByTime(2000)
    scrollTo(6050)
    growTo(room + 50)
    expect(window.scrollY).toBe(6050)
  })

  it.each(['wheel', 'touchstart', 'mousedown', 'keydown'])('lets go at the first %s', (move) => {
    load('reload')
    growTo(800)
    window.dispatchEvent(new Event(move))
    growTo(6200)
    expect(window.scrollY).toBe(800)
  })

  it.each(['navigate', undefined] as const)('stays at the top on a first visit (%s)', (visit) => {
    load(visit)
    growTo(6200)
    expect(window.scrollY).toBe(0)
  })

  it('does not take the place of another page', () => {
    window.history.replaceState(null, '', '/next/trust')
    load('reload')
    growTo(6200)
    expect(window.scrollY).toBe(0)
  })

  it('finds it under the address that the page had when it was left', () => {
    load('navigate')
    growTo(6200)
    window.history.pushState(null, '', '/next/legal/terms')
    scrollTo(2500)
    leave()
    load('reload')
    growTo(6200)
    expect(window.scrollY).toBe(2500)
  })

  it('does without it where storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked')
    }
    vi.stubGlobal('sessionStorage', { getItem: blocked, setItem: blocked })
    leave()
    load('reload')
    growTo(6200)
    expect(window.scrollY).toBe(0)
  })
})

describe('an address that names a part of the page', () => {
  /** The page gets that part, which begins so far down. */
  function addPart(top: () => number) {
    const part = document.createElement('section')
    part.id = 'api'
    part.scrollIntoView = (how) => {
      if ((how as ScrollIntoViewOptions).behavior === 'instant') scrollTo(top())
    }
    document.body.append(part)
  }

  beforeEach(() => window.history.replaceState(null, '', '/next/trust#api'))
  afterEach(() => document.body.replaceChildren())

  it('is gone to on a first visit, once the page has it', () => {
    load('navigate')
    growTo(800)
    expect(window.scrollY).toBe(0)
    vi.advanceTimersByTime(19_000)
    addPart(() => 3000)
    growTo(5000)
    expect(window.scrollY).toBe(3000)
  })

  it('is marked by the browser as well, which had looked for it too early', () => {
    const { pathname, hash } = window.location
    const replace = vi.fn(() => expect(window.scrollY).toBe(0))
    vi.stubGlobal('location', { pathname, hash, replace })
    let marked = false
    addPart(() => 3000)
    vi.spyOn(document.getElementById('api')!, 'matches').mockImplementation(
      (selector) => selector === ':target' && marked,
    )
    load('navigate')
    growTo(5000)
    expect(replace).toHaveBeenCalledExactlyOnceWith('#api')
    expect(window.scrollY).toBe(3000)
    marked = true
    growTo(6000)
    expect(replace).toHaveBeenCalledOnce()
  })

  it.each([
    ['', 3000],
    ['#nowhere', 0],
  ])('is the one that the page opens at only if it names none (%s)', (hash, place) => {
    const replace = vi.fn()
    vi.stubGlobal('location', { pathname: '/next/glossary', hash, replace })
    addPart(() => 3000)
    vi.spyOn(document.getElementById('api')!, 'matches').mockReturnValue(false)
    load('navigate', 'api')
    growTo(5000)
    expect(window.scrollY).toBe(place)
    // With no name in it this would load the page again, and again.
    expect(replace).not.toHaveBeenCalled()
  })

  it('is not gone to where neither the address nor the page names it', () => {
    window.history.replaceState(null, '', '/next/trust')
    load('navigate')
    addPart(() => 3000)
    growTo(5000)
    expect(window.scrollY).toBe(0)
  })

  it('stays where it is on the screen while what is above it grows, and then is left alone', () => {
    let top = 3000
    load('navigate')
    addPart(() => top)
    growTo(5000)
    vi.advanceTimersByTime(1900)
    top = 3400
    growTo(5400)
    expect(window.scrollY).toBe(3400)
    vi.advanceTimersByTime(2000)
    scrollTo(0)
    growTo(6000)
    expect(window.scrollY).toBe(0)
  })

  it('leaves a reader where they are while the page does not have it', () => {
    load('navigate')
    growTo(5000)
    // Not every way to scroll tells us that it is the reader's.
    scrollTo(1000)
    growTo(6000)
    expect(window.scrollY).toBe(1000)
  })

  it('does not take back a reader who goes elsewhere', () => {
    load('navigate')
    addPart(() => 3000)
    growTo(5000)
    window.dispatchEvent(new Event('wheel'))
    scrollTo(1000)
    growTo(6000)
    expect(window.scrollY).toBe(1000)
  })

  it('gives way to the place of a reader who loads the page again', () => {
    load('navigate')
    addPart(() => 3000)
    growTo(5000)
    vi.advanceTimersByTime(2000)
    scrollTo(1200)
    leave()
    load('reload')
    growTo(5000)
    expect(window.scrollY).toBe(1200)
  })
})
