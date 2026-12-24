import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type { Frame } from '../lib/analysis'
import { shortWay, toPlane, toSpot, TURN } from './camera'
import { startGround, type Ground } from './ground'
import type { Lands, Line } from './lands'
import type { Name } from './names'
import { covering } from './shader'

const SEOUL = { lat: 37.57, lon: 126.98 }
const TOKYO = { lat: 35.68, lon: 139.65 }

const MANILA = { name: 'Manila', countryCode: 'PH', lat: 14.6, lon: 120.98 }
/** The place with the ring, and a city that can be pressed. */
const HERE: Name = { ...SEOUL, text: 'Seoul', value: '38' }
const THERE: Name = { lat: 14.6, lon: 120.98, text: 'Manila', value: '13', city: MANILA }
/** From the west and as strong everywhere. */
const WIND = { ms: 0, columns: 4, pairs: new Float32Array(16).fill(5) }

/** The map is 1000 by 600, and the panel lies over the lowest 150 of it. */
let height = 600
const OPEN = { x: 500, y: 225 }

const FRAME: Frame = {
  ms: 0,
  lead: 0,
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

/** What the shader was last told, and the numbers it was last given under each name. */
let given: Record<string, number[]>
let filled: Record<string, { columns: number; rows: number; values: Float32Array }>
/** How each of them goes on above and below. */
let above: Record<string, string>
/** How bright the picture is at a place, from 0 to 255. */
let ink: (lat: number, lon: number) => number
/** How often the ground was drawn, and each line with its colour and first point. */
let drawArrays: ReturnType<typeof vi.fn>
let texImage2D: Mock<(...how: unknown[]) => void>
/** The canvas that the lines are drawn on. */
let papers: HTMLCanvasElement[]
let drawn: { colour: string; x: number; y: number }[]
/** The dots of the last drawing. */
let dots: { colour: string; x: number; y: number; wide: number }[]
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
/** It lies on the map too, over its lower right corner, until it is gone. */
let button: HTMLElement
let gone: boolean
const told = {
  onEnds: vi.fn(),
  onOpen: vi.fn(),
  onPlain: vi.fn(),
  onPick: vi.fn(),
  onCity: vi.fn(),
}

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
const nameOf = (text: string) =>
  [...host.querySelectorAll<HTMLElement>('.nx-map-names span')].find((e) =>
    e.textContent!.startsWith(text),
  )!
const isWritten = (text: string) => nameOf(text).style.visibility === 'visible'
/** The corner of its box, 60 by 20. */
const cornerOf = (text: string) => {
  const [, x, y] = /translate\((.+)px, (.+)px\)/.exec(nameOf(text).style.transform)!
  return { x: Number(x), y: Number(y) }
}

/** Presses the map here, which lies 100 down the page. */
let presses = 0

/** A second after the last time: two of these are no double press. */
function press({ x, y }: { x: number; y: number }) {
  presses += 1
  for (const name of ['pointerdown', 'pointerup']) {
    const event = new MouseEvent(name, { clientX: x, clientY: y + 100, bubbles: true })
    Object.defineProperty(event, 'timeStamp', { value: presses * 1000 })
    host.dispatchEvent(event)
  }
}

function start() {
  ground = startGround(host, panel, [button], told)
  ground.play(true)
  show(true)
}

beforeEach(() => {
  vi.useFakeTimers()
  height = 600
  given = {}
  filled = {}
  above = {}
  ink = () => 0
  drawn = []
  dots = []
  drawArrays = vi.fn()
  loseContext = vi.fn()
  graphics = true
  texImage2D = vi.fn()
  let [sampler, up] = ['', '']
  const samplers: string[] = []
  papers = []
  decode = () => Promise.resolve()

  const known: Record<string, unknown> = {
    REPEAT: 'again',
    CLAMP_TO_EDGE: 'its edge',
    TEXTURE_WRAP_T: 'up and down',
    drawArrays,
    getExtension: () => ({ loseContext }),
    getUniformLocation: (_: unknown, name: string) => name,
    // The painter names a sampler once. After that it goes by its number.
    TEXTURE0: 0,
    activeTexture: (unit: number) => (sampler = samplers[unit]),
    uniform1i: (name: string, unit: number) => {
      above[name] = up
      samplers[unit] = sampler = name
    },
    texParameteri: (_: unknown, what: unknown, how: string) => what === 'up and down' && (up = how),
    readPixels: (...how: unknown[]) => {
      const [width, height, colours] = [how[2], how[3], how[6]] as [number, number, Uint8Array]
      for (let i = 0; i < width * height; i++) {
        const [row, column] = [Math.floor(i / width), i % width]
        colours.fill(ink(90 - (row / height) * 180, (column / width) * 360 - 180), i * 4, i * 4 + 4)
      }
    },
    uniform1f: (name: string, ...values: number[]) => (given[name] = values),
    uniform2f: (name: string, ...values: number[]) => (given[name] = values),
    texImage2D: (...how: unknown[]) => {
      texImage2D(...how)
      const [columns, rows, values] = [how[3], how[4], how[8]] as [number, number, Float32Array]
      if (values) filled[sampler] = { columns, rows, values }
    },
  }
  const gl = new Proxy(known, { get: (_, name: string) => known[name] ?? (() => ({})) })
  let first = { x: 0, y: 0 }
  let path: Omit<(typeof dots)[number], 'colour'>[] = []
  const pen = {
    strokeStyle: '',
    fillStyle: '',
    setTransform: () => {},
    fillRect: () => (dots = []),
    arc: (x: number, y: number, radius: number) => path.push({ x, y, wide: 2 * radius }),
    // All that there is in the path, also what was filled before.
    fill: () => dots.push(...path.map((dot) => ({ ...dot, colour: pen.fillStyle }))),
    beginPath: () => {
      path = []
      first = { x: NaN, y: NaN }
    },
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
  const tells: ((entries: object[]) => void)[] = []
  resize = () => tells.forEach((tell) => tell([]))
  vi.stubGlobal('ResizeObserver', observer((tell) => tells.push(tell)))
  vi.stubGlobal('Image', class {
    decode = () => decode()
  })
  vi.stubGlobal('matchMedia', () => ({ matches: false }))

  observed = []
  observers = new Set()
  host = document.createElement('div')
  host.setPointerCapture = vi.fn()
  panel = document.createElement('div')
  button = document.createElement('div')
  gone = false
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this === button) return gone ? new DOMRect() : new DOMRect(900, 100 + height - 200, 90, 40)
    return new DOMRect(0, this === host ? 100 : 100 + height - 150, 1000, height)
  })
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(60)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20)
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
    const { columns, rows, values } = filled.uAir
    expect([columns, rows]).toEqual([4, 2])
    expect(values).toEqual(Float32Array.from([0, 5, 38, null, 1, 2, 3, 4], covering))
    expect(values[3]).toBe(1)
    expect(given.uFirst).toEqual([-180, -60])
  })

  it('goes from the haze of one hour to that of another', async () => {
    const [clear, thick] = [covering(5), covering(80)]
    const all = (value: number) => ({ ...FRAME, tenths: new Int16Array(8).fill(value) })
    start()
    ground.show(all(50))
    await pass(5)
    ground.show(all(800))
    await pass(0.1)
    const [on] = filled.uAir.values
    expect(on).toBeGreaterThan(clear + 0.05)
    expect(on).toBeLessThan(thick - 0.05)
    // Back before it is there: from where it is.
    ground.show(all(50))
    await pass(0.02)
    expect(filled.uAir.values[0]).toBeGreaterThan(clear + 0.05)
    expect(filled.uAir.values[0]).toBeLessThan(on + 0.05)
    await pass(3)
    expect(filled.uAir.values).toEqual(Float32Array.from(new Array(8).fill(clear)))
    drawArrays.mockClear()
    await pass(3)
    expect(drawArrays).not.toHaveBeenCalled()
  })

  it('opens a cell that had no value once two hours with one follow each other', async () => {
    const hour = (first: number) => ({ ...FRAME, tenths: new Int16Array(8).fill(50).fill(first, 0, 1) })
    const [on, off] = [covering(80), 1]
    const seen = () => filled.uAir.values[0]
    start()
    ground.show(hour(-1))
    await pass(5)
    ground.show(hour(800))
    // It is not all the way there when the next one comes.
    await pass(0.6)
    expect(seen()).toBe(off)
    ground.show(hour(800))
    await pass(0.1)
    expect(seen()).toBeCloseTo(on)
    // But none is made up on the way to an hour without one, or from there.
    ground.show(hour(-1))
    await pass(0.1)
    expect(seen()).toBe(off)
    ground.show(hour(800))
    await pass(0.1)
    expect(seen()).toBe(off)
    await pass(3)
    expect(seen()).toBeCloseTo(on)
  })

  it('has the next hour at once for a reader who does not want things to move', async () => {
    start()
    ground.play(false)
    ground.show(FRAME)
    await pass(1)
    ground.show({ ...FRAME, tenths: new Int16Array(8).fill(800) })
    await pass(0.02)
    expect(filled.uAir.values[0]).toBeCloseTo(covering(80))
  })

  it('says when the picture is in, for what can wait until then', async () => {
    decode = () => new Promise((loaded) => setTimeout(loaded, 1000))
    start()
    await pass(0.9)
    expect(told.onOpen).not.toHaveBeenCalled()
    await pass(0.2)
    expect(told.onOpen).toHaveBeenCalledOnce()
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

describe('the wind', () => {
  it('draws the haze into streaks little by little, which go on and on', async () => {
    start()
    ground.show(FRAME)
    await pass(5)
    expect(given.uBreeze).toEqual([0])
    ground.blow(WIND)
    expect(filled.uWind).toEqual({ columns: 4, rows: 2, values: WIND.pairs })
    // The streaks need their spots.
    expect(filled.uSpots.values.length).toBe(filled.uSpots.columns * filled.uSpots.rows)
    expect(above).toMatchObject({ uAir: 'its edge', uWind: 'its edge', uSpots: 'again' })
    await pass(0.1)
    expect(given.uBreeze[0]).toBeGreaterThan(0)
    expect(given.uBreeze[0]).toBeLessThan(0.5)
    await pass(3)
    expect(given.uBreeze).toEqual([1])
    const [before] = given.uTime
    drawArrays.mockClear()
    await pass(11)
    // A streak lasts 11 seconds.
    expect(given.uTime[0] - before).toBeCloseTo(1, 1)
    expect(drawArrays.mock.calls.length).toBeGreaterThan(100)
  })

  it('goes for an hour that it did not blow in, and comes back', async () => {
    start()
    ground.show(FRAME)
    ground.blow(null)
    ground.blow(WIND)
    await pass(5)
    const uploads = texImage2D.mock.calls.length
    ground.blow(null)
    await pass(0.1)
    expect(given.uBreeze[0]).toBeGreaterThan(0.5)
    expect(given.uBreeze[0]).toBeLessThan(1)
    await pass(5)
    expect(given.uBreeze).toEqual([0])
    drawArrays.mockClear()
    await pass(3)
    expect(drawArrays).not.toHaveBeenCalled()
    ground.blow(WIND)
    await pass(5)
    expect(given.uBreeze).toEqual([1])
    // It is there already.
    expect(texImage2D).toHaveBeenCalledTimes(uploads)
  })

  it('leaves them where they are for a reader who does not want things to move', async () => {
    start()
    ground.play(false)
    ground.show(FRAME)
    ground.blow(WIND)
    await pass(0.05)
    expect(given.uBreeze).toEqual([1])
    expect(given.uTime).toEqual([0])
    drawArrays.mockClear()
    await pass(3)
    expect(drawArrays).not.toHaveBeenCalled()
    ground.play(true)
    await pass(3)
    expect(given.uTime[0]).toBeGreaterThan(0.2)
  })
})

describe('the fires', () => {
  it('are dots where they burn, all around the world, until there are none', async () => {
    start()
    ground.go(SEOUL)
    await pass(5)
    expect(dots).toEqual([])
    ground.burn([MANILA, TOKYO])
    await pass(0.05)
    expect(dots).toHaveLength(2)
    expect(dots.every(({ colour }) => colour === '#00f')).toBe(true)
    expect(shortWay(under(dots[0]).x - toPlane(MANILA).x)).toBeCloseTo(0)
    expect(under(dots[0]).y).toBeCloseTo(toPlane(MANILA).y)
    // From so far away that all of it is in view, from 53° W on.
    ground.zoom(1 / 100)
    await pass(3)
    ground.burn([{ lat: 0, lon: 127 }, { lat: 0, lon: -90 }])
    await pass(0.05)
    expect(dots.map(({ x }) => Math.round(x / 100))).toEqual([5, 9])
    ground.burn([])
    await pass(0.05)
    expect(dots).toEqual([])
  })

  it('are larger from close by', async () => {
    start()
    ground.go(SEOUL)
    ground.burn([SEOUL])
    await pass(0.05)
    const [{ wide }] = dots
    expect(wide).toBeGreaterThan(1.5)
    ground.zoom(2)
    await pass(3)
    expect(dots[0].wide).toBeGreaterThan(wide * 1.3)
  })

  it('are still small where the world is much wider than the screen', async () => {
    height = 2000
    start()
    ground.go(SEOUL)
    ground.burn([SEOUL])
    ground.zoom(100)
    await pass(3)
    expect(dots[0].wide).toBe(5)
  })

  it('are left out where they cannot be seen', async () => {
    start()
    ground.go(SEOUL)
    ground.zoom(4)
    ground.burn([{ lat: -30, lon: 127 }, SEOUL, { lat: 80, lon: 127 }, { lat: 37, lon: -53 }])
    await pass(3)
    expect(dots).toHaveLength(1)
  })
})

describe('the names', () => {
  it('stand where their cities are, and go along with the map', async () => {
    start()
    ground.show(FRAME)
    ground.name([HERE, THERE])
    ground.go(SEOUL)
    await pass(5)
    expect(nameOf('Seoul').textContent).toBe('Seoul 38')
    // Next to the ring, at the middle of its height.
    expect(cornerOf('Seoul')).toEqual({ x: OPEN.x + 18, y: OPEN.y - 10 })
    const city = () => ({ x: cornerOf('Manila').x, y: cornerOf('Manila').y + 10 })
    const from = city()
    expect(shortWay(under(from).x - toPlane(MANILA).x)).toBeCloseTo(0)
    expect(under(from).y).toBeCloseTo(toPlane(MANILA).y)
    ground.zoom(1.5)
    await pass(3)
    expect(city().x - OPEN.x).toBeCloseTo((from.x - OPEN.x) * 1.5)
    expect(city().y - OPEN.y).toBeCloseTo((from.y - OPEN.y) * 1.5)
  })

  it('come although all is still, and find their places again in a new size', async () => {
    start()
    ground.go(SEOUL)
    await pass(5)
    ground.name([HERE])
    await pass(0.05)
    expect(isWritten('Seoul')).toBe(true)
    height = 800
    resize()
    await pass(0.05)
    expect(cornerOf('Seoul').y).toBeCloseTo(315)
  })

  it('leave room for the ring and for what else lies on the map', async () => {
    start()
    ground.go(MANILA)
    ground.name([THERE])
    await pass(0.05)
    expect(isWritten('Manila')).toBe(false)
    ground.mark(SEOUL)
    await pass(0.05)
    expect(isWritten('Manila')).toBe(true)
    /** Puts the city at this point of the map. */
    const put = async (point: { x: number; y: number }) => {
      ground.name([{ ...THERE, ...toSpot(under(point)) }])
      await pass(0.05)
    }
    const { x, y } = ringAt()
    await put({ x: x + 15, y })
    expect(isWritten('Manila')).toBe(false)
    await put({ x: x + 24, y })
    expect(isWritten('Manila')).toBe(true)
    // The button is 90 wide and 40 high, from here.
    await put({ x: 900, y: 420 })
    expect(isWritten('Manila')).toBe(false)
    await put({ x: 900, y: 380 })
    expect(isWritten('Manila')).toBe(true)
    await put({ x: 830, y: 420 })
    expect(isWritten('Manila')).toBe(true)
    // It goes away, as the legend does without the haze.
    await put({ x: 900, y: 420 })
    expect(observed).toContain(button)
    gone = true
    resize()
    await pass(0.05)
    expect(isWritten('Manila')).toBe(true)
  })

  it('are dark on what is bright, and light on what is dark', async () => {
    start()
    ground.go(SEOUL)
    ground.name([HERE])
    const isDark = () => nameOf('Seoul').hasAttribute('data-dark')
    ground.show({ ...FRAME, tenths: new Int16Array(8) })
    // All of it is covered yet.
    await pass(0.05)
    expect(isDark()).toBe(true)
    await pass(5)
    expect(isDark()).toBe(false)
    ground.show({ ...FRAME, tenths: new Int16Array(8).fill(1500) })
    await pass(0.05)
    expect(isDark()).toBe(true)
  })

  it('are dark on a bright desert without any haze', async () => {
    ink = (lat, lon) => (lat > 20 && lon > 125 ? 230 : 0)
    start()
    ground.go(SEOUL)
    ground.name([HERE, THERE])
    ground.show({ ...FRAME, tenths: new Int16Array(8) })
    await pass(5)
    expect(nameOf('Seoul').hasAttribute('data-dark')).toBe(true)
    expect(nameOf('Manila').hasAttribute('data-dark')).toBe(false)
  })

  it('pick their city when they are pressed, and the one at the ring nothing', async () => {
    start()
    ground.go(SEOUL)
    ground.name([HERE, THERE])
    await pass(0.05)
    const { x, y } = cornerOf('Manila')
    press({ x: x + 30, y: y + 10 })
    expect(told.onCity).toHaveBeenCalledExactlyOnceWith(MANILA)
    press({ x: OPEN.x + 40, y: OPEN.y })
    expect(told.onCity).toHaveBeenCalledOnce()
    expect(told.onPick).not.toHaveBeenCalled()
    press({ x: OPEN.x, y: OPEN.y + 60 })
    expect(told.onPick).toHaveBeenCalledOnce()
  })

  it('have the spot of their city too, also when the ring is there', async () => {
    start()
    ground.go(SEOUL)
    ground.name([HERE, THERE])
    await pass(0.05)
    const { x, y } = cornerOf('Manila')
    const dot = { x: x + 2, y: y + 10 }
    press(dot)
    expect(told.onCity).toHaveBeenCalledExactlyOnceWith(MANILA)
    // Its name goes to the side of the ring.
    ground.mark(MANILA)
    ground.name([{ ...THERE, city: undefined }])
    await pass(0.05)
    expect(cornerOf('Manila').x).toBeCloseTo(x + 18)
    press(dot)
    expect(told.onPick).not.toHaveBeenCalled()
  })

  it('are not in the way of a key that reads the middle', async () => {
    start()
    ground.go(SEOUL)
    await pass(0.05)
    ground.mark(TOKYO)
    ground.name([{ ...THERE, ...toSpot(under({ x: OPEN.x - 30, y: OPEN.y })) }])
    await pass(0.05)
    expect(isWritten('Manila')).toBe(true)
    host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(told.onCity).not.toHaveBeenCalled()
    const [spot] = told.onPick.mock.lastCall!
    expect(spot.lat).toBeCloseTo(SEOUL.lat)
    expect(spot.lon).toBeCloseTo(SEOUL.lon)
  })
})

describe('without the ground', () => {
  const plain = async () => {
    ground.outline(LANDS)
    ground.go(SEOUL)
    await pass(0.05)
    expect(told.onPlain).toHaveBeenCalledOnce()
    // The rest can come: there is no picture to wait for.
    expect(told.onOpen).toHaveBeenCalled()
    expect(host.querySelectorAll('canvas')).toHaveLength(1)
    expect(host.querySelector('canvas')).toBe(papers[0])
    // Below the names and the ring.
    expect(host.firstElementChild).toBe(papers[0])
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
    ground.blow(WIND)
    ground.name([HERE])
    ground.burn([TOKYO])
    expect(filled).toEqual({})
    await pass(0.05)
    ground.show({ ...FRAME, lead: 3 })
    ground.blow(null)
    await pass(1)
    expect(filled).toEqual({})
    expect(dots).toEqual([expect.objectContaining({ colour: '#b24200' })])
    expect(isWritten('Seoul')).toBe(true)
    // The paper is light.
    expect(nameOf('Seoul').hasAttribute('data-dark')).toBe(true)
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
    ground.name([HERE])
    ground.show({ ...FRAME, tenths: new Int16Array(8) })
    await pass(5)
    // On dark ground, and then on light paper.
    expect(nameOf('Seoul').hasAttribute('data-dark')).toBe(false)
    host.querySelector('canvas')!.dispatchEvent(new Event('webglcontextlost'))
    await plain()
    expect(nameOf('Seoul').hasAttribute('data-dark')).toBe(true)
  })
})

it('leaves nothing behind', async () => {
  decode = () => new Promise((loaded) => setTimeout(loaded, 1000))
  start()
  ground.go(SEOUL)
  await pass(0.5)
  const canvas = host.querySelector('canvas')!
  ground.name([HERE])
  expect(observers.size).toBe(3)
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
