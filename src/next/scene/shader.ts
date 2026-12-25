/**
 * Draws a picture as if its air held `uPm25`.
 *
 * Every pixel of the picture has a distance (its depth picture), and haze takes
 * light away with distance: near roofs stay, far hills go first. The big name
 * stands behind the hills and fades with them.
 *
 * The picture was taken by day. `uLight` gives it the light of another hour
 * instead, from the height of the sun: gold when it is low, then dusk, then a
 * night with lit windows. Cut into slices, the picture has an air and an hour in each.
 */
import { HAZE_PER_KM } from './haze'
import { NOISE } from './noise'

export const FRAGMENT = `#version 300 es
precision highp float;

in vec2 uv;
out vec4 color;

uniform sampler2D uPicture, uDepth, uWord;
uniform vec2 uSize;                    // the canvas, in its own pixels
uniform vec4 uFrame, uWordFrame;       // left, top, width, height in the same pixels
uniform float uRidge, uSunAt;          // the skyline, 0 to 1 down the picture, and the sun across it
uniform float uPm25, uTime, uSway, uInk, uCover;
uniform float uAside;                  // the first of the columns that the cover lies on
uniform float uSteamed;                // 1 for a cover that is steam on a window
uniform sampler2D uWiped;              // how far it is wiped, over the whole view
uniform float uLight, uSun;            // 0 to 1, and the height of the sun in degrees
uniform float uCut, uEvened;           // 1 for a view cut into slices, and for one in an even light
uniform float uSquare;                 // the side of the squares of one colour it is seen in, or 0
uniform highp sampler2D uAcross;       // of a cut view: the PM2.5 and the sun of every column of pixels
uniform sampler2D uEven;               // half of what brings each part of the picture to an even light

const vec3 INK = vec3(.07, .125, .17);
const float WORD_KM = 6.2;

${NOISE}
// Depth 0 to 1 is 0 to 20 km, with most of the steps spent on what is near.
float km(float depth) {
  return (exp(depth * log(101.)) - 1.) * .2;
}

// The colour of a square around a point: the mean of 16 places in it.
vec3 meanAround(vec2 at) {
  vec3 sum = vec3(0);
  for (int i = 0; i < 16; i++) {
    vec2 step = (vec2(i % 4, i / 4) - 1.5) * .25;
    sum += texture(uPicture, at + step * uSquare / uFrame.zw).rgb;
  }
  return sum / 16.;
}

// Lit windows, in three sizes so that no grid shows.
vec3 windows(vec2 at) {
  vec3 sum = vec3(0);
  for (int i = 0; i < 3; i++) {
    float n = float(i);
    vec2 grid = vec2(1.7778, 1) * (i == 0 ? 250. : i == 1 ? 163. : 97.);
    vec2 cell = floor(at * grid), inside = fract(at * grid) - .5;
    float lit = hash(cell + n * 37.1), warm = hash(cell * 1.7 + 9.2 + n), big = hash(cell * 2.3 + 4.4 - n);
    float wall = dot(texture(uPicture, (cell + .5) / grid).rgb, vec3(.333));
    float radius = mix(.15, .36, big * big);
    float glow = 1. - smoothstep(radius * .3, radius, length(inside - (vec2(warm, big) - .5) * .6));
    sum += mix(vec3(1, .62, .3), vec3(1, .9, .76), warm) * glow * mix(.3, 1.9, warm * big)
      * step(i == 2 ? .93 : .8, lit) * smoothstep(.3, .58, wall);
  }
  return sum;
}

void main() {
  vec2 px = uv * uSize;
  if (uSquare > 0.) px = (floor(px / uSquare) + .5) * uSquare;
  float pm25 = uPm25, height = uSun;
  if (uCut > 0.) {
    // On the edge of the view a square may just begin: its middle is beyond the last column.
    vec2 slice = texelFetch(uAcross, ivec2(min(px.x, uSize.x - 1.), 0), 0).rg;
    pm25 = slice.x;
    height = slice.y;
  }
  float loss = ${HAZE_PER_KM} * pm25;    // per km

  // The camera drifts sideways: near roofs move, far hills hardly do.
  vec2 at = (px - uFrame.xy) / uFrame.zw;
  float straight = at.x;
  for (int i = 0; i < 2; i++) {
    at.x = straight + uSway * .003 / (km(texture(uDepth, at).r) + .35);
  }

  vec3 seen = uSquare > 0. ? meanAround(at) : texture(uPicture, at).rgb;
  vec4 depth = texture(uDepth, at);
  float sky = depth.g;
  float far = km(depth.r);
  if (uEvened > 0.) {
    seen *= mix(vec3(1), texture(uEven, at).rgb * 2., max(sky, smoothstep(.6, 2.6, far)));
  }

  // Haze is not even: it drifts, and lies thicker near the ground.
  float drift = smoothstep(.22, .72, clouds(vec2(at.x * 3.8 - uTime * .052, at.y * 7. + uTime * .012)));
  float low = smoothstep(uRidge - .1, uRidge + .07, at.y);
  float thick = mix(.62, 1.42, drift);
  if (far > 1.8) far *= mix(.86, 1.24, low);

  float day = mix(1., smoothstep(-7., 4., height), uLight);
  float night = (1. - smoothstep(-11., -3., height)) * uLight;
  float gold = exp(-pow(abs(height - 1.5) / 6.5, 2.)) * uLight;
  float degrees = max(0., uRidge + .02 - at.y) * 37.;

  // The colour of the haze: warm towards the sun, yellow when dense.
  // At night the lights of the city glow in it.
  vec2 sun = vec2((at.x - uSunAt) * 1.9, (at.y - uRidge) * 2.6);
  float bright = exp(-dot(sun, sun)) * (1. - uEvened);
  vec3 air = mix(vec3(.825, .862, .88), vec3(.985, .925, .78), .75 * bright);
  air = mix(air, vec3(.97, .8, .6), gold * (.35 + .4 * bright));
  float lamps = exp(-degrees / 7.5) * (1. - exp(-loss * 7.)) * max(sky, smoothstep(1.2, 5., far));
  air = mix(mix(vec3(.105, .13, .2), vec3(.34, .275, .25), lamps), air, day);
  air *= mix(vec3(1), vec3(1, .925, .79), smoothstep(55., 230., pm25));
  air *= 1. - .12 * smoothstep(150., 420., pm25);
  air *= 1. + (drift - .5) * .09 * smoothstep(8., 90., pm25);

  // Sky: the higher one looks, the less haze lies in between.
  float horizon = max(0., 1. - degrees / 26.);
  vec3 dusk = mix(vec3(.4, .54, .74), vec3(1, .79, .56), pow(horizon, 1.6));
  vec3 dark = mix(vec3(.045, .07, .145), vec3(.15, .175, .27), horizon);
  vec3 heaven = mix(mix(dark, dusk, smoothstep(-13., -1., height)), seen, smoothstep(-1., 8., height));
  float path = min(1.05 / sin(radians(degrees + 3.2)), 14.);
  vec3 above = mix(air, mix(seen, heaven, uLight), exp(-loss * path * thick));

  vec2 letter = (px - uWordFrame.xy) / uWordFrame.zw;
  if (letter == clamp(letter, 0., 1.)) {
    float through = exp(-loss * WORD_KM * mix(.9, 1.2, low) * thick);
    vec3 ink = mix(INK, vec3(.72, .78, .92), night * .55);
    above = mix(above, mix(air, ink, through), texture(uWord, letter).a * uInk);
  }

  // Land, with a bank of haze along the foot of the hills on a hazy day.
  vec3 land = seen * mix(vec3(.13, .165, .26), vec3(1), day) * mix(vec3(1), vec3(1.16, .93, .7), gold * .55);
  if (night > 0.) {
    land += windows(at) * night * depth.b * smoothstep(uRidge + .015, uRidge + .05, at.y);
  }
  vec3 below = mix(air, land, exp(-loss * far * (far > .6 ? thick : 1.)));
  float bank = smoothstep(.4, .72, clouds(vec2(at.x * 2.3 - uTime * .038, at.y * 8.5 + uTime * .009)));
  bank *= smoothstep(uRidge - .05, uRidge + .03, at.y) * (1. - smoothstep(uRidge + .09, uRidge + .27, at.y));
  bank *= smoothstep(.45, 1.5, far) * (1. - exp(-loss * 5.));
  below = mix(below, air * 1.02, bank * .72);

  vec3 result = mix(below, above, sky);
  float cover = uCover;
  if (uSteamed > 0.) {
    // It is not even, and where it is thin it goes first: no stroke has a smooth edge.
    float steam = .04 + .5 * clouds(px / uSize.y * 16. + vec2(uTime * .15, 0));
    // The texture goes round, and the left edge of a window is not next to the right one.
    float gone = texture(uWiped, vec2(clamp(uv.x, .003, .997), uv.y)).r;
    cover = max(cover, 1. - smoothstep(0., .4, gone - steam));
  }
  if (cover > 0. && px.x >= uAside) {
    float cloth = .93 + .07 * clouds(vec2(at.x * 3. + uTime * .02, at.y * 4.));
    result = mix(result, vec3(.845, .868, .876) * cloth, cover);
    if (uAside > 0.) result += .1 * step(px.x, uAside + 2.); // light on its edge
  }

  // A trace of grain keeps smooth haze from breaking into bands of colour.
  result += (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) / 170.;
  color = vec4(result, 1);
}`
