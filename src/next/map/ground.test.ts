import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Frame } from '../lib/analysis'
import { shortWay, toPlane, TURN } from './camera'
import { startGround, type Ground } from './ground'
import type { Lands, Line } from './lands'
import { covering } from './shader'

const SEOUL = { lat: 37.57, lon: 126.98 }
const TOKYO = { lat: 35.68, lon: 139.65 }

/** The map is 1000 by 600, and the panel lies over the lowest 150 of it. */
let height = 600
const OPEN = { x: 500, y: 225 }

const FRAME: Frame = {
  ms: 0,
  south: -60,
  west: -180,
  size: 90,
  columns: 4,
  tenths: Int16Array.of(0, 50, 380, -1, 10, 20, 30, 40),
}

const square = (west: number, south: number, size: number): Line => {
  const corners = [
    [0, 0],
    [0, size],
    [size, size],
    [size, 0],
    [0, 0],
  ].map(([x, y]) => toPlane({ lat: south + y, lon: west + x }))
  return {
    points: Float32Array.from(corners.flatMap(({ x, y }) => [x, y])),
    west: corners[0].x,
    east: corners[2].x,
    south: corners[0].y,
    north: corners[2].y,
  }
}
const KOREA = square(125, 34, 5)
const JAPAN = square(137, 33, 5)
const LANDS: Lands = {
  coasts: [KOREA, JAPAN],
  borders: [],
  countries: [
    { code: 'KR', edges: [KOREA] },
    { code: 'JP', edges: [JAPAN] },
  ],
}

/** What the shader was last told, and the values it was last given. */
let given: Record<string, number[]>
let air: Float32Array | null
/** How often the ground was drawn, and each line with its colour and first point. */
let drawArrays: ReturnType<typeof vi.fn>
let texImage2D: ReturnType<typeof vi.fn>
/** The canvas that the lines are drawn on. */
let papers: HTMLCanvasElement[]
let drawn: { colour: string; x: number; y: number }[]
let loseContext: ReturnType<typeof vi.fn>
let decode: () => Promise<void>
let graphics: boolean
let show: (isIntersecting: boolean) => void
let resize: () => void
let observed: Element[]
let observers: Set<unknown>

let host: HTMLElement
let panel: HTMLElement
let ground: Ground
const told = { onEnds: vi.fn(), onPlain: vi.fn(), onPick: vi.fn() }

const pass = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000)
const ring = () => host.querySelector('i')
/** Where the ring lies on the map. */
const ringAt = () => {
  const [, x, y] = /translate\((.+)px, (.+)px\)/.exec(ring()!.style.transform)!
  return { x: Number(x), y: Number(y) }
}
/** The point of the plane that the shader draws here. */
const under = ({ x, y }: { x: number; y: number }) => {
  const [[west, north], [scale], [width]] = [given.uCorner, given.uScale, given.uSize]
  const sharp = width / 1000
  return { x: west + x * sharp * scale, y: north - y * sharp * scale }
}
/** How many times as wide as the view the world is. */
const zoomed = () => TURN / (given.uSize[0] * given.uScale[0])

function start() {
  ground = startGround(host, panel, told)
  ground.play(true)
  show(true)
}

