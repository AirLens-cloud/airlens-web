/** What a name takes of the height of the picture: two lines, 34 of 360px (see the styles). */
const NAME = 34 / 360

/**
 * Where names go along an edge, from 0 at its top to 1: each at the height it wants, or as near
 * to it as leaves room for the others. Those that are in each other's way share the way they
 * have to go, and none leaves the edge.
 */
export function placeNames(wanted: number[], room = NAME): number[] {
  const order = wanted.map((_, i) => i).sort((a, b) => wanted[a] - wanted[b])
  // Counted without the room of those above, they only have to go down from one to the next.
  const groups: { at: number; size: number }[] = []
  order.forEach((i, above) => {
    let group = { at: wanted[i] - above * room, size: 1 }
    while (groups.length > 0 && groups.at(-1)!.at > group.at) {
      const { at, size } = groups.pop()!
      const all = size + group.size
      group = { at: (at * size + group.at * group.size) / all, size: all }
    }
    groups.push(group)
  })
  const highest = room / 2
  const lowest = 1 - room / 2 - (wanted.length - 1) * room
  const places = groups
    .flatMap(({ at, size }) => Array<number>(size).fill(Math.max(highest, Math.min(at, lowest))))
    .map((at, above) => at + above * room)
  return wanted.map((_, i) => places[order.indexOf(i)])
}
