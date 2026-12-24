/** What a name takes of the height of the picture: two lines, 34 of 360px (see the styles). */
const NAME = 34 / 360

/**
 * Where names go along an edge, from 0 at its top to 1: each at the height it wants, or as near
 * to it as leaves room for the others. Those that are in each other's way share the way they
 * have to go, and none goes below the edge.
 */
export function placeNames(wanted: number[], room = NAME): number[] {
  const order = wanted.map((_, i) => i).sort((a, b) => wanted[a] - wanted[b])
  const groups: { at: number; size: number }[] = []
  for (const i of order) {
    let group = { at: wanted[i], size: 1 }
    for (;;) {
      const above = groups.at(-1)
      if (!above || above.at + above.size * room <= group.at) break
      groups.pop()
      const size = above.size + group.size
      const at = (above.size * above.at + group.size * (group.at - above.size * room)) / size
      group = { at, size }
    }
    groups.push(group)
  }
  const places = groups.flatMap(({ at, size }) =>
    Array.from({ length: size }, (_, i) => at + i * room),
  )
  let lowest = 1 - room / 2
  for (let i = places.length - 1; i >= 0; i--) {
    places[i] = Math.min(places[i], lowest)
    lowest = places[i] - room
  }
  return wanted.map((_, i) => places[order.indexOf(i)])
}
