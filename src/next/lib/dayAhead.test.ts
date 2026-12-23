import { describe, expect, it } from 'vitest'
import type { TodayCamsState } from '../../hooks/useTodayCams'
import { dayAhead } from './dayAhead'

const HOUR = 3_600_000
/** Half past two in the morning in Seoul. */
const NOW = Date.parse('2026-12-23T17:30Z')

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
    const { city, hours, timeZone } = dayAhead(forecast(25), NOW)!
    expect(city).toEqual(['Seoul', '서울'])
    expect(timeZone).toBe('Asia/Seoul')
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
    const cams = forecast(5, { cityName: 'Denver', countryCode: 'US' })
    const { hours, timeZone } = dayAhead(cams, NOW)!
    expect(timeZone).toBeUndefined()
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
