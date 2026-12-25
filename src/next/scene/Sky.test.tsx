import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useMotion } from '../lib/motion'
import { evenLight } from './even'
import { fakeGraphics } from './fakes'
import { usePicture, type PictureName } from './pictures'
import Sky from './Sky'
import type { Cut, Moment, Pane } from './skyState'

vi.mock('../lib/letters', () => ({ moreLetters: async () => {} }))

vi.mock('./even', () => ({ evenLight: vi.fn(() => 'an even light') }))

let decode: () => Promise<void>
let pictures: number
/** All that the scene asked for. */
let asked: { crossOrigin?: string; src?: string }[]
/** What the observers of the scene are told: on or off the screen, and a new size. */
let show: (isIntersecting: boolean) => void
let resize: () => void

const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000))
const offersPause = () => useMotion.getState().moving.length > 0
const canvas = () => document.querySelector('canvas')
const still = () => document.querySelector<HTMLImageElement>('.nx-sky img')!
const veil = () => document.querySelector<HTMLElement>('.nx-sky-veil')!

interface StageProps {
  pm25: number | null
  picture?: PictureName
  word?: string
  moment?: () => Moment | null
  cut?: Cut
  aside?: () => number
  pane?: Pane
}

function Stage({ pm25, picture = 'hills', word = 'Seoul', moment, cut, aside, pane }: StageProps) {
  const text = useRef<HTMLDivElement>(null)
  return (
    <>
      <Sky
        picture={picture}
        word={word}
        pm25={pm25}
        moment={moment}
        cut={cut}
        aside={aside}
        pane={pane}
        text={text}
        label="A landscape"
      />
      <div ref={text} style={{ paddingLeft: 0 }}>
        Can you see Seoul today?
      </div>
    </>
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  decode = () => Promise.resolve()
  pictures = 0
  asked = []
  const observer = (listen: (tell: (entries: object[]) => void) => void) =>
    class {
      constructor(tell: (entries: object[]) => void) {
        listen(tell)
      }
      observe() {}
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
  vi.stubGlobal(
    'Image',
    class {
      crossOrigin?: string
      src?: string
      constructor() {
        asked.push(this)
      }
      decode = () => {
        pictures += 1
        return decode()
      }
    },
  )
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { load: vi.fn(() => Promise.resolve([])) },
  })
})

afterEach(() => {
  cleanup()
  useMotion.setState({ paused: false })
  Reflect.deleteProperty(document, 'fonts')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('Sky without graphics', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })

  it('is a still picture under a veil that thickens with the value', () => {
    const { rerender } = render(<Stage pm25={10} />)
    fireEvent.load(still())
    const light = Number(veil().style.opacity)
    rerender(<Stage pm25={150} />)
    expect(light).toBeGreaterThan(0)
    expect(Number(veil().style.opacity)).toBeGreaterThan(light)
    expect(Number(veil().style.opacity)).toBeLessThan(1)
    expect(veil().dataset.covered).toBeUndefined()
    expect(screen.getByRole('img', { name: 'A landscape' }).querySelector('img')).toBe(still())
  })

  it('leaves the haze to the slices of a cut view', () => {
    const cut: Cut = { of: 'Seoul', slices: [{ pm25: 150, sun: 30 }], edges: () => [0] }
    render(<Stage pm25={150} cut={cut} />)
    expect(veil().style.opacity).toBe('1')
    fireEvent.load(still())
    expect(veil().style.opacity).toBe('0')
  })

  it('is covered, and asks for no picture, while there is no value', () => {
    const { rerender } = render(<Stage pm25={null} />)
    expect(veil().dataset.covered).toBe('true')
    expect(veil().style.opacity).toBe('1')
    expect(still().hasAttribute('src')).toBe(false)
    rerender(<Stage pm25={10} />)
    expect(still().src).toContain('hills')
    // The cover comes back over the picture, which stays.
    fireEvent.load(still())
    rerender(<Stage pm25={null} />)
    expect(veil().dataset.covered).toBe('true')
    expect(still().src).toContain('hills')
  })

  it('stays covered until the picture is in', () => {
    render(<Stage pm25={10} />)
    expect(veil().dataset.covered).toBe('true')
    expect(veil().style.opacity).toBe('1')
    fireEvent.load(still())
    expect(veil().dataset.covered).toBeUndefined()
  })

  it('is covered again until the picture for another city is in', () => {
    const { rerender } = render(<Stage pm25={10} />)
    fireEvent.load(still())
    rerender(<Stage pm25={10} picture="plain" />)
    expect(veil().dataset.covered).toBe('true')
    fireEvent.load(still())
    expect(veil().dataset.covered).toBeUndefined()
  })

  it('stays covered behind a window, which nobody can wipe', () => {
    const pane = { columns: 1, wiped: new Float32Array(1), step: vi.fn() }
    render(<Stage pm25={10} pane={pane} />)
    fireEvent.load(still())
    expect(veil().dataset.covered).toBe('true')
    expect(veil().style.opacity).toBe('1')
  })

  it('has nothing to pause', async () => {
    render(<Stage pm25={10} />)
    await pass(1)
    expect(canvas()).toBeNull()
    expect(offersPause()).toBe(false)
  })

  it('does not mind what else moves on the page', () => {
    useMotion.getState().setMoving('another', true)
    const { unmount } = render(<Stage pm25={10} />)
    fireEvent.load(still())
    expect(veil().dataset.covered).toBeUndefined()
    unmount()
    expect(useMotion.getState().moving).toEqual(['another'])
    useMotion.getState().setMoving('another', false)
    expect(offersPause()).toBe(false)
  })
})

