import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Camera, shortWay, toPlane, type Point } from './camera'
import { followHands } from './hands'

const SEOUL = toPlane({ lat: 37.57, lon: 126.98 })
const DELHI = toPlane({ lat: 28.7, lon: 77.1 })

let host: HTMLElement
let camera: Camera
let letGo: () => void
let glides: boolean
const onMove = vi.fn()
const onTap = vi.fn()
const onRead = vi.fn()

/** The map lies 100 down and 20 in from the corner of the page. */
const at = (x: number, y: number) => ({ clientX: x + 20, clientY: y + 100 })

function tell(name: string, how: MouseEventInit & Partial<Record<string, unknown>> = {}, ms = 0) {
  const { pointerId = 1, pointerType = 'mouse', touches, key, repeat, ...rest } = how
  const { isPrimary = pointerId === 1 } = rest
  const event = new MouseEvent(name, { cancelable: true, bubbles: true, buttons: 1, ...rest })
  Object.assign(event, { pointerId, pointerType, isPrimary, touches, key, repeat })
  Object.defineProperty(event, 'timeStamp', { value: ms })
  host.dispatchEvent(event)
  return event
}

/** Goes from here to there in ten steps of 16 ms, and says when it was there. */
function draw(from: Point, to: Point, how = {}, ms = 0) {
  tell('pointerdown', { ...at(from.x, from.y), ...how }, ms)
  for (let i = 1; i <= 10; i++) {
    const share = i / 10
    const x = from.x + (to.x - from.x) * share
    const y = from.y + (to.y - from.y) * share
    tell('pointermove', { ...at(x, y), ...how }, (ms += 16))
  }
  return ms
}

const seoul = () => camera.seen(SEOUL)
const arrive = () => void camera.step(Infinity)

beforeEach(() => {
  host = document.createElement('div')
  host.setPointerCapture = vi.fn()
  vi.spyOn(host, 'getBoundingClientRect').mockReturnValue({ left: 20, top: 100 } as DOMRect)
  camera = new Camera()
  camera.fit(1000, 500)
  camera.go(SEOUL, 2)
  arrive()
  glides = true
  letGo = followHands(host, camera, { onMove, onTap, onRead, glides: () => glides })
})

afterEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

