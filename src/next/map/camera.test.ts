import { beforeEach, describe, expect, it } from 'vitest'
import { Camera, shortWay, toPlane, toSpot, TURN } from './camera'

const SEOUL = toPlane({ lat: 37.57, lon: 126.98 })
const SANTIAGO = toPlane({ lat: -33.45, lon: -70.67 })
const REYKJAVIK = toPlane({ lat: 64.15, lon: -21.94 })
const NORTH = toPlane({ lat: 82.4, lon: 0 }).y
const SOUTH = toPlane({ lat: -57.5, lon: 0 }).y

let camera: Camera
const WIDTH = 1440
const HEIGHT = 540

/** Every view on the way to where it is going, at 60 frames a second. */
function travel() {
  const views = [camera.at]
  while (camera.step(1 / 60)) views.push(camera.at)
  return [...views, camera.at]
}

const edges = () => {
  const { x: west, y: north } = camera.under({ x: 0, y: 0 })
  const { x: east, y: south } = camera.under({ x: WIDTH, y: HEIGHT })
  return { west, north, east, south }
}

beforeEach(() => {
  camera = new Camera()
  camera.fit(WIDTH, HEIGHT)
})

describe('the plane', () => {
  it('is that of Mercator', () => {
    expect(toPlane({ lat: 0, lon: 90 }).x).toBeCloseTo(Math.PI / 2)
    expect(toPlane({ lat: 0, lon: 90 }).y).toBeCloseTo(0)
    // The square that web maps are cut to ends here.
    expect(toPlane({ lat: 85.0511, lon: 0 }).y).toBeCloseTo(Math.PI, 4)
    expect(toPlane({ lat: -45, lon: 0 }).y).toBeCloseTo(-toPlane({ lat: 45, lon: 0 }).y)
  })

  it('leads back to the place, on any turn around the world', () => {
    for (const { lat, lon } of [{ lat: 37.57, lon: 126.98 }, { lat: -54.8, lon: -68.3 }]) {
      const { x, y } = toPlane({ lat, lon })
      expect(toSpot({ x: x + 2 * TURN, y }).lat).toBeCloseTo(lat)
      expect(toSpot({ x: x + 2 * TURN, y }).lon).toBeCloseTo(lon)
    }
  })

  it('goes round by the short side', () => {
    expect(shortWay(0.1)).toBeCloseTo(0.1)
    expect(shortWay(TURN - 0.1)).toBeCloseTo(-0.1)
    expect(shortWay(0.1 - 3 * TURN)).toBeCloseTo(0.1)
  })
})

