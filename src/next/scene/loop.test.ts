import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startLoop, type Pace } from './loop'

let setOnScreen: (onScreen: boolean) => void

/** The fake clock also hands out frames, one every 16 ms. */
const pass = (seconds: number) => vi.advanceTimersByTime(seconds * 1000)

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
        setOnScreen = (isIntersecting) => tell([{ isIntersecting }])
      }
      observe() {}
      disconnect() {}
    },
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('startLoop', () => {
  it('draws every frame of a change, then none', () => {
    let left = 10
    const frame = vi.fn((): Pace => (--left > 0 ? 'moving' : 'still'))
    const { kick } = startLoop(document.body, frame)
    pass(1)
    expect(frame).not.toHaveBeenCalled()
    kick()
    pass(0.2)
    expect(frame).toHaveBeenCalledTimes(10)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('drifts at half the frames without slowing down', () => {
    const frame = vi.fn((_dt: number): Pace => 'drifting')
    startLoop(document.body, frame).kick()
    pass(10)
    expect(frame.mock.calls.length).toBeGreaterThan(290)
    expect(frame.mock.calls.length).toBeLessThan(320)
    expect(frame.mock.calls.reduce((sum, [dt]) => sum + dt, 0)).toBeCloseTo(10, 0)
  })

  it('draws what is new in the very next frame, also between two frames of the drift', () => {
    const frame = vi.fn((_dt: number): Pace => 'drifting')
    const { kick } = startLoop(document.body, frame)
    kick()
    pass(1)
    frame.mockClear()
    for (let i = 0; i < 6; i++) {
      kick()
      pass(0.016)
    }
    expect(frame).toHaveBeenCalledTimes(6)
  })

  it('rests while it is off the screen, and goes on from where it was', () => {
    const frame = vi.fn((_dt: number): Pace => 'drifting')
    startLoop(document.body, frame).kick()
    pass(1)
    setOnScreen(false)
    pass(0.1)
    frame.mockClear()
    pass(60)
    expect(frame).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)

    setOnScreen(true)
    pass(0.02)
    expect(frame.mock.calls).toEqual([[0.05]])
  })

  it('tells when its element leaves the screen, and when it is back', () => {
    const onSeen = vi.fn()
    startLoop(document.body, () => 'still', onSeen)
    setOnScreen(false)
    expect(onSeen).toHaveBeenLastCalledWith(false)
    setOnScreen(true)
    expect(onSeen).toHaveBeenLastCalledWith(true)
  })

  it('is over once stopped, whatever still kicks it', () => {
    const frame = vi.fn((): Pace => 'moving')
    const loop = startLoop(document.body, frame)
    loop.kick()
    pass(1)
    frame.mockClear()
    loop.stop()
    expect(vi.getTimerCount()).toBe(0)
    loop.kick()
    pass(1)
    expect(frame).not.toHaveBeenCalled()
  })
})
