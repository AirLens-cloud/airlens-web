import type { Frame, Spot } from '../lib/analysis'
import { startLoop, type Pace } from '../scene/loop'
import { createPainter, isPhone, sharpness } from '../scene/painter'
import { Spring } from '../scene/spring'
import { Camera, shortWay, toPlane, toSpot, TURN, type Point } from './camera'
import picture from './ground.webp'
import { followHands } from './hands'
import { countryAt, type Lands, type Line } from './lands'
import { covering, FRAGMENT } from './shader'

export interface Ground {
  /** Lays the air of this frame over the ground. */
  show(frame: Frame): void
  outline(lands: Lands): void
  /** Goes to a place and marks it. */
  go(spot: Spot): void
  /** Marks a place without going there. */
  mark(spot: Spot): void
  zoom(by: number): void
  play(playing: boolean): void
  destroy(): void
}

interface Told {
  /** It can or cannot come nearer, or go farther away, any more. */
  onEnds: (ends: Camera['ends']) => void
  /** Only the lines can be drawn, without the ground and its haze. */
  onPlain: () => void
  /** The reader pressed this place, in this country if there is one. */
  onPick: (spot: Spot, country?: string) => void
}

/** How near the map is at first, and how near it comes to the next place. */
const OPENS = { wide: 1.6, phone: 2.3 }
const COMES = { wide: 2.6, phone: 3.4 }

/** What the shader makes of the lines: red is a border, green the country of the place. */
const MASK = { back: '#000', coast: '#700', border: '#f00', country: '#0f0' }
/** The lines without a shader. */
const PLAIN = { back: '#cfd5d7', coast: '#5f6e77', border: '#5f6e77', country: '#13212b' }

/**
 * Draws the world into `host`, as hazy as its air, and lets the reader move it. The place
 * it goes to comes to the middle of the part that `panel` leaves open.
 */
