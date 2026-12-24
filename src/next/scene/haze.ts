/**
 * How much haze one µg/m³ of PM2.5 puts into one kilometre of a picture.
 *
 * A rule for drawing, not a measurement of how far anyone can see: no screen
 * may turn it into a distance (DESIGN.md §9-1).
 */
export const HAZE_PER_KM = 0.0055

/** About where the hills in the pictures stand (km). */
const HILLS_KM = 6

/** The share of a view `km` away that still comes through. */
export function lightLeft(pm25: number, km: number): number {
  return Math.exp(-HAZE_PER_KM * pm25 * km)
}

/** How thick the flat veil over a still is, 0 to 1. */
export const veilOf = (pm25: number) => 1 - lightLeft(pm25, HILLS_KM)