describe('Sky with graphics', () => {
  it('moves a canvas over the still once the picture has loaded', async () => {
    const { given } = fakeGraphics()
    render(<Stage pm25={40} />)
    expect(canvas()).toBeNull()
    await pass(10)
    expect(canvas()).not.toBeNull()
    expect(offersPause()).toBe(true)
    expect(given).toMatchObject({ uPm25: 40, uCover: 0, uInk: 1, uCut: 0, uEvened: 0 })
    const { uTime } = given
    await pass(1)
    expect(given.uTime - uTime).toBeCloseTo(1, 1)
  })

  it('does nothing until there is a value, and has nothing to pause', async () => {
    const { given } = fakeGraphics()
    const { rerender } = render(<Stage pm25={null} />)
    await pass(1)
    expect(HTMLCanvasElement.prototype.getContext).not.toHaveBeenCalled()
    expect(pictures).toBe(0)
    expect(offersPause()).toBe(false)
    rerender(<Stage pm25={90} />)
    await pass(1)
    expect(pictures).toBe(2) // the picture and its depth
    expect(offersPause()).toBe(true)
    const { uTime } = given
    await pass(1)
    expect(given.uTime).toBeGreaterThan(uTime)
  })

  it('covers the sky again when the value goes away', async () => {
    const { given } = fakeGraphics()
    const { rerender } = render(<Stage pm25={90} />)
    await pass(10)
    rerender(<Stage pm25={null} />)
    await pass(10)
    expect(given.uCover).toBe(1)
  })

  it('lifts a cover off clear air, and then lets the haze in', async () => {
    const { given } = fakeGraphics()
    render(<Stage pm25={90} />)
    await pass(0.05)
    expect(given).toMatchObject({ uPm25: 2 })
    expect(given.uCover).toBeGreaterThan(0.8)
    await pass(0.4)
    expect(given.uCover).toBeLessThan(0.5)
    expect(given.uPm25).toBe(2)
    await pass(1)
    expect(given.uPm25).toBeGreaterThan(2)
    expect(given.uPm25).toBeLessThan(90)
    await pass(10)
    expect(given).toMatchObject({ uPm25: 90, uCover: 0 })
  })

  it('shows the value at once while paused', async () => {
    const { given } = fakeGraphics()
    useMotion.setState({ paused: true })
    render(<Stage pm25={90} />)
    await pass(0.05)
    expect(given).toMatchObject({ uPm25: 90, uCover: 0, uInk: 1 })
  })

  it('never lets the still show before or behind the canvas', async () => {
    fakeGraphics()
    render(<Stage pm25={40} />)
    fireEvent.load(still())
    expect(veil().dataset.covered).toBe('true')
    await pass(10)
    expect(canvas()).not.toBeNull()
    expect(veil().dataset.covered).toBe('true')
    expect(veil().style.opacity).toBe('1')
  })

  it('leaves the haze of the parts of a view to the canvas', async () => {
    // Where sky.css has each part lay its own over the still.
    const bare = () => document.querySelector('.nx-sky:not(:has([data-covered]))')
    const { unmount } = render(<Stage pm25={40} />)
    fireEvent.load(still())
    expect(bare()).not.toBeNull()
    unmount()
    fakeGraphics()
    render(<Stage pm25={40} />)
    fireEvent.load(still())
    expect(bare()).toBeNull()
    await pass(10)
    expect(canvas()).not.toBeNull()
    expect(bare()).toBeNull()
  })

  it('writes the name anew if its letters are here only after it', async () => {
    const { pen } = fakeGraphics()
    let come = () => {}
    vi.mocked(document.fonts.load).mockReturnValueOnce(new Promise((goOn) => (come = () => goOn([]))))
    render(<Stage pm25={40} />)
    await pass(14)
    expect(canvas()).not.toBeNull()
    expect(pen.fillText).not.toHaveBeenCalled()
    await pass(6)
    expect(pen.fillText).toHaveBeenCalledOnce()
    come()
    await pass(6)
    expect(pen.fillText).toHaveBeenCalledTimes(2)
  })

  it('loads picture and letters once, however often the view changes meanwhile', async () => {
    decode = () => new Promise((loaded) => setTimeout(loaded, 1000))
    fakeGraphics()
    const { rerender } = render(<Stage pm25={40} />)
    rerender(<Stage pm25={90} />)
    await pass(3)
    expect(canvas()).not.toBeNull()
    expect(pictures).toBe(2) // the picture and its depth
    expect(document.fonts.load).toHaveBeenCalledOnce()
    // In the same way as the still, or the browser would load that twice.
    expect(asked[0].src).toBe(still().getAttribute('src'))
    expect([still(), ...asked].map(({ crossOrigin }) => crossOrigin)).toEqual(Array(3).fill('anonymous'))
  })

  it('tells the haze where the hills and the sun are in the picture', async () => {
    const { given } = fakeGraphics()
    render(<Stage pm25={40} picture="tokyo" />)
    await pass(1)
    expect(given).toMatchObject({ uRidge: 0.625, uSunAt: 0.5 })
    expect(still().style.getPropertyValue('--ridge')).toBe('0.625')
    expect(Number(still().style.getPropertyValue('--shape'))).toBeCloseTo(16 / 9)
  })

  it('fades in, unless the reader has paused it', async () => {
    fakeGraphics()
    const { unmount } = render(<Stage pm25={40} />)
    await pass(1)
    expect(canvas()!.style.animation).toBe('')
    unmount()
    useMotion.setState({ paused: true })
    render(<Stage pm25={40} />)
    await pass(1)
    expect(canvas()!.style.animation).toBe('none')
    expect(veil().style.transition).toBe('none')
    // Playing again must not make it fade in a second time.
    act(() => useMotion.setState({ paused: false }))
    await pass(1)
    expect(canvas()!.style.animation).toBe('none')
  })

  it('draws nothing off the screen, and fits a new size once it is back', async () => {
    const { drawArrays } = fakeGraphics()
    render(<Stage pm25={40} />)
    await pass(10)
    act(() => show(false))
    await pass(1)
    drawArrays.mockClear()
    canvas()!.width = 7
    act(() => resize())
    await pass(1)
    expect(drawArrays).not.toHaveBeenCalled()
    act(() => show(true))
    await pass(1)
    expect(drawArrays).toHaveBeenCalled()
    expect(canvas()!.width).not.toBe(7)
  })

  it('fits a new size while paused', async () => {
    fakeGraphics()
    useMotion.setState({ paused: true })
    render(<Stage pm25={40} />)
    await pass(1)
    canvas()!.width = 7
    act(() => resize())
    await pass(1)
    expect(canvas()!.width).not.toBe(7)
  })

  it.each([
    [390, 844, 2, 585],
    [1440, 900, 1, 1440],
    [2560, 1440, 2, 2667],
    [3840, 2160, 1, 2667],
  ])('draws no more pixels than it needs on a %d by %d screen', async (width, height, density, drawn) => {
    fakeGraphics()
    vi.stubGlobal('devicePixelRatio', density)
    vi.spyOn(HTMLDivElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width,
      height,
    } as DOMRect)
    render(<Stage pm25={40} />)
    await pass(1)
    expect(canvas()!.width).toBe(drawn)
    expect(canvas()!.width / canvas()!.height).toBeCloseTo(width / height, 2)
  })

  it('leaves the old picture where it is until the next one covers it', async () => {
    const { given } = fakeGraphics()
    // The still jumps to where the next picture goes as soon as it is asked for.
    vi.spyOn(HTMLImageElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLImageElement,
    ) {
      return { left: this.src.includes('hills') ? -700 : -240, top: 0, width: 1600, height: 900 } as DOMRect
    })
    const { rerender } = render(<Stage pm25={40} />)
    await pass(10)
    act(() => useMotion.setState({ paused: true })) // no sway
    await pass(1)
    expect(given.uFrame).toBe(-700)
    act(() => useMotion.setState({ paused: false }))

    rerender(<Stage pm25={40} picture="plain" />)
    act(() => resize()) // the question now takes another line
    await pass(0.1)
    expect(given.uCover).toBeLessThan(0.9)
    expect(given.uFrame).toBeCloseTo(-700, -1)
    await pass(10)
    expect(given.uFrame).toBeCloseTo(-240, -1)
  })

  it('stands still while paused, and still shows a new value', async () => {
    const { given, drawArrays } = fakeGraphics()
    const { rerender } = render(<Stage pm25={40} />)
    await pass(10)
    act(() => useMotion.setState({ paused: true }))
    await pass(1)
    drawArrays.mockClear()
    await pass(10)
    expect(drawArrays).not.toHaveBeenCalled()

    const { uTime, uSway } = given
    rerender(<Stage pm25={90} />)
    await pass(1)
    expect(given).toMatchObject({ uPm25: 90, uCover: 0, uTime, uSway })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('goes back to the still when the graphics are lost', async () => {
    fakeGraphics()
    render(<Stage pm25={40} />)
    fireEvent.load(still())
    await pass(1)
    act(() => void canvas()!.dispatchEvent(new Event('webglcontextlost')))
    await pass(1)
    expect(canvas()).toBeNull()
    expect(offersPause()).toBe(false)
    expect(veil().dataset.covered).toBeUndefined()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('goes back to the still when the picture cannot be loaded', async () => {
    decode = () => Promise.reject(new Error('404'))
    fakeGraphics()
    render(<Stage pm25={40} />)
    expect(offersPause()).toBe(true)
    await pass(1)
    expect(canvas()).toBeNull()
    expect(offersPause()).toBe(false)
  })

  it('stays for the picture that stands in for footage that cannot be loaded', async () => {
    decode = () => Promise.reject(new Error('404'))
    fakeGraphics()
    const { rerender } = render(<Stage pm25={40} picture="seoul" />)
    await pass(1)
    expect(canvas()).toBeNull()
    // The distances are in no `<img>`: only the scene knows that they did not come.
    expect(renderHook(() => usePicture('Seoul')).result.current).toBe('hills')
    decode = () => Promise.resolve()
    rerender(<Stage pm25={40} />)
    await pass(1)
    expect(canvas()).not.toBeNull()
    expect(offersPause()).toBe(true)
  })

  it('gives up on footage whose still does not come, also without any graphics', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    render(<Stage pm25={40} picture="tokyo" />)
    expect(renderHook(() => usePicture('Tokyo')).result.current).toBe('tokyo')
    fireEvent.error(still())
    expect(renderHook(() => usePicture('Tokyo')).result.current).toBe('plain')
  })

  it('goes on when a picture fails that nobody waits for any more', async () => {
    decode = () => new Promise((_, fail) => setTimeout(fail, 1000))
    fakeGraphics()
    const { rerender } = render(<Stage pm25={40} />)
    decode = () => Promise.resolve()
    rerender(<Stage pm25={40} picture="plain" />)
    await pass(2)
    expect(canvas()).not.toBeNull()
    expect(offersPause()).toBe(true)
    // It gets another chance when it is asked for again.
    rerender(<Stage pm25={40} />)
    expect(pictures).toBe(6)
  })

  it('lets go of the graphics and the clock when the reader leaves', async () => {
    const { loseContext } = fakeGraphics()
    const { unmount } = render(<Stage pm25={40} />)
    await pass(1)
    expect(loseContext).not.toHaveBeenCalled()
    unmount()
    expect(loseContext).toHaveBeenCalledOnce()
    expect(offersPause()).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('Sky with a cover that is only drawn aside', () => {
  let edge: number
  const aside = () => edge

  beforeEach(() => {
    edge = 60
    vi.stubGlobal('devicePixelRatio', 1.25)
  })

  it('opens from the left up to there, and stays covered beyond', async () => {
    const graphics = fakeGraphics()
    render(<Stage pm25={22} aside={aside} />)
    const seen: number[] = []
    for (let i = 0; i < 100; i++) {
      await pass(0.1)
      expect(graphics.given.uCover).toBe(1)
      seen.push(graphics.given.uAside)
    }
    expect(seen).toEqual(seen.toSorted((a, b) => a - b))
    expect(seen[0]).toBeLessThan(20)
    // In the pixels of the canvas.
    expect(seen.at(-1)).toBeCloseTo(75)
    // The menu has moved, and the page with it.
    edge = 80
    await pass(0.1)
    expect(graphics.given.uAside).toBeCloseTo(100)
  })

  it('closes when the value goes', async () => {
    const graphics = fakeGraphics()
    const { rerender } = render(<Stage pm25={22} aside={aside} />)
    await pass(10)
    rerender(<Stage pm25={null} aside={aside} />)
    await pass(10)
    expect(graphics.given.uCover).toBe(1)
    expect(graphics.given.uAside).toBeCloseTo(0)
  })

  it('is lifted whole without a place to stop at', async () => {
    const graphics = fakeGraphics()
    const { rerender } = render(<Stage pm25={22} aside={aside} />)
    await pass(10)
    rerender(<Stage pm25={22} />)
    await pass(0.1)
    expect(graphics.given.uCover).toBeCloseTo(0)
    expect(graphics.given.uAside).toBe(0)
  })
})

describe('Sky behind a steamed window', () => {
  const wiped = new Float32Array(12)
  const step = vi.fn<Pane['step']>()
  const pane = { columns: 4, wiped, step }

  beforeEach(() => step.mockReset().mockReturnValue(false))

  it('is seen where that is wiped, once there is something to see', async () => {
    const graphics = fakeGraphics()
    render(<Stage pm25={22} pane={pane} />)
    await pass(0.2)
    expect(graphics.given.uCover).toBeGreaterThan(0.3)
    expect(step).not.toHaveBeenCalled()
    await pass(5)
    expect(graphics.given.uCover).toBeCloseTo(0)
    expect(step.mock.calls.every(([dt]) => dt > 0 && dt <= 0.05)).toBe(true)
    expect(graphics.given.uSteamed).toBe(1)
    expect(graphics.loaded.uWiped).toBe(wiped)
    // Four in a row, three rows.
    const [, , , ...size] = graphics.texImage2D.mock.lastCall!
    expect(size.slice(0, 2)).toEqual([4, 3])
  })

  it('has none anywhere else', async () => {
    const { given, loaded } = fakeGraphics()
    render(<Stage pm25={22} />)
    await pass(1)
    expect(given.uSteamed).toBe(0)
    expect(loaded.uWiped).toBeUndefined()
  })

  it('draws at every frame while there is more to wipe', async () => {
    const { drawArrays } = fakeGraphics()
    render(<Stage pm25={22} pane={pane} />)
    await pass(8)
    drawArrays.mockClear()
    await pass(1)
    const drifting = drawArrays.mock.calls.length
    step.mockReturnValue(true)
    drawArrays.mockClear()
    await pass(1)
    expect(drawArrays.mock.calls.length).toBeGreaterThan(drifting * 1.5)
  })

  it('is wiped at once while paused, and then follows a hand', async () => {
    useMotion.setState({ paused: true })
    const { drawArrays } = fakeGraphics()
    const { rerender } = render(<Stage pm25={22} pane={pane} />)
    await pass(1)
    expect(step).toHaveBeenCalledWith(Infinity)
    drawArrays.mockClear()
    await pass(1)
    expect(drawArrays).not.toHaveBeenCalled()
    fireEvent.pointerMove(document.body, { pointerType: 'touch' })
    await pass(0.1)
    expect(drawArrays).toHaveBeenCalledOnce()
    // Without a window a paused sky has nothing to follow.
    rerender(<Stage pm25={22} />)
    await pass(1)
    drawArrays.mockClear()
    fireEvent.pointerMove(document.body, { pointerType: 'mouse' })
    await pass(0.1)
    expect(drawArrays).not.toHaveBeenCalled()
  })
})

describe('Sky cut into slices', () => {
  let edges: number[]
  const cut = (): Cut => ({
    of: 'Seoul',
    slices: [
      { pm25: 10, sun: 30 },
      { pm25: 80, sun: -20 },
    ],
    edges: () => edges,
  })
  /** Where another air or another light begins in the last picture: the column, the PM2.5
      and the sun. */
  const starts = ({ loaded }: ReturnType<typeof fakeGraphics>) => {
    const all = [...(loaded.uAcross as Float32Array)]
    const columns = all.flatMap((pm25, i) => (i % 2 ? [] : [[i / 2, pm25, all[i + 1]]]))
    return columns.filter(([x, ...air], i) => x === 0 || `${air}` !== `${columns[i - 1].slice(1)}`)
  }

  beforeEach(() => {
    edges = [0, 100]
    const sky = { left: 0, top: 0, width: 400, height: 200 }
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(sky as DOMRect)
  })

  it('draws each slice where the page has it, in its own haze and light', async () => {
    const graphics = fakeGraphics()
    render(<Stage pm25={10} cut={cut()} />)
    await pass(10)
    expect(graphics.given).toMatchObject({ uCut: 1, uEvened: 0, uLight: 1, uCover: 0 })
    expect(graphics.loaded.uAcross).toHaveLength(800)
    expect(starts(graphics)).toEqual([
      [0, 10, 30],
      [100, 80, -20],
    ])
    // The page is opening another one.
    edges = [0, 30]
    await pass(0.05)
    expect(starts(graphics)[1][0]).toBe(30)
  })

  it('begins them at the same places on a sharper screen', async () => {
    vi.stubGlobal('devicePixelRatio', 1.5)
    const graphics = fakeGraphics()
    edges = [0, 99.8]
    render(<Stage pm25={10} cut={cut()} />)
    await pass(10)
    const wide = canvas()!.width
    expect(wide).toBeGreaterThan(400)
    expect(starts(graphics)[1][0]).toBe(Math.round((99.8 * wide) / 400))
  })

  it('has as many as there are pixels for', async () => {
    const graphics = fakeGraphics()
    edges = Array.from({ length: 163 }, (_, i) => i * 2)
    const slices = edges.map((_, i) => ({ pm25: i, sun: 30 }))
    render(<Stage pm25={10} cut={{ ...cut(), slices }} />)
    await pass(10)
    expect(starts(graphics).map(([x, pm25]) => [x, Math.round(pm25)])).toEqual(
      edges.map((x, i) => [x, i]),
    )
  })

  it('has one light all across for those that are compared by their haze', async () => {
    const graphics = fakeGraphics()
    const { rerender } = render(<Stage pm25={10} cut={{ ...cut(), even: true }} />)
    await pass(10)
    expect(graphics.given).toMatchObject({ uCut: 1, uEvened: 1 })
    expect(graphics.loaded.uEven).toBe('an even light')
    // Of the picture and its depth, and once for each picture.
    expect(evenLight).toHaveBeenCalledExactlyOnceWith(asked[0], asked[1])
    rerender(<Stage picture="plain" pm25={10} cut={{ ...cut(), even: true }} />)
    await pass(10)
    expect(evenLight).toHaveBeenCalledTimes(2)
  })

  it('follows the page at every frame while it moves them', async () => {
    const { drawArrays } = fakeGraphics()
    render(<Stage pm25={10} cut={cut()} />)
    await pass(10)
    drawArrays.mockClear()
    for (let i = 0; i < 30; i++) {
      edges = [0, 99 - i]
      await pass(0.016)
    }
    expect(drawArrays.mock.calls.length).toBeGreaterThan(25)
  })

  it('has the slices in place while paused, and then rests', async () => {
    const graphics = fakeGraphics()
    useMotion.setState({ paused: true })
    const { rerender } = render(<Stage pm25={10} cut={cut()} />)
    await pass(0.1)
    expect(starts(graphics)).toEqual([
      [0, 10, 30],
      [100, 80, -20],
    ])
    edges = [0, 30]
    rerender(<Stage pm25={80} cut={cut()} />)
    await pass(0.1)
    expect(starts(graphics)[1]).toEqual([30, 80, -20])
    graphics.drawArrays.mockClear()
    await pass(1)
    expect(graphics.drawArrays).not.toHaveBeenCalled()
  })

  it('keeps the slices where they were when the page is done with them first', async () => {
    const graphics = fakeGraphics()
    const { rerender } = render(<Stage pm25={10} cut={cut()} />)
    await pass(10)
    // The reader left for a place whose values are on their way.
    edges = []
    rerender(<Stage pm25={null} />)
    await pass(0.1)
    expect(graphics.given.uCover).toBeLessThan(0.5)
    expect(graphics.given.uCut).toBe(1)
    expect(starts(graphics)[1]).toEqual([100, 80, -20])
  })

  it('draws no more than it has while the page still has another one', async () => {
    const graphics = fakeGraphics()
    edges = [0, 50, 100]
    const [first, last] = cut().slices
    const { rerender } = render(<Stage pm25={10} cut={{ ...cut(), slices: [first, last, last] }} />)
    await pass(10)
    rerender(<Stage pm25={10} cut={{ ...cut(), slices: [first, last] }} />)
    await pass(0.1)
    expect(starts(graphics)).toEqual([
      [0, 10, 30],
      [50, 80, -20],
    ])
  })

  it('draws none that never was on the page', async () => {
    const graphics = fakeGraphics()
    edges = [0]
    render(<Stage pm25={10} cut={cut()} />)
    await pass(10)
    expect(starts(graphics)).toEqual([[0, 10, 30]])
  })
})

describe('Sky over the day ahead', () => {
  let moment: Moment | null
  const follow = () => moment

  /** The reader scrolls to an hour, or back out of the day with `null`. */
  function scroll(to: Partial<Moment> | null) {
    moment = to && { light: 1, sun: 30, pm25: 90, clock: '14:00', sunk: 0, ...to }
    act(() => void window.dispatchEvent(new Event('scroll')))
  }

  beforeEach(() => {
    moment = null
    useMotion.setState({ paused: true }) // the word and the picture stand where they belong
  })

  it('follows the reader, also while it is paused, and then rests', async () => {
    const { given, pen, drawArrays } = fakeGraphics()
    render(<Stage pm25={40} moment={follow} />)
    await pass(1)
    expect(given).toMatchObject({ uPm25: 40, uLight: 0 })
    expect(pen.fillText.mock.lastCall![0]).toBe('Seoul')
    scroll({ sun: -20 })
    await pass(0.1)
    expect(given).toMatchObject({ uPm25: 90, uLight: 1, uSun: -20, uTime: 0 })
    expect(pen.fillText.mock.lastCall![0]).toBe('14:00')
    drawArrays.mockClear()
    await pass(1)
    expect(drawArrays).not.toHaveBeenCalled()
    scroll(null)
    await pass(0.1)
    expect(given).toMatchObject({ uPm25: 40, uLight: 0 })
    expect(pen.fillText.mock.lastCall![0]).toBe('Seoul')
  })

  it('has a clock behind the hills also where there is no name', async () => {
    const { given, pen } = fakeGraphics()
    render(<Stage pm25={0} word="" moment={follow} />)
    await pass(1)
    expect(given.uInk).toBe(0)
    scroll({ clock: '82' })
    await pass(0.1)
    expect(given.uInk).toBe(1)
    expect(pen.fillText.mock.lastCall![0]).toBe('82')
  })

  it('has as much of the light of each slice, and is in squares as wide, as the reader’s place says', async () => {
    vi.stubGlobal('devicePixelRatio', 1.5)
    const { given } = fakeGraphics()
    const slices = [{ pm25: 10, sun: 30 }]
    render(<Stage pm25={40} moment={follow} cut={{ of: 'steps', slices, edges: () => [0] }} />)
    await pass(1)
    expect(given).toMatchObject({ uCut: 1, uLight: 0, uSquare: 0 })
    scroll({ light: 0.4, square: 100 })
    await pass(0.1)
    expect(given).toMatchObject({ uCut: 1, uLight: 0.4, uSquare: 150 })
  })

  it('does not draw for a reader who scrolls where there is no day ahead', async () => {
    const { drawArrays } = fakeGraphics()
    render(<Stage pm25={40} />)
    await pass(1)
    drawArrays.mockClear()
    scroll({})
    await pass(1)
    expect(drawArrays).not.toHaveBeenCalled()
  })

  it('has the letters of every hour before the first one comes up', async () => {
    fakeGraphics()
    render(<Stage pm25={40} moment={follow} />)
    await pass(1)
    expect(vi.mocked(document.fonts.load).mock.calls.map(([, letters]) => letters)).toEqual([
      'Seoul0123456789:',
    ])
    scroll({})
    await pass(1)
    expect(document.fonts.load).toHaveBeenCalledOnce()
  })

  it('has nothing in ink where there is no word', async () => {
    const { given } = fakeGraphics()
    render(<Stage word="" pm25={40} moment={follow} />)
    await pass(1)
    expect(given).toMatchObject({ uPm25: 40, uInk: 0 })
  })

  it('gives a number the place of the time when it comes up as that, though it is the same', async () => {
    const { frames } = fakeGraphics()
    vi.spyOn(HTMLImageElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 1600,
      height: 900,
    } as DOMRect)
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(1400)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(505)
    render(<Stage word="16" pm25={40} moment={follow} />)
    await pass(1)
    expect(frames.uWordFrame[2]).toBe(0)
    scroll({ clock: '16' })
    await pass(0.1)
    expect(frames.uWordFrame[2]).toBeGreaterThan(1200)
    // And back, or it would stand on the question.
    scroll(null)
    await pass(0.1)
    expect(frames.uWordFrame[2]).toBe(0)
  })

  it('writes the time as large as the sky allows, however long the question above it', async () => {
    const { frames, pen } = fakeGraphics()
    vi.spyOn(HTMLImageElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 1600,
      height: 900,
    } as DOMRect)
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(1400)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(505)
    const { rerender } = render(<Stage pm25={40} moment={follow} />)
    await pass(1)
    // The question reaches down to the hills, at 531: no room for the name.
    expect(frames.uWordFrame[2]).toBe(0)
    scroll({})
    await pass(0.1)
    const [, top, width, height] = frames.uWordFrame
    expect(width).toBeGreaterThan(1200)
    expect(top).toBeGreaterThan(531 * 0.3)
    expect(top + height).toBeGreaterThan(531)
    // It goes down by its own height, and that is out of sight.
    scroll({ sunk: 0.5 })
    await pass(0.1)
    expect(frames.uWordFrame[1]).toBeCloseTo(top + height / 2)
    // The canvas for it is made once an hour, not at every step.
    pen.fillText.mockClear()
    scroll({ sun: 12 })
    await pass(0.1)
    expect(pen.fillText).not.toHaveBeenCalled()
    rerender(<Stage pm25={41} moment={follow} />)
    await pass(0.1)
    expect(pen.fillText).not.toHaveBeenCalled()
  })

  it('lets go of the page when the reader leaves', async () => {
    fakeGraphics()
    const { unmount } = render(<Stage pm25={40} moment={follow} />)
    await pass(1)
    unmount()
    scroll({})
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('The film of the sky', () => {
  const play = vi.fn<() => Promise<void>>()
  const pause = vi.fn()
  const load = vi.fn()
  const askForFrame = vi.fn<(tell: () => void) => void>()
  /** The one that was opened last. */
  const film = () => askForFrame.mock.contexts.at(-1) as HTMLVideoElement | undefined
  /** Another frame of it is there. */
  const turn = () => askForFrame.mock.lastCall![0]()

  beforeEach(() => {
    play.mockReset().mockResolvedValue()
    pause.mockReset()
    load.mockReset()
    askForFrame.mockReset()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause)
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(load)
    Object.defineProperty(HTMLVideoElement.prototype, 'requestVideoFrameCallback', {
      configurable: true,
      value: askForFrame,
    })
  })
  afterEach(() => void Reflect.deleteProperty(HTMLVideoElement.prototype, 'requestVideoFrameCallback'))

  it('goes on from the still, once that stands there without its cover', async () => {
    const { given, texImage2D, loaded } = fakeGraphics()
    render(<Stage pm25={40} />)
    await pass(0.4)
    expect(given.uCover).toBeGreaterThan(0)
    expect(film()).toBeUndefined()
    await pass(10)
    expect(film()!.src).toMatch(/\/hills-[0-9a-f]{8}\.mp4$/)
    // A browser plays it by itself only without sound.
    expect(film()).toMatchObject({ muted: true, loop: true, playsInline: true, crossOrigin: 'anonymous' })
    expect(play).toHaveBeenCalledOnce()

    texImage2D.mockClear()
    await pass(1)
    expect(texImage2D).not.toHaveBeenCalled()
    for (let i = 1; i <= 4; i++) {
      turn()
      // At the very next frame of the page, or it would look uneven.
      await pass(0.016)
      expect(texImage2D).toHaveBeenCalledTimes(i)
      expect(loaded.uPicture).toBe(film())
      expect(askForFrame).toHaveBeenCalledTimes(i + 1)
    }
    // The scene goes on moving, with the frame it has.
    await pass(1)
    expect(texImage2D).toHaveBeenCalledTimes(4)
  })

  it('stands still with the scene, off the screen and in a hidden tab', async () => {
    fakeGraphics()
    render(<Stage pm25={40} />)
    await pass(10)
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
      pause.mockClear()
      act(goOn)
      expect(play).toHaveBeenCalled()
      expect(pause).not.toHaveBeenCalled()
    }
  })

  it('makes way for that of another view, and goes when the scene does', async () => {
    fakeGraphics()
    const { rerender, unmount } = render(<Stage pm25={40} />)
    await pass(10)
    const hills = film()!
    rerender(<Stage pm25={40} picture="plain" />)
    await pass(10)
    expect(hills.hasAttribute('src')).toBe(false)
    expect(film()!.src).toContain('/plain-')
    unmount()
    expect(film()!.hasAttribute('src')).toBe(false)
    expect(load.mock.contexts).toEqual([hills, film()])
    expect(vi.getTimerCount()).toBe(0)
    play.mockClear()
    pause.mockClear()
    document.dispatchEvent(new Event('visibilitychange'))
    expect([play, pause].flatMap(({ mock }) => mock.calls)).toEqual([])
  })

  it('is not loaded while nothing may move, until the reader lets it', async () => {
    fakeGraphics()
    useMotion.setState({ paused: true })
    render(<Stage pm25={40} />)
    await pass(10)
    expect(film()).toBeUndefined()
    act(() => useMotion.setState({ paused: false }))
    await pass(1)
    expect(film()).toBeDefined()
  })

  it('is not loaded for a reader who saves data, nor where it could not be shown', async () => {
    fakeGraphics()
    vi.stubGlobal('navigator', { connection: { saveData: true } })
    const { unmount } = render(<Stage pm25={40} />)
    await pass(10)
    expect(film()).toBeUndefined()
    unmount()
    vi.stubGlobal('navigator', {})
    Reflect.deleteProperty(HTMLVideoElement.prototype, 'requestVideoFrameCallback')
    const create = vi.spyOn(document, 'createElement')
    render(<Stage pm25={40} />)
    await pass(10)
    expect(canvas()).not.toBeNull()
    expect(create).not.toHaveBeenCalledWith('video')
  })

  it('leaves the still where the device refuses to play it', async () => {
    let refused = 0
    // Not by a mock: that would take care of the refusal itself.
    HTMLMediaElement.prototype.play = () => {
      refused += 1
      return Promise.reject(new DOMException('to save the battery', 'NotAllowedError'))
    }
    const { texImage2D } = fakeGraphics()
    render(<Stage pm25={40} />)
    await pass(10)
    expect(refused).toBe(1)
    expect(canvas()).not.toBeNull()
    expect(texImage2D.mock.calls.flat()).not.toContain(film())
  })
})
