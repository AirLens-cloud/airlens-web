import { BP, maxWidthQuery } from '../../lib/breakpoints'
import { startLoop, type Pace } from './loop'
import { createPainter } from './painter'
import { PICTURES, type PictureName } from './pictures'
import { FRAGMENT } from './shader'
import { SkyState, type View } from './skyState'
import { Spring } from './spring'
import { drawWord, loadWordFont, type Frame } from './word'

export interface Scene {
  show(view: View): void
  play(playing: boolean): void
  destroy(): void
}

async function loadPicture(name: PictureName): Promise<HTMLImageElement[]> {
  const { src, depth } = PICTURES[name]
  const images = [src, depth].map((url) => Object.assign(new Image(), { src: url }))
  await Promise.all(images.map((image) => image.decode()))
  return images
}

/** What the canvas takes its measures from. */
interface Measures {
  /** The still picture: the canvas draws in the same place. */
  still: HTMLImageElement
  /** The text over the sky: the name keeps to its column, below it. */
  text: HTMLElement
}

/** Between the text and the name (CSS pixels). */
const GAP = 20

/** The pictures have two million pixels: on a big screen, more of them only cost. */
const MOST_PIXELS = 4e6

/**
 * Lays a canvas over the still picture in `host` and keeps drawing the view it
 * is given.
 *
 * The page does without it: this returns `null` where there is no WebGL2, and
 * calls `onLost` once if the pictures or the graphics fail later. The canvas is
 * then gone and the still shows again.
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
  const letters = document.createElement('canvas')
  const shown: { picture: PictureName | null; word: string } = { picture: null, word: '' }
  const pointer = { x: new Spring(0, 4), y: new Spring(0, 4) }
  let fits = false
  let scale = 1
  let frame: Frame = [0, 0, 1, 1]
  let wordFrame: Frame = [0, 0, 1, 1]
  let playing = false
  let time = 0

  /** Fits the canvas to the sky, and the picture and the name into it. */
  function layOut() {
    fits = true
    const sky = host.getBoundingClientRect()
    // As the CSS asks it: a scrollbar counts there, but not in the width of the sky.
    const phone = window.matchMedia(maxWidthQuery(BP.LG)).matches
    scale = Math.min(
      window.devicePixelRatio,
      phone ? 2 : 1.5,
      Math.sqrt(MOST_PIXELS / (sky.width * sky.height)),
    )
    canvas.width = Math.round(sky.width * scale)
    canvas.height = Math.round(sky.height * scale)

    // The still jumps to the next picture. Until that one is in, the old one stays put.
    if (state.view!.picture === state.picture) {
      const picture = still.getBoundingClientRect()
      frame = [picture.left - sky.left, picture.top - sky.top, picture.width, picture.height]
    }
    if (!state.word) return
    const column = text.getBoundingClientRect()
    const padding = parseFloat(getComputedStyle(text).paddingLeft)
    wordFrame = drawWord(
      letters,
      state.word,
      {
        left: column.left - sky.left + padding,
        width: column.width - padding * 2,
        top: column.bottom - sky.top + GAP,
        ridge: frame[1] + PICTURES[state.picture!].ridge * frame[3],
        centred: !phone,
      },
      scale,
    )
    painter!.load('uWord', letters)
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
    set('uSize', canvas.width, canvas.height)
    set('uFrame', ...place(frame, 1))
    set('uWordFrame', ...place(wordFrame, 0.35))
    set('uRidge', PICTURES[state.picture!].ridge)
    set('uPm25', state.haze.value)
    set('uCover', state.cover.value)
    set('uInk', state.ink.value)
    set('uTime', time)
    set('uSway', Math.sin(time * 0.42))
    painter!.paint()
  }

  function onFrame(dt: number): Pace {
    const { view } = state
    if (!view) return 'still'
    let moving = state.step(playing ? dt : Infinity, {
      picture: !!pictures.get(view.picture),
      word: !!words.get(view.word),
    })
    if (!state.picture) return 'still'
    if (playing) {
      time += dt
      for (const spring of [pointer.x, pointer.y]) if (spring.step(dt)) moving = true
    }

    if (shown.picture !== state.picture) {
      const [picture, depth] = pictures.get(state.picture)!
      painter!.load('uPicture', picture)
      painter!.load('uDepth', depth)
    }
    if (!fits || shown.picture !== state.picture || shown.word !== state.word) layOut()
    paint()
    if (!shown.picture) {
      if (!playing) canvas.style.animation = 'none'
      host.append(canvas)
    }
    shown.picture = state.picture
    shown.word = state.word
    return moving ? 'moving' : playing ? 'drifting' : 'still'
  }

  const loop = startLoop(host, onFrame)

  const resizing = new ResizeObserver(() => {
    fits = false
    loop.kick()
  })
  resizing.observe(host)
  resizing.observe(text)

  function onPointerMove(event: PointerEvent) {
    if (!playing || event.pointerType !== 'mouse') return
    pointer.x.target = event.clientX / window.innerWidth - 0.5
    pointer.y.target = event.clientY / window.innerHeight - 0.5
    loop.kick()
  }
  window.addEventListener('pointermove', onPointerMove, { passive: true })

  let running = true
  function destroy() {
    if (!running) return
    running = false
    loop.stop()
    resizing.disconnect()
    window.removeEventListener('pointermove', onPointerMove)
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
            if (state.view!.picture === picture) lose()
            else pictures.delete(picture)
          },
        )
      }
      if (!words.has(view.word)) {
        words.set(view.word, false)
        void loadWordFont(view.word).then(() => {
          words.set(view.word, true)
          loop.kick()
        })
      }
      loop.kick()
    },
    play(next) {
      playing = next
      loop.kick()
    },
    destroy,
  }
}
