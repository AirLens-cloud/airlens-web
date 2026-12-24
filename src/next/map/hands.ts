import type { Camera, Point } from './camera'

/** A press that goes farther than this is a drag (px). Fingers are not as steady. */
const TREMBLES = { mouse: 4, finger: 8 }

/** A hand that rested this long before it let go did not throw the map (ms). */
const RESTED = 60

const ARROWS: Record<string, [x: number, y: number]> = {
  ArrowLeft: [-90, 0],
  ArrowRight: [90, 0],
  ArrowUp: [0, -90],
  ArrowDown: [0, 90],
}

interface Told {
  /** The camera has moved, or is about to. */
  onMove: () => void
  /** The map was pressed here. */
  onTap: (point: Point) => void
  /** Whether the map may go on when the hand has let go of it. */
  glides: () => boolean
}

const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** Lets the mouse, fingers and keys move the camera. Returns what ends it. */
export function followHands(host: HTMLElement, camera: Camera, told: Told): () => void {
  const following = new AbortController()
  const on = <Name extends keyof HTMLElementEventMap>(
    name: Name,
    act: (event: HTMLElementEventMap[Name]) => void,
  ) => host.addEventListener(name, act, { signal: following.signal, passive: false })

  const pointOf = ({ clientX, clientY }: MouseEvent): Point => {
    const { left, top } = host.getBoundingClientRect()
    return { x: clientX - left, y: clientY - top }
  }

  const trembles = ({ pointerType }: PointerEvent, from: Point, to: Point) =>
    distance(from, to) < (pointerType === 'mouse' ? TREMBLES.mouse : TREMBLES.finger)
  /** Up or down, as long as the browser scrolls the page with it. It takes a moment to say so. */
  const scrolls = ({ pointerType }: PointerEvent, from: Point, to: Point) =>
    pointerType !== 'mouse' &&
    !camera.held &&
    Math.abs(to.y - from.y) >= Math.abs(to.x - from.x)

  const fingers = new Map<number, Point>()
  let drags = false
  /** How fast the hand goes (px a second), and when it last moved. */
  let speed: Point = { x: 0, y: 0 }
  let last = 0

  on('pointerdown', (event) => {
    if (event.button !== 0) return
    host.setPointerCapture(event.pointerId)
    fingers.set(event.pointerId, pointOf(event))
    drags = fingers.size > 1
    speed = { x: 0, y: 0 }
    last = event.timeStamp
    camera.stop()
  })

  on('pointermove', (event) => {
    const from = fingers.get(event.pointerId)
    if (!from) return
    const to = pointOf(event)
    const [other] = [...fingers].filter(([id]) => id !== event.pointerId)
    if (other) {
      const [, rests] = other
      // Two fingers on one spot say nothing about how close.
      const by = distance(to, rests) / Math.max(distance(from, rests), 1)
      camera.drag(middle(from, rests), middle(to, rests), by)
    } else {
      if (!drags && (trembles(event, from, to) || scrolls(event, from, to))) return
      drags = true
      camera.drag(from, to)
      const passed = Math.max(event.timeStamp - last, 1) / 1000
      // Smoothed: a single late event must not throw the map across an ocean.
      speed.x += ((to.x - from.x) / passed - speed.x) * 0.4
      speed.y += ((to.y - from.y) / passed - speed.y) * 0.4
    }
    last = event.timeStamp
    fingers.set(event.pointerId, to)
    told.onMove()
  })

  const letGo = (event: PointerEvent) => {
    const from = fingers.get(event.pointerId)
    fingers.delete(event.pointerId)
    // With `pointercancel` the browser has taken the finger back, to scroll the page.
    if (!from || fingers.size > 0 || event.type === 'pointercancel') return
    const to = pointOf(event)
    if (drags) {
      if (told.glides() && event.timeStamp - last < RESTED) camera.release(speed)
    } else if (trembles(event, from, to)) {
      told.onTap(to)
    }
    told.onMove()
  }
  on('pointerup', letGo)
  on('pointercancel', letGo)

  // Two fingers are for the map, even where one of them would scroll the page.
  on('touchmove', (event) => {
    if (event.touches.length > 1 && event.cancelable) event.preventDefault()
  })

  on('dblclick', (event) => {
    camera.zoomAt(event.shiftKey ? 0.5 : 2, pointOf(event))
    told.onMove()
  })

  on('wheel', (event) => {
    // Two fingers that pinch on a touchpad come as a wheel with Ctrl. Any other wheel is
    // for the page.
    if (!event.ctrlKey && !event.metaKey) return
    event.preventDefault()
    // A mouse says 100 where a touchpad says 3.
    const by = Math.exp(-0.01 * Math.min(Math.max(event.deltaY, -30), 30))
    camera.zoomAt(by, pointOf(event))
    told.onMove()
  })

  on('keydown', (event) => {
    // With one of these it is for the browser.
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const way = ARROWS[event.key]
    if (way) camera.push(...way)
    else if (event.key === '+' || event.key === '=') camera.zoom(1.8)
    else if (event.key === '-') camera.zoom(1 / 1.8)
    else if (event.key === 'Enter') told.onTap(camera.middle)
    else return
    event.preventDefault()
    told.onMove()
  })

  return () => following.abort()
}
