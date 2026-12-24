/**
 * Draws the satellite picture of the ground in Mercator's projection, and lays the
 * haze over it: for each cell as much as `covering` says of its PM2.5.
 */
import { lightLeft } from '../scene/haze'

/** As if this much of the air lay over the ground (km). It tells the levels apart: 5 µg/m³
    cover 13% of the ground, 15 a third, 35 nearly two thirds, 75 and 150 almost all of it. */
const DEPTH_KM = 5

/** The share of the ground that is covered. Where there is no value that is all of it, for
    clear ground would pass for clean air. Only there: the shader knows such a cell by its 1. */
export const covering = (pm25: number | null) =>
  pm25 === null ? 1 : Math.min(1 - lightLeft(pm25, DEPTH_KM), 0.999)

export const FRAGMENT = `#version 300 es
precision highp float;

in vec2 uv;
out vec4 color;

uniform sampler2D uGround;
uniform highp sampler2D uAir;          // low by default, which could take 0.999 for 1
uniform sampler2D uLines;              // red: a border. Green: the country of the place
uniform vec2 uSize;                    // the canvas, in its own pixels
uniform vec2 uCorner;                  // the point of the plane at its top left
uniform float uScale;                  // how many radians a pixel is wide
uniform vec2 uFirst;                   // longitude and latitude of the first cell
uniform float uCover;

const float PI = 3.14159265;
const vec3 AIR = vec3(.845, .872, .882);
const vec3 INK = vec3(.075, .13, .17);

/* Between the middle two of four values in a row. It is round there (Catmull-Rom), but never
   beyond the two: next to thick smoke the ground would look clearer than all around it is. */
float between(vec4 v, float f) {
  float curve = v.y + .5 * f * (v.z - v.x
    + f * (2. * v.x - 5. * v.y + 4. * v.z - v.w + f * (3. * (v.y - v.z) + v.w - v.x)));
  return clamp(curve, min(v.y, v.z), max(v.y, v.z));
}

/* Goes through the value of every cell. */
float coveringAt(vec2 cell) {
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
  return max(between(rows, f.y), hole);
}

void main() {
  vec2 plane = uCorner + vec2(uv.x, -uv.y) * uSize * uScale;
  vec2 place = vec2(plane.x, 2. * atan(exp(plane.y)) - .5 * PI) * 180. / PI;
  vec2 onPicture = vec2(place.x / 360. + .5, .5 - place.y / 180.);
  float degrees = 360. / float(textureSize(uAir, 0).x);

  float share = coveringAt((place - uFirst) / degrees);
  // The worst air is a little brown: white has nothing left to say how bad it is.
  vec3 air = AIR * mix(vec3(1), vec3(1, .95, .86), smoothstep(.82, 1., share));
  // There are no values beyond the first row and the last.
  float north = uFirst.y + degrees * float(textureSize(uAir, 0).y - 1);
  float beyond = max(smoothstep(north - 1.5, north, place.y), 1. - smoothstep(uFirst.y, uFirst.y + 2.5, place.y));
  float cover = max(uCover, beyond);

  vec3 ground = pow(texture(uGround, onPicture).rgb, vec3(.86)) * 1.06; // at noon
  vec3 view = mix(mix(ground, air, share), AIR, cover);
  view += (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - .5) / 255.; // no bands

  // Lines are light on dark ground and dark on haze.
  vec3 around = mix(mix(textureLod(uGround, onPicture, 5.).rgb, air, share), AIR, cover);
  vec3 ink = mix(vec3(1), INK, smoothstep(.36, .52, dot(around, vec3(.3, .6, .1))));
  vec2 line = texture(uLines, uv).rg;
  color = vec4(mix(view, ink, max(line.r * .46, line.g)), 1);
}`
