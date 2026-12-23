import type { PictureName } from './pictures'
import { Spring } from './spring'

/** What a screen asks the sky to show. */
export interface View {
  picture: PictureName
  /** The big name standing behind the hills. */
  word: string
  /** The value the haze is drawn from; `null` while there is none. */
  pm25: number | null
}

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
 * faded.
 */
export class SkyState {
  view: View | null = null
  picture: PictureName | null = null
  word = ''
  readonly haze = new Spring(CLEAR, 1.5)
  readonly cover = new Spring(1, 2.2)
  readonly ink = new Spring(0, 3)
  private seen = false

  /**
   * Moves on by `dt` seconds, or straight to the end with `Infinity`. `ready`
   * says whether the picture and the name asked for have loaded. True while
   * something is still moving.
   */
  step(dt: number, ready: { picture: boolean; word: boolean }): boolean {
    if (!this.view) return false
    const { picture, word, pm25 } = this.view
    const { haze, cover, ink } = this
    const atOnce = dt === Infinity

    if (ready.picture && (atOnce || cover.value > COVERED)) this.picture = picture
    if (ready.word && (atOnce || ink.value < 1 - COVERED)) this.word = word
    cover.target = pm25 === null || this.picture !== picture ? 1 : 0
    ink.target = this.word === word ? 1 : 0

    if (pm25 !== null) {
      if (atOnce || cover.value < LIFTED) this.seen = true
      if (this.seen) {
        haze.target = pm25
        if (cover.value > COVERED) haze.value = pm25 // nobody sees it move
      }
    }
    return [haze.step(dt), cover.step(dt), ink.step(dt)].includes(true)
  }
}
