/**
 * Draws a picture as if its air held `uPm25`.
 *
 * Every pixel of the picture has a distance (its depth picture), and haze takes
 * light away with distance: near roofs stay, far hills go first. The big name
 * stands behind the hills and fades with them.
 */
import { HAZE_PER_KM } from './haze'

export const FRAGMENT = `#version 300 es
precision highp float;

in vec2 uv;
out vec4 color;

uniform sampler2D uPicture, uDepth, uWord;
uniform vec2 uSize;                    // the canvas, in its own pixels
uniform vec4 uFrame, uWordFrame;       // left, top, width, height in the same pixels
uniform float uRidge;                  // the skyline, 0 to 1 down the picture
uniform float uPm25, uTime, uSway, uInk, uCover;

const vec3 INK = vec3(.07, .125, .17);
const float WORD_KM = 6.2;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 cell = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(hash(cell), hash(cell + vec2(1, 0)), f.x),
    mix(hash(cell + vec2(0, 1)), hash(cell + vec2(1, 1)), f.x),
    f.y
  );
}

float clouds(vec2 p) {
  float sum = 0., share = .5;
  for (int i = 0; i < 4; i++) {
    sum += share * noise(p);
    p = p * 2.03 + 17.1;
    share *= .5;
  }
  return sum;
}

// Depth 0 to 1 is 0 to 20 km, with most of the steps spent on what is near.
float km(float depth) {
  return (exp(depth * log(101.)) - 1.) * .2;
}

void main() {
  vec2 px = uv * uSize;
  float loss = ${HAZE_PER_KM} * uPm25;   // per km

  // The camera drifts sideways: near roofs move, far hills hardly do.
  vec2 at = (px - uFrame.xy) / uFrame.zw;
  float straight = at.x;
  for (int i = 0; i < 2; i++) {
    at.x = straight + uSway * .003 / (km(texture(uDepth, at).r) + .35);
  }

  vec3 seen = texture(uPicture, at).rgb;
  vec4 depth = texture(uDepth, at);
  float sky = depth.g;
  float far = km(depth.r);

  // Haze is not even: it drifts, and lies thicker near the ground.
  float drift = smoothstep(.22, .72, clouds(vec2(at.x * 3.8 - uTime * .052, at.y * 7. + uTime * .012)));
  float low = smoothstep(uRidge - .1, uRidge + .07, at.y);
  float thick = mix(.62, 1.42, drift);
  if (far > 1.8) far *= mix(.86, 1.24, low);

  // The colour of the haze: warm towards the sun on the left, yellow when dense.
  vec2 sun = vec2(at.x * 1.9, (at.y - uRidge) * 2.6);
  vec3 air = mix(vec3(.825, .862, .88), vec3(.985, .925, .78), .75 * exp(-dot(sun, sun)));
  air *= mix(vec3(1), vec3(1, .925, .79), smoothstep(55., 230., uPm25));
  air *= 1. - .12 * smoothstep(150., 420., uPm25);
  air *= 1. + (drift - .5) * .09 * smoothstep(8., 90., uPm25);

  // Sky: the higher one looks, the less haze lies in between.
  float degrees = max(0., uRidge + .02 - at.y) * 37.;
  float path = min(1.05 / sin(radians(degrees + 3.2)), 14.);
  vec3 above = mix(air, seen, exp(-loss * path * thick));

  vec2 letter = (px - uWordFrame.xy) / uWordFrame.zw;
  if (letter == clamp(letter, 0., 1.)) {
    float through = exp(-loss * WORD_KM * mix(.9, 1.2, low) * thick);
    above = mix(above, mix(air, INK, through), texture(uWord, letter).a * uInk);
  }

  // Land, with a bank of haze along the foot of the hills on a hazy day.
  vec3 below = mix(air, seen, exp(-loss * far * (far > .6 ? thick : 1.)));
  float bank = smoothstep(.4, .72, clouds(vec2(at.x * 2.3 - uTime * .038, at.y * 8.5 + uTime * .009)));
  bank *= smoothstep(uRidge - .05, uRidge + .03, at.y) * (1. - smoothstep(uRidge + .09, uRidge + .27, at.y));
  bank *= smoothstep(.45, 1.5, far) * (1. - exp(-loss * 5.));
  below = mix(below, air * 1.02, bank * .72);

  vec3 result = mix(below, above, sky);
  if (uCover > 0.) {
    float cloth = .93 + .07 * clouds(vec2(at.x * 3. + uTime * .02, at.y * 4.));
    result = mix(result, vec3(.845, .868, .876) * cloth, uCover);
  }

  // A trace of grain keeps smooth haze from breaking into bands of colour.
  result += (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) / 170.;
  color = vec4(result, 1);
}`
