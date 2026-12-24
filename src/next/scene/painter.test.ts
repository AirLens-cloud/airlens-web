import { expect, it, vi } from 'vitest'
import { FRAGMENT as map } from '../map/shader'
import { createPainter } from './painter'
import { FRAGMENT as view } from './shader'

it.each([
  ['uAcross', view],
  ['uAir', map],
  ['uWind', map],
])('has the numbers of %s in full: unless told otherwise a sampler may end at 2', (name, shader) => {
  expect(shader).toContain(`uniform highp sampler2D ${name};`)
})

it('reads a smaller size of a picture, and paints on the page after that', () => {
  /** What each sampler of the shader holds, and what comes in smaller sizes too. */
  const held: Record<string, object> = {}
  const smaller = new Set<unknown>()
  let texture: object = {}
  /** What is read or painted on: `null` is the page. */
  let target: { of?: unknown; level?: unknown } | null = null
  const drawArrays = vi.fn(() => target)
  const known: Record<string, unknown> = {
    drawArrays,
    createTexture: () => ({}),
    createFramebuffer: () => ({}),
    bindTexture: (_: unknown, next: object) => (texture = next),
    bindFramebuffer: (_: unknown, next: object | null) => (target = next),
    // One that is bound is let go of first.
    deleteFramebuffer: (gone: object) => target === gone && (target = null),
    generateMipmap: () => smaller.add(texture),
    getUniformLocation: (_: unknown, name: string) => name,
    uniform1i: (name: string) => (held[name] = texture),
    framebufferTexture2D: (...how: unknown[]) => Object.assign(target!, { of: how[3], level: how[4] }),
    readPixels: (...how: unknown[]) => {
      const found = target?.of === held.uSecond && smaller.has(held.uSecond) && target.level === 3
      if (found) (how[6] as Uint8Array).fill(7)
    },
  }
  const canvas = document.createElement('canvas')
  const gl = new Proxy(known, { get: (_, name: string) => known[name] ?? (() => ({})) })
  vi.spyOn(canvas, 'getContext').mockReturnValue(gl as never)

  const painter = createPainter(canvas, '')!
  for (const name of ['uFirst', 'uSecond', 'uThird']) painter.load(name, new Image(), true)
  expect(painter.read('uSecond', 4, 2, 3)).toEqual(new Uint8Array(32).fill(7))
  painter.paint()
  expect(drawArrays).toHaveReturnedWith(null)
})
