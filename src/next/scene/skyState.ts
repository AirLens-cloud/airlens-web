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
}

/** An hour of the day ahead, as far as the reader has scrolled to it. */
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
}

const NOW: Moment = { light: 0, sun: 90, pm25: 0, clock: null, sunk: 0 }

/** A cover this thick hides a change of picture. */
const COVERED = 0.98
/** Once this little is left of the first cover, the haze starts to come in. */
const LIFTED = 0.3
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
  word = ''
  moment = NOW
  readonly haze = new Spring(CLEAR, 1.5)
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
    const { picture, word, pm25 } = this.view
    const { haze, cover, ink, moment: last } = this
    const moment = this.view.moment?.() ?? NOW
    this.moment = moment
    const wanted = moment.clock ?? word
    const atOnce = dt === Infinity

    if (ready.picture && (atOnce || cover.value > COVERED)) this.picture = picture
    // A clock does not fade from one hour to the next, and it takes the name's
    // place, or gives it back, out of sight.
    const cut = atOnce || last.clock !== null || moment.clock !== null
    if (ready.word && (cut || ink.value < 1 - COVERED)) this.word = wanted
    cover.target = pm25 === null || this.picture !== picture ? 1 : 0
    ink.target = this.word === wanted ? 1 : 0

    if (pm25 !== null) {
      if (atOnce || cover.value < LIFTED) this.seen = true
      if (this.seen) {
        haze.target = pm25 + (moment.pm25 - pm25) * moment.light
        if (cover.value > COVERED) haze.value = haze.target // nobody sees it move
      }
    }
    const scrolled = moment.light !== last.light || moment.sunk !== last.sunk || moment.sun !== last.sun
    // The haze keeps up with a reader who scrolls from hour to hour.
    return [haze.step(dt * (1 + moment.light)), cover.step(dt), ink.step(dt), scrolled].includes(true)
  }
}
