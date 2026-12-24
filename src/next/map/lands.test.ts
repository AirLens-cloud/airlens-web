/// <reference types="node" />
// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'
import { beforeAll, expect, it, vi } from 'vitest'
import { toPlane } from './camera'
import { countryAt, loadLands, readLands, type Lands } from './lands'

let lands: Lands

beforeAll(async () => {
  const file = fs.readFileSync(path.join(path.resolve(__dirname), 'lands.json'), 'utf8')
  vi.stubGlobal('fetch', vi.fn(async () => new Response(file)))
  lands = await loadLands()
  vi.unstubAllGlobals()
})

const codeAt = (lat: number, lon: number) => countryAt(lands.countries, toPlane({ lat, lon }))?.code

it.each([
  ['Seoul', 37.57, 126.98, 'KR'],
  ['Tokyo', 35.68, 139.65, 'JP'],
  ['Santiago', -33.45, -70.67, 'CL'],
  ['the far end of Russia, beyond the 180th meridian', 66, -172, 'RU'],
  ['Fiji, west of it', -17.7, 178, 'FJ'],
  ['Lesotho, which South Africa goes around', -29.31, 27.8, 'LS'],
  ['South Africa, next to that', -29.1, 26.2, 'ZA'],
  ['the middle of the Pacific', 0, -140, undefined],
  ['the sea next to Seoul', 37.2, 125, undefined],
])('knows whose land %s is', (_, lat, lon, code) => {
  expect(codeAt(lat, lon)).toBe(code)
})

it('knows it on any turn around the world', () => {
  const { x, y } = toPlane({ lat: 37.57, lon: 126.98 })
  for (const turns of [-2, 1, 3]) {
    expect(countryAt(lands.countries, { x: x + turns * 2 * Math.PI, y })?.code).toBe('KR')
  }
})

it('tells a coast from a border', () => {
  // Two squares side by side. The first line is the side that they share.
  const { coasts, borders, countries } = readLands({
    type: 'Topology',
    arcs: [
      [[10, 0], [10, 10]],
      [[10, 10], [0, 10], [0, 0], [10, 0]],
      [[10, 0], [20, 0], [20, 10], [10, 10]],
    ],
    objects: {
      countries: {
        type: 'GeometryCollection',
        geometries: [
          { type: 'MultiPolygon', id: 'AA', arcs: [[[0, 1]]] },
          { type: 'MultiPolygon', id: 'BB', arcs: [[[~0, ~2]]] },
        ],
      },
    },
  })
  expect(borders).toHaveLength(1)
  expect(borders[0].west).toBeCloseTo(toPlane({ lat: 0, lon: 10 }).x)
  expect(borders[0].east).toBe(borders[0].west)
  // One around each, and neither between them.
  expect(coasts.map(({ points }) => points.length)).toEqual([2 * 4, 2 * 4])
  expect(countries.map(({ code }) => code)).toEqual(['AA', 'BB'])
})

it('has every country once', () => {
  const codes = lands.countries.flatMap(({ code }) => code ?? [])
  expect(codes.length).toBeGreaterThan(200)
  expect(new Set(codes).size).toBe(codes.length)
})

it('has a line for every coast and border, and says how far each reaches', () => {
  const lines = [...lands.coasts, ...lands.borders, ...lands.countries.flatMap(({ edges }) => edges)]
  expect(lands.coasts.length).toBeGreaterThan(100)
  expect(lands.borders.length).toBeGreaterThan(100)
  const wrong = lines.filter(({ points, west, east, south, north }) => {
    if (points.length < 4) return true
    return points.some((value, i) =>
      i % 2
        ? value < south || value > north
        : value < west ||
          value > east ||
          // A line that jumped back across the world would be drawn right through it.
          (i > 0 && Math.abs(value - points[i - 2]) > 1),
    )
  })
  expect(wrong).toEqual([])
})
