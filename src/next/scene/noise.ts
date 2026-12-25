/** Uneven air for a shader. `clouds` is drawn from four sizes of `noise`, and is .47 on average. */
export const NOISE = `float hash(vec2 p) {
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
`