beforeEach(() => {
  vi.useFakeTimers()
  height = 600
  given = {}
  air = null
  drawn = []
  drawArrays = vi.fn()
  loseContext = vi.fn()
  graphics = true
  texImage2D = vi.fn((...how: unknown[]) => {
    if (how[6] === 'red') air = how[8] as Float32Array
  })
  papers = []
  decode = () => Promise.resolve()

  const known: Record<string, unknown> = {
    drawArrays,
    RED: 'red',
    getExtension: () => ({ loseContext }),
    getUniformLocation: (_: unknown, name: string) => name,
    uniform1f: (name: string, ...values: number[]) => (given[name] = values),
    uniform2f: (name: string, ...values: number[]) => (given[name] = values),
    texImage2D,
  }
  const gl = new Proxy(known, { get: (_, name: string) => known[name] ?? (() => ({})) })
  let first = { x: 0, y: 0 }
  const pen = {
    strokeStyle: '',
    setTransform: () => {},
    fillRect: () => {},
    beginPath: () => (first = { x: NaN, y: NaN }),
    moveTo: (x: number, y: number) => Number.isNaN(first.x) && (first = { x, y }),
    lineTo: () => {},
    stroke: () => drawn.push({ colour: pen.strokeStyle, ...first }),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement,
    type: string,
  ) {
    if (type === 'webgl2') return graphics ? gl : null
    papers.push(this)
    return pen
  } as never)

  const observer = (listen: (tell: (entries: object[]) => void) => void) =>
    class {
      constructor(tell: (entries: object[]) => void) {
        listen(tell)
      }
      observe(element: Element) {
        observed.push(element)
        observers.add(this)
      }
      disconnect() {
        observers.delete(this)
      }
    }
  vi.stubGlobal(
    'IntersectionObserver',
    observer((tell) => (show = (isIntersecting) => tell([{ isIntersecting }]))),
  )
  vi.stubGlobal('ResizeObserver', observer((tell) => (resize = () => tell([]))))
  vi.stubGlobal('Image', class {
    decode = () => decode()
  })
  vi.stubGlobal('matchMedia', () => ({ matches: false }))

  observed = []
  observers = new Set()
  host = document.createElement('div')
  host.setPointerCapture = vi.fn()
  panel = document.createElement('div')
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const top = this === host ? 100 : 100 + height - 150
    return { left: 0, top, width: 1000, height } as DOMRect
  })
})

