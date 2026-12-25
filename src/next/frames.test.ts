import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('says how many frames came in the last second, and the fewest in one of the last ten', async () => {
  let frame: FrameRequestCallback = () => {}
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => {
    frame = next
    return 1
  })
  vi.spyOn(performance, 'now').mockReturnValue(0)
  await import('./frames')
  const shown = document.querySelector('.nx-frames')!
  let now = 0
  const second = (frames: number) => {
    for (let i = 1; i <= frames; i++) frame(now + (1000 * i) / frames)
    now += 1000
    return shown.textContent
  }
  expect(second(50)).toBe('50 fps, lowest 50')
  expect(second(25)).toBe('25 fps, lowest 25')
  for (let i = 0; i < 9; i++) expect(second(40)).toBe('40 fps, lowest 25')
  expect(second(40)).toBe('40 fps, lowest 40')
  // Two of them in four seconds.
  frame(now + 500)
  frame(now + 4000)
  expect(shown.textContent).toBe('1 fps, lowest 1')
  // It is not for those who cannot see the picture either.
  expect(shown.getAttribute('aria-hidden')).toBe('true')
})