describe('a hand', () => {
  it('takes the map along, and leaves it where it rested', () => {
    const ms = draw({ x: 300, y: 200 }, { x: 420, y: 230 })
    expect(seoul().x).toBeCloseTo(500 + 120)
    expect(seoul().y).toBeCloseTo(250 + 30)
    expect(onMove).toHaveBeenCalled()
    tell('pointerup', at(420, 230), ms + 500)
    arrive()
    expect(seoul().x).toBeCloseTo(620)
    expect(onTap).not.toHaveBeenCalled()
  })

  it('keeps hold of it outside of the map', () => {
    tell('pointerdown', { ...at(300, 200), pointerId: 7 })
    expect(host.setPointerCapture).toHaveBeenCalledExactlyOnceWith(7)
  })

  it('leaves it where it rested, even if it trembles when it lets go', () => {
    const ms = draw({ x: 300, y: 200 }, { x: 420, y: 200 })
    tell('pointermove', at(421, 200), ms + 500)
    tell('pointerup', at(421, 200), ms + 510)
    arrive()
    expect(seoul().x).toBeCloseTo(621, 0)
  })

  it('does not stick to it when its release was lost', () => {
    const ms = draw({ x: 300, y: 200 }, { x: 420, y: 200 })
    tell('pointermove', { ...at(500, 200), buttons: 0 }, ms + 16)
    tell('pointermove', at(560, 200), ms + 32)
    expect(seoul().x).toBeCloseTo(620)
    // Nor does the next one meet it, as if there were two.
    tell('pointerdown', at(300, 200))
    tell('pointerdown', { ...at(100, 200), pointerType: 'touch', pointerId: 5, isPrimary: true })
    const { scale } = camera.at
    tell('pointermove', { ...at(160, 200), pointerType: 'touch', pointerId: 5 }, 16)
    expect(camera.at.scale).toBe(scale)
    expect(seoul().x).toBeCloseTo(680)
  })

  it('throws the map, which glides on the same way', () => {
    const ms = draw({ x: 300, y: 200 }, { x: 420, y: 200 })
    tell('pointerup', at(420, 200), ms + 16)
    const thrown = seoul().x
    camera.step(1 / 60)
    // As fast as the hand went: 12 px in 16 ms.
    expect(seoul().x - thrown).toBeGreaterThan(9)
    expect(seoul().x - thrown).toBeLessThan(14)
    arrive()
    expect(seoul().x).toBeGreaterThan(thrown + 100)
    expect(seoul().x).toBeLessThan(thrown + 200)
    expect(seoul().y).toBeCloseTo(250)
  })

  it('throws it with a quick flick, which has only a step or two', () => {
    tell('pointerdown', at(300, 200), 5000)
    tell('pointermove', at(340, 200), 5016)
    tell('pointerup', at(340, 200), 5020)
    arrive()
    expect(seoul().x).toBeGreaterThan(540 + 100)
  })

  it('is as slow as it was in the end, whatever came before', () => {
    let ms = draw({ x: 300, y: 200 }, { x: 420, y: 200 })
    tell('pointerup', at(420, 200), ms + 16)
    // One step of 8 px, a second after the hand came down.
    tell('pointerdown', at(300, 200), (ms += 1000))
    tell('pointermove', at(308, 200), (ms += 1000))
    const { x } = seoul()
    tell('pointerup', at(308, 200), ms + 16)
    arrive()
    expect(seoul().x - x).toBeLessThan(2)
  })

  it('starts anew, however soon it comes back', () => {
    const ms = draw({ x: 300, y: 200 }, { x: 420, y: 200 })
    tell('pointerup', at(420, 200), ms)
    tell('pointerdown', at(300, 200), ms + 50)
    tell('pointermove', at(305, 200), ms + 66)
    const { x } = seoul()
    tell('pointerup', at(305, 200), ms + 70)
    arrive()
    expect(seoul().x - x).toBeLessThan(40)
  })

  it('does not throw it for a reader who does not want things to move', () => {
    glides = false
    const ms = draw({ x: 300, y: 200 }, { x: 420, y: 200 })
    tell('pointerup', at(420, 200), ms + 16)
    arrive()
    expect(seoul().x).toBeCloseTo(620)
  })

  it('stops the map where it is on its way', () => {
    camera.go(toPlane({ lat: -33.45, lon: -70.67 }), 2)
    camera.step(0.1)
    const caught = seoul()
    tell('pointerdown', at(300, 200))
    expect(camera.step(0.1)).toBe(false)
    expect(seoul()).toEqual(caught)
  })

  it('presses a place when it hardly moves', () => {
    tell('pointerdown', at(300, 200))
    tell('pointermove', at(302, 201), 16)
    tell('pointerup', at(302, 201), 32)
    expect(onTap).toHaveBeenCalledExactlyOnceWith({ x: 302, y: 201 })
    expect(seoul().x).toBeCloseTo(500)
  })

  it('reads a place once when it is pressed twice, to come closer', () => {
    const press = (x: number, y: number, ms: number) => {
      tell('pointerdown', at(x, y), ms)
      tell('pointerup', at(x, y), ms + 50)
    }
    press(300, 200, 1000)
    press(303, 201, 1300)
    expect(onTap).toHaveBeenCalledOnce()
    // Another spot, and the first one again a while later.
    press(330, 200, 1500)
    press(330, 200, 2500)
    expect(onTap).toHaveBeenCalledTimes(3)
  })

  it('may tremble more as a finger', () => {
    for (const [pointerType, taps] of [['mouse', 0], ['touch', 1]] as const) {
      tell('pointerdown', { ...at(300, 200), pointerType })
      tell('pointermove', { ...at(306, 200), pointerType }, 16)
      tell('pointerup', { ...at(306, 200), pointerType }, 32)
      expect(onTap).toHaveBeenCalledTimes(taps)
    }
  })

  it('does nothing with its other buttons, or while it is only over the map', () => {
    tell('pointermove', at(300, 200))
    tell('pointerdown', { ...at(300, 200), button: 2 })
    tell('pointermove', at(400, 200), 16)
    tell('pointerup', { ...at(400, 200), button: 2 }, 32)
    expect(seoul().x).toBeCloseTo(500)
    expect(onTap).not.toHaveBeenCalled()
  })

  it('leaves a finger that goes up or down to the page, until the reader has come closer', () => {
    const touch = { pointerType: 'touch' }
    draw({ x: 300, y: 200 }, { x: 310, y: 260 }, touch)
    expect(seoul().y).toBeCloseTo(250)
    // It has gone too far to be a press.
    tell('pointerup', { ...at(310, 260), ...touch }, 176)
    expect(onTap).not.toHaveBeenCalled()

    // Sideways it is for the map, also when it goes a little down on the way.
    draw({ x: 300, y: 200 }, { x: 360, y: 210 }, touch)
    expect(seoul().x).toBeCloseTo(560)
    expect(seoul().y).toBeCloseTo(260)
    tell('pointerup', { ...at(360, 210), ...touch }, 1000)

    camera.zoom(1.8)
    arrive()
    const { y } = seoul()
    draw({ x: 300, y: 200 }, { x: 310, y: 260 }, touch)
    expect(seoul().y).toBeCloseTo(y + 60)
  })

  it('lets the map go on its way when it was for the page', () => {
    const finger = { ...at(300, 200), pointerType: 'touch' }
    for (const end of [
      () => tell('pointercancel', finger, 16),
      () => tell('pointerup', { ...finger, ...at(300, 260) }, 16),
    ]) {
      camera.go(DELHI, 2)
      camera.step(0.1)
      tell('pointerdown', finger)
      expect(camera.step(0.1)).toBe(false)
      end()
      expect(camera.step(0.1)).toBe(true)
      arrive()
      expect(camera.seen(DELHI).x).toBeCloseTo(500)
      // It is still that place that stays in the middle.
      camera.fit(1000, 400)
      expect(camera.seen(DELHI).y).toBeCloseTo(200)
      camera.fit(1000, 500)
      camera.go(SEOUL, 2)
      arrive()
    }
    expect(onTap).not.toHaveBeenCalled()
  })

  it('goes up and down with a mouse from the start', () => {
    draw({ x: 300, y: 200 }, { x: 300, y: 170 })
    expect(seoul().y).toBeCloseTo(220)
  })

  it('neither presses nor throws once the browser takes the finger back to scroll', () => {
    const touch = { pointerType: 'touch' }
    tell('pointerdown', { ...at(300, 200), ...touch })
    tell('pointercancel', { ...at(300, 200), ...touch }, 16)
    draw({ x: 300, y: 200 }, { x: 420, y: 200 }, touch)
    tell('pointercancel', { ...at(420, 200), ...touch }, 176)
    arrive()
    expect(seoul().x).toBeCloseTo(620)
    expect(onTap).not.toHaveBeenCalled()
    // The next one starts anew.
    tell('pointermove', { ...at(500, 200), ...touch }, 200)
    expect(seoul().x).toBeCloseTo(620)
  })
})

