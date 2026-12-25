/** The steam on a window: the screen wipes it once itself, and the reader wherever they like. */
import { ease } from '../lib/ease'
import type { Pane } from '../scene/skyState'

/** Its cells. That they are cells does not show: the steam itself is less even. */
const COLUMNS = 192
const ROWS = 120

/** The screen wipes there, back and there again. */
const STROKES = 3
const SECONDS = 1.9
/** How often it touches the window on the way. */
const TOUCHES = 150

/** After this long a third of what the reader wiped is left (s). */
const LASTS = 4.5
/** Two moves further apart than this are not of one stroke (ms). */
const PAUSE = 220

/** The window, in CSS pixels, and between which heights nothing stands on it. */
export interface Room {
  width: number
  height: number
  top: number
  bottom: number
}

/** Where the screen's own hand is after a share of the way, and how far it reaches. */
function handAt(share: number, { width, top, bottom }: Room) {
  const room = bottom - top
  const reach = room * 0.265
  const stroke = Math.min(STROKES - 1, Math.floor(share * STROKES))
  const along = ease(0, 1, share * STROKES - stroke)
  const across = stroke % 2 ? 1 - along : along
  // An arm goes in an arch.
  const arch = room * 0.1 * Math.sin(Math.PI * across)
  return {
    x: width * (0.13 + 0.74 * across),
    y: top + reach + ((room - reach * 2) * stroke) / (STROKES - 1) - arch,
    reach,
  }
}

export class Steam implements Pane {
  readonly columns = COLUMNS
  readonly wiped = new Float32Array(COLUMNS * ROWS)
  /** What the screen has wiped stays clear. What the reader has steams over again. */
  private readonly stays = new Float32Array(COLUMNS * ROWS)
  private readonly fades = new Float32Array(COLUMNS * ROWS)
  private room: Room | null = null
  private seconds = 0
  private touched = 0
  private last: { x: number; y: number; at: number } | null = null
  private rubbed = false

  /** The window has another size. What the screen has wiped of it is wiped anew. */
  fit(room: Room) {
    this.room = room
    this.touched = 0
    this.stays.fill(0)
    this.wipe()
  }

  step(dt: number): boolean {
    this.seconds = Math.min(SECONDS, this.seconds + dt)
    this.wipe()
    const { stays, fades, wiped, rubbed } = this
    // Nothing goes on by itself while the reader has paused the motion.
    const left = dt === Infinity ? 1 : Math.exp(-dt / LASTS)
    for (let i = 0; i < wiped.length; i++) {
      fades[i] = fades[i] < 0.03 ? 0 : fades[i] * left
      wiped[i] = Math.max(stays[i], fades[i])
    }
    this.rubbed = false
    return rubbed || this.seconds < SECONDS
  }

  /** The reader's hand is at a place, at a time (ms). */
  rub(x: number, y: number, at: number) {
    if (!this.room) return
    const from = this.last && at - this.last.at < PAUSE ? this.last : { x, y }
    const reach = this.room.height * (this.room.width > 768 ? 0.115 : 0.075)
    const steps = Math.ceil(Math.hypot(x - from.x, y - from.y) / 24) || 1
    for (let i = 1; i <= steps; i++) {
      const [ahead, down] = [((x - from.x) * i) / steps, ((y - from.y) * i) / steps]
      this.touch(this.fades, from.x + ahead, from.y + down, reach, 1.2)
    }
    this.last = { x, y, at }
    this.rubbed = true
  }

  /** The hand leaves the window: the next stroke begins elsewhere. */
  lift() {
    this.last = null
  }

  private wipe() {
    if (!this.room) return
    const until = Math.floor((this.seconds / SECONDS) * TOUCHES)
    for (; this.touched < until; this.touched++) {
      const { x, y, reach } = handAt(this.touched / (TOUCHES - 1), this.room)
      this.touch(this.stays, x, y, reach, 1.05)
    }
  }

  /** Clears a round place, less towards its edge. */
  private touch(on: Float32Array, x: number, y: number, reach: number, clear: number) {
    const [wide, high] = [this.room!.width / COLUMNS, this.room!.height / ROWS]
    const left = Math.max(0, Math.floor((x - reach) / wide))
    const right = Math.min(COLUMNS, Math.ceil((x + reach) / wide))
    const above = Math.max(0, Math.floor((y - reach) / high))
    const below = Math.min(ROWS, Math.ceil((y + reach) / high))
    for (let row = above; row < below; row++) {
      for (let column = left; column < right; column++) {
        const away = Math.hypot((column + 0.5) * wide - x, (row + 0.5) * high - y) / reach
        const i = row * COLUMNS + column
        on[i] = Math.max(on[i], clear * Math.min(1, (1 - away) * 1.9))
      }
    }
  }
}
