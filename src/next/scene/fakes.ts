import { vi } from 'vitest'

/**
 * Graphics that accept everything. `given` is what the shader was last told: of a
 * frame, its left edge, with all of it in `frames`. `pen` writes the word, and
 * `texImage2D` takes the pictures: `loaded` has the last one under each name.
 */
export function fakeGraphics() {
  const given: Record<string, number> = {}
  const frames: Record<string, number[]> = {}
  const drawArrays = vi.fn()
  const loseContext = vi.fn()
  const units: string[] = []
  let unit = 0
  const loaded: Record<string, unknown> = {}
  const texImage2D = vi.fn((...given: unknown[]) => {
    loaded[units[unit]] = given.at(-1)
  })
  const known: Record<string, unknown> = {
    drawArrays,
    texImage2D,
    TEXTURE0: 0,
    activeTexture: (at: number) => (unit = at),
    uniform1i: (name: string, at: number) => (units[at] = name),
    getExtension: () => ({ loseContext }),
    getUniformLocation: (_program: unknown, name: string) => name,
    uniform1f: (name: string, value: number) => (given[name] = value),
    uniform4f: (name: string, ...frame: number[]) => {
      frames[name] = frame
      given[name] = frame[0]
    },
  }
  const gl = new Proxy(known, { get: (_, name: string) => known[name] ?? (() => ({})) })
  const pen = {
    measureText: () => ({ width: 244, actualBoundingBoxAscent: 72, actualBoundingBoxDescent: 1 }),
    scale: () => {},
    fillText: vi.fn(),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((type: string) =>
    type === 'webgl2' ? gl : pen) as never)
  return { given, frames, pen, drawArrays, loseContext, texImage2D, loaded }
}
