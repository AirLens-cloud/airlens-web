/** The countries on the map, and the lines around them. */
import { feature, mesh } from 'topojson-client'
import type { GeometryCollection, MultiPolygon, Topology } from 'topojson-specification'
import { shortWay, toPlane, TURN, type Point } from './camera'
import file from './lands.json?url'

/** On the plane of the camera: `x` and `y` by turns, and how far they reach. */
export interface Line {
  points: Float32Array
  west: number
  east: number
  south: number
  north: number
}

export interface Country {
  /** Two letters. Without them nobody agrees on one. */
  code?: string
  edges: Line[]
}

export interface Lands {
  coasts: Line[]
  borders: Line[]
  countries: Country[]
}

type World = Topology<{ countries: GeometryCollection }>

/** In the file no line jumps back at the 180th meridian: Russia goes on to 190 degrees east. */
function toLine(positions: number[][]): Line {
  const points = new Float32Array(positions.length * 2)
  positions.forEach(([lon, lat], i) => {
    const { x, y } = toPlane({ lat, lon })
    points.set([x, y], i * 2)
  })
  const xs = points.filter((_, i) => i % 2 === 0)
  const ys = points.filter((_, i) => i % 2 === 1)
  return {
    points,
    west: Math.min(...xs),
    east: Math.max(...xs),
    south: Math.min(...ys),
    north: Math.max(...ys),
  }
}

export function readLands(world: World): Lands {
  const { countries } = world.objects
  return {
    coasts: mesh(world, countries, (a, b) => a === b).coordinates.map(toLine),
    borders: mesh(world, countries, (a, b) => a !== b).coordinates.map(toLine),
    countries: (countries.geometries as MultiPolygon[]).map((country) => ({
      code: country.id as string | undefined,
      edges: feature(world, country).geometry.coordinates.flat().map(toLine),
    })),
  }
}

export async function loadLands(): Promise<Lands> {
  const response = await fetch(file)
  return readLands((await response.json()) as World)
}

/** Whether a line to the east crosses the edge an odd number of times. */
function surrounds({ points, west, east, south, north }: Line, x: number, y: number): boolean {
  if (x < west || x > east || y < south || y > north) return false
  let inside = false
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const [ax, ay, bx, by] = [points[i], points[i + 1], points[j], points[j + 1]]
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) inside = !inside
  }
  return inside
}

/** The country that a point of the plane lies in. A lake or an enclave is a hole in it. */
export function countryAt(countries: Country[], { x, y }: Point): Country | undefined {
  const here = [0, TURN, -TURN].map((turn) => shortWay(x) + turn)
  return countries.find(({ edges }) =>
    here.some((x) => edges.filter((edge) => surrounds(edge, x, y)).length % 2 === 1),
  )
}