describe('two fingers', () => {
  const left = { pointerId: 1, pointerType: 'touch' }
  const right = { pointerId: 2, pointerType: 'touch' }

  it('spread what is between them, and take it along', () => {
    const { scale } = camera.at
    const closer = () => scale / camera.at.scale
    tell('pointerdown', { ...at(400, 250), ...left })
    tell('pointerdown', { ...at(600, 250), ...right })
    tell('pointermove', { ...at(350, 250), ...left }, 16)
    tell('pointermove', { ...at(650, 250), ...right }, 16)
    expect(closer()).toBeCloseTo(300 / 200)
    expect(seoul().x).toBeCloseTo(500)
    tell('pointermove', { ...at(390, 270), ...left }, 32)
    tell('pointermove', { ...at(690, 270), ...right }, 32)
    expect(closer()).toBeCloseTo(300 / 200, 1)
    expect(seoul().x).toBeCloseTo(540)
    expect(seoul().y).toBeCloseTo(270)
  })

  it('press nothing, and the one that stays goes on with the map', () => {
    const rest = () => {
      tell('pointerdown', { ...at(400, 250), ...left })
      tell('pointerdown', { ...at(600, 250), ...right })
      tell('pointerup', { ...at(600, 250), ...right }, 16)
    }
    rest()
    tell('pointerup', { ...at(400, 250), ...left }, 32)
    expect(onTap).not.toHaveBeenCalled()
    rest()
    tell('pointermove', { ...at(430, 250), ...left }, 500)
    expect(seoul().x).toBeCloseTo(530)
    tell('pointerup', { ...at(430, 250), ...left }, 1000)
    expect(onTap).not.toHaveBeenCalled()
  })

  it('keep the page from scrolling, which one of them does not', () => {
    expect(tell('touchmove', { touches: [{}, {}] }).defaultPrevented).toBe(true)
    expect(tell('touchmove', { touches: [{}] }).defaultPrevented).toBe(false)
  })

  it('may lie on one spot', () => {
    const { scale } = camera.at
    tell('pointerdown', { ...at(400, 250), ...left })
    tell('pointerdown', { ...at(400, 250), ...right })
    for (const [x, closer] of [[400, 1], [402, 2], [400, 1]]) {
      tell('pointermove', { ...at(x, 250), ...left }, 16)
      expect(scale / camera.at.scale).toBeCloseTo(closer)
    }
  })
})

