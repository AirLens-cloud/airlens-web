/** From 0 at `from` to 1 at `to`, setting off and arriving gently. */
export function ease(from: number, to: number, x: number): number {
  const part = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return part * part * (3 - 2 * part)
}
