/**
 * What part of the world the map shows. Its plane is Mercator's, in radians: `x` east
 * of Greenwich, `y` north of the equator. The world goes round, so `x` has no end.
 */
import type { Spot } from '../lib/analysis'

/** On the plane, or in CSS pixels from the top left corner of the map. */
export interface Point {
  x: number
  y: number
}

const RAD = Math.PI / 180
export const TURN = 2 * Math.PI

/** The same way round the world, by the short side. */
export const shortWay = (x: number) => x - TURN * Math.round(x / TURN)

export const toPlane = ({ lat, lon }: Spot): Point => ({
  x: lon * RAD,
  y: Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2)),
})

export const toSpot = ({ x, y }: Point): Spot => ({
  lat: (2 * Math.atan(Math.exp(y)) - Math.PI / 2) / RAD,
  lon: shortWay(x) / RAD,
})

/** The map ends a little before the values do. */
const NORTH = toPlane({ lat: 82.4, lon: 0 }).y
const SOUTH = toPlane({ lat: -57.5, lon: 0 }).y

/** How much closer it gets than the view that is full of the world. */
const CLOSEST = 9

/** How quickly it zooms, and how softly it lands on another place (see `Spring`). */
const ZOOMING = 9
const LANDING = 4.5

interface View extends Point {
  /** How many radians one CSS pixel is wide. */
  scale: number
}

const within = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high)

export class Camera {
  /** What is in the middle of the open part of the map, which the panel does not cover. */
  at: View = { x: 0, y: 0, scale: 1 }
  private target = this.at
  /** What it would show if the map had no ends. */
  private aim = this.at
  /** A hand has left it like this: no place has to be in the middle any more. */
  private left = false
  private speed = LANDING
  private open: Point = { x: 0, y: 0 }
  private widest = 1
  /** How close it was to come to the last place. */
  private asked = 1

  /** The open part has this size now. It can be none: large text makes a large panel. */
  fit(width: number, height: number): void {
    const { at, target, aim, open } = this
    this.open = { x: Math.max(width, 1), y: Math.max(height, 1) }
    const widest = Math.min(TURN / this.open.x, (NORTH - SOUTH) / this.open.y)
    const grown = widest / this.widest
    this.widest = widest
    const lower = (open.y - this.open.y) / 2
    // A place stays in the middle, and the view as full of the world. What a hand has left
    // does not move at all: only the panel below it grows and shrinks.
    const fitted = ({ x, y, scale }: View): View =>
      this.left ? { x, y: y + lower * scale, scale } : { x, y, scale: scale * grown }
    // Nor has the reader come any closer by that.
    if (this.left) this.asked *= grown
    this.aim = fitted(aim)
    this.target = this.keep(this.aim)
    this.at = at === target ? this.target : this.keep(fitted(at))
  }

  /** From 1, a view full of the world, to 9. */
  private get zoomed(): number {
    return this.widest / this.target.scale
  }

  /** The reader has come closer than that. Until then a finger that goes up or down scrolls
      the page, which would otherwise be stuck on the map. */
  get held(): boolean {
    return this.zoomed > Math.max(this.asked, 1) * 1.001
  }

  get middle(): Point {
    return { x: this.open.x / 2, y: this.open.y / 2 }
  }

  /** Is as near, or as far, as it can be. */
  get ends(): { near: boolean; far: boolean } {
    return { near: this.zoomed > CLOSEST * 0.999, far: this.zoomed < 1.001 }
  }

  /** The point of the plane that is seen here. */
  under({ x, y }: Point): Point {
    const { at, open } = this
    return { x: at.x + (x - open.x / 2) * at.scale, y: at.y - (y - open.y / 2) * at.scale }
  }

  /** Where a point of the plane is seen, in its copy that is closest to the middle. */
  seen({ x, y }: Point): Point {
    const { at, open } = this
    return {
      x: open.x / 2 + shortWay(x - at.x) / at.scale,
      y: open.y / 2 - (y - at.y) / at.scale,
    }
  }

  /** Goes to a point of the plane, and at least this close. */
  go({ x, y }: Point, zoomed: number): void {
    const scale = this.widest / Math.max(zoomed, this.zoomed)
    this.aim = { x: this.at.x + shortWay(x - this.at.x), y, scale }
    this.target = this.keep(this.aim)
    this.left = false
    this.speed = LANDING
    this.asked = zoomed
  }

  /** Comes closer to where it went last, or where a hand has left it, or goes away from there. */
  zoom(by: number): void {
    this.target = this.keep({ ...this.aim, scale: this.target.scale / by })
    this.aim = { ...this.aim, scale: this.target.scale }
    this.speed = ZOOMING
  }

  /** Comes closer, or goes away, and what is seen at this point stays there. */
  zoomAt(by: number, point: Point): void {
    this.head(this.holding(this.under(point), point, this.target.scale / by), ZOOMING)
  }

  /** Goes along with a hand, and comes `by` times as close. */
  drag(from: Point, to: Point, by = 1): void {
    this.at = this.holding(this.under(from), to, this.at.scale / by)
    this.stop()
  }

  /** Goes this many pixels to the right and down. */
  push(x: number, y: number, speed = ZOOMING): void {
    const { target } = this
    const pushed = { x: target.x + x * target.scale, y: target.y - y * target.scale }
    this.head(this.keep({ ...pushed, scale: target.scale }), speed)
  }

  /** A hand has let go of it at this speed (px a second): it glides to a halt. */
  release({ x, y }: Point): void {
    this.push(-x / LANDING, -y / LANDING, LANDING)
  }

  /** Stops where it is. What this returns sends it on, unless it was moved meanwhile. */
  stop(): () => void {
    const { at, target, aim, left, speed } = this
    this.head(at, LANDING)
    return () => {
      if (this.target === at) Object.assign(this, { target, aim, left, speed })
    }
  }

  /** Moves on by `dt` seconds, or all the way with `Infinity`. False once it is there. */
  step(dt: number): boolean {
    const { at, target } = this
    if (at === target) return false
    const share = 1 - Math.exp(-this.speed * dt)
    const next = {
      x: at.x + (target.x - at.x) * share,
      y: at.y + (target.y - at.y) * share,
      scale: at.scale + (target.scale - at.scale) * share,
    }
    const left =
      Math.hypot(next.x - target.x, next.y - target.y) +
      Math.abs(next.scale - target.scale) * Math.max(this.open.x, this.open.y)
    const arrived = left < next.scale / 4
    this.at = arrived ? target : next
    return !arrived
  }

  /** From here on it stays with this view, and not with the last place. */
  private head(target: View, speed: number): void {
    this.target = target
    this.aim = target
    this.left = true
    this.speed = speed
  }

  /** The view at this scale that has a point of the plane here. */
  private holding(held: Point, { x, y }: Point, wanted: number): View {
    const { scale } = this.keep({ ...held, scale: wanted })
    const { middle } = this
    return this.keep({
      x: held.x - (x - middle.x) * scale,
      y: held.y + (y - middle.y) * scale,
      scale,
    })
  }

  /** The closest to this view that shows nothing beyond the ends of the map. */
  private keep({ x, y, scale }: View): View {
    const kept = within(scale, this.widest / CLOSEST, this.widest)
    const half = (this.open.y / 2) * kept
    return { x, y: within(y, SOUTH + half, NORTH - half), scale: kept }
  }
}
