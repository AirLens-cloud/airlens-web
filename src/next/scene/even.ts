/** Small, because only the broad differences in a picture count. */
const WIDE = 48
const HIGH = 27

/** How far around a place its light is taken from. */
const NEAR_X = 7
const NEAR_Y = 1

function shrink(image: CanvasImageSource): ImageData {
  const canvas = Object.assign(document.createElement('canvas'), { width: WIDE, height: HIGH })
  const pen = canvas.getContext('2d', { willReadFrequently: true })!
  pen.imageSmoothingQuality = 'high'
  pen.drawImage(image, 0, 0, WIDE, HIGH)
  return pen.getImageData(0, 0, WIDE, HIGH)
}

const within = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value))

/**
 * What a picture is multiplied by to have the same light all across, by half: 255 is twice as
 * bright.
 *
 * Towards the sun the sky and the hills are paler, and next to a slice from the other side the
 * clear air there would pass for haze. So the colour around each place is brought to that of
 * its whole row. Only what is far away counts, for that is what haze hides.
 */
export function evenLight(picture: CanvasImageSource, depth: CanvasImageSource): ImageData {
  const light = shrink(picture).data
  const even = shrink(depth)
  // The same distance as in the shader, and a trace of what is near for a row with nothing else.
  const far = Float32Array.from({ length: WIDE * HIGH }, (_, i) => {
    const [distance, sky] = even.data.subarray(i * 4)
    const km = (101 ** (distance / 255) - 1) * 0.2
    return Math.max(sky / 255, within(0, (km - 0.6) / 2, 1)) + 1e-4
  })
  /** The colour of these columns and rows, as far as it is of something far away. */
  const colour = (left: number, right: number, top: number, bottom: number, middle?: number) => {
    const sum = [0, 0, 0]
    let all = 0
    for (let y = Math.max(0, top); y <= Math.min(HIGH - 1, bottom); y++) {
      for (let x = Math.max(0, left); x <= Math.min(WIDE - 1, right); x++) {
        const i = y * WIDE + x
        const share = far[i] * (middle === undefined ? 1 : Math.exp(-((x - middle) ** 2) / 18))
        all += share
        sum.forEach((_, c) => (sum[c] += light[i * 4 + c] * share))
      }
    }
    return sum.map((value) => value / all)
  }
  for (let y = 0; y < HIGH; y++) {
    const row = colour(0, WIDE, y, y)
    for (let x = 0; x < WIDE; x++) {
      const here = colour(x - NEAR_X, x + NEAR_X, y - NEAR_Y, y + NEAR_Y, x)
      const factors = row.map((value, c) => within(0.55, value / Math.max(1, here[c]), 1.8))
      even.data.set([...factors.map((factor) => factor * 127.5), 255], (y * WIDE + x) * 4)
    }
  }
  return even
}
