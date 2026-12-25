/** Smoke that drifts over wooded hills, with a word standing in it. */
import { startMoving, type Moving } from '../scene/moving'
import { NOISE } from '../scene/noise'
import { media } from '../scene/pictures'
import { Spring } from '../scene/spring'
import { drawWord, loadWordFont, type Frame } from '../scene/word'
import flow from './pictures/smoke-flow.webp'

/** How far down the picture the word stands, 0 to 1. */
const FOOT = 0.56
/** Between the text above and the word (CSS pixels). */
const GAP = 20

/**
 * The picture as it is, plus three things: its smoke is pushed along, more of it comes and goes
 * where it is bright, and the word is hidden by bright smoke and dark ground. At the start
 * there is none of them, so that the canvas can lie down on the still unseen.
 */
const FRAGMENT = `#version 300 es
precision highp float;

in vec2 uv;
out vec4 color;

uniform sampler2D uPicture, uFlow, uWord;  // uFlow is white where there is something to push
uniform vec2 uSize;                        // the canvas, in its own pixels
uniform vec4 uFrame, uWordFrame;           // left, top, width, height in the same pixels
uniform float uTime, uStir, uInk;

${NOISE}
// A place in the picture, but what stands still is not pushed into the smoke.
vec3 pushed(vec2 at, vec2 way, float turn, vec3 seen) {
  vec2 from = at - way * (turn - .5);
  return mix(seen, texture(uPicture, from).rgb, texture(uFlow, from).g);
}

void main() {
  vec2 px = uv * uSize;
  vec2 at = (px - uFrame.xy) / uFrame.zw;
  vec3 seen = texture(uPicture, at).rgb;

  // Pushed too far, the smoke would tear. So there are two of it that take turns: each goes
  // back to its start while only the other can be seen.
  vec2 way = vec2(.115, -.051)
    + (vec2(clouds(at * vec2(3.1, 4.3) + 7.), clouds(at * vec2(3.7, 3.9) + 31.)) - .47) * .166;
  float turn = fract(uTime / 6.);
  vec3 both = mix(
    pushed(at, way, turn, seen),
    pushed(at, way, fract(turn + .5), seen),
    abs(turn * 2. - 1.)
  );
  vec3 c = mix(seen, both, texture(uFlow, at).g);

  // The sky above stays calm.
  float low = smoothstep(.24, .56, at.y);
  float curl = clouds(
    vec2(at.x * 2.7 - uTime * .085, at.y * 5.4 + uTime * .045)
      + clouds(vec2(at.x * 5. - uTime * .05, at.y * 8.)) * .5
  );
  vec3 stirred = mix(c * .84, vec3(.885, .865, .835), smoothstep(.36, .84, curl));
  float bright = dot(c, vec3(.3333));
  c = mix(c, stirred, .46 * smoothstep(.46, .66, bright) * smoothstep(.1, .42, at.y) * uStir);

  vec2 letter = (px - uWordFrame.xy) / uWordFrame.zw;
  if (letter == clamp(letter, 0., 1.)) {
    bright = dot(c, vec3(.3333));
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
      pictures: { uFlow: flow },
      film: media('smoke-ae4001ec.mp4'),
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
        void loadWordFont(next).then(() => {
          // The font of a word that came later may have been here first.
          if (next !== asked) return
          word = next
          // Another one starts from the beginning.
          ink.value = ink.target = 0
          moving.kick()
        })
      },
    }
  )
}
