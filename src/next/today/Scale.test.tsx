import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchForecastBand, type ForecastBandResult } from '../../api/forecastBand'
import { SEOUL_DEFAULT } from '../../lib/location/resolveLocation'
import { tierFromPm25 } from '../../lib/reading/tier'
import { clearResourceCache } from '../../lib/resourceCache'
import type { ForecastBandHorizon } from '../../types/forecastBand'
import type { Estimate, Estimates } from '../lib/air'
import { useLang, type Both } from '../lib/lang'
import Scale from './Scale'

vi.mock('../../api/forecastBand', () => ({ fetchForecastBand: vi.fn() }))

const HOUR = 3_600_000
const NOW = Date.parse('2026-12-23T23:20:00Z')
/** The hour of now: 08:00 in Seoul. */
const FIRST = Date.parse('2026-12-23T23:00:00Z')
const SEOUL: Both = ['Seoul', '서울']
const NEVER = () => new Promise<never>(() => {})

const estimate = (pm25: number, more: Partial<Estimate> = {}): Estimate => ({
  pm25,
  tier: tierFromPm25(pm25),
  ageMs: 5 * HOUR,
  stale: false,
  ...more,
})
const forecast = (pm25: number, more: Partial<Estimate> = {}) =>
  estimate(pm25, { city: 'Seoul', km: 3, ...more })

/** Stations in the middle of the city, two hours ago. */
const stations = (...values: number[]) =>
  Response.json({
    predictions: values.map((observed_pm25) => ({
      lat: SEOUL_DEFAULT.lat,
      lon: SEOUL_DEFAULT.lon,
      observed_pm25,
      input_updated_at: new Date(NOW - 2 * HOUR).toISOString(),
    })),
  })

const horizon = (
  lead_hours: ForecastBandHorizon['lead_hours'],
  ahead: number,
  [p10, p50, p90]: [number, number | null, number],
): ForecastBandHorizon => ({
  lead_hours,
  valid_time: new Date(FIRST + ahead * HOUR).toISOString(),
  p10,
  p50,
  p90,
})

const band = (
  horizons = [horizon(6, 2, [29.4, 37.2, 44.6]), horizon(24, 19, [22, 33, 44])],
  shares: Partial<Record<1 | 6 | 24, number>> = { 6: 0.92, 24: 0.85 },
  generated_at = new Date(NOW - 3.7 * HOUR).toISOString(),
): ForecastBandResult => ({
  ok: true,
  data: {
    schema_version: 'w3-band-v1',
    generated_at,
    model: '',
    issue_time: '',
    cities: [
      { name: 'Seoul', horizons },
      { name: 'Tokyo', horizons: [] },
    ],
    uncertainty: {
      method: null,
      provisional_horizons: [],
      picp80_claim_by_horizon: Object.fromEntries(
        Object.entries(shares).map(([lead, picp80_holdout]) => [
          lead,
          { picp80_holdout, n_holdout: 1000, status: 'ok' as const },
        ]),
      ),
    },
    dqss: null,
  },
})

interface Given {
  said?: Partial<Estimates>
  city?: Both | null
  ahead?: { timeZone: string } | null
  readings?: () => Response | Promise<Response>
  ranges?: () => Promise<ForecastBandResult>
  /** What was loaded before is still there. */
  again?: boolean
}

async function open({
  said,
  city = SEOUL,
  ahead = { timeZone: 'Asia/Seoul' },
  readings = () => stations(48, 22.4, 31),
  ranges = async () => band(),
  again = false,
}: Given = {}) {
  if (!again) clearResourceCache()
  vi.stubGlobal('fetch', vi.fn(async () => readings()))
  vi.mocked(fetchForecastBand).mockImplementation(ranges)
  render(
    <Scale
      location={SEOUL_DEFAULT}
      city={city}
      said={{ analysis: estimate(27.6), forecast: forecast(40.4), ...said }}
      ahead={ahead}
      now={NOW}
    />,
  )
  await act(async () => {})
}

const all = <E extends HTMLElement>(css: string) => [...document.querySelectorAll<E>(css)]
/** What stands in each row: the source, what there is to say about it, its numbers. */
const rows = () =>
  all('dl > div').map((row) =>
    ['dt', 'dd'].map((part) => row.querySelector(part)!.textContent.replaceAll('\u00a0', ' ')),
  )
const lead = () => document.querySelector('.nx-lead')!.textContent
const notes = () => document.querySelector('.nx-scale-notes')!.textContent
const of = (thing: HTMLElement, name: string) => Number(thing.style.getPropertyValue(name))
const top = () => of(all('.nx-scale')[0], '--top')
/** The names of the levels, and the numbers under the lines. */
const levels = () => all('.nx-scale-levels > div').map((level) => level.textContent)

