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

function leaveAt(y: number) {
  scrollTo(y)
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  document.dispatchEvent(new Event('visibilitychange'))
}

/** Loads the page: short at first, and at its top. */
function load(again: boolean) {
  growTo(0)
  scrollTo(0)
  scrollBack(again)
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
  room = 9000
  scrollBack(false)
})

afterEach(() => {
  watching.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('a page that is loaded again', () => {
  it('goes back to where the reader was, however long the page takes to get there', () => {
    leaveAt(6000)
    load(true)
    growTo(800)
    expect(window.scrollY).toBe(800)
    vi.advanceTimersByTime(60_000)
    growTo(6200)
    expect(window.scrollY).toBe(6000)
  })

  it('holds that place while the page settles, and then leaves it alone', () => {
    leaveAt(6000)
    load(true)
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
    leaveAt(6000)
    load(true)
    growTo(800)
    window.dispatchEvent(new Event(move))
    growTo(6200)
    expect(window.scrollY).toBe(800)
  })

  it('stays at the top when it was opened anew', () => {
    leaveAt(6000)
    load(false)
    growTo(6200)
    expect(window.scrollY).toBe(0)
  })

  it('does not take the place of another page', () => {
    leaveAt(6000)
    window.history.replaceState(null, '', '/next/trust')
    load(true)
    growTo(6200)
    expect(window.scrollY).toBe(0)
  })

  it('does without it where storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked')
    }
    vi.stubGlobal('sessionStorage', { getItem: blocked, setItem: blocked })
    leaveAt(6000)
    load(true)
    growTo(6200)
    expect(window.scrollY).toBe(0)
  })
})
