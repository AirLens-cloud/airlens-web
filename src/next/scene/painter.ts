import { BP, maxWidthQuery } from '../../lib/breakpoints'

/** The pictures have two million pixels: on a big screen, more of them only cost. */
const MOST_PIXELS = 4e6

/** As the CSS asks it: a scrollbar counts there, but not in the width of a canvas. */
export const isPhone = () => window.matchMedia(maxWidthQuery(BP.LG)).matches

/** How many pixels a canvas of this size gets for one of the page's. */
export const sharpness = (width: number, height: number) =>
  Math.min(window.devicePixelRatio, isPhone() ? 2 : 1.5, Math.sqrt(MOST_PIXELS / (width * height)))

/** The little of WebGL2 it takes to run one fragment shader over a canvas. */
export interface Painter {
  /** Gives the shader a number, a vector of two or four, or a list of threes. */
  set(name: string, ...values: number[]): void
  /** Gives the shader a picture. One of the whole world goes round it, and comes in
      smaller sizes too. */
  load(name: string, source: TexImageSource, world?: boolean): void
  /** Gives the shader rows of numbers that go round the world. */
  fill(name: string, columns: number, values: Float32Array): void
  paint(): void
  release(): void
}

/** One triangle that covers the canvas. `uv` runs from the top left. */
const VERTEX = `#version 300 es
out vec2 uv;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(corner.x, 1. - corner.y);
  gl_Position = vec4(corner * 2. - 1., 0, 1);
}`

/**
 * `null` where there is no WebGL2, where the processor would have to stand in for
 * the graphics chip, or where the driver refuses the shader.
 */
export function createPainter(canvas: HTMLCanvasElement, fragment: string): Painter | null {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    failIfMajorPerformanceCaveat: true,
  })
  if (!gl) return null

  // Browsers allow only a few of these at a time and are slow to collect them.
  const release = () => gl.getExtension('WEBGL_lose_context')?.loseContext()

  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null // the context is already lost
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    release()
    return null
  }
  gl.useProgram(program)
  // Depth is a number stored as a colour: no colour profile may touch it.
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)

  const places = new Map<string, WebGLUniformLocation | null>()
  const place = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name))
    return places.get(name)!
  }
  const units = new Map<string, number>()
  /** Makes what follows go into the texture of this name. */
  const open = (name: string, wrap: number, small: number) => {
    const known = units.get(name)
    const unit = known ?? units.size
    gl.activeTexture(gl.TEXTURE0 + unit)
    if (known !== undefined) return
    units.set(name, unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small)
    gl.uniform1i(place(name), unit)
  }

  return {
    set(name, ...values) {
      const [x, y, z, w] = values
      if (values.length === 1) gl.uniform1f(place(name), x)
      else if (values.length === 2) gl.uniform2f(place(name), x, y)
      else if (values.length === 4) gl.uniform4f(place(name), x, y, z, w)
      else gl.uniform3fv(place(name), values)
    },
    load(name, source, world = false) {
      if (world) open(name, gl.REPEAT, gl.LINEAR_MIPMAP_LINEAR)
      else open(name, gl.CLAMP_TO_EDGE, gl.LINEAR)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
      if (world) gl.generateMipmap(gl.TEXTURE_2D)
    },
    fill(name, columns, values) {
      open(name, gl.REPEAT, gl.LINEAR)
      const rows = values.length / columns
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, columns, rows, 0, gl.RED, gl.FLOAT, values)
    },
    paint() {
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    release,
  }
}