describe('coming closer', () => {
  /** What is seen here must not move on the way, nor in the end. */
  const holds = (point: Point, act: () => void) => {
    const held = camera.under(point)
    const { scale } = camera.at
    act()
    expect(onMove).toHaveBeenCalled()
    while (camera.step(1 / 60)) {
      expect(shortWay(camera.under(point).x - held.x)).toBeCloseTo(0)
      expect(camera.under(point).y).toBeCloseTo(held.y)
    }
    return scale / camera.at.scale
  }

  it('stays with the point of a double click, and goes back with Shift', () => {
    expect(holds({ x: 700, y: 300 }, () => tell('dblclick', at(700, 300)))).toBeCloseTo(2)
    const back = () => tell('dblclick', { ...at(300, 200), shiftKey: true })
    expect(holds({ x: 300, y: 200 }, back)).toBeCloseTo(0.5)
  })

  it('stays with the pointer over a touchpad, and leaves a plain wheel to the page', () => {
    const wheel = (deltaY: number, how = {}) => {
      const event = new WheelEvent('wheel', { cancelable: true, deltaY, ...at(700, 300), ...how })
      host.dispatchEvent(event)
      return event
    }
    expect(wheel(100).defaultPrevented).toBe(false)
    expect(camera.step(1 / 60)).toBe(false)
    const pinch = () => expect(wheel(-10, { ctrlKey: true }).defaultPrevented).toBe(true)
    expect(holds({ x: 700, y: 300 }, pinch)).toBeCloseTo(Math.exp(0.1))
    // A mouse wheel goes in far larger steps.
    const turn = () => wheel(400, { metaKey: true })
    expect(holds({ x: 700, y: 300 }, turn)).toBeCloseTo(Math.exp(-0.3))
  })
})

describe('the keyboard', () => {
  it.each([
    ['ArrowLeft', 90, 0],
    ['ArrowRight', -90, 0],
    ['ArrowUp', 0, 90],
    ['ArrowDown', 0, -90],
  ])('moves the map with %s', (key, x, y) => {
    expect(tell('keydown', { key }).defaultPrevented).toBe(true)
    arrive()
    expect(seoul().x).toBeCloseTo(500 + x)
    expect(seoul().y).toBeCloseTo(250 + y)
  })

  it('comes closer to the middle, and goes back', () => {
    const { scale } = camera.at
    const closer = () => scale / camera.at.scale
    tell('keydown', { key: 'ArrowRight' })
    tell('keydown', { key: '+' })
    arrive()
    expect(closer()).toBeCloseTo(1.8)
    expect(seoul().x).toBeCloseTo(500 - 90 * 1.8)
    tell('keydown', { key: '-' })
    arrive()
    expect(closer()).toBeCloseTo(1)
  })

  it('reads the place in the middle with Enter', () => {
    tell('keydown', { key: 'Enter' })
    expect(onRead).toHaveBeenCalledExactlyOnceWith({ x: 500, y: 250 })
    expect(onTap).not.toHaveBeenCalled()
  })

  it('stops the map for that, and does not read on while the key is held', () => {
    tell('keydown', { key: 'ArrowRight' })
    camera.step(0.05)
    tell('keydown', { key: 'Enter' })
    expect(camera.step(0.05)).toBe(false)
    tell('keydown', { key: 'Enter', repeat: true })
    expect(onRead).toHaveBeenCalledOnce()
  })

  it('leaves the other keys alone, and those that the browser zooms with', () => {
    for (const how of [{ key: 'Tab' }, { key: '+', metaKey: true }, { key: '-', ctrlKey: true }, { key: 'ArrowLeft', altKey: true }]) {
      expect(tell('keydown', how).defaultPrevented).toBe(false)
    }
    expect(camera.step(1 / 60)).toBe(false)
  })
})

it('lets go of the map', () => {
  letGo()
  draw({ x: 300, y: 200 }, { x: 420, y: 230 })
  tell('keydown', { key: 'ArrowLeft' })
  expect(onMove).not.toHaveBeenCalled()
  expect(seoul().x).toBeCloseTo(500)
})
