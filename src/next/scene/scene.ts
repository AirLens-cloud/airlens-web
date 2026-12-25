import { evenLight } from './even'
import { canFilm, openFilm, type Film } from './film'
import { startLoop, type Pace } from './loop'
import { createPainter, isPhone, sharpness } from './painter'
import { loseFootage, PICTURES, type PictureName } from './pictures'
import { FRAGMENT } from './shader'
import { LIFTED, SkyState, type View } from './skyState'
import { Spring } from './spring'
import { drawWord, loadWordFont, type Frame } from './word'

export interface Scene {
  show(view: View): void
  play(playing: boolean): void
  destroy(): void
}

async function loadPicture(name: PictureName): Promise<HTMLImageElement[]> {
  const { src, depth } = PICTURES[name]
  const images = [src, depth].map((url) =>
    Object.assign(new Image(), { crossOrigin: 'anonymous', src: url }),
  )
  await Promise.all(images.map((image) => image.decode()))
  return images
}

/** What the canvas takes its measures from. */
interface Measures {
  /** The still picture: the canvas draws in the same place. */
  still: HTMLImageElement
  /** The text over the sky, in a parent that starts where the sky does: the name
      keeps to its column, below it. */
  text: HTMLElement
}

/** Between the text and the name (CSS pixels). */
const GAP = 20

/** The letters of a clock. */
const CLOCK = '0123456789:'

/** How far down to the hills the sky is left free above a clock. */
const ABOVE_CLOCK = 0.42

/**
 * Lays a canvas over the still picture in `host` and keeps drawing the view it
 * is given.
 *
 * The page does without it: this returns `null` where there is no WebGL2, and
 * calls `onLost` once if the pictures or the graphics fail later. The canvas is
 * then gone and the still shows again. Footage that fails is another matter: the
 * page then asks for the picture that stands in for it.
 */