export function startGround(host: HTMLElement, panel: HTMLElement, told: Told): Ground {
  const canvas = document.createElement('canvas')
  const lines = document.createElement('canvas')
  const pen = lines.getContext('2d', { alpha: false })!
  const ring = document.createElement('i')
  let painter = createPainter(canvas, FRAGMENT)

  const camera = new Camera()
  // All of it is covered until the picture is in. Never less than the values say.
  const cover = new Spring(1, 2.5)
  let playing = false
  let lands: Lands | null = null
  let place: Point | null = null
  let country: Line[] = []
  let fits = false
  let size = { width: 0, height: 0, sharp: 1 }
  /** What the lines were last drawn for. */
  let drawn: Camera['at'] | null = null
  let ends: Camera['ends'] = { near: false, far: false }

  function fit() {
    fits = true
    const { width, height, top } = host.getBoundingClientRect()
    size = { width, height, sharp: sharpness(width, height) }
    for (const each of [canvas, lines]) {
      each.width = Math.round(width * size.sharp)
      each.height = Math.round(height * size.sharp)
    }
    camera.fit(width, panel.getBoundingClientRect().top - top)
    drawn = null
  }

  function trace(traced: Line[]) {
    const { scale } = camera.at
    const from = camera.under({ x: 0, y: 0 })
    const to = camera.under({ x: size.width, y: size.height })
    pen.beginPath()
    for (const { points, west, east, south, north } of traced) {
      if (north < to.y || south > from.y) continue
      // As often as the world is seen side by side.
      for (let turn = Math.ceil((from.x - east) / TURN) * TURN; west + turn <= to.x; turn += TURN) {
        let [x, y] = points
        pen.moveTo((x + turn - from.x) / scale, (from.y - y) / scale)
        for (let i = 2; i < points.length; i += 2) {
          // Points on the same pixel only cost.
          const near = Math.abs(points[i] - x) + Math.abs(points[i + 1] - y) < scale * 0.8
          if (near && i < points.length - 2) continue
          ;[x, y] = [points[i], points[i + 1]]
          pen.lineTo((x + turn - from.x) / scale, (from.y - y) / scale)
        }
      }
    }
    pen.stroke()
  }

  function draw() {
    drawn = camera.at
    const colours = painter ? MASK : PLAIN
    pen.setTransform(size.sharp, 0, 0, size.sharp, 0, 0)
    pen.fillStyle = colours.back
    // The canvas has whole pixels, and can be a part of one larger.
    pen.fillRect(0, 0, size.width + 1, size.height + 1)
    pen.lineJoin = 'round'
    pen.lineWidth = 1
    pen.strokeStyle = colours.coast
    trace(lands?.coasts ?? [])
    pen.strokeStyle = colours.border
    trace(lands?.borders ?? [])
    pen.lineWidth = 1.5
    pen.strokeStyle = colours.country
    trace(country)
    painter?.load('uLines', lines)
    if (!place) return
    const { x, y } = camera.seen(place)
    ring.style.transform = `translate(${x}px, ${y}px)`
    if (!ring.parentNode) host.append(ring)
  }

  function onFrame(dt: number): Pace {
    if (!fits) fit()
    const step = playing ? dt : Infinity
    const moves = [camera, cover].map((each) => each.step(step)).includes(true)
    const { near, far } = camera.ends
    if (near !== ends.near || far !== ends.far) told.onEnds((ends = { near, far }))
    host.style.touchAction = camera.held ? 'none' : 'pan-y'

    if (camera.at !== drawn) draw()
    if (painter) {
      const { x, y } = camera.under({ x: 0, y: 0 })
      painter.set('uSize', canvas.width, canvas.height)
      painter.set('uCorner', shortWay(x), y)
      painter.set('uScale', camera.at.scale / size.sharp)
      painter.set('uCover', cover.value)
      painter.paint()
    }
    return moves ? 'moving' : 'still'
  }

  const loop = startLoop(host, onFrame)

  function trackCountry() {
    country = (lands && place && countryAt(lands.countries, place)?.edges) ?? []
    drawn = null
    loop.kick()
  }

  const resizing = new ResizeObserver(() => {
    fits = false
    loop.kick()
  })
  resizing.observe(host)
  resizing.observe(panel)

  const letGo = followHands(host, camera, {
    onMove: loop.kick,
    onTap: (point) => {
      const at = camera.under(point)
      told.onPick(toSpot(at), lands ? countryAt(lands.countries, at)?.code : undefined)
    },
    glides: () => playing,
  })

  let running = true
  /** Without the graphics or the picture, the lines still tell where things are. */
  function makeDo() {
    // The browser answers the release with an event of its own.
    if (!running || lines.parentNode) return
    painter?.release()
    painter = null
    canvas.replaceWith(lines)
    drawn = null
    told.onPlain()
    loop.kick()
  }

  ring.className = 'nx-map-ring'
  host.append(canvas)
  if (painter) {
    canvas.addEventListener('webglcontextlost', makeDo)
    const image = Object.assign(new Image(), { src: picture })
    image.decode().then(() => {
      if (!running || !painter) return
      painter.load('uGround', image, true)
      cover.target = 0
      loop.kick()
    }, makeDo)
  } else {
    makeDo()
  }

  return {
    show({ tenths, columns, west, south }) {
      const share = Float32Array.from(tenths, (value) => covering(value < 0 ? null : value / 10))
      painter?.fill('uAir', columns, share)
      painter?.set('uFirst', west, south)
      loop.kick()
    },
    outline(next) {
      lands = next
      trackCountry()
    },
    go(spot) {
      if (!fits) fit()
      const first = !place
      const near = (first ? OPENS : COMES)[isPhone() ? 'phone' : 'wide']
      place = toPlane(spot)
      camera.go(place, near)
      // There is nowhere to come from.
      if (first) camera.step(Infinity)
      trackCountry()
    },
    mark(spot) {
      place = toPlane(spot)
      trackCountry()
    },
    zoom(by) {
      camera.zoom(by)
      loop.kick()
    },
    play(next) {
      playing = next
      loop.kick()
    },
    destroy() {
      if (!running) return
      running = false
      loop.stop()
      letGo()
      resizing.disconnect()
      host.replaceChildren()
      painter?.release()
    },
  }
}
