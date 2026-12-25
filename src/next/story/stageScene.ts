/** The view from the window of our story about smoke: it goes from one stage to the next. */
import { startMoving, type Moving } from '../scene/moving'
import clear from '../scene/pictures/hills.webp'
import { Spring } from '../scene/spring'
import { SMOKE, SMOKE_FILM, SMOKE_PICTURES } from '../stories/smokeShader'
import type { Stage } from './stages'

/** The smoke, or a clear day of the same shape, and what covers them. */
const FRAGMENT = `#version 300 es
precision highp float;

in vec2 uv;
out vec4 color;

${SMOKE}
uniform sampler2D uClear;
uniform vec2 uSize;   // the canvas, in its own pixels
uniform vec4 uFrame;  // of the pictures: left, top, width, height in the same pixels
uniform float uSmoke, uSquares, uStations, uHaze;

const vec2 GRID = vec2(6, 7);
const vec3 COVER = vec3(.812, .835, .843);  // --nx-air
// Most of them are close to each other, as they are in a town.
const vec2 STATIONS[9] = vec2[9](
  vec2(.30, .24), vec2(.80, .16), vec2(.90, .52),
  vec2(.52, .50), vec2(.36, .73), vec2(.53, .70),
  vec2(.66, .81), vec2(.46, .89), vec2(.84, .90)
);

vec2 inPicture(vec2 at) {
  return (at * uSize - uFrame.xy) / uFrame.zw;
}

// Thin clouds go by, and there is mist in the valley.
vec3 clearAt(vec2 at) {
  float high = smoothstep(.44, .78, clouds(vec2(at.x * 4.8 - uTime * .022, at.y * 10. + at.x * 3.2)));
  float low = smoothstep(.3, .74, clouds(vec2(at.x * 7. - uTime * .06, at.y * 8.3 + uTime * .01)));
  float white = high * .42 * (1. - smoothstep(.38, .54, at.y))
    + low * .26 * smoothstep(.49, .62, at.y) * (1. - smoothstep(.7, .86, at.y));
  return mix(texture(uClear, at).rgb, vec3(.955, .965, .975), white);
}

void main() {
  vec2 at = inPicture(uv);
  // Hot air trembles over the ground.
  at.x += sin(at.y * 83. + uTime * 2.1) * .0011 * uSmoke * smoothstep(.39, .94, at.y);
  vec3 c = uSmoke < 1. ? clearAt(at) : vec3(0);
  if (uSmoke > 0.) c = mix(c, smokeAt(at), uSmoke);

  // Each square has one colour, that of all of it, and comes in its own time.
  if (uSquares > 0.) {
    vec2 square = floor(uv * GRID), inside = fract(uv * GRID);
    vec3 all = vec3(0);
    for (int i = 0; i < 16; i++) {
      all += texture(uPicture, inPicture((square + (vec2(i % 4, i / 4) + .5) / 4.) / GRID)).rgb;
    }
    float line = smoothstep(0., .02, inside.x) * smoothstep(0., .018, inside.y);
    float here = smoothstep(0., 1., uSquares * 1.6 - hash(square * 7.3) * .6);
    c = mix(c, all / 16. * mix(.94, 1., line), here);
  }

  c = mix(c, mix(vec3(.9, .925, .935), vec3(.86, .8, .72), uSmoke), uHaze * (.35 + uv.y));

  if (uStations > 0.) {
    float seen = 0., radius = .062 * uStations;
    for (int i = 0; i < 9; i++) {
      vec2 away = (uv - STATIONS[i]) * vec2(uSize.x / uSize.y, 1);
      seen = max(seen, 1. - smoothstep(radius - .006, radius, length(away)));
    }
    c = mix(c, COVER, uStations * (1. - seen));
  }

  // A trace of grain keeps the sky from breaking into bands of colour.
  c += (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) / 150.;
  color = vec4(c, 1);
}`

export interface Stages extends Moving {
  show(stage: Stage): void
}

export function startStages(
  host: HTMLElement,
  { still }: { still: HTMLImageElement },
  onLost: () => void,
  onDrawn: () => void,
): Stages | null {
  const springs = {
    smoke: new Spring(0, 1.8),
    squares: new Spring(0, 1.7),
    stations: new Spring(0, 1.8),
    haze: new Spring(0, 1.8),
  }
  const parts = Object.entries(springs) as [keyof typeof springs, Spring][]
  let drawn = false

  const moving = startMoving(
    host,
    {
      fragment: FRAGMENT,
      still,
      pictures: { ...SMOKE_PICTURES, uClear: clear },
      film: SMOKE_FILM,
      draw({ painter, dt }) {
        drawn = true
        const busy = parts.map(([, spring]) => spring.step(dt)).includes(true)
        painter.set('uSmoke', springs.smoke.value)
        painter.set('uSquares', springs.squares.value)
        painter.set('uStations', springs.stations.value)
        painter.set('uHaze', springs.haze.value)
        painter.set('uStir', 1)
        return busy
      },
    },
    onLost,
    onDrawn,
  )

  return (
    moving && {
      ...moving,
      show(stage) {
        for (const [part, spring] of parts) {
          spring.target = stage[part]
          // It begins with where in the text the reader is.
          if (!drawn) spring.value = spring.target
        }
        moving.film(stage.smoke > 0)
      },
    }
  )
}
