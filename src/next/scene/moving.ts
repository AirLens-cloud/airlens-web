/**
 * A picture that moves: a canvas over its still, in the same place, which a shader draws from
 * that still, and then from a film that goes on from it.
 *
 * For a scene that shows no value. The landscapes that do are drawn by `scene.ts`.
 */
import { canFilm, openFilm, type Film } from './film'
import { startLoop } from './loop'
import { createPainter, sharpness, type Painter } from './painter'
import type { Frame } from './word'

export interface Moving {
  play(playing: boolean): void
  /** Whether there is anything of the film to see. It is not loaded before there is. Draws
      again either way. */
  film(seen: boolean): void
  /** There is something new to draw. */
  kick(): void
  destroy(): void
}

/** What the next frame is drawn with. */
interface Now {
  painter: Painter
  /** Where the picture is (CSS pixels), and how many pixels the canvas has for one of them. */
  frame: Frame
  scale: number
  /** Something that is measured has another size than for the frame before. */
  moved: boolean
  /** Seconds since the last frame, or `Infinity` where nothing may move: all is as it ends up. */
  dt: number
}

interface Plan {
  fragment: string
  /** Its shader knows it as `uPicture`. */
  still: HTMLImageElement
  /** More pictures, by the names that the shader has for them. */
  pictures: Record<string, string>
  /** Its first frame is the still: nothing jumps when it comes. */
  film: string
  /** What else `draw` takes measures from. */
  measured?: Element[]
  /** Gives the shader the rest. True while something is on its way. */
  draw(now: Now): boolean
}

/** `null` where there is no WebGL2. If the pictures or the graphics fail later the canvas goes,
    the still shows again, and `onLost` is called once. `onDrawn` is when the canvas comes. */
export function startMoving(
  host: HTMLElement,
  { fragment, still, pictures, film: src, measured = [], draw }: Plan,
  onLost: () => void,
  onDrawn?: () => void,
): Moving | null {
  const canvas = document.createElement('canvas')
  const painter = createPainter(canvas, fragment)
  if (!painter) return null

  let running = true
  let loaded = false
  let fits = false
  let playing = false
  let onScreen = true
  let filming = true
  let time = 0
  let scale = 1
  let frame: Frame = [0, 0, 1, 1]
  let film: Film | null = null

  /** Without a word it would go on where nobody sees it. */
  const playFilm = () => film?.play(filming && playing && onScreen && !document.hidden)

  function fit() {
    const place = host.getBoundingClientRect()
    scale = sharpness(place.width, place.height)
    canvas.width = Math.round(place.width * scale)
    canvas.height = Math.round(place.height * scale)
    const picture = still.getBoundingClientRect()
    frame = [picture.left - place.left, picture.top - place.top, picture.width, picture.height]
  }

  const loop = startLoop(
    host,
    (dt) => {
      if (!loaded) return 'still'
      const moved = !fits
      if (moved) fit()
      fits = true
      if (playing) {
        time += dt
        if (!film && filming && canFilm()) {
          film = openFilm(src, () => loop.kick())
          playFilm()
        }
      }
      const next = film?.next()
      if (next) painter.load('uPicture', next)
      painter.set('uSize', canvas.width, canvas.height)
      painter.set('uFrame', ...frame.map((value) => value * scale))
      painter.set('uTime', time)
      const busy = draw({ painter, frame, scale, moved, dt: playing ? dt : Infinity })
      painter.paint()
      if (!canvas.isConnected) {
        if (!playing) canvas.style.animation = 'none'
        host.append(canvas)
        onDrawn?.()
      }
      return busy ? 'moving' : playing ? 'drifting' : 'still'
    },
    (seen) => {
      onScreen = seen
      playFilm()
    },
  )
  document.addEventListener('visibilitychange', playFilm)

  const resizing = new ResizeObserver(() => {
    fits = false
    loop.kick()
  })
  for (const element of [host, ...measured]) resizing.observe(element)

  function destroy() {
    if (!running) return
    running = false
    loop.stop()
    film?.close()
    document.removeEventListener('visibilitychange', playFilm)
    resizing.disconnect()
    canvas.remove()
    painter!.release()
  }
  function lose() {
    if (!running) return
    destroy()
    onLost()
  }
  canvas.addEventListener('webglcontextlost', lose)

  const more = Object.entries(pictures).map(
    ([name, url]) => [name, Object.assign(new Image(), { src: url })] as const,
  )
  Promise.all([still, ...more.map(([, image]) => image)].map((image) => image.decode())).then(
    () => {
      if (!running) return
      painter.load('uPicture', still)
      for (const [name, image] of more) painter.load(name, image)
      loaded = true
      loop.kick()
    },
    lose,
  )

  return {
    play(next) {
      playing = next
      playFilm()
      loop.kick()
    },
    film(seen) {
      filming = seen
      playFilm()
      loop.kick()
    },
    kick: loop.kick,
    destroy,
  }
}
