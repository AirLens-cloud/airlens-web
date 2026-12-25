import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { moreLetters } from '../lib/letters'
import { loadWordFont, placeWord, type Ink, type Room } from './word'

vi.mock('../lib/letters', () => ({ moreLetters: vi.fn() }))

/** Measured from Wanted Sans Bold in Chrome. */
const INK = {
  Seoul: { width: 2.44, ascent: 0.72, descent: 0.01 },
  서울: { width: 1.65, ascent: 0.8, descent: 0.09 },
  'Bandar Seri Begawan': { width: 9.57, ascent: 0.74, descent: 0.22 },
} satisfies Record<string, Ink>

const DESKTOP: Room = { left: 56, width: 1328, top: 280, ridge: 464, centred: true }
const PHONE: Room = { left: 20, width: 350, top: 260, ridge: 363, centred: false }

/** The edges of what the reader sees of the word, hills aside. */
function edges(word: keyof typeof INK, room: Room) {
  const { width, ascent, descent } = INK[word]
  const { size, left, baseline } = placeWord(word, INK[word], room)
  return {
    left,
    right: left + width * size,
    top: baseline - ascent * size,
    /** How much of the word's height stands behind the hills. */
    hidden: (baseline + descent * size - room.ridge) / ((ascent + descent) * size),
  }
}

describe('placeWord', () => {
  it.each([
    ['Seoul', DESKTOP],
    ['Seoul', PHONE],
    ['서울', DESKTOP],
    ['서울', PHONE],
    ['Bandar Seri Begawan', DESKTOP],
    ['Bandar Seri Begawan', PHONE],
  ] as const)('makes %s as large as its room, never larger', (word, room) => {
    const { left, right, top } = edges(word, room)
    const spare = [top - room.top, room.width - (right - left)]
    expect(Math.min(...spare)).toBeCloseTo(0)
    expect(left).toBeGreaterThanOrEqual(room.left)
    expect(right).toBeLessThanOrEqual(room.left + room.width + 0.001)
  })

  it('centres the word on a wide screen and lines it up with the text on a phone', () => {
    const { left, right } = edges('Seoul', DESKTOP)
    expect((left + right) / 2).toBeCloseTo(DESKTOP.left + DESKTOP.width / 2)
    expect(edges('Seoul', PHONE).left).toBe(PHONE.left)
  })

  it('stands Latin letters in the hills, but leaves Korean ones their last consonant', () => {
    expect(edges('Seoul', DESKTOP).hidden).toBeGreaterThan(0.15)
    expect(edges('서울', DESKTOP).hidden).toBeLessThan(0.06)
  })

  it('leaves the word out where the text reaches the hills', () => {
    expect(placeWord('Seoul', INK.Seoul, { ...PHONE, top: 400 }).size).toBe(0)
    // No room to speak of: a smudge on the ridge is not a name.
    expect(placeWord('Seoul', INK.Seoul, { ...PHONE, top: PHONE.ridge - 10 }).size).toBe(0)
  })
})

describe('loadWordFont', () => {
  const load = vi.fn(async (): Promise<never[]> => [])
  const draw = vi.fn()
  beforeEach(() => {
    vi.useFakeTimers()
    load.mockClear()
    draw.mockClear()
    Object.defineProperty(document, 'fonts', { configurable: true, value: { load } })
  })
  afterEach(() => {
    vi.useRealTimers()
    Reflect.deleteProperty(document, 'fonts')
  })

  it.each(['서울', 'Łódź'])(
    'waits for the list of the letters for %s, without which the browser knows of none to load',
    async (word) => {
      let come = () => {}
      vi.mocked(moreLetters).mockReturnValue(new Promise((goOn) => (come = goOn)))
      const loaded = loadWordFont(word, draw)
      await Promise.resolve()
      expect(load).not.toHaveBeenCalled()
      come()
      await loaded
      expect(load).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('"Wanted Sans Variable"'), word)
      expect(draw).toHaveBeenCalledOnce()
    },
  )

  it.each(['Seoul 3 PM', 'Côte d’Ivoire', '2025', ''])(
    'has the letters of %s from the first piece of the font, and waits for no list',
    async (word) => {
      vi.mocked(moreLetters).mockReturnValue(new Promise(() => {}))
      await loadWordFont(word, draw)
      expect(load).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('"First letters"'), word)
    },
  )

  it.each([
    ['are in time', async (): Promise<never[]> => []],
    ['cannot be read', () => Promise.reject(new Error('offline'))],
  ])('has the name drawn once if the letters %s', async (_, answer) => {
    load.mockImplementationOnce(answer)
    await loadWordFont('Seoul', draw)
    expect(draw).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(draw).toHaveBeenCalledOnce()
  })

  it.each([
    ['the list', '서울', (late: Promise<void>) => vi.mocked(moreLetters).mockReturnValue(late)],
    ['a file of letters', 'Seoul', (late: Promise<void>) => load.mockReturnValueOnce(late.then(() => []))],
  ])('does not wait for ever for %s, and has the name drawn anew if it comes', async (_, word, hold) => {
    let come = () => {}
    hold(new Promise((goOn) => (come = goOn)))
    const loaded = loadWordFont(word, draw)
    await vi.advanceTimersByTimeAsync(14_999)
    expect(draw).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(draw).toHaveBeenCalledOnce()
    come()
    await loaded
    expect(draw).toHaveBeenCalledTimes(2)
  })
})
