import { describe, expect, it } from 'vitest'
import type { ResolvedLocation } from '../../lib/location/resolveLocation'
import type { DayAhead } from '../lib/dayAhead'
import { sunHeight } from '../lib/sun'
import { momentOf, screensFor } from './dayScroll'

const HOUR = 3_600_000
/** Two in the morning in Seoul. */
const START = Date.parse('2026-12-23T17:00Z')
const SEOUL = { lat: 37.57, lon: 126.98, label: 'Seoul, KR', source: 'search' } as ResolvedLocation

/** From two in the morning on, one higher every hour, without the hours in `gaps`. */
const hoursAhead = (count: number, ...gaps: number[]): DayAhead => ({
  city: ['Seoul', '서울'],
  timeZone: 'Asia/Seoul',
  hours: Array.from({ length: count }, (_, i) => ({
    ms: START + i * HOUR,
    pm25: 10 + i,
    tier: 'good' as const,
    range: undefined,
    clock: `${String((i + 2) % 24).padStart(2, '0')}:00`,
    tomorrow: i >= 22,
  })).filter((_, i) => !gaps.includes(i)),
})

describe('momentOf', () => {
  const SCREEN = 800
  const ahead = hoursAhead(25)

  /** The sky once the day has come in by `shown` screens. Its text is `text` px tall. */
  function at(shown: number, text = 400, of: DayAhead = ahead) {
    const box = (height: number, ...children: HTMLElement[]) => {
      const element = document.createElement('div')
      Object.defineProperty(element, 'offsetHeight', { value: height })
      element.append(...children)
      return element
    }
    const section = box(screensFor(of.hours.length - 1) * SCREEN, box(SCREEN, box(text)))
    section.getBoundingClientRect = () => ({ top: (1 - shown) * SCREEN }) as DOMRect
    return momentOf(section, of, SEOUL)
  }
  /** Where hour `hour` is. */
  const hour = (hour: number) => 1.02 + hour * 0.1

  it('leaves the sky alone until the day comes in', () => {
    expect(at(-2)).toMatchObject({ light: 0, clock: null, sunk: 0 })
    expect(at(0.5)).toMatchObject({ light: 0, clock: null, sunk: 0 })
  })

  it('sinks the name behind the hills, and raises the time once it is gone', () => {
    const way = Array.from({ length: 61 }, (_, i) => at(0.5 + i / 100))
    const swap = way.findIndex((moment) => moment.clock !== null)
    // Out of sight on both sides of the swap: nobody sees one turn into the other.
    expect(way[swap - 1].sunk).toBe(1)
    expect(way[swap]).toMatchObject({ clock: '02:00', sunk: 1 })
    const sunk = way.map((moment) => moment.sunk)
    expect(sunk.slice(0, swap)).toEqual(sunk.slice(0, swap).sort((a, b) => a - b))
    expect(sunk.slice(swap)).toEqual(sunk.slice(swap).sort((a, b) => b - a))
    expect(way.at(-1)).toMatchObject({ light: 1, sunk: 0 })
  })

  it('keeps the time down where the text reaches up to the hills', () => {
    expect(at(hour(5), 590).sunk).toBe(0)
    expect(at(hour(5), 610)).toMatchObject({ clock: '07:00', sunk: 1, light: 1 })
  })

  it('shows the value of the nearest hour, and moves the sun with every step', () => {
    expect(at(hour(5))).toMatchObject({ clock: '07:00', pm25: 15 })
    expect(at(hour(5.4))).toMatchObject({ clock: '07:00', pm25: 15 })
    expect(at(hour(5.6))).toMatchObject({ clock: '08:00', pm25: 16 })
    const { ms } = ahead.hours[5]
    expect(at(hour(5)).sun).toBeCloseTo(sunHeight(ms, SEOUL.lat, SEOUL.lon), 3)
    expect(at(hour(5.4)).sun).toBeCloseTo(sunHeight(ms + 0.4 * HOUR, SEOUL.lat, SEOUL.lon), 3)
  })

  it('has the sun of the right hour after one the forecast has no value for', () => {
    const gap = hoursAhead(8, 2)
    const moment = at(hour(4), 400, gap)
    expect(moment).toMatchObject({ clock: '07:00', pm25: 15 })
    expect(moment.sun).toBeCloseTo(sunHeight(gap.hours[4].ms, SEOUL.lat, SEOUL.lon), 3)
  })

  it('stays at the first hour before the day fills the screen, and at the last after it', () => {
    expect(at(0.9)).toMatchObject({ clock: '02:00', pm25: 10 })
    expect(at(hour(24))).toMatchObject({ clock: '02:00', pm25: 34 })
    expect(at(hour(30))).toMatchObject({ clock: '02:00', pm25: 34 })
  })
})
