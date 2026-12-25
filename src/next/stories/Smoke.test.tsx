import { act, cleanup, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useMotion } from '../lib/motion'
import { fakeGraphics } from '../scene/fakes'
import { startMoving } from '../scene/moving'
import Smoke from './Smoke'

vi.mock('../lib/letters', () => ({ moreLetters: async () => {} }))

/** What the observers of the scene are told: on or off the screen, and a new size. */
let show: (isIntersecting: boolean) => void
let resize: () => void
let watched: Element[]
let decode: (image: HTMLImageElement) => Promise<void>
/** Where the page has what the scene measures. */
let picture: { left: number; top: number; width: number; height: number }
let title: { offsetLeft: number; offsetTop: number; offsetWidth: number; offsetHeight: number }

const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000))
const offersPause = () => useMotion.getState().moving.length > 0
const canvas = () => document.querySelector('canvas')

function Stage({ word = 'Smoke', begun = true }) {
  const text = useRef<HTMLDivElement>(null)
  return (
    <>
      <Smoke word={word} text={text} begun={begun} />
      <div ref={text} style={{ paddingLeft: 56 }}>
        What the numbers leave out
      </div>
    </>
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  watched = []
  decode = () => Promise.resolve()
  picture = { left: -28, top: -56, width: 1496, height: 841.5 }
  title = { offsetLeft: 0, offsetTop: 100, offsetWidth: 1440, offsetHeight: 80 }
  const observer = (listen: (tell: (entries: object[]) => void) => void) =>
    class {
      constructor(tell: (entries: object[]) => void) {
        listen(tell)
      }
      observe(element: Element) {
        watched.push(element)
      }
      disconnect() {}
    }
  vi.stubGlobal(
    'IntersectionObserver',
    observer((tell) => (show = (isIntersecting) => tell([{ isIntersecting }]))),
  )
  vi.stubGlobal(
    'ResizeObserver',
    observer((tell) => (resize = () => tell([]))),
  )
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  Object.defineProperty(HTMLImageElement.prototype, 'decode', {
    configurable: true,
    value: vi.fn(function (this: HTMLImageElement) {
      return decode(this)
    }),
  })
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { load: vi.fn(() => Promise.resolve([])) },
  })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const host = { left: 0, top: 0, width: 1440, height: 900 }
    return (this instanceof HTMLImageElement ? picture : host) as DOMRect
  })
  for (const side of ['offsetLeft', 'offsetTop', 'offsetWidth', 'offsetHeight'] as const) {
    vi.spyOn(HTMLElement.prototype, side, 'get').mockImplementation(() => title[side])
  }
})

