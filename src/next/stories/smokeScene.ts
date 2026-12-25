/** Smoke that drifts over wooded hills, with a word standing in it. */
import { startMoving, type Moving } from '../scene/moving'
import { Spring } from '../scene/spring'
import { drawWord, loadWordFont, type Frame } from '../scene/word'
import { SMOKE, SMOKE_FILM, SMOKE_PICTURES } from './smokeShader'

/** How far down the picture the word stands, 0 to 1. */
const FOOT = 0.56
/** Between the text above and the word (CSS pixels). */
const GAP = 20

/**
 * The smoke, and a word that is hidden where that is bright and where the ground is dark. At
 * the start it is the still, so that the canvas can lie down on that unseen.
 */
const FRAGMENT = `#version 300 es
precision highp float;

in vec2 uv;
out vec4 color;

${SMOKE}
uniform sampler2D uWord;
uniform vec2 uSize;               // the canvas, in its own pixels
uniform vec4 uFrame, uWordFrame;  // left, top, width, height in the same pixels
uniform float uInk;

void main() {
  vec2 px = uv * uSize;
  vec2 at = (px - uFrame.xy) / uFrame.zw;
  vec3 c = smokeAt(at);

  vec2 letter = (px - uWordFrame.xy) / uWordFrame.zw;
  if (letter == clamp(letter, 0., 1.)) {
    float bright = dot(c, vec3(.3333));
    // The sky above stays calm.
    float low = smoothstep(.24, .56, at.y);
    float wisps = clouds(vec2(at.x * 4.2 - uTime * .075, at.y * 6. + uTime * .05));
    float hidden = max(
      max(
        smoothstep(.735, .865, bright) * mix(.35, 1., low),
        1. - smoothstep(.44, .6, bright)
      ),
      smoothstep(.42, .7, wisps) * low * .82
    );
    // It comes out of the smoke where that is thin first.
    float out_ = smoothstep(wisps * .7, wisps * .7 + .3, uInk);
    float ink = texture(uWord, letter).a * (1. - hidden) * out_;
    c = mix(c, mix(vec3(.17, .155, .145), c, mix(.16, .46, low)), ink);
  }

  // A trace of grain keeps the sky from breaking into bands of colour.
  c += (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) / 150.;
  color = vec4(c, 1);
}`

export interface Smoke extends Moving {
  /** What is to stand in the smoke, if anything. */
  write(word: string): void
}

/** `text` is what stands in the sky already: the word goes below it, and is as wide at most. */
export function startSmoke(
  host: HTMLElement,
  { still, text }: { still: HTMLImageElement; text: HTMLElement },
  onLost: () => void,
): Smoke | null {
  const drawn = document.createElement('canvas')
  const ink = new Spring(0, 1.1)
  const stir = new Spring(0, 0.6)
  stir.target = 1
  let word = ''
  let asked = ''
  let wordFrame: Frame = [0, 0, 1, 1]

  const moving = startMoving(
    host,
    {
      fragment: FRAGMENT,
      still,
      pictures: SMOKE_PICTURES,
      film: SMOKE_FILM,
      measured: [text],
      draw({ painter, frame, scale, moved, dt }) {
        if (word && (moved || ink.target === 0)) {
          const padding = parseFloat(getComputedStyle(text).paddingLeft)
          wordFrame = drawWord(
            drawn,
            word,
            {
              left: text.offsetLeft + padding,
              width: text.offsetWidth - padding * 2,
              top: text.offsetTop + text.offsetHeight + GAP,
              ridge: frame[1] + FOOT * frame[3],
              centred: true,
            },
            scale,
          )
          painter.load('uWord', drawn)
          ink.target = 1
        }
        const busy = [ink.step(dt), stir.step(dt)].includes(true)
        painter.set('uWordFrame', ...wordFrame.map((value) => value * scale))
        painter.set('uInk', ink.value)
        painter.set('uStir', stir.value)
        return busy
      },
    },
    onLost,
  )

  return (
    moving && {
      ...moving,
      write(next) {
        asked = next
        void loadWordFont(next, () => {
          // The font of a word that came later may have been here first.
          if (next !== asked) return
          // Another one starts from the beginning. The same one has other letters now.
          if (next !== word) ink.value = 0
          ink.target = 0
          word = next
          moving.kick()
        })
      },
    }
  )
}