beforeEach(() => useLang.setState({ lang: 'en' }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Scale', () => {
  it('has a row for each source, with its values in numbers and in words', async () => {
    await open()
    expect(screen.getByRole('heading', { name: 'Every value on one scale' })).toBeDefined()
    expect(rows()).toEqual([
      ['Model analysis 5 hours ago', '28, Moderate'],
      ['City forecast fetched 5 hours ago', '40, Unhealthy for sensitive groups'],
      ['Stations 3 within 20 km, 2 hours ago', '22 to 48, Moderate to Unhealthy for sensitive groups'],
      [
        'In 2 hours Forecast range, 10:00',
        '29 to 45, best guess 37, Moderate to Unhealthy for sensitive groups',
      ],
      [
        'In 19 hours Forecast range, tomorrow 03:00',
        '22 to 44, best guess 33, Moderate to Unhealthy for sensitive groups',
      ],
    ])
    expect(notes()).toBe(
      'PM2.5 in µg/m³. The stations are those of AirKorea in South Korea, through OpenAQ. The yellow ranges are our own forecast, ' +
        'made 4 hours ago, of what the middle one of the city’s stations will read. The dark line ' +
        'is our best guess. On past days, in all the cities we forecast, that reading was inside ' +
        'the range about 8 times in 10.',
    )
  })

  it('says the same in Korean', async () => {
    useLang.setState({ lang: 'ko' })
    await open()
    expect(rows()).toEqual([
      ['모델 분석 5시간 전', '28, 보통'],
      ['도시 예보 5시간 전에 받음', '40, 민감군 주의'],
      ['관측 지점 20km 안 3곳, 2시간 전', '22~48, 보통~민감군 주의'],
      ['2시간 뒤 예측 범위, 10:00', '29~45, 가장 그럴듯한 값 37, 보통~민감군 주의'],
      ['19시간 뒤 예측 범위, 내일 03:00', '22~44, 가장 그럴듯한 값 33, 보통~민감군 주의'],
    ])
    expect(lead()).toBe(
      '서울 일대의 공기를 두 모델이 설명하고, 둘은 12만큼 다릅니다. 평균 내지 않고 둘 다 보여 줍니다.',
    )
    expect(notes()).toBe(
      'PM2.5, 단위 µg/m³. 관측 지점 값은 한국 에어코리아의 것을 OpenAQ에서 받습니다. 노란 범위는 도시 관측 지점들의 ' +
        '가운뎃값을 4시간 전에 직접 예측한 것이고, 짙은 선이 가장 그럴듯한 값입니다. ' +
        '우리가 예측하는 모든 도시에서 지난 날짜로 시험했을 때, 실제 가운뎃값은 10번 중 8번쯤 ' +
        '범위 안에 들었습니다.',
    )
  })

  it('draws everything where its value is', async () => {
    await open()
    // The rows say the levels in words.
    expect(all('.nx-scale-levels')[0].getAttribute('aria-hidden')).toBe('true')
    const at = (css: string) => all(css).map((thing) => of(thing, '--at'))
    expect(at('.nx-scale-mark')).toEqual([27.6, 40.4])
    expect(all('.nx-scale-mark').map(({ dataset }) => dataset.model)).toEqual(['analysis', 'forecast'])
    expect(at('.nx-scale-station')).toEqual([48, 22.4, 31])
    expect(at('.nx-scale-range')).toEqual([29.4, 22])
    expect(all('.nx-scale-range').map((range) => of(range, '--to'))).toEqual([44.6, 44])
    expect(at('.nx-scale-middle')).toEqual([37.2, 33])
    // The numbers stand after the highest of each.
    expect(at('dd > b')).toEqual([27.6, 40.4, 48, 44.6, 44])
  })

  it('keeps the stations apart, and one alone in the middle', async () => {
    const aside = () => all('.nx-scale-station').map((station) => of(station, '--aside'))
    await open({ readings: () => stations(20) })
    expect(aside()).toEqual([0.5])
    cleanup()
    await open({ readings: () => stations(...Array.from({ length: 49 }, () => 20)) })
    expect(new Set(aside()).size).toBe(49)
    expect(Math.min(...aside())).toBe(0)
    expect(Math.max(...aside())).toBe(1)
  })

  it('ends high enough for the highest number to have room, and never too low', async () => {
    await open()
    expect(top()).toBeCloseTo(48 / 0.7)
    // 75 is past the end, and 55 is not.
    expect(levels()).toEqual(['Good15', 'Moderate35', 'Sensitive55', 'Unhealthy'])
    cleanup()
    await open({
      said: { analysis: estimate(3), forecast: forecast(5) },
      readings: () => stations(4),
      ranges: async () => band([]),
    })
    expect(top()).toBe(60)
    expect(levels()).toEqual(['Good15', 'Moderate35', 'Sensitive55', 'Unhealthy'])
    cleanup()
    await open({ said: { analysis: estimate(84) } })
    expect(top()).toBeCloseTo(84 / 0.7)
    cleanup()
    await open({ ranges: async () => band([horizon(6, 2, [40, 90, 140])]) })
    expect(top()).toBeCloseTo(140 / 0.7)
    cleanup()
    await open({ said: { analysis: estimate(84), forecast: forecast(349) } })
    expect(top()).toBeCloseTo(349 / 0.7)
    expect(levels()).toEqual([
      'Good15',
      'Moderate35',
      'Sensitive55',
      'Unhealthy75',
      'Very unhealthy150',
      'Hazardous',
    ])
  })

  it('shows no value before all are here, or a late one would move the others', async () => {
    const unsettled = () => document.querySelector('.nx-scale')!.hasAttribute('data-unsettled')
    let readings = (_: Response) => {}
    let ranges = (_: ForecastBandResult) => {}
    await open({
      readings: () => new Promise((resolve) => (readings = resolve)),
      ranges: () => new Promise((resolve) => (ranges = resolve)),
    })
    expect(unsettled()).toBe(true)
    await act(async () => readings(stations(90)))
    expect(unsettled()).toBe(true)
    await act(async () => ranges(band()))
    expect(unsettled()).toBe(false)
    cleanup()

    await open({ readings: NEVER })
    expect(unsettled()).toBe(true)
    cleanup()

    // What could not be loaded is not waited for.
    await open({
      readings: () => new Response(null, { status: 500 }),
      ranges: async () => ({ ok: false }),
    })
    expect(unsettled()).toBe(false)
  })

  it('leaves out a line that would stand at the very end', async () => {
    // The scale ends at 76: a line at 75 would have no room for its number.
    await open({ readings: () => stations(53.2) })
    expect(top()).toBeCloseTo(76)
    expect(levels()).toEqual(['Good15', 'Moderate35', 'Sensitive55', 'Unhealthy'])
    const last = all('.nx-scale-levels > div').at(-1)!
    expect([of(last, '--from'), of(last, '--to')]).toEqual([55, expect.closeTo(76)])
    expect(of(all('.nx-scale-levels > div')[0], '--to')).toBe(15)
  })

  it('tells how far apart the models are by the numbers it shows', async () => {
    await open() // 27.6 and 40.4 are 12.8 apart, 28 and 40 are 12
    expect(lead()).toBe(
      'Two models describe the air around Seoul, and they are 12 apart. We show both instead of averaging them.',
    )
    cleanup()
    await open({ said: { analysis: estimate(9.6), forecast: forecast(20) } })
    expect(lead()).toMatch(/they are 10\.4 apart/)
    cleanup()
    await open({ said: { forecast: forecast(33.4) }, city: null })
    expect(lead()).toBe(
      'Two models describe the air around here, and they are within 5 of each other. That is agreement, not proof.',
    )
  })

  it('does not call it agreement where a level ends between the two', async () => {
    const said = { analysis: estimate(14), forecast: forecast(17) }
    await open({ said })
    expect(lead()).toBe(
      'Two models describe the air around Seoul, and they are within 5 of each other. ' +
        'Still, a line between two levels runs between them.',
    )
    cleanup()
    useLang.setState({ lang: 'ko' })
    await open({ said })
    expect(lead()).toBe(
      '서울 일대의 공기를 두 모델이 설명하고, 둘의 차이는 5 이하입니다. ' +
        '그래도 그 사이로 등급이 바뀌는 선이 지나갑니다.',
    )
  })

  it.each([
    [{ analysis: estimate(28, { stale: true }) }, /^Only one of the two models has a fresh value/],
    [{ forecast: 'too-far' as const }, /^Only one of the two models has a fresh value/],
    [
      { analysis: estimate(28, { stale: true }), forecast: 'failed' as const },
      /^Neither model has a fresh value for the air around Seoul, so we give no advice\.$/,
    ],
    [
      { analysis: 'beyond-scale' as const },
      /^The model analysis is off the top of our scale around Seoul, so the two models cannot be compared\.$/,
    ],
    [
      { analysis: 'beyond-scale' as const, forecast: forecast(28, { stale: true }) },
      /^The model analysis is off the top of our scale/,
    ],
  ])('does not compare with a value that is old, missing or off the scale', async (said, words) => {
    await open({ said })
    expect(lead()).toMatch(words)
  })

  it('says why a model has no value, and draws nothing for it', async () => {
    await open({ said: { analysis: 'failed' } })
    expect(rows()[0]).toEqual(['Model analysis Could not be loaded', ''])
    expect(all('.nx-scale-mark')).toHaveLength(1)
  })

  it('does without stations', async () => {
    await open({ readings: () => Response.json({ predictions: [] }, { status: 500 }) })
    expect(rows()[2]).toEqual(['Stations Could not be loaded', ''])
    cleanup()
    await open({ readings: NEVER })
    expect(rows()[2]).toEqual(['Stations Loading…', ''])
    // Said from the start: one line more once they come would move all that is below.
    expect(notes()).toMatch(/^PM2\.5 in µg\/m³\. The stations are those of AirKorea in South Korea, through OpenAQ\./)
    cleanup()
    const busan = { lat: 35.18, lon: 129.08, observed_pm25: 20, input_updated_at: '2026-12-23T21:00Z' }
    await open({ readings: () => Response.json({ predictions: [busan] }) })
    expect(rows()[2]).toEqual(['Stations Within 20 km', 'None that we can show yet'])
    cleanup()
    await open({ readings: () => Response.json({ predictions: [] }) })
    expect(rows()[2]).toEqual(['Stations None for now', ''])
  })

  it('does without ranges', async () => {
    const later = () => rows().slice(3)
    await open({ ranges: async () => ({ ok: false }) })
    expect(later()).toEqual([['Later Could not be loaded', '']])
    cleanup()
    await open({ ranges: NEVER })
    expect(later()).toEqual([['Later Loading…', '']])
    // There is room for what will mostly come.
    expect(all('[data-waiting]')).toHaveLength(1)
    cleanup()
    await open({ ranges: async () => band([]) })
    expect(later()).toEqual([['Later Forecast range', 'None that we can show now']])
    expect(notes()).toBe(
      'PM2.5 in µg/m³. The stations are those of AirKorea in South Korea, through OpenAQ. So far we forecast 2 cities ourselves.',
    )
    cleanup()
    await open({ ranges: async () => band(undefined, undefined, '') })
    expect(later()).toEqual([['Later Forecast range', 'None that we can show now']])
    cleanup()
    await open({
      ranges: async () => {
        const file = band()
        if (file.ok) file.data.cities = []
        return file
      },
    })
    expect(notes()).toBe('PM2.5 in µg/m³. The stations are those of AirKorea in South Korea, through OpenAQ.')
  })

  it('has the ranges of the city that the forecast is for, and says which', async () => {
    const later = () => rows().slice(3).map(([about]) => about)
    await open({ city: ['Suwon', '수원'], said: { forecast: forecast(40, { km: 30 }) } })
    expect(later()).toEqual([
      'In 2 hours Forecast range for Seoul, 10:00',
      'In 19 hours Forecast range for Seoul, tomorrow 03:00',
    ])
    cleanup()
    useLang.setState({ lang: 'ko' })
    await open({ city: null })
    expect(later()[1]).toBe('19시간 뒤 서울 예측 범위, 내일 03:00')
    cleanup()
    useLang.setState({ lang: 'en' })
    await open({ ahead: { timeZone: 'Asia/Kolkata' } })
    expect(later()).toEqual(['In 2 hours Forecast range, 06:30', 'In 19 hours Forecast range, 23:30'])
    cleanup()
    // There can be another Seoul far from here.
    await open({ said: { forecast: 'too-far' } })
    expect(rows().slice(3)).toEqual([['Later Forecast range', 'None that we can show now']])
  })

  it('tells how often the ranges are right, unless one of them is not tested enough', async () => {
    await open({ ahead: null, ranges: async () => band([horizon(1, 1, [3, 3.4, 4])], {}) })
    expect(rows().slice(3)).toEqual([
      ['In 1 hour Forecast range', '3 to 4, best guess 3.4, Good'],
    ])
    expect(notes()).toMatch(/Not every range has been tested enough to say how often it is right\.$/)
    cleanup()
    await open({ ranges: async () => band(undefined, { 6: 0.92 }) })
    expect(notes()).toMatch(/Not every range has been tested enough/)
    cleanup()
    await open({ ranges: async () => band(undefined, { 6: 0.05, 24: 0.85 }) })
    expect(notes()).toMatch(/about 0 times in 10\.$/)
  })

  it('asks for the ranges once, however often the place changes', async () => {
    vi.mocked(fetchForecastBand).mockClear()
    await open()
    cleanup()
    await open({ again: true })
    expect(rows()).toHaveLength(5)
    expect(all('[data-waiting]')).toHaveLength(0)
    expect(fetchForecastBand).toHaveBeenCalledTimes(1)
  })
})
