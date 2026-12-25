import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.resetModules()
  document.body.replaceChildren()
})

it('says how many frames came in the last second, how many drew the landscape, and the fewest', async () => {
  let frame: FrameRequestCallback = () => {}
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => {
    frame = next
    return 1
  })
  const paint = vi.fn()
  class Graphics {
    drawArrays(...what: number[]) {
      paint(this, ...what)
    }
  }
  vi.stubGlobal('WebGL2RenderingContext', Graphics)
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0)
  await import('./frames')
  const shown = document.querySelector('.nx-frames')!
  const canvas = new Graphics()
  let now = 0
  const second = (frames: number, drawn: number) => {
    for (let i = 1; i <= frames; i++) {
      // However much there is to draw in one, it is one frame.
      if (i <= drawn) for (const part of [0, 1]) canvas.drawArrays(4, part, 3)
      frame(now + (1000 * i) / frames)
    }
    now += 1000
    return shown.textContent
  }
  expect(second(50, 25)).toBe('50 fps, lowest 50 · 25 of the landscape, lowest 25')
  expect(second(25, 12)).toBe('25 fps, lowest 25 · 12 of the landscape, lowest 12')
  for (let i = 0; i < 9; i++) {
    expect(second(40, 20)).toBe('40 fps, lowest 25 · 20 of the landscape, lowest 12')
  }
  expect(second(40, 20)).toBe('40 fps, lowest 40 · 20 of the landscape, lowest 20')
  // It is drawn as it would be without this.
  expect(paint).toHaveBeenLastCalledWith(canvas, 4, 1, 3)

  // Two of them in four seconds.
  frame(now + 500)
  frame(now + 4000)
  expect(shown.textContent).toBe('1 fps, lowest 1 · 0 of the landscape, lowest 0')
  now += 4000
  // Behind another tab it gets none, and counts anew from when it is back.
  frame(now + 500)
  now += 60_000
  clock.mockReturnValue(now)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(second(60, 30)).toBe('60 fps, lowest 1 · 30 of the landscape, lowest 0')
  // It is not for those who cannot see the picture either.
  expect(shown.getAttribute('aria-hidden')).toBe('true')
})

it('counts on where nothing can be drawn', async () => {
  const frames: FrameRequestCallback[] = []
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => frames.push(next))
  vi.spyOn(performance, 'now').mockReturnValue(0)
  vi.stubGlobal('WebGL2RenderingContext', undefined)
  await import('./frames')
  frames[0](1000)
  expect(document.querySelector('.nx-frames')!.textContent).toBe(
    '1 fps, lowest 1 · 0 of the landscape, lowest 0',
  )
})
