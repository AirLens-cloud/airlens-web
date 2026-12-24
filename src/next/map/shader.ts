/**
 * Draws the satellite picture of the ground in Mercator's projection, and lays the
 * haze over it: for each cell as much as `covering` says of its PM2.5. The wind draws
 * the haze into streaks, which go with it.
 */
import { lightLeft } from '../scene/haze'

/** As if this much of the air lay over the ground (km). It tells the levels apart: 5 µg/m³
    cover 13% of the ground, 15 a third, 35 nearly two thirds, 75 and 150 almost all of it. */
const DEPTH_KM = 5

/** The share of the ground that is covered. Where there is no value that is all of it, for
    clear ground would pass for clean air. Only there: the shader knows such a cell by its 1. */
export const covering = (pm25: number | null) =>
  pm25 === null ? 1 : Math.min(1 - lightLeft(pm25, DEPTH_KM), 0.999)

/** From one of these to another. Where one of the two has no value the ground is covered all
    the way: what is in between would pass for a value. */
export const blend = (from: Float32Array, to: Float32Array, way: number) =>
  way === 1
    ? to
    : to.map((end, i) => (end === 1 || from[i] === 1 ? 1 : from[i] + (end - from[i]) * way))

/** The haze, and what the worst of it still sends back: that is a little brown, for white
    has nothing left to say how bad it is. */
const AIR = [0.845, 0.872, 0.882]
const WORST = [1, 0.95, 0.86]
const BAD = 0.82

/** To the eye, each part of the colour and the result from 0 to 1. */
export const brightnessOf = ([red, green, blue]: number[]) => 0.3 * red + 0.6 * green + 0.1 * blue
/** How bright the haze is. */
export const HAZE = brightnessOf(AIR)

/** The haze of this much PM2.5 as a colour for CSS, to lay over a picture of the ground. */
export function hazeOver(pm25: number): string {
  const share = covering(pm25)
  const far = Math.max(share - BAD, 0) / (1 - BAD)
  const bad = far * far * (3 - 2 * far)
  const colour = AIR.map((part, i) => Math.round(255 * part * (1 + (WORST[i] - 1) * bad)))
  return `rgb(${colour.join(' ')} / ${share.toFixed(3)})`
}

/** How much more or less haze than its value a streak has. In the legend a value has at least
    twice the one before it, so no streak looks like another value there. */
const STREAK = 0.2

/** How long a streak is on its way before others take over (s). */
export const STREAK_LASTS = 11

/** How wide and how high the tile of spots is. */
export const SPOTS = 128

/** Soft spots around a mean of one half, which the wind draws into streaks. The edges of the
    tile fit together, and it is the same each time. */
export function makeSpots(): Float32Array {
  const tile = new Float32Array(SPOTS * SPOTS)
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const [across, share] of [
    [10, 0.5],
    [20, 0.3],
    [40, 0.2],
  ]) {
    const values = Array.from({ length: across * across }, random)
    const steps = Array.from({ length: SPOTS }, (_, i) => {
      const at = (i / SPOTS) * across
      const [from, part] = [Math.floor(at), at % 1]
      return { from, to: (from + 1) % across, part: part * part * (3 - 2 * part) }
    })
    steps.forEach((down, y) =>
      steps.forEach((right, x) => {
        const on = (row: number) => {
          const [a, b] = [values[row * across + right.from], values[row * across + right.to]]
          return a + (b - a) * right.part
        }
        const [above, below] = [on(down.from), on(down.to)]
        tile[y * SPOTS + x] += share * (above + (below - above) * down.part)
      }),
    )
  }
  const mean = tile.reduce((sum, value) => sum + value) / tile.length
  return tile.map((value) => value - mean + 0.5)
}