export function startScene(
  host: HTMLElement,
  { still, text }: Measures,
  onLost: () => void,
): Scene | null {
  const canvas = document.createElement('canvas')
  const painter = createPainter(canvas, FRAGMENT)
  if (!painter) return null

  const state = new SkyState()
  /** `null` and `false` while they are on their way. */
  const pictures = new Map<PictureName, HTMLImageElement[] | null>()
  const words = new Map<string, boolean>()
  const drawn = document.createElement('canvas')
  const shown: { picture: PictureName | null; word: string; clock: boolean } = {
    picture: null,
    word: '',
    clock: false,
  }
  /** The picture that has its even light. */
  let evened: PictureName | null = null
  const pointer = { x: new Spring(0, 4), y: new Spring(0, 4) }
  let fits = false
  let scale = 1
  let frame: Frame = [0, 0, 1, 1]
  let wordFrame: Frame = [0, 0, 1, 1]
  /** Where the slices begin that the view is cut into. */
  let edges: number[] = []
  let playing = false
  let time = 0
  /** Of the picture that is shown, once that stands without its cover. */
  let film: Film | null = null
  let onScreen = true

  /** Without a word it would go on where nobody sees it. */
  const playFilm = () => film?.play(playing && onScreen && !document.hidden)

  /** Fits the canvas to the sky, and the picture into it. */
  function fit() {
    fits = true
    const sky = host.getBoundingClientRect()
    scale = sharpness(sky.width, sky.height)
    canvas.width = Math.round(sky.width * scale)
    canvas.height = Math.round(sky.height * scale)

    // The still jumps to the next picture. Until that one is in, the old one stays put.
    if (state.view!.picture === state.picture) {
      const picture = still.getBoundingClientRect()
      frame = [picture.left - sky.left, picture.top - sky.top, picture.width, picture.height]
    }
  }

  /** Writes the name into the room between the text and the hills. By the time a clock
      comes up there, the text has gone by. */
  function write() {
    const padding = parseFloat(getComputedStyle(text).paddingLeft)
    const ridge = frame[1] + PICTURES[state.picture!].ridge * frame[3]
    wordFrame = drawWord(
      drawn,
      state.word,
      {
        // Offsets, because the text scrolls and the sky does not.
        left: text.offsetLeft + padding,
        width: text.offsetWidth - padding * 2,
        top: state.moment.clock ? ridge * ABOVE_CLOCK : text.offsetTop + text.offsetHeight + GAP,
        ridge,
        centred: !isPhone(),
      },
      scale,
    )
    painter!.load('uWord', drawn)
  }

  function paint() {
    const place = ([left, top, width, height]: Frame, depth: number) =>
      [
        left - pointer.x.value * 8 * depth,
        top - pointer.y.value * 4 * depth,
        width,
        height,
      ].map((value) => value * scale)
    const { set } = painter!
    const { cut, hazes } = state
    const { light, sun, sunk, square = 0 } = state.moment
    const [left, top, width, height] = wordFrame
    set('uSize', canvas.width, canvas.height)
    set('uFrame', ...place(frame, 1))
    set('uWordFrame', ...place([left, top + sunk * height, width, height], 0.35))
    set('uRidge', PICTURES[state.picture!].ridge)
    set('uSunAt', PICTURES[state.picture!].sun)
    set('uPm25', hazes[0].value)
    const aside = state.view!.aside?.()
    set('uCover', aside === undefined ? state.cover.value : 1)
    set('uAside', (aside ?? 0) * scale * (1 - state.cover.value))
    const { pane } = state.view!
    set('uSteamed', pane ? 1 : 0)
    if (pane) painter!.fill('uWiped', pane.columns, pane.wiped)
    // Without a word there is no picture of one either.
    set('uInk', state.word ? state.ink.value : 0)
    set('uTime', time)
    set('uSway', Math.sin(time * 0.42))
    // The reader's place says how much of the light of each slice there is.
    set('uLight', cut && !state.view!.moment ? 1 : light)
    set('uSun', sun)
    set('uCut', cut ? 1 : 0)
    set('uEvened', cut?.even ? 1 : 0)
    set('uSquare', square * scale)
    if (cut) {
      const { slices } = cut
      const across = new Float32Array(canvas.width * 2)
      for (let x = 0, i = 0; x < canvas.width; x++) {
        // One that never was on the page has no edge, and none begins there. The page may
        // also still have more of them.
        while (i + 1 < slices.length && edges[i + 1] * scale <= x + 0.5) i++
        across[x * 2] = hazes[i].value
        across[x * 2 + 1] = slices[i].sun
      }
      painter!.fill('uAcross', canvas.width, across, 'pairs')
    }
    painter!.paint()
  }

  /** What has to be loaded to write the word of a view, whatever the hour. */
  const lettersOf = ({ word, moment }: View) => (moment ? word + CLOCK : word)

  function onFrame(dt: number): Pace {
    const { view } = state
    if (!view) return 'still'
    let moving = state.step(playing ? dt : Infinity, {
      picture: !!pictures.get(view.picture),
      word: !!words.get(lettersOf(view)),
    })
    if (!state.picture) return 'still'
    // Before that there is nothing behind it to be seen.
    if (state.cover.value < LIFTED && view.pane?.step(playing ? dt : Infinity)) moving = true
    const last = edges
    // The page may be done with these slices, or have others, while the view still goes
    // under its cover: they stay where they were.
    const here = state.cut?.edges() ?? []
    if (here.length === (state.cut?.slices.length ?? 0)) edges = here
    if (edges.some((edge, i) => edge !== last[i])) moving = true
    if (playing) {
      time += dt
      for (const spring of [pointer.x, pointer.y]) if (spring.step(dt)) moving = true
    }

    if (shown.picture !== state.picture) {
      const [picture, depth] = pictures.get(state.picture)!
      painter!.load('uPicture', picture)
      painter!.load('uDepth', depth)
      film?.close()
      film = null
    } else if (playing && !film && state.cover.value === 0 && canFilm()) {
      // By now the rest of the screen is there, which it would have held up.
      film = openFilm(PICTURES[state.picture].film, () => loop.kick())
      playFilm()
    }
    if (state.cut?.even && evened !== state.picture) {
      const [picture, depth] = pictures.get(state.picture)!
      painter!.load('uEven', evenLight(picture, depth))
      evened = state.picture
    }
    const next = film?.next()
    if (next) painter!.load('uPicture', next)
    const refit = !fits || shown.picture !== state.picture
    if (refit) fit()
    // The name has less room than the clock, which can be the same number.
    const clock = state.moment.clock !== null
    if (state.word && (refit || shown.word !== state.word || shown.clock !== clock)) write()
    paint()
    if (!shown.picture) {
      if (!playing) canvas.style.animation = 'none'
      host.append(canvas)
    }
    shown.picture = state.picture
    shown.word = state.word
    shown.clock = clock
    return moving ? 'moving' : playing ? 'drifting' : 'still'
  }

  const loop = startLoop(host, onFrame, (seen) => {
    onScreen = seen
    playFilm()
  })
  document.addEventListener('visibilitychange', playFilm)

  const resizing = new ResizeObserver(() => {
    fits = false
    loop.kick()
  })
  resizing.observe(host)
  resizing.observe(text)

  function onPointerMove(event: PointerEvent) {
    // Whoever wipes a window wants to see that, also while the scene is paused.
    if (state.view?.pane) loop.kick()
    if (!playing || event.pointerType !== 'mouse') return
    pointer.x.target = event.clientX / window.innerWidth - 0.5
    pointer.y.target = event.clientY / window.innerHeight - 0.5
    loop.kick()
  }
  window.addEventListener('pointermove', onPointerMove, { passive: true })

  /** Scrolling is what moves the day ahead on, also while the scene is paused. */
  function onScroll() {
    if (state.view?.moment) loop.kick()
  }
  window.addEventListener('scroll', onScroll, { passive: true })

  let running = true
  function destroy() {
    if (!running) return
    running = false
    loop.stop()
    film?.close()
    document.removeEventListener('visibilitychange', playFilm)
    resizing.disconnect()
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('scroll', onScroll)
    canvas.remove()
    painter!.release()
  }
  function lose() {
    if (!running) return
    destroy()
    onLost()
  }
  canvas.addEventListener('webglcontextlost', lose)

  return {
    show(view) {
      state.view = view
      const { picture } = view
      if (!pictures.has(picture)) {
        pictures.set(picture, null)
        loadPicture(picture).then(
          (images) => {
            pictures.set(picture, images)
            loop.kick()
          },
          () => {
            // The reader may have moved on to a city with another one.
            if (!loseFootage(picture) && state.view!.picture === picture) lose()
            else pictures.delete(picture)
          },
        )
      }
      const letters = lettersOf(view)
      if (!words.has(letters)) {
        words.set(letters, false)
        void loadWordFont(letters, () => {
          words.set(letters, true)
          // It may be up there already, in another font.
          shown.word = ''
          loop.kick()
        })
      }
      loop.kick()
    },
    play(next) {
      playing = next
      playFilm()
      loop.kick()
    },
    destroy,
  }
}
