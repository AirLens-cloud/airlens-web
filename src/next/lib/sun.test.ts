import { describe, expect, it } from 'vitest'
import { sunHeight } from './sun'

const SEOUL = [37.5665, 126.978] as const
const LONDON = [51.5074, -0.1278] as const
const SYDNEY = [-33.8688, 151.2093] as const

describe('sunHeight', () => {
  // As the sun touches the horizon its middle is 0.83 degrees below it, bent light and all.
  it.each([
    ['rises', 'Seoul', '2026-12-24T07:44+09:00', SEOUL],
    ['sets', 'Seoul', '2026-12-24T17:19+09:00', SEOUL],
    ['rises', 'London', '2026-06-21T04:43+01:00', LONDON],
    ['sets', 'London', '2026-06-21T21:21+01:00', LONDON],
    ['rises', 'Sydney', '2026-12-24T05:43+11:00', SYDNEY],
    ['sets', 'Sydney', '2026-12-24T20:07+11:00', SYDNEY],
  ])('has the sun on the horizon when it %s over %s', (_, __, time, [lat, lon]) => {
    expect(Math.abs(sunHeight(Date.parse(time), lat, lon) + 0.83)).toBeLessThan(0.35)
  })

  // The earth is faster on its way round in January than in July, and leans: a sundial
  // is up to a quarter of an hour off the clock.
  it.each([
    ['2026-02-11', '12:14'],
    ['2026-11-03', '11:44'],
  ])('has it highest over Greenwich on %s at %s', (day, noon) => {
    const minutes = Array.from({ length: 120 }, (_, i) => Date.parse(`${day}T11:00Z`) + i * 60_000)
    const heights = minutes.map((ms) => sunHeight(ms, 51.48, 0))
    const highest = minutes[heights.indexOf(Math.max(...heights))]
    expect(Math.abs(highest - Date.parse(`${day}T${noon}Z`))).toBeLessThanOrEqual(60_000)
  })

  it('has it as high at noon, and as low at midnight, as the season asks', () => {
    // 90 degrees less the latitude, less or plus the tilt of the earth.
    expect(sunHeight(Date.parse('2026-12-24T12:32+09:00'), ...SEOUL)).toBeCloseTo(29, 0)
    expect(sunHeight(Date.parse('2026-06-21T13:02+01:00'), ...LONDON)).toBeCloseTo(61.9, 0)
    expect(sunHeight(Date.parse('2026-12-24T00:32+09:00'), ...SEOUL)).toBeCloseTo(-75.9, 0)
  })
})
