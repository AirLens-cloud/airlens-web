import { act, cleanup, render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useMotion } from '../lib/motion'
import { besides, useSplit } from './split'

/** Two words with a gap of 40 between them, and one that nearly touches the second. */
const WORDS = [
  { left: 500, right: 560 },
  { left: 600, right: 650 },
  { left: 660, right: 700 },
]

/** The same, 60 further to the left. */
const ASIDE = WORDS.map(({ left, right }) => ({ left: left - 60, right: right - 60 }))

describe('besides', () => {
  it.each([
    ['stays where there is no word', 300, 300],
    ['stays right of all of them', 740, 740],
    ['stays in a gap that has room at both sides', 575, 575],
    ['goes before the first word, clear of it', 520, 480],
    ['goes to the middle of the gap after a word', 545, 580],
    ['goes to the middle of the gap before a word', 610, 580],
    ['goes to the middle of a narrow gap', 655, 655],
    ['goes back to the middle of a narrow gap', 672, 655],
    ['goes behind the last word, clear of it', 690, 720],
    ['keeps away from the edge of a word', 490, 480],
    ['counts what is as far away as the room as free', 488, 488],
  ])('%s', (_what, x, to) => {
    expect(besides(x, WORDS)).toBe(to)
  })

  it('stays where there are no words at all', () => {
    expect(besides(520, [])).toBe(520)
  })
})

describe('useSplit', () => {
  /** What is watched, and what is told of a change. */
  const watched = new Map<Element, () => void>()
  let words = WORDS
  let width = 1000
  let split: () => number

  function Host() {
    const host = useRef<HTMLDivElement>(null)
    split = useSplit(host)
    return <div ref={host} id="host" />
  }
  const line = () => document.getElementById('host')!.style.getPropertyValue('--split')
  const open = (menu = true) =>
    render(
      <>
        {menu && (
          <nav className="nx-nav">
            {WORDS.map(({ left }) => (
              <a key={left} href="/today">
                Today
              </a>
            ))}
          </nav>
        )}
        <Host />
      </>,
    )

  beforeEach(() => {
    watched.clear()
    words = WORDS
    width = 1000
    vi.stubGlobal(
      'ResizeObserver',
      class {
        told: () => void
        constructor(told: () => void) {
          this.told = told
        }
        observe(part: Element) {
          if (!(part instanceof Element)) throw new TypeError('This is no element.')
          watched.set(part, this.told)
        }
        disconnect() {
          watched.clear()
        }
      },
    )
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => width)
    vi.spyOn(HTMLAnchorElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      return words[[...document.querySelectorAll('.nx-nav a')].indexOf(this)] as DOMRect
    })
    useMotion.setState({ moving: [] })
  })
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('gives the view its share of the width, and the scene the same place', () => {
    open(false)
    expect(line()).toBe('580px')
    expect(split()).toBe(580)
  })

  it('moves out of a word of the menu', () => {
    width = 1050 // 609 is in the second word.
    open()
    expect(line()).toBe('580px')
    width = 1187 // 688.46 is in the last one.
    act(() => void window.dispatchEvent(new Event('resize')))
    expect(line()).toBe('720px')
    expect(split()).toBe(720)
  })

  it('looks again when the words change', () => {
    open()
    expect(line()).toBe('580px')
    words = ASIDE
    act(() => watched.get(document.querySelector('.nx-nav')!)!())
    expect(line()).toBe('595px')
  })

  it('looks again when the button that pauses the scene pushes them aside', () => {
    open()
    const before = split
    words = ASIDE
    act(() => useMotion.setState({ moving: ['sky'] }))
    expect(line()).toBe('595px')
    // The scene is not to be built anew for that.
    expect(split).toBe(before)
    expect(split()).toBe(595)
  })

  it('writes whole pixels, as the scene is cut there', () => {
    width = 1001
    open(false)
    expect(line()).toBe('581px')
  })

  it('stops looking when it leaves', () => {
    const { unmount } = open()
    // Not the host: it would be told of the change that it brings about itself.
    expect([...watched.keys()]).toEqual([document.querySelector('.nx-nav')])
    const host = document.getElementById('host')!
    unmount()
    expect(watched.size).toBe(0)
    width = 1187
    window.dispatchEvent(new Event('resize'))
    expect(host.style.getPropertyValue('--split')).toBe('580px')
  })
})
