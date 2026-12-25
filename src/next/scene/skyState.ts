import type { PictureName } from './pictures'
import { Spring } from './spring'

/** What a screen asks the sky to show. */
export interface View {
  picture: PictureName
  /** The big name standing behind the hills. */
  word: string
  /** The value the haze is drawn from; `null` while there is none. */
  pm25: number | null
  /** Where the reader is in the day ahead. Asked before every frame. */
  moment?: () => Moment | null
  /** Slices side by side, instead of one air and one light for the whole view. */
  cut?: Cut
  /** The cover is drawn aside, and stays from here on (CSS pixels into the sky). Without this it
      goes. Asked before every frame. */
  aside?: () => number
  /** The cover is the steam on a window, and only gone where that has been wiped. */
  pane?: Pane
}

/** What has been wiped of a steamed window. */
export interface Pane {
  columns: number
  /** Row by row from the top left: 0 for steam, and clear for sure from 1 on. */
  wiped: Float32Array
  /** Moves on by `dt` seconds, or straight to the end with `Infinity`. True while more is to be
      wiped at once. */
  step(dt: number): boolean
}

/** A view cut into slices, from left to right: hours, years, countries. */
export interface Cut {
  /** What these are slices of: those of something else come in under the cover. */
  of: string
  /** Read before every frame: they may go by where the reader is. */
  slices: { pm25: number; sun: number }[]
  /** They are to be compared by their haze: the picture gets the same light all across. */
  even?: boolean
  /** Where each of them begins (CSS pixels into the sky). Asked before every frame. */
  edges: () => number[]
}

/** What the sky shows as far as the reader has scrolled: an hour of the day ahead, a step. */
export interface Moment {
  /** From 0, the picture as it was taken, to 1, the light and the air of the hour. */
  light: number
  /** The height of the sun (degrees). */
  sun: number
  pm25: number
  /** The time that stands behind the hills instead of the name, once it does. */
  clock: string | null
  /** How far the word has sunk behind the hills, 0 to 1. */
  sunk: number
  /** The side of the squares of one colour that the picture is seen in (CSS pixels), or 0. */
  square?: number
}

const NOW: Moment = { light: 0, sun: 90, pm25: 0, clock: null, sunk: 0 }

/** A cover this thick hides a change of picture. */
const COVERED = 0.98
/** Once this little is left of the first cover, the haze starts to come in. */
export const LIFTED = 0.3
/** Air as clear as it gets, where the haze comes in from on the first visit. */
const CLEAR = 2

/**
 * What the canvas shows, on its way to what the screen asked for.
 *
 * With no value the sky is covered: a clear view would read as clean air. A new
 * picture is swapped in behind the cover, and a new name once the old one has
 * faded. The light of the day ahead and the word that sinks into the hills follow
 * the reader's scrolling at once.
 */
export class SkyState {
  view: View | null = null
  picture: PictureName | null = null
  /** What stands behind the hills now: the clock of the moment, or else the name. */
  word = ''
  moment = NOW
  cut: Cut | undefined
  /** One for the whole view, or one for each slice it is cut into. */
  readonly hazes = [new Spring(CLEAR, 1.5)]
  readonly cover = new Spring(1, 2.2)
  readonly ink = new Spring(0, 3)
  private seen = false

  /**
   * Moves on by `dt` seconds, or straight to the end with `Infinity`. `ready`
   * says whether the picture and the letters asked for have loaded. True while
   * something is still moving.
   */
  step(dt: number, ready: { picture: boolean; word: boolean }): boolean {
    if (!this.view) return false
    const { picture, word, pm25, cut } = this.view
    const { hazes, cover, ink, moment: last } = this
    const moment = this.view.moment?.() ?? NOW
    this.moment = moment
    const wanted = moment.clock ?? word
    const atOnce = dt === Infinity
    const hidden = atOnce || cover.value > COVERED

    if (ready.picture && hidden) this.picture = picture
    if (this.picture === picture && (hidden || this.cut?.of === cut?.of)) this.cut = cut
    // A clock does not fade from one hour to the next, and it takes the name's
    // place, or gives it back, out of sight.
    const swap = atOnce || last.clock !== null || moment.clock !== null
    if (ready.word && (swap || ink.value < 1 - COVERED)) this.word = wanted
    cover.target = pm25 === null || this.picture !== picture || this.cut !== cut ? 1 : 0
    ink.target = this.word === wanted ? 1 : 0

    if (pm25 !== null) {
      if (atOnce || cover.value < LIFTED) this.seen = true
      const air = this.cut?.slices.map((slice) => slice.pm25) ?? [
        pm25 + (moment.pm25 - pm25) * moment.light,
      ]
      air.forEach((value, i) => {
        const haze = (hazes[i] ??= new Spring(CLEAR, hazes[0].speed))
        if (!this.seen) return
        haze.target = value
        if (cover.value > COVERED) haze.value = value // nobody sees it move
      })
    }
    const scrolled = (['light', 'sun', 'sunk', 'square'] as const).some(
      (part) => moment[part] !== last[part],
    )
    // The haze keeps up with a reader who scrolls from hour to hour, and with one who tries a
    // number, which stands there as a clock does.
    const hurry = moment.clock === null ? moment.light : 1
    const drawn = hazes.map((haze) => haze.step(dt * (1 + hurry)))
    return [...drawn, cover.step(dt), ink.step(dt), scrolled].includes(true)
  }
}
