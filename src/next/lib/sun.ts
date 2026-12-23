const RADIANS = Math.PI / 180
const TILT = 23.439 * RADIANS

/**
 * How high the sun stands over a place, in degrees: below zero once it has set.
 *
 * The short formula of the Astronomical Almanac, good to a tenth of a degree. It
 * only lights a scene.
 */
export function sunHeight(ms: number, lat: number, lon: number): number {
  const days = ms / 86_400_000 - 10_957.5 // since noon on 1 January 2000
  const anomaly = (357.528 + 0.9856003 * days) * RADIANS
  const longitude =
    (280.46 + 0.9856474 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RADIANS
  const ascension = Math.atan2(Math.cos(TILT) * Math.sin(longitude), Math.cos(longitude))
  const declination = Math.asin(Math.sin(TILT) * Math.sin(longitude))
  const turned = (280.46062 + 360.98564737 * days + lon) * RADIANS - ascension
  const north = lat * RADIANS
  return (
    Math.asin(
      Math.sin(north) * Math.sin(declination) +
        Math.cos(north) * Math.cos(declination) * Math.cos(turned),
    ) / RADIANS
  )
}