describe('the view', () => {
  it('is full of the world at its farthest', () => {
    const { west, east, north, south } = edges()
    expect(east - west).toBeCloseTo(TURN)
    expect(north).toBeLessThan(NORTH)
    expect(south).toBeGreaterThan(SOUTH)
    expect(camera.ends).toEqual({ near: false, far: true })
  })

  it('reaches from end to end on a tall screen, and not around the world', () => {
    camera.fit(390, 400)
    expect(camera.under({ x: 0, y: 0 }).y).toBeCloseTo(NORTH)
    expect(camera.under({ x: 0, y: 400 }).y).toBeCloseTo(SOUTH)
    expect(camera.under({ x: 390, y: 0 }).x - camera.under({ x: 0, y: 0 }).x).toBeLessThan(TURN)
  })

  it('has the place that it goes to in its middle, at least as close as asked', () => {
    camera.go(SEOUL, 2.6)
    camera.step(Infinity)
    expect(camera.seen(SEOUL)).toEqual({ x: WIDTH / 2, y: HEIGHT / 2 })
    expect(edges().east - edges().west).toBeCloseTo(TURN / 2.6)
    camera.zoom(2)
    camera.step(Infinity)
    camera.go(SANTIAGO, 2.6)
    camera.step(Infinity)
    expect(edges().east - edges().west).toBeCloseTo(TURN / 5.2)
  })

  it('sees a place where it says that it is', () => {
    camera.go(SEOUL, 3)
    camera.step(Infinity)
    for (const place of [SEOUL, toPlane({ lat: 35.68, lon: 139.65 }), toPlane({ lat: 22.3, lon: 114.2 })]) {
      const { x, y } = camera.under(camera.seen(place))
      expect(shortWay(x - place.x)).toBeCloseTo(0)
      expect(y).toBeCloseTo(place.y)
    }
  })

  it('goes on across the 180th meridian instead of all the way back', () => {
    camera.go(SEOUL, 2)
    camera.step(Infinity)
    camera.go(SANTIAGO, 2)
    const views = travel()
    expect(views.length).toBeGreaterThan(20)
    views.reduce((before, view) => {
      expect(view.x).toBeGreaterThanOrEqual(before.x)
      return view
    })
    expect(camera.at.x).toBeCloseTo(SANTIAGO.x + TURN)
    expect(camera.seen(SANTIAGO).x).toBeCloseTo(WIDTH / 2)
  })

  it('goes quickly at first, and is there within two and a half seconds', () => {
    camera.go(SEOUL, 2)
    const views = travel()
    const step = (i: number) => views[i + 1].x - views[i].x
    expect(step(0)).toBeGreaterThan(4 * step(20))
    expect(views.length).toBeLessThan(150)
    expect(camera.step(1 / 60)).toBe(false)
  })

  it('comes nine times as close, and then says so', () => {
    camera.go(SEOUL, 1)
    camera.step(Infinity)
    camera.zoom(4)
    expect(camera.ends).toEqual({ near: false, far: false })
    camera.zoom(4)
    // Known at once: a button that has nothing left to do should not wait to say it.
    expect(camera.ends).toEqual({ near: true, far: false })
    camera.step(Infinity)
    expect(edges().east - edges().west).toBeCloseTo(TURN / 9)
    expect(camera.seen(SEOUL).x).toBeCloseTo(WIDTH / 2)
    camera.zoom(1 / 100)
    camera.step(Infinity)
    expect(edges().east - edges().west).toBeCloseTo(TURN)
    expect(camera.ends).toEqual({ near: false, far: true })
  })

  it('does not move when it is asked for more than that', () => {
    camera.go(SEOUL, 9)
    camera.step(Infinity)
    camera.zoomAt(3, { x: 100, y: 100 })
    camera.step(Infinity)
    expect(camera.seen(SEOUL).x).toBeCloseTo(WIDTH / 2)
    expect(camera.seen(SEOUL).y).toBeCloseTo(HEIGHT / 2)
  })

  it('zooms smoothly too, but does not take as long', () => {
    camera.go(SEOUL, 2)
    const flight = travel().length
    camera.zoom(1.8)
    const views = travel()
    expect(views.length).toBeGreaterThan(20)
    expect(views.length).toBeLessThan(flight / 1.5)
    views.reduce((before, view) => {
      expect(view.scale).toBeLessThanOrEqual(before.scale)
      return view
    })
  })

  it('brings a place near the end of the map to the middle once it is close enough', () => {
    camera.go(SANTIAGO, 1.6)
    camera.step(Infinity)
    expect(camera.seen(SANTIAGO).y).toBeGreaterThan(HEIGHT / 2 + 20)
    camera.zoom(4)
    travel()
    expect(camera.seen(SANTIAGO).y).toBeCloseTo(HEIGHT / 2)
    camera.zoom(1 / 100)
    travel()
    camera.fit(WIDTH, HEIGHT / 4)
    expect(camera.seen(SANTIAGO).y).toBeCloseTo(HEIGHT / 8)
  })

  it('stays where a hand has taken it when it zooms or changes its size', () => {
    camera.go(SEOUL, 3)
    camera.step(Infinity)
    camera.drag({ x: 700, y: 270 }, { x: 400, y: 270 })
    camera.zoom(2)
    travel()
    expect(camera.seen(SEOUL).x).toBeCloseTo(WIDTH / 2 - 600)
    camera.fit(WIDTH, 700)
    expect(camera.seen(SEOUL).x).toBeCloseTo(WIDTH / 2 - 600)
  })

  it('stays under a hand when the panel gets shorter or longer', () => {
    camera.go(SEOUL, 3)
    camera.step(Infinity)
    camera.stop()
    const here = { x: 200, y: 100 }
    const held = camera.under(here)
    for (const height of [HEIGHT + 40, HEIGHT - 60]) {
      camera.fit(WIDTH, height)
      expect(camera.under(here).x).toBeCloseTo(held.x)
      expect(camera.under(here).y).toBeCloseTo(held.y)
    }
    // A place that it went to stays in the middle instead.
    camera.go(SEOUL, 3)
    camera.step(Infinity)
    camera.fit(WIDTH, HEIGHT)
    expect(camera.seen(SEOUL).y).toBeCloseTo(HEIGHT / 2)
  })

  it.each([
    ['on a tall screen, which is full of the world at another height', 800, 800, () => {}],
    ['after the buttons have zoomed', WIDTH, HEIGHT, () => camera.zoom(1.8)],
    ['after they have zoomed as far as they go', WIDTH, HEIGHT, () => camera.zoom(1 / 100)],
  ])('stays there too %s', (_, width, height, act) => {
    camera.fit(width, height)
    camera.go(SEOUL, 3)
    camera.step(Infinity)
    camera.stop()
    act()
    camera.step(Infinity)
    const here = { x: 200, y: 100 }
    const held = camera.under(here)
    const { scale } = camera.at
    const closer = camera.held
    camera.fit(width, height - 60)
    expect(camera.at.scale).toBeCloseTo(scale, 10)
    // The page still scrolls under a finger, if it did before.
    expect(camera.held).toBe(closer)
    expect(camera.under(here).x).toBeCloseTo(held.x)
    expect(camera.under(here).y).toBeCloseTo(held.y)
  })

  it('does not jump when that happens on the way', () => {
    camera.go(SEOUL, 3)
    camera.step(Infinity)
    camera.push(400, 0)
    camera.step(0.05)
    const held = camera.under({ x: 200, y: 100 })
    camera.fit(WIDTH, HEIGHT - 60)
    expect(camera.under({ x: 200, y: 100 }).x).toBeCloseTo(held.x)
    expect(camera.under({ x: 200, y: 100 }).y).toBeCloseTo(held.y)
  })

  it('comes back to where a hand has left it, however far away it was', () => {
    camera.go(SANTIAGO, 6)
    camera.step(Infinity)
    camera.stop()
    camera.zoom(1 / 100)
    camera.step(Infinity)
    expect(camera.seen(SANTIAGO).y).toBeGreaterThan(HEIGHT / 2 + 20)
    camera.zoom(6)
    camera.step(Infinity)
    expect(camera.seen(SANTIAGO).y).toBeCloseTo(HEIGHT / 2)
  })

  it('goes on after a stop, unless something else has moved it since', () => {
    camera.go(SEOUL, 3)
    camera.step(0.1)
    const goOn = camera.stop()
    expect(camera.step(0.1)).toBe(false)
    goOn()
    expect(camera.step(0.1)).toBe(true)
    camera.step(Infinity)
    expect(camera.seen(SEOUL).x).toBeCloseTo(WIDTH / 2)

    camera.go(SANTIAGO, 3)
    camera.step(0.1)
    const late = camera.stop()
    camera.go(REYKJAVIK, 3)
    late()
    camera.step(Infinity)
    expect(camera.seen(REYKJAVIK).x).toBeCloseTo(WIDTH / 2)
  })

  it('holds a finger only after the reader has come closer by hand', () => {
    camera.go(SEOUL, 1.6)
    expect(camera.held).toBe(false)
    camera.go(SANTIAGO, 2.6)
    expect(camera.held).toBe(false)
    camera.fit(WIDTH * 1.5, HEIGHT)
    expect(camera.held).toBe(false)
    camera.zoom(1.8)
    expect(camera.held).toBe(true)
    camera.go(SEOUL, 2.6)
    expect(camera.held).toBe(true)
    camera.zoom(1 / 1.8)
    expect(camera.held).toBe(false)
  })

  it('holds none where all of the world is to be seen, whatever was asked for', () => {
    camera.go(SEOUL, 0.5)
    camera.step(Infinity)
    expect(camera.held).toBe(false)
  })

  it('never shows what lies beyond the ends of the map, not even on the way', () => {
    const inside = () => {
      expect(edges().north).toBeLessThanOrEqual(NORTH + 1e-9)
      expect(edges().south).toBeGreaterThanOrEqual(SOUTH - 1e-9)
    }
    for (const move of [
      () => camera.go(REYKJAVIK, 9),
      () => camera.zoom(1 / 20),
      () => camera.go(toPlane({ lat: -54.8, lon: -68.3 }), 6),
      () => camera.zoom(1 / 3),
      () => camera.go(toPlane({ lat: 78.2, lon: 15.6 }), 2),
      () => camera.drag({ x: 100, y: 0 }, { x: 100, y: 500 }),
      () => camera.push(0, 5000),
      () => camera.zoomAt(1 / 3, { x: 0, y: 0 }),
      () => camera.release({ x: 100, y: 9000 }),
    ]) {
      move()
      while (camera.step(1 / 60)) inside()
      inside()
    }
  })

  it('keeps its middle and how close it is when the open part changes its size', () => {
    camera.go(SEOUL, 3)
    camera.step(Infinity)
    camera.fit(900, 700)
    expect(camera.seen(SEOUL).x).toBeCloseTo(450)
    expect(camera.seen(SEOUL).y).toBeCloseTo(350)
    const wide = camera.under({ x: 900, y: 0 }).x - camera.under({ x: 0, y: 0 }).x
    const widest = Math.min(TURN / 900, (NORTH - SOUTH) / 700) * 900
    expect(wide).toBeCloseTo(widest / 3)
  })

  it.each([
    [0, 0, false],
    [WIDTH, -80, false],
    [0, 0, true],
    [WIDTH, -80, true],
  ])('is as it was after a time with nothing open (%i by %i, by hand: %s)', (width, height, left) => {
    camera.go(SEOUL, 3)
    camera.step(Infinity)
    if (left) camera.stop()
    const before = edges()
    camera.fit(width, height)
    camera.fit(WIDTH, HEIGHT)
    for (const side of ['west', 'north', 'east', 'south'] as const) {
      expect(edges()[side]).toBeCloseTo(before[side])
    }
  })
})
