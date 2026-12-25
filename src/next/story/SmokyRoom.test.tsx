/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { act, cleanup, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLang } from '../lib/lang'
import { useMotion } from '../lib/motion'
import { fakeGraphics } from '../scene/fakes'
import SmokyRoom from './SmokyRoom'

/** How far down the screen each part of the text begins, in hundredths of that. */
let tops: number[]
/** The text has another length. The browser says so, as it does once at the start. */
let resize: () => void

const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000))
const goTo = (part: number) => (tops = tops.map((_, at) => 50 + (at - part) * 60))
const read = (part: number) => {
  goTo(part)
  act(() => void window.dispatchEvent(new Event('scroll')))
}

const sill = () => document.querySelector('.nx-room-sill')!.textContent
const view = () => screen.getByRole('img')
const canvas = () => document.querySelector('canvas')
const lights = () => [...document.querySelectorAll<HTMLElement>('.nx-room-light')]
const isClear = () => !document.querySelector('.nx-sky img[src*=hills]')!.matches('[data-gone]')

/** A story of five parts, and what it is from. */
function Story({ begun = true }) {
  const text = useRef<HTMLElement>(null)
  return (
    <SmokyRoom text={text} begun={begun}>
      <article ref={text}>
        {begun && tops.map((_, at) => <section key={at} />)}
        <div>
          <section>This one is not a part.</section>
        </div>
      </article>
    </SmokyRoom>
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  tops = Array(6).fill(0)
  goTo(0)
  const watching = new Map<() => void, Element>()
  resize = () =>
    watching.forEach((element, tell) => {
      if (element.matches('article')) tell()
    })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      readonly tell: () => void
      constructor(tell: () => void) {
        this.tell = tell
      }
      observe(element: Element) {
        watching.set(this.tell, element)
      }
      disconnect() {
        watching.delete(this.tell)
      }
    },
  )
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  Object.defineProperty(HTMLImageElement.prototype, 'decode', {
    configurable: true,
    value: () => Promise.resolve(),
  })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const part = [...document.querySelectorAll('article > section')].indexOf(this)
    const top = part < 0 ? 0 : (tops[part] / 100) * window.innerHeight
    return { left: 0, top, width: 700, height: 700 } as DOMRect
  })
  useLang.setState({ lang: 'en' })
})

