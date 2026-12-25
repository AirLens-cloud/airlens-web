/** Smoke that drifts over wooded hills, for the shaders of the scenes that have it. */
import { NOISE } from '../scene/noise'
import { media } from '../scene/pictures'
import flow from './pictures/smoke-flow.webp'

/** What a scene of it needs next to its still: where there is something to push, and what goes
    on from the still. */
export const SMOKE_PICTURES = { uFlow: flow }
export const SMOKE_FILM = media('smoke-ae4001ec.mp4')

/**
 * The picture as it is, plus two things: its smoke is pushed along, and more of it comes and
 * goes where it is bright, by as much as `uStir`.
 */
export const SMOKE = `${NOISE}
uniform sampler2D uPicture, uFlow;  // uFlow is white where there is something to push
uniform float uTime, uStir;

// A place in the picture, but what stands still is not pushed into the smoke.
vec3 pushed(vec2 at, vec2 way, float turn, vec3 seen) {
  vec2 from = at - way * (turn - .5);
  return mix(seen, texture(uPicture, from).rgb, texture(uFlow, from).g);
}

vec3 smokeAt(vec2 at) {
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

  float curl = clouds(
    vec2(at.x * 2.7 - uTime * .085, at.y * 5.4 + uTime * .045)
      + clouds(vec2(at.x * 5. - uTime * .05, at.y * 8.)) * .5
  );
  vec3 stirred = mix(c * .84, vec3(.885, .865, .835), smoothstep(.36, .84, curl));
  float bright = dot(c, vec3(.3333));
  return mix(c, stirred, .46 * smoothstep(.46, .66, bright) * smoothstep(.1, .42, at.y) * uStir);
}
`