afterEach(() => {
  ground.destroy()
  vi.clearAllMocks()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('the ground', () => {
  it('opens over the place, in the middle of what the panel leaves open', async () => {
    start()
    ground.go(SEOUL)
    await pass(0.05)
    expect(ringAt()).toEqual(OPEN)
    const seen = under(OPEN)
    expect(shortWay(seen.x - toPlane(SEOUL).x)).toBeCloseTo(0)
    expect(seen.y).toBeCloseTo(toPlane(SEOUL).y)
    expect(zoomed()).toBeCloseTo(1.6)
  })

  it('opens closer on a phone, where the world would be too small to read', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    start()
    ground.go(SEOUL)
    await pass(0.05)
    expect(zoomed()).toBeCloseTo(2.3)
    ground.go(TOKYO)
    await pass(3)
    expect(zoomed()).toBeCloseTo(3.4)
  })

  it('has no ring before it knows where to put it', async () => {
    start()
    await pass(1)
    expect(ring()).toBeNull()
    ground.go(SEOUL)
    expect(ring()).toBeNull()
    await pass(0.05)
    expect(ringAt()).toEqual(OPEN)
  })

  it('shows the same on a screen with finer pixels', async () => {
    vi.stubGlobal('devicePixelRatio', 1.5)
    start()
    ground.go(SEOUL)
    await pass(0.05)
    expect(given.uSize).toEqual([1500, 900])
    expect(ringAt()).toEqual(OPEN)
    expect(shortWay(under(OPEN).x - toPlane(SEOUL).x)).toBeCloseTo(0)
    expect(under(OPEN).y).toBeCloseTo(toPlane(SEOUL).y)
    expect(zoomed()).toBeCloseTo(1.6)
  })

  it('flies to the next place, and comes closer', async () => {
    start()
    ground.go(SEOUL)
    await pass(0.05)
    ground.go(TOKYO)
    await pass(0.1)
    // The ring lies on the new place already, and both are on their way to the middle.
    expect(ringAt().x).toBeGreaterThan(510)
    expect(shortWay(under(ringAt()).x - toPlane(TOKYO).x)).toBeCloseTo(0)
    // The cover goes on lifting meanwhile.
    expect(given.uCover[0]).toBeLessThan(0.8)
    await pass(3)
    expect(ringAt().x).toBeCloseTo(OPEN.x)
    expect(ringAt().y).toBeCloseTo(OPEN.y)
    expect(zoomed()).toBeCloseTo(2.6)
  })

  it('is there at once for a reader who does not want things to move', async () => {
    start()
    ground.play(false)
    ground.show(FRAME)
    ground.go(SEOUL)
    await pass(0.05)
    expect(given.uCover).toEqual([0])
    ground.go(TOKYO)
    await pass(0.02)
    expect(ringAt()).toEqual(OPEN)
    expect(zoomed()).toBeCloseTo(2.6)
  })

  it('stays covered until its picture is in, and then clears', async () => {
    decode = () => new Promise((loaded) => setTimeout(loaded, 1000))
    start()
    ground.show(FRAME)
    await pass(0.9)
    expect(given.uCover).toEqual([1])
    await pass(0.4)
    expect(given.uCover[0]).toBeGreaterThan(0.2)
    expect(given.uCover[0]).toBeLessThan(0.8)
    await pass(3)
    expect(given.uCover).toEqual([0])
  })

  it('has as much haze over each cell as its value says, and all of it where there is none', () => {
    start()
    ground.show(FRAME)
    expect(air).toEqual(Float32Array.from([0, 5, 38, null, 1, 2, 3, 4], covering))
    expect(air![3]).toBe(1)
    expect(given.uFirst).toEqual([-180, -60])
  })

  it('draws the country of the place in a colour of its own', async () => {
    start()
    ground.outline(LANDS)
    ground.go(SEOUL)
    await pass(0.05)
    const country = () => drawn.findLast(({ colour }) => colour === '#0f0')!
    // The south-western corner of its square.
    expect(shortWay(under(country()).x - KOREA.west)).toBeCloseTo(0)
    ground.go(TOKYO)
    await pass(3)
    expect(shortWay(under(country()).x - JAPAN.west)).toBeCloseTo(0)
  })

  it('draws the lines although they come when all is still', async () => {
    start()
    ground.go(SEOUL)
    await pass(10)
    drawn = []
    ground.outline(LANDS)
    await pass(0.05)
    expect(drawn.map(({ colour }) => colour)).toContain('#0f0')
  })

  it('zooms around the place, and says when it can come no closer', async () => {
    start()
    ground.go(SEOUL)
    await pass(0.05)
    expect(told.onEnds).not.toHaveBeenCalled()
    ground.zoom(100)
    await pass(0.05)
    expect(told.onEnds).toHaveBeenLastCalledWith({ near: true, far: false })
    await pass(3)
    expect(zoomed()).toBeCloseTo(9)
    expect(ringAt().x).toBeCloseTo(OPEN.x)
    ground.zoom(1 / 100)
    await pass(3)
    expect(told.onEnds).toHaveBeenLastCalledWith({ near: false, far: true })
    expect(told.onEnds).toHaveBeenCalledTimes(2)
  })

  it('tells which place is pressed, and whose land it is', async () => {
    start()
    ground.go(SEOUL)
    await pass(0.05)
    const press = (point: { x: number; y: number }) => {
      // The map lies 100 down the page.
      const init = { clientX: point.x, clientY: point.y + 100, bubbles: true }
      for (const name of ['pointerdown', 'pointerup']) host.dispatchEvent(new MouseEvent(name, init))
    }
    press(OPEN)
    expect(told.onPick).toHaveBeenLastCalledWith(expect.anything(), undefined)
    ground.outline(LANDS)
    press(OPEN)
    const [spot, country] = told.onPick.mock.lastCall!
    expect(spot.lat).toBeCloseTo(SEOUL.lat)
    expect(spot.lon).toBeCloseTo(SEOUL.lon)
    expect(country).toBe('KR')
    press({ x: 100, y: 200 })
    expect(told.onPick.mock.lastCall![1]).toBeUndefined()
  })

  it('goes along with a hand, and glides on unless things must not move', async () => {
    start()
    ground.go(SEOUL)
    await pass(3)
    const tell = (name: string, x: number) =>
      host.dispatchEvent(new MouseEvent(name, { clientX: x, clientY: 300, buttons: 1, bubbles: true }))
    /** Throws the map to the left, and says how far it went after that. */
    const thrown = async () => {
      tell('pointerdown', 700)
      for (let x = 690; x >= 600; x -= 10) {
        await pass(0.016)
        tell('pointermove', x)
      }
      await pass(0.017)
      const from = under(OPEN).x
      tell('pointerup', 600)
      await pass(3)
      return shortWay(under(OPEN).x - from) / given.uScale[0]
    }
    const from = under(OPEN).x
    expect(await thrown()).toBeGreaterThan(50)
    expect(shortWay(under(OPEN).x - from) / given.uScale[0]).toBeGreaterThan(150)
    ground.play(false)
    expect(await thrown()).toBeCloseTo(0)
  })

  it('marks a place without going there', async () => {
    start()
    ground.outline(LANDS)
    ground.go(SEOUL)
    await pass(0.05)
    ground.mark(TOKYO)
    await pass(3)
    expect(shortWay(under(OPEN).x - toPlane(SEOUL).x)).toBeCloseTo(0)
    expect(ringAt().x).toBeGreaterThan(520)
    expect(shortWay(under(ringAt()).x - toPlane(TOKYO).x)).toBeCloseTo(0)
    const country = drawn.findLast(({ colour }) => colour === '#0f0')!
    expect(shortWay(under(country).x - JAPAN.west)).toBeCloseTo(0)
  })

  it('leaves a finger to the page until the reader has come closer', async () => {
    start()
    ground.go(SEOUL)
    await pass(0.05)
    expect(host.style.touchAction).toBe('pan-y')
    ground.zoom(1.8)
    await pass(0.05)
    expect(host.style.touchAction).toBe('none')
  })

  it('draws only while something changes, and nothing off the screen', async () => {
    start()
    ground.show(FRAME)
    ground.go(SEOUL)
    await pass(10)
    drawArrays.mockClear()
    await pass(5)
    expect(drawArrays).not.toHaveBeenCalled()
    show(false)
    ground.go(TOKYO)
    await pass(1)
    expect(drawArrays).not.toHaveBeenCalled()
    show(true)
    await pass(3)
    expect(ringAt().x).toBeCloseTo(OPEN.x)
  })

  it('keeps the place in the middle when the window or the panel changes its size', async () => {
    start()
    ground.go(SEOUL)
    await pass(0.05)
    height = 800
    expect(observed).toEqual(expect.arrayContaining([host, panel]))
    resize()
    await pass(0.05)
    expect(ringAt().x).toBeCloseTo(500)
    expect(ringAt().y).toBeCloseTo(325)
  })
})

describe('without the ground', () => {
  const plain = async () => {
    ground.outline(LANDS)
    ground.go(SEOUL)
    await pass(0.05)
    expect(told.onPlain).toHaveBeenCalledOnce()
    expect(host.querySelectorAll('canvas')).toHaveLength(1)
    expect(host.querySelector('canvas')).toBe(papers[0])
    expect(host.lastElementChild).toBe(ring())
    expect(ringAt()).toEqual(OPEN)
    // Dark lines, for the eye and not for a shader.
    expect(drawn.at(-1)!.colour).toBe('#13212b')
  }

  it('draws the lines where there are no graphics', async () => {
    graphics = false
    start()
    await plain()
    ground.show(FRAME)
    expect(air).toBeNull()
  })

  it('draws the lines where the picture does not come', async () => {
    decode = () => Promise.reject(new Error('gone'))
    start()
    const canvas = host.querySelector('canvas')!
    await pass(0)
    // The browser answers the release with an event.
    canvas.dispatchEvent(new Event('webglcontextlost'))
    await plain()
    expect(loseContext).toHaveBeenCalledOnce()
  })

  it('draws the lines once the browser takes the graphics away', async () => {
    start()
    ground.go(SEOUL)
    await pass(1)
    host.querySelector('canvas')!.dispatchEvent(new Event('webglcontextlost'))
    await plain()
  })
})

it('leaves nothing behind', async () => {
  decode = () => new Promise((loaded) => setTimeout(loaded, 1000))
  start()
  ground.go(SEOUL)
  await pass(0.5)
  const canvas = host.querySelector('canvas')!
  expect(observers.size).toBe(2)
  ground.destroy()
  expect(observers.size).toBe(0)
  expect(host.childElementCount).toBe(0)
  expect(loseContext).toHaveBeenCalledOnce()
  // The browser answers that with an event.
  canvas.dispatchEvent(new Event('webglcontextlost'))
  host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
  expect(told.onPick).not.toHaveBeenCalled()
  drawArrays.mockClear()
  texImage2D.mockClear()
  ground.outline(LANDS)
  await pass(2)
  expect(drawArrays).not.toHaveBeenCalled()
  expect(texImage2D).not.toHaveBeenCalled()
  expect(told.onPlain).not.toHaveBeenCalled()
})