afterEach(() => {
  cleanup()
  useMotion.setState({ paused: false })
  Reflect.deleteProperty(HTMLImageElement.prototype, 'decode')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('the room of the story about smoke', () => {
  it.each([
    [0, 'clear air', { uSmoke: 0, uSquares: 0, uStations: 0, uStir: 1 }, 0],
    [1, 'smoke and heat', { uSmoke: 1, uSquares: 0, uStations: 0 }, 1],
    [2, 'what a coarse grid tells', { uSmoke: 1, uSquares: 1, uStations: 0 }, 0.6],
    [3, 'what a few stations tell', { uSmoke: 1, uSquares: 0, uStations: 1 }, 0],
    [4, 'clearing', { uSmoke: 0, uSquares: 0, uStations: 0 }, 0],
    // The pages that it is from come last.
    [5, 'clearing', { uSmoke: 0, uSquares: 0, uStations: 0 }, 0],
  ])('has outside what part %i of it is about: %s', async (part, name, seen, warmth) => {
    const { given } = fakeGraphics()
    render(<Story />)
    read(part)
    await pass(15)
    expect(given).toMatchObject(seen)
    expect(sill()).toBe(`Outside: ${name}`)
    expect(view().getAttribute('aria-label')).toBe(`Outside the window: ${name}. An AI-made scene.`)
    // On the wall and on the desk.
    expect(lights().map(({ style }) => Number(style.opacity))).toEqual([warmth, warmth])
  })

  it('has more haze on the day after than before the smoke', async () => {
    const { given, loaded } = fakeGraphics()
    render(<Story />)
    await pass(15)
    expect((loaded.uPicture as HTMLImageElement).src).toMatch(/\/smoke\.webp/)
    expect((loaded.uFlow as HTMLImageElement).src).toContain('smoke-flow')
    expect((loaded.uClear as HTMLImageElement).src).toMatch(/\/hills\.webp/)
    const before = given.uHaze
    read(4)
    await pass(15)
    expect(before).toBeGreaterThan(0)
    expect(given.uHaze).toBeGreaterThan(before * 2)
  })

  it('says so in Korean', () => {
    fakeGraphics()
    useLang.setState({ lang: 'ko' })
    render(<Story />)
    read(1)
    expect(sill()).toBe('창밖: 연기와 열기')
    expect(view().getAttribute('aria-label')).toBe('창밖: 연기와 열기. AI로 만든 장면.')
  })

  it('goes on to a part when that is two thirds down the screen', () => {
    fakeGraphics()
    render(<Story />)
    const names = [67, 65].map((second) => {
      tops = [-80, second, 200, 300, 400, 500]
      act(() => void window.dispatchEvent(new Event('scroll')))
      return sill()
    })
    expect(names).toEqual(['Outside: clear air', 'Outside: smoke and heat'])
  })

  it('goes with a text that has another length in the other language', async () => {
    fakeGraphics()
    render(<Story />)
    await pass(1)
    goTo(2)
    act(resize)
    expect(sill()).toBe('Outside: what a coarse grid tells')
  })

  it('goes over from one to the next, and stays there', async () => {
    const { given } = fakeGraphics()
    render(<Story />)
    await pass(1)
    read(1)
    await pass(0.5)
    expect(given.uSmoke).toBeGreaterThan(0.3)
    expect(given.uSmoke).toBeLessThan(0.8)
    await pass(15)
    read(3)
    await pass(0.5)
    expect(given.uSmoke).toBe(1)
    expect(given.uStations).toBeGreaterThan(0.3)
    expect(given.uStations).toBeLessThan(0.8)
  })

  it('is drawn in every frame for as long as it goes over, and then in fewer', async () => {
    const { drawArrays } = fakeGraphics()
    render(<Story />)
    const frames = async () => {
      drawArrays.mockClear()
      await pass(0.5)
      return drawArrays.mock.calls.length
    }
    await pass(15)
    const before = await frames()
    read(1)
    expect(await frames()).toBeGreaterThan(1.6 * before)
    await pass(15)
    // Within five.
    expect(await frames()).toBeCloseTo(before, -1)
  })

  it('begins with the part that a reader comes back to', async () => {
    const { given } = fakeGraphics()
    goTo(3)
    const { rerender } = render(<Story begun={false} />)
    rerender(<Story />)
    act(resize)
    await pass(0.02)
    expect(given).toMatchObject({ uSmoke: 1, uStations: 1 })
  })

  it('tells of what is in the window, not of what is on its way there', async () => {
    const { given } = fakeGraphics()
    let arrive = () => {}
    vi.spyOn(HTMLImageElement.prototype, 'decode').mockImplementation(function (this: HTMLImageElement) {
      return this.src.includes('smoke-flow') ? new Promise((go) => (arrive = go)) : Promise.resolve()
    })
    goTo(3)
    render(<Story />)
    act(resize)
    await pass(1)
    const told = () => [sill(), ...lights().map(({ style }) => Number(style.opacity))]
    // The still has the smoke, and nothing of the stations.
    expect(canvas()).toBeNull()
    expect(told()).toEqual(['Outside: smoke and heat', 1, 1])
    arrive()
    await pass(1)
    expect(given.uStations).toBe(1)
    expect(told()).toEqual(['Outside: what a few stations tell', 0, 0])
    // Nor when the graphics are gone.
    act(() => void canvas()!.dispatchEvent(new Event('webglcontextlost')))
    expect(told()).toEqual(['Outside: smoke and heat', 1, 1])
  })

  it('changes at once while paused', async () => {
    const { given, drawArrays } = fakeGraphics()
    useMotion.setState({ paused: true })
    render(<Story />)
    await pass(1)
    read(2)
    await pass(0.05)
    expect(given).toMatchObject({ uSmoke: 1, uSquares: 1, uTime: 0 })
    expect(lights().map(({ dataset }) => dataset.still)).toEqual(['true', 'true'])
    drawArrays.mockClear()
    await pass(1)
    expect(drawArrays).not.toHaveBeenCalled()
  })

  it('lets go of the page when the story is left', () => {
    fakeGraphics()
    const { unmount } = render(<Story />)
    unmount()
    read(1)
    act(resize)
    expect(useMotion.getState().moving).toEqual([])
  })

  it('waits for the text', async () => {
    const { given } = fakeGraphics()
    const { rerender } = render(<Story begun={false} />)
    act(resize)
    await pass(1)
    expect(HTMLCanvasElement.prototype.getContext).not.toHaveBeenCalled()
    expect(sill()).toBe('Outside: clear air')
    rerender(<Story />)
    await pass(1)
    expect(canvas()).not.toBeNull()
    expect(given.uHaze).toBeGreaterThan(0)
  })

  it('has two stills where there are no graphics, and says nothing of what they do not show', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    render(<Story />)
    const seen = [0, 1, 2, 3, 4].map((part) => {
      read(part)
      return [sill(), isClear(), lights()[0].style.opacity]
    })
    const smoky = ['Outside: smoke and heat', false, '1']
    expect(seen).toEqual([
      ['Outside: clear air', true, '0'],
      smoky,
      smoky,
      smoky,
      ['Outside: clearing', true, '0'],
    ])
    // The styles of a component are left out of the tests.
    const style = document.createElement('style')
    style.textContent = readFileSync('src/next/scene/sky.css', 'utf8')
    document.head.append(style)
    const shown = [4, 1].map((part) => {
      read(part)
      return getComputedStyle(document.querySelector('.nx-sky img[src*=hills]')!).opacity
    })
    style.remove()
    expect(shown).toEqual(['1', '0'])
  })
})

describe('the film of its smoke', () => {
  const play = vi.fn<() => Promise<void>>()
  const pause = vi.fn()
  const askForFrame = vi.fn()

  beforeEach(() => {
    for (const mock of [play, pause, askForFrame]) mock.mockReset()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play.mockResolvedValue())
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause)
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    Object.defineProperty(HTMLVideoElement.prototype, 'requestVideoFrameCallback', {
      configurable: true,
      value: askForFrame,
    })
  })
  afterEach(() => void Reflect.deleteProperty(HTMLVideoElement.prototype, 'requestVideoFrameCallback'))

  it('is loaded when there is smoke to see, and plays for as long as there is', async () => {
    fakeGraphics()
    render(<Story />)
    await pass(5)
    expect(askForFrame).not.toHaveBeenCalled()
    read(1)
    await pass(0.05)
    expect(askForFrame).toHaveBeenCalledOnce()
    expect((askForFrame.mock.contexts[0] as HTMLVideoElement).src).toMatch(/\/smoke-[0-9a-f]{8}\.mp4$/)
    expect(play).toHaveBeenCalled()
    read(2)
    read(3)
    expect(pause).not.toHaveBeenCalled()
    play.mockClear()
    read(4)
    await pass(1)
    expect(pause).toHaveBeenCalled()
    expect(play).not.toHaveBeenCalled()
    read(3)
    expect(play).toHaveBeenCalled()
    // It is still the first one.
    await pass(1)
    expect(askForFrame).toHaveBeenCalledOnce()
  })
})
