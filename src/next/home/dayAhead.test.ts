import { describe, expect, it } from 'vitest'
import type { TodayCamsState } from '../../hooks/useTodayCams'
import type { ResolvedLocation } from '../../lib/location/resolveLocation'
import { sunHeight } from '../lib/sun'
import { dayAhead, momentOf, type DayAhead } from './dayAhead'
import { screensFor } from './dayScroll'

const HOUR = 3_600_000
/** Half past two in the morning in Seoul. */
const NOW = Date.parse('2026-12-23T17:30Z')
const SEOUL = { lat: 37.57, lon: 126.98, label: 'Seoul, KR', source: 'search' } as ResolvedLocation

/** A forecast from the current hour on, one higher every hour. */
function forecast(
  hours: number,
  more: Partial<Extract<TodayCamsState, { status: 'ready' }>> = {},
): Extract<TodayCamsState, { status: 'ready' }> {
  return {
    status: 'ready',
    cityName: 'Seoul',
    countryCode: 'KR',
    distanceKm: 3,
    current: 10,
    tier: 'good',
    series24h: Array.from({ length: hours }, (_, i) => ({
      time: new Date(Date.parse('2026-12-23T17:00Z') + i * HOUR).toISOString(),
      p10: null,
      p50: 10 + i,
      p90: null,
    })),
    updatedAt: '2026-12-23T12:00:00Z',
    stale: false,
    ...more,
  }
}

describe('dayAhead', () => {
  it('tells the time as a clock in the city does, and which hours are tomorrow', () => {
    const { city, hours, cityClock } = dayAhead(forecast(25), NOW)!
    expect(city).toEqual(['Seoul', '서울'])
    expect(cityClock).toBe(true)
    expect(hours).toHaveLength(25)
    expect(hours[0]).toMatchObject({ clock: '02:00', tomorrow: false, pm25: 10, tier: 'good' })
    expect(hours[21]).toMatchObject({ clock: '23:00', tomorrow: false })
    expect(hours[22]).toMatchObject({ clock: '00:00', tomorrow: true, tier: 'moderate' })
    expect(hours[24]).toMatchObject({ clock: '02:00', tomorrow: true })

    const delhi = dayAhead(forecast(25, { cityName: 'Delhi', countryCode: 'IN' }), NOW)!
    expect(delhi.hours[0].clock).toBe('22:30')
    expect(delhi.hours.findIndex((hour) => hour.tomorrow)).toBe(2)
  })

  it('calls no hour of the day that has just begun tomorrow', () => {
    // Ten past midnight in Delhi. The current hour began at 23:30.
    const cams = forecast(25, { cityName: 'Delhi', countryCode: 'IN' })
    const { hours } = dayAhead(cams, Date.parse('2026-12-23T18:40Z'))!
    expect(hours.map((hour) => hour.clock).slice(0, 2)).toEqual(['23:30', '00:30'])
    expect(hours.filter((hour) => hour.tomorrow)).toEqual([])
    // Nor does it take tomorrow for today where the current hour has no value.
    const late = dayAhead(forecast(25), Date.parse('2026-12-24T14:10Z'))
    const { series24h, ...more } = forecast(30)
    const gap = { ...more, series24h: series24h.slice(22) }
    expect(late!.hours[0]).toMatchObject({ clock: '23:00', tomorrow: false })
    expect(dayAhead(gap, Date.parse('2026-12-24T14:10Z'))!.hours[0]).toMatchObject({ clock: '00:00', tomorrow: true })
  })

  it('goes by the clock of the reader where it does not know the zone of the city', () => {
    const { hours, cityClock } = dayAhead(forecast(5, { cityName: 'Denver', countryCode: 'US' }), NOW)!
    expect(cityClock).toBe(false)
    const mine = new Date(hours[0].ms).getHours()
    expect(hours[0].clock).toBe(`${String(mine).padStart(2, '0')}:00`)
  })

  it('leaves out the hours that are over, and the whole day when next to nothing is left', () => {
    const later = (hours: number) => dayAhead(forecast(5), NOW + hours * HOUR)
    expect(later(0)!.hours[0].clock).toBe('02:00')
    expect(later(0.5)!.hours[0].clock).toBe('03:00') // it is three o'clock sharp
    expect(later(2)!.hours.map((hour) => hour.clock)).toEqual(['04:00', '05:00', '06:00'])
    expect(later(3)).toBeNull()
    expect(dayAhead(forecast(0), NOW)).toBeNull()
  })

  it('has the range of an hour where the forecast gives one', () => {
    const cams = forecast(3)
    Object.assign(cams.series24h[1], { p10: 8, p90: 15 })
    expect(dayAhead(cams, NOW)!.hours.map((hour) => hour.range)).toEqual([undefined, [8, 15], undefined])
  })
})

describe('momentOf', () => {
  const SCREEN = 800
  const ahead = dayAhead(forecast(25), NOW)!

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
    const { series24h, ...cams } = forecast(8)
    const gap = dayAhead({ ...cams, series24h: series24h.filter((_, i) => i !== 2) }, NOW)!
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
