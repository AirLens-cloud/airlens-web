import { act, cleanup, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useMotion } from '../lib/motion'
import Sky from './Sky'

let decode: () => Promise<void>

/** Graphics that accept everything. `given` is what the shader was last told. */
function fakeGraphics() {
  const given: Record<string, number> = {}
  const drawArrays = vi.fn()
  const loseContext = vi.fn()
  const known: Record<string, unknown> = {
    drawArrays,
    getExtension: () => ({ loseContext }),
    getUniformLocation: (_program: unknown, name: string) => name,
    uniform1f: (name: string, value: number) => (given[name] = value),
  }
  const gl = new Proxy(known, { get: (_, name: string) => known[name] ?? (() => ({})) })
  const pen = {
    measureText: () => ({ width: 244, actualBoundingBoxAscent: 72, actualBoundingBoxDescent: 1 }),
    scale: () => {},
    fillText: () => {},
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((type: string) =>
    type === 'webgl2' ? gl : pen) as never)
  return { given, drawArrays, loseContext }
}

const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000))
const offersPause = () => useMotion.getState().onScreen
const canvas = () => document.querySelector('canvas')

function Stage({ pm25 }: { pm25: number | null }) {
  const text = useRef<HTMLDivElement>(null)
  return (
    <>
      <Sky picture="hills" word="Seoul" pm25={pm25} text={text} label="A landscape" />
      <div ref={text}>Can you see Seoul today?</div>
    </>
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  decode = () => Promise.resolve()
  class Observer {
    observe() {}
    disconnect() {}
  }
  vi.stubGlobal('IntersectionObserver', Observer)
  vi.stubGlobal('ResizeObserver', Observer)
  vi.stubGlobal(
    'Image',
    class {
      decode = () => decode()
    },
  )
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { load: () => Promise.resolve([]) },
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
    const { container, rerender } = render(<Stage pm25={10} />)
    const veil = container.querySelector<HTMLElement>('.nx-sky-veil')!
    const light = Number(veil.style.opacity)
    rerender(<Stage pm25={150} />)
    expect(light).toBeGreaterThan(0)
    expect(Number(veil.style.opacity)).toBeGreaterThan(light)
    expect(Number(veil.style.opacity)).toBeLessThan(1)
    expect(veil.dataset.covered).toBeUndefined()
    expect(screen.getByRole('img', { name: 'A landscape' }).querySelector('img')).not.toBeNull()
  })

  it('is covered while there is no value', () => {
    const { container } = render(<Stage pm25={null} />)
    const veil = container.querySelector<HTMLElement>('.nx-sky-veil')!
    expect(veil.dataset.covered).toBe('true')
    expect(veil.style.opacity).toBe('1')
  })

  it('has nothing to pause', async () => {
    render(<Stage pm25={10} />)
    await pass(1)
    expect(canvas()).toBeNull()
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
    expect(given).toMatchObject({ uPm25: 40, uCover: 0, uInk: 1 })
    const { uTime } = given
    await pass(1)
    expect(given.uTime - uTime).toBeCloseTo(1, 1)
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
    const { container } = render(<Stage pm25={40} />)
    await pass(1)
    act(() => void canvas()!.dispatchEvent(new Event('webglcontextlost')))
    await pass(1)
    expect(canvas()).toBeNull()
    expect(offersPause()).toBe(false)
    expect(container.querySelector('.nx-sky img')).not.toBeNull()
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