afterEach(() => {
  cleanup()
  useMotion.setState({ paused: false })
  Reflect.deleteProperty(document, 'fonts')
  Reflect.deleteProperty(HTMLImageElement.prototype, 'decode')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('Smoke', () => {
  it('is a still, with nothing to pause, where there are no graphics', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    render(<Stage />)
    await pass(1)
    const scene = screen.getByRole('img', { name: /^Smoke drifting .* An AI-made scene\.$/ })
    expect(scene.querySelector('img')!.getAttribute('src')).toContain('smoke')
    expect(canvas()).toBeNull()
    expect(offersPause()).toBe(false)
  })

  it('starts only when the rest of the screen is there', async () => {
    const { loaded } = fakeGraphics()
    const { rerender } = render(<Stage begun={false} />)
    await pass(1)
    expect(HTMLCanvasElement.prototype.getContext).not.toHaveBeenCalled()
    expect(offersPause()).toBe(false)
    rerender(<Stage />)
    await pass(1)
    expect(canvas()).not.toBeNull()
    expect(offersPause()).toBe(true)
    expect(loaded.uPicture).toBe(document.querySelector('.nx-sky img'))
    expect((loaded.uFlow as HTMLImageElement).src).toContain('smoke-flow')
  })

  it.each([
    ['its still', /smoke\.webp/],
    ['what tells it where to push', /smoke-flow/],
  ])('draws nothing before it has %s', async (_, name) => {
    const { drawArrays, texImage2D } = fakeGraphics()
    let give = () => {}
    decode = ({ src }) => (name.test(src) ? new Promise((resolve) => (give = resolve)) : Promise.resolve())
    const { unmount } = render(<Stage />)
    await pass(1)
    expect(drawArrays).not.toHaveBeenCalled()
    expect(canvas()).toBeNull()
    give()
    await pass(0.1)
    expect(canvas()).not.toBeNull()

    // Nor when the picture comes to a screen that has been left.
    unmount()
    render(<Stage />).unmount()
    texImage2D.mockClear()
    give()
    await pass(0.1)
    expect(texImage2D).not.toHaveBeenCalled()
  })

  it('begins as the still, and then the smoke stirs and the word comes out of it', async () => {
    const { given, drawArrays, loaded } = fakeGraphics()
    render(<Stage />)
    await pass(0.02)
    // It comes in over the still by itself.
    expect(canvas()!.style.animation).toBe('')
    expect(loaded.uWord).toBeInstanceOf(HTMLCanvasElement)
    expect(given.uTime).toBeLessThan(0.05)
    expect(given.uStir).toBeLessThan(0.05)
    expect(given.uInk).toBeLessThan(0.08)
    await pass(1)
    const { uTime, uInk, uStir } = given
    expect(uTime).toBeCloseTo(1, 0)
    for (const part of [uInk, uStir]) {
      expect(part).toBeGreaterThan(0.2)
      expect(part).toBeLessThan(0.9)
    }
    await pass(15)
    expect(given).toMatchObject({ uInk: 1, uStir: 1 })
    // Then it goes on drifting, with half as many frames.
    expect(given.uTime).toBeGreaterThan(uTime + 10)
    drawArrays.mockClear()
    await pass(1)
    expect(drawArrays.mock.calls.length).toBeGreaterThan(20)
    expect(drawArrays.mock.calls.length).toBeLessThan(40)
  })

  it('sets the word in the middle, below the title and with its foot in the smoke', async () => {
    const { frames, pen } = fakeGraphics()
    render(<Stage />)
    await pass(1)
    expect(document.fonts.load).toHaveBeenCalledWith(expect.any(String), 'Smoke')
    expect(pen.fillText.mock.lastCall![0]).toBe('Smoke')
    expect(frames.uFrame).toEqual([-28, -56, 1496, 841.5])
    const [left, top, width, height] = frames.uWordFrame
    // With a margin of 8% of its size on all sides.
    const size = height / (0.72 + 0.01 + 0.16)
    expect(top + size * 0.08).toBeCloseTo(200)
    expect(top + size * (0.08 + 0.72 - 0.13)).toBeCloseTo(-56 + 0.56 * 841.5)
    expect(left + width / 2).toBeCloseTo(720)
  })

  it('is no wider than the title may be', async () => {
    const { frames } = fakeGraphics()
    title = { ...title, offsetWidth: 390, offsetHeight: 20 }
    render(<Stage />)
    await pass(1)
    const [left, , width, height] = frames.uWordFrame
    const margin = (height / (0.72 + 0.01 + 0.16)) * 0.08
    expect(left + margin).toBeCloseTo(56)
    expect(width - margin * 2).toBeCloseTo(390 - 2 * 56)
  })

  it('draws the word anew where the title or the picture has another size', async () => {
    const { frames, given, pen } = fakeGraphics()
    render(<Stage />)
    await pass(15)
    expect(watched).toContain(screen.getByText('What the numbers leave out'))
    expect(watched).toContain(screen.getByRole('img', { name: /^Smoke/ }))
    const [, before] = frames.uWordFrame
    pen.fillText.mockClear()
    await pass(1)
    expect(pen.fillText).not.toHaveBeenCalled()
    title = { ...title, offsetHeight: 160 }
    act(() => resize())
    await pass(0.1)
    expect(pen.fillText).toHaveBeenCalledOnce()
    expect(frames.uWordFrame[1]).toBeGreaterThan(before + 60)
    expect(given.uInk).toBe(1)
  })

  it('lets another word come out from the beginning', async () => {
    const { given, pen } = fakeGraphics()
    const { rerender } = render(<Stage />)
    await pass(15)
    rerender(<Stage word="연기" />)
    await pass(0.1)
    expect(pen.fillText.mock.lastCall![0]).toBe('연기')
    expect(given.uInk).toBeLessThan(0.3)
    await pass(15)
    expect(given.uInk).toBe(1)
  })

  it('only changes the font of a word whose letters are late', async () => {
    const { given, pen } = fakeGraphics()
    let come = () => {}
    vi.mocked(document.fonts.load).mockReturnValueOnce(new Promise((goOn) => (come = () => goOn([]))))
    render(<Stage word="연기" />)
    await pass(30)
    expect(pen.fillText).toHaveBeenCalledOnce()
    expect(given.uInk).toBe(1)
    come()
    await pass(0.1)
    expect(pen.fillText).toHaveBeenCalledTimes(2)
    expect(given.uInk).toBe(1)
  })

  it('has the last word that was asked for, whichever font is here first', async () => {
    const { pen } = fakeGraphics()
    const fonts: Record<string, () => void> = {}
    vi.mocked(document.fonts.load).mockImplementation(
      (_, word) => new Promise((resolve) => (fonts[word!] = () => resolve([]))),
    )
    const { rerender } = render(<Stage word="연기" />)
    rerender(<Stage word="Smoke" />)
    await pass(0)
    fonts['Smoke']()
    await pass(1)
    fonts['연기']()
    await pass(1)
    expect(new Set(pen.fillText.mock.calls.map(([word]) => word))).toEqual(new Set(['Smoke']))
  })

  it('has no word where the story is about something else', async () => {
    const { given, pen } = fakeGraphics()
    const { rerender } = render(<Stage word="" />)
    await pass(15)
    expect(pen.fillText).not.toHaveBeenCalled()
    expect(given).toMatchObject({ uInk: 0, uStir: 1 })
    rerender(<Stage />)
    await pass(15)
    expect(given.uInk).toBe(1)
    rerender(<Stage word="" />)
    await pass(1)
    expect(given.uInk).toBe(0)
  })

  it('stands still while paused, with all of it there', async () => {
    const { given, drawArrays, frames } = fakeGraphics()
    useMotion.setState({ paused: true })
    const { rerender } = render(<Stage word="" />)
    await pass(0.1)
    expect(given).toMatchObject({ uInk: 0, uStir: 1, uTime: 0 })
    expect(canvas()!.style.animation).toBe('none')
    // It is drawn again for a word, and for another size.
    rerender(<Stage />)
    await pass(0.1)
    expect(given.uInk).toBe(1)
    picture = { ...picture, top: -80 }
    act(() => resize())
    await pass(0.1)
    expect(frames.uFrame[1]).toBe(-80)
    drawArrays.mockClear()
    await pass(1)
    expect(drawArrays).not.toHaveBeenCalled()
    act(() => useMotion.setState({ paused: false }))
    await pass(1)
    expect(given.uTime).toBeCloseTo(1, 0)
  })

  it('draws nothing off the screen', async () => {
    const { drawArrays } = fakeGraphics()
    render(<Stage />)
    await pass(1)
    act(() => show(false))
    await pass(0.1)
    drawArrays.mockClear()
    await pass(1)
    expect(drawArrays).not.toHaveBeenCalled()
    act(() => show(true))
    await pass(0.1)
    expect(drawArrays).toHaveBeenCalled()
  })

  it.each([
    ['the graphics fail', () => canvas()!.dispatchEvent(new Event('webglcontextlost'))],
    ['the screen is left', cleanup],
  ])('gives everything back when %s', async (_, leave) => {
    const { drawArrays, loseContext } = fakeGraphics()
    render(<Stage />)
    await pass(1)
    act(leave)
    expect(canvas()).toBeNull()
    expect(offersPause()).toBe(false)
    expect(loseContext).toHaveBeenCalledOnce()
    drawArrays.mockClear()
    act(() => resize())
    await pass(1)
    expect(drawArrays).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('is gone by the time that it says it was lost', async () => {
    fakeGraphics()
    const host = document.createElement('div')
    const lost = vi.fn(() => expect(host.children).toHaveLength(0))
    const plan = { fragment: '', still: new Image(), pictures: {}, film: 'some.mp4', draw: () => false }
    startMoving(host, plan, lost)
    await pass(0.1)
    host.querySelector('canvas')!.dispatchEvent(new Event('webglcontextlost'))
    expect(lost).toHaveBeenCalledOnce()
  })

  it('stays a still where a picture cannot be loaded', async () => {
    fakeGraphics()
    decode = () => Promise.reject(new DOMException('broken', 'EncodingError'))
    render(<Stage />)
    await pass(1)
    expect(canvas()).toBeNull()
    expect(offersPause()).toBe(false)
  })
})

describe('The film of the smoke', () => {
  const play = vi.fn<() => Promise<void>>()
  const pause = vi.fn()
  const askForFrame = vi.fn<(tell: () => void) => void>()
  const film = () => askForFrame.mock.contexts.at(-1) as HTMLVideoElement | undefined

  beforeEach(() => {
    play.mockReset().mockResolvedValue()
    pause.mockReset()
    askForFrame.mockReset()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause)
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    Object.defineProperty(HTMLVideoElement.prototype, 'requestVideoFrameCallback', {
      configurable: true,
      value: askForFrame,
    })
  })
  afterEach(() => void Reflect.deleteProperty(HTMLVideoElement.prototype, 'requestVideoFrameCallback'))

  it('goes on from the still, frame by frame', async () => {
    const { loaded, texImage2D } = fakeGraphics()
    const { unmount } = render(<Stage />)
    await pass(1)
    expect(film()!.src).toMatch(/\/smoke-[0-9a-f]{8}\.mp4$/)
    expect(play).toHaveBeenCalledOnce()
    expect(loaded.uPicture).toBe(document.querySelector('.nx-sky img'))
    texImage2D.mockClear()
    askForFrame.mock.lastCall![0]()
    await pass(0.016)
    expect(loaded.uPicture).toBe(film())
    expect(texImage2D).toHaveBeenCalledOnce()
    unmount()
    expect(film()!.hasAttribute('src')).toBe(false)
  })

  it('is not loaded while nothing may move', async () => {
    fakeGraphics()
    useMotion.setState({ paused: true })
    render(<Stage />)
    await pass(1)
    expect(film()).toBeUndefined()
    act(() => useMotion.setState({ paused: false }))
    await pass(1)
    expect(film()).toBeDefined()
  })

  it('stops with the scene, off the screen and in a hidden tab', async () => {
    fakeGraphics()
    render(<Stage />)
    await pass(1)
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    const turnTo = (isHidden: boolean) => {
      hidden.mockReturnValue(isHidden)
      document.dispatchEvent(new Event('visibilitychange'))
    }
    for (const [stop, goOn] of [
      [() => useMotion.setState({ paused: true }), () => useMotion.setState({ paused: false })],
      [() => show(false), () => show(true)],
      [() => turnTo(true), () => turnTo(false)],
    ]) {
      play.mockClear()
      pause.mockClear()
      act(stop)
      expect(pause).toHaveBeenCalled()
      expect(play).not.toHaveBeenCalled()
      act(goOn)
      expect(play).toHaveBeenCalled()
    }
    cleanup()
    play.mockClear()
    pause.mockClear()
    turnTo(true)
    turnTo(false)
    expect([play, pause].flatMap(({ mock }) => mock.calls)).toEqual([])
  })

  it('hears nothing more once the graphics have failed', async () => {
    fakeGraphics()
    render(<Stage />)
    await pass(1)
    act(() => void canvas()!.dispatchEvent(new Event('webglcontextlost')))
    play.mockClear()
    pause.mockClear()
    act(() => useMotion.setState({ paused: true }))
    act(() => useMotion.setState({ paused: false }))
    expect([play, pause].flatMap(({ mock }) => mock.calls)).toEqual([])
  })
})