export const FRAGMENT = `#version 300 es
precision highp float;

in vec2 uv;
out vec4 color;

uniform sampler2D uGround;
uniform highp sampler2D uAir;          // low by default, which could take 0.999 for 1
uniform sampler2D uLines;              // red: a border. Green: the country of the place. Blue: fire
uniform sampler2D uSpots;
uniform highp sampler2D uWind;         // m/s to the east and to the north
uniform float uBreeze, uTime;          // 0 to 1, and in times that a streak lasts
uniform vec2 uSize;                    // the canvas, in its own pixels
uniform vec2 uCorner;                  // the point of the plane at its top left
uniform float uScale;                  // how many radians a pixel is wide
uniform vec2 uFirst;                   // longitude and latitude of the first cell
uniform float uCover;

const float PI = 3.14159265;
const vec3 AIR = vec3(${AIR});
const vec3 INK = vec3(.075, .13, .17);
const vec3 FIRE = vec3(1., .36, 0.);   // --nx-mark

/* Between the middle two of four values in a row. It is round there (Catmull-Rom), but never
   beyond the two: next to thick smoke the ground would look clearer than all around it is. */
float between(vec4 v, float f) {
  float curve = v.y + .5 * f * (v.z - v.x
    + f * (2. * v.x - 5. * v.y + 4. * v.z - v.w + f * (3. * (v.y - v.z) + v.w - v.x)));
  return clamp(curve, min(v.y, v.z), max(v.y, v.z));
}

/* Goes through the value of every cell. Second is how much of it is for want of a value. */
vec2 coveringAt(vec2 cell) {
  ivec2 size = textureSize(uAir, 0), corner = ivec2(floor(cell)) - 1;
  vec2 f = fract(cell);
  vec4 rows;
  float hole = 0.;
  for (int j = 0; j < 4; j++) {
    vec4 row;
    for (int i = 0; i < 4; i++) {
      ivec2 at = ivec2((corner.x + i + size.x) % size.x, clamp(corner.y + j, 0, size.y - 1));
      row[i] = texelFetch(uAir, at, 0).r;
      // A cell without a value is covered as far as its edges, and less and less beyond them.
      vec2 beyond = max(abs(vec2(i, j) - 1. - f) - .5, 0.);
      if (row[i] == 1.) hole = max(hole, 1. - smoothstep(0., .5, length(beyond)));
    }
    rows[j] = between(row, f.x);
  }
  return vec2(max(between(rows, f.y), hole), hole);
}

/* The spots along the way of the wind, which is much faster here. Eight tiles go round the
   world: whichever turn of it the plane begins on, they are the same. */
float along(vec2 plane, vec2 wind, float time) {
  vec2 at = plane * 4. / PI - wind * time * .006;
  float sum = 0.;
  for (int i = -4; i <= 4; i++) sum += texture(uSpots, at + wind * float(i) * .001).r;
  return sum / 9.;
}

/* From -1 to 1, and 0 on average. A wind that is not the same everywhere would tear the spots
   apart in time, so two sets of them take turns: each begins anew while it cannot be seen. */
float streakAt(vec2 plane, vec2 wind) {
  vec2 times = vec2(uTime, uTime + .5), at = fract(times), turn = 1. - abs(at * 2. - 1.);
  float sum = 0.;
  for (int i = 0; i < 2; i++) {
    vec2 other = plane + fract(floor(times[i]) * vec2(.37, .61)) + float(i) * vec2(3.7, 1.3);
    sum += turn[i] * (along(other, wind, at[i] - .5) - .5);
  }
  return clamp(sum / length(turn) * 4.6, -1., 1.);
}

void main() {
  vec2 plane = uCorner + vec2(uv.x, -uv.y) * uSize * uScale;
  vec2 place = vec2(plane.x, 2. * atan(exp(plane.y)) - .5 * PI) * 180. / PI;
  vec2 onPicture = vec2(place.x / 360. + .5, .5 - place.y / 180.);
  float degrees = 360. / float(textureSize(uAir, 0).x);

  vec2 covered = coveringAt((place - uFirst) / degrees);
  float share = covered.x;
  vec3 air = AIR * mix(vec3(1), vec3(${WORST}), smoothstep(${BAD}, 1., share));
  // There are no values beyond the first row and the last.
  float north = uFirst.y + degrees * float(textureSize(uAir, 0).y - 1);
  float beyond = max(smoothstep(north - 1.5, north, place.y), 1. - smoothstep(uFirst.y, uFirst.y + 2.5, place.y));
  float cover = max(uCover, beyond);

  vec3 ground = pow(texture(uGround, onPicture).rgb, vec3(.86)) * 1.06; // at noon
  float hazy = share;
  vec3 streaked = air;
  // Not where there is no value: that is flat, and thick smoke is not.
  if (uBreeze > 0. && covered.y < 1.) {
    vec2 grid = vec2(textureSize(uWind, 0));
    vec2 wind = texture(uWind, (vec2(place.x + 180., 90. - place.y) * grid.x / 360. + .5) / grid).rg;
    float streak = streakAt(plane, wind) * uBreeze * (1. - covered.y);
    hazy = 1. - pow(1. - share, 1. + streak * ${STREAK});
    // Where little of the ground is left to see, its light goes on telling of the wind.
    streaked *= 1. + streak * .05 * smoothstep(.5, .95, share);
  }
  vec3 view = mix(mix(ground, streaked, hazy), AIR, cover);
  view += (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - .5) / 255.; // no bands

  // Lines are light on dark ground and dark on haze.
  vec3 around = mix(mix(textureLod(uGround, onPicture, 5.).rgb, air, share), AIR, cover);
  float bright = smoothstep(.36, .52, dot(around, vec3(.3, .6, .1)));
  vec3 line = texture(uLines, uv).rgb;
  view = mix(view, mix(vec3(1), INK, bright), max(line.r * .46, line.g));
  color = vec4(mix(view, FIRE * (1. - .3 * bright), line.b), 1);
}`
