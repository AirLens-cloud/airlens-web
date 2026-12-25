/** The big name behind the hills: where it goes, and a picture of it. */
import { moreLetters } from '../lib/letters'

/** Left, top, width and height in CSS pixels. */
export type Frame = [left: number, top: number, width: number, height: number]

/** The part of the sky the name can have. */
export interface Room {
  left: number
  width: number
  /** Below the text over the sky. */
  top: number
  /** The skyline. */
  ridge: number
  centred: boolean
}

/** What a word covers when it is set at a size of one pixel. */
export interface Ink {
  width: number
  /** Above and below the line it is written on. */
  ascent: number
  descent: number
}

/** Any smaller, and the name is a smudge on the ridge (CSS pixels). */
const SMALLEST = 24

/** As large as the room allows, with its foot behind the hills. */
export function placeWord(word: string, ink: Ink, room: Room) {
  // Latin letters may stand knee-deep. A Korean syllable carries a consonant at
  // its foot and turns into another one without it, so only its edge is hidden.
  const sink = /[가-힣]/.test(word) ? 0.05 - ink.descent : 0.13
  const largest = Math.min((room.ridge - room.top) / (ink.ascent - sink), room.width / ink.width)
  const size = largest < SMALLEST ? 0 : largest
  return {
    size,
    left: room.left + (room.centred ? (room.width - ink.width * size) / 2 : 0),
    baseline: room.ridge + size * sink,
  }
}

const font = (size: number) =>
  `700 ${size}px "Wanted Sans Variable", "First letters", system-ui, sans-serif`

/** One that is not in the first piece of the font. Every page has that at once (styles/base.css). */
const OTHER = /[^ -ÿ\u2000-\u209f]/

/** The longest that a name waits for its letters (ms). A line can stall without an error. */
const PATIENCE_MS = 15_000

/**
 * Korean comes in many small font files: this fetches the ones `word` needs, and has it drawn. If
 * they take too long it is drawn in the system font, and once more when they come.
 */
export async function loadWordFont(word: string, draw: () => void): Promise<void> {
  const late = setTimeout(draw, PATIENCE_MS)
  try {
    if (OTHER.test(word)) await moreLetters()
    await document.fonts.load(font(100), word)
  } catch {
    // There are none to come: the system font it is.
  }
  clearTimeout(late)
  draw()
}

/** Draws `word` on `canvas` at `scale` pixels per CSS pixel; returns where it goes. */
export function drawWord(canvas: HTMLCanvasElement, word: string, room: Room, scale: number): Frame {
  const pen = canvas.getContext('2d')!
  const setFont = (size: number) => {
    pen.font = font(size)
    pen.letterSpacing = `${size * -0.04}px`
  }
  setFont(100)
  const ink = pen.measureText(word)
  const { size, left, baseline } = placeWord(
    word,
    {
      width: ink.width / 100,
      ascent: ink.actualBoundingBoxAscent / 100,
      descent: ink.actualBoundingBoxDescent / 100,
    },
    room,
  )

  const margin = size * 0.08
  const above = (size * ink.actualBoundingBoxAscent) / 100 + margin
  const width = (size * ink.width) / 100 + margin * 2
  const height = above + (size * ink.actualBoundingBoxDescent) / 100 + margin
  // Setting the size also wipes the canvas and its settings.
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  pen.scale(scale, scale)
  setFont(size)
  pen.fillText(word, margin, above)
  return [left - margin, baseline - above, width, height]
}
