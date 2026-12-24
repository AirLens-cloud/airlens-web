/**
 * Draws the satellite picture of the ground in Mercator's projection, and lays the
 * haze over it: for each cell as much as `covering` says of its PM2.5.
 */
import { lightLeft } from '../scene/haze'

/** As if this much of the air lay over the ground (km). It tells the levels apart: 5 µg/m³
    cover 13% of the ground, 15 a third, 35 nearly two thirds, 75 and 150 almost all of it. */
const DEPTH_KM = 5

/** The share of the ground that is covered. Where there is no value that is all of it:
    left clear, it would pass for clean air. */
export const covering = (pm25: number | null) => (pm25 === null ? 1 : 1 - lightLeft(pm25, DEPTH_KM))

export const FRAGMENT = `#version 300 es
precision highp float;

in vec2 uv;
out vec4 color;

uniform sampler2D uGround, uAir;
uniform sampler2D uLines;              // red: a border. Green: the country of the place
uniform vec2 uSize;                    // the canvas, in its own pixels
uniform vec2 uCorner;                  // the point of the plane at its top left
uniform float uScale;                  // how many radians a pixel is wide
uniform vec2 uFirst;                   // longitude and latitude of the first cell
uniform float uRise, uCover;

const float PI = 3.14159265;
const vec3 AIR = vec3(.845, .872, .882);
const vec3 INK = vec3(.075, .13, .17);

/* Goes through the value of every cell, and is round in between (Catmull-Rom). */
float coveringAt(vec2 cell) {
  vec2 size = vec2(textureSize(uAir, 0));
  vec2 f = fract(cell), base = cell - f + .5;
  vec2 before = f * (f * (1. - .5 * f) - .5);
  vec2 here = 1. + f * f * (1.5 * f - 2.5);
  vec2 next = f * (.5 + f * (2. - 1.5 * f));
  vec2 after = f * f * (.5 * f - .5);
  // One reading between two cells is worth both of them.
  vec2 both = here + next;
  vec2 at[3] = vec2[](base - 1., base + next / both, base + 2.);
  vec2 weight[3] = vec2[](before, both, after);
  float sum = 0.;
  for (int j = 0; j < 3; j++)
    for (int i = 0; i < 3; i++)
      sum += weight[i].x * weight[j].y * texture(uAir, vec2(at[i].x, at[j].y) / size).r;
  return clamp(sum, 0., 1.);
}

void main() {
  vec2 plane = uCorner + vec2(uv.x, -uv.y) * uSize * uScale;
  vec2 place = vec2(plane.x, 2. * atan(exp(plane.y)) - .5 * PI) * 180. / PI;
  vec2 onPicture = vec2(place.x / 360. + .5, .5 - place.y / 180.);
  float degrees = 360. / float(textureSize(uAir, 0).x);

  // The haze comes down on the ground when the map opens.
  float share = 1. - pow(1. - coveringAt((place - uFirst) / degrees), uRise);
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
