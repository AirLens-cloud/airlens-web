import { describe, expect, it } from 'vitest'
import type { TodayCamsState } from '../../hooks/useTodayCams'
import { tierFromPm25 } from '../../lib/reading/tier'
import {
  adviseOn,
  analysisAt,
  compare,
  forecastHere,
  known,
  LEVEL_ENDS,
  otherCity,
  writeAge,
  writeDoubt,
  writeValue,
  type Estimate,
} from './air'
import type { Frame } from './analysis'

const HOUR = 3_600_000
const NOW = Date.parse('2026-12-24T00:00:00Z')
const hoursAgo = (hours: number) => new Date(NOW - hours * HOUR).toISOString()

const estimate = (pm25: number, more: Partial<Estimate> = {}): Estimate => ({
  pm25,
  tier: tierFromPm25(pm25),
  ageMs: 5 * HOUR,
  stale: false,
  ...more,
})

describe('LEVEL_ENDS', () => {
  it('ends every level where the values go over to the next one', () => {
    for (const [i, [level, end]] of LEVEL_ENDS.entries()) {
      expect(tierFromPm25(Math.min(end, 1000))).toBe(level)
      if (end < Infinity) expect(tierFromPm25(end + 0.1)).toBe(LEVEL_ENDS[i + 1][0])
    }
    expect(LEVEL_ENDS.at(-1)![1]).toBe(Infinity)
  })
})

describe('analysisAt', () => {
  const HERE = { lat: 37.57, lon: 126.98 }
  /** The same value everywhere. */
  const frame = (pm25: number, age = 5): Frame => ({
    ms: NOW - age * HOUR,
    lead: 0,
    south: -90,
    west: -180,
    size: 90,
    columns: 4,
    tenths: new Int16Array(12).fill(Math.round(pm25 * 10)),
  })

  it('has the value, its level and its age', () => {
    expect(analysisAt(frame(33.4), HERE, NOW)).toEqual(estimate(33.4))
  })

  it('says why there is no value', () => {
    expect(analysisAt('loading', HERE, NOW)).toBe('loading')
    expect(analysisAt('failed', HERE, NOW)).toBe('failed')
    expect(analysisAt(frame(501), HERE, NOW)).toBe('beyond-scale')
    expect(analysisAt(frame(-0.1), HERE, NOW)).toBe('beyond-scale')
    expect(analysisAt({ ...frame(33.4), south: 90 }, HERE, NOW)).toBe('too-far')
  })

  it('becomes an old value in a tab left open', () => {
    expect(analysisAt(frame(33.4, 48), HERE, NOW)).toMatchObject({ stale: false })
    expect(analysisAt(frame(33.4, 49), HERE, NOW)).toMatchObject({ stale: true })
  })
})

describe('forecastHere', () => {
  const forecast: Extract<TodayCamsState, { status: 'ready' }> = {
    status: 'ready',
    cityName: 'Seoul',
    countryCode: 'KR',
    distanceKm: 3,
    current: 60,
    tier: 'unhealthy',
    series24h: [{ time: hoursAgo(0), p10: null, p50: 60, p90: null }],
    updatedAt: hoursAgo(6),
    stale: false,
  }
  const here = (more: Partial<typeof forecast>) => forecastHere({ ...forecast, ...more }, NOW)

  it('has the value of this hour, and whose it is', () => {
    expect(here({})).toEqual(estimate(60, { ageMs: 6 * HOUR, city: 'Seoul', km: 3, over: false }))
  })

  it('says why there is no value', () => {
    expect(forecastHere({ status: 'loading' }, NOW)).toBe('loading')
    expect(forecastHere({ status: 'missing' }, NOW)).toBe('failed')
  })

  it('takes no value from too far away to tell', () => {
    expect(here({ distanceKm: 100 })).toMatchObject({ pm25: 60 })
    expect(here({ distanceKm: 101 })).toBe('too-far')
  })

  it('takes a value of unknown age for an old one', () => {
    expect(here({ updatedAt: '', stale: null })).toMatchObject({ ageMs: null, stale: true })
  })

  it('has the value of the hour it is by now in a tab left open', () => {
    const [hour] = forecast.series24h
    const open = (...hours: [ago: number, pm25: number][]) =>
      here({ series24h: hours.map(([ago, p50]) => ({ ...hour, time: hoursAgo(ago), p50 })) })
    expect(open([1.5, 60], [0.5, 20], [-0.5, 8])).toMatchObject({ pm25: 20, tier: 'moderate', stale: false })
    // Once it has run out, its first value is what we last knew.
    expect(open([2, 60], [1, 20])).toMatchObject({ pm25: 60, tier: 'unhealthy', stale: true, over: true })
    // And two days after it was made, all of it is old.
    expect(here({ updatedAt: hoursAgo(49) })).toMatchObject({ stale: true, over: false })
  })

  it('passes on the range where there is one', () => {
    const hour = { time: hoursAgo(0), p10: 41, p50: 60, p90: 88 }
    expect(here({ series24h: [hour] })).toMatchObject({ range: [41, 88] })
    // Half a range is none.
    expect(known(here({ series24h: [{ ...hour, p90: null }] }))?.range).toBeUndefined()
  })
})

describe('otherCity', () => {
  const forecast = estimate(20, { city: 'Incheon', km: 11.6 })

  it('is the one that a forecast was made for, where that is not here', () => {
    const incheon = { name: ['Incheon', '인천'], km: 12 }
    expect(otherCity(forecast, ['Bucheon', '부천'])).toEqual(incheon)
    // A spot that only the device knows.
    expect(otherCity(forecast, null)).toEqual(incheon)
  })

  it('is none for a value that is for here', () => {
    expect(otherCity(forecast, ['Incheon', '인천'])).toBeNull()
    expect(otherCity(estimate(20), ['Bucheon', '부천'])).toBeNull()
  })
})

describe('adviseOn', () => {
  it('follows the higher value, whichever is shown', () => {
    const higher = ['Consider limiting time outside.', '밖에 있는 시간을 줄이는 편이 좋습니다.']
    expect(adviseOn(estimate(8), estimate(60))).toEqual(higher)
    expect(adviseOn(estimate(60), estimate(8))).toEqual(higher)
    expect(adviseOn(estimate(60), 'failed')).toEqual(higher)
  })

  it('does not listen to an old value', () => {
    expect(adviseOn(estimate(8), estimate(60, { stale: true }))).toEqual(
      adviseOn(estimate(8), 'too-far'),
    )
    expect(adviseOn(estimate(8, { stale: true }), estimate(60))[0]).toBe(
      'This value is old. The air may be different now.',
    )
  })

  it('calls no day fine while the other value is off the scale', () => {
    expect(adviseOn(estimate(8), 'beyond-scale')).toEqual([
      'The model analysis is off the top of our scale. Check a local source before you go out.',
      '모델 분석 값이 눈금 맨 위를 넘었습니다. 나가기 전에 가까운 곳의 측정값을 확인하세요.',
    ])
    // How old the value is stands next to it. The warning is nowhere else.
    expect(adviseOn(estimate(8, { stale: true }), 'beyond-scale')[0]).toMatch(/^The model analysis is off/)
  })
})

describe('compare', () => {
  it('names the other value when it is on another level', () => {
    expect(compare(estimate(8), estimate(60), 'forecast')).toEqual([
      'The city forecast says 60, unhealthy. The advice follows the higher of the two.',
      '도시 예보는 60, ‘나쁨’입니다. 조언은 둘 중 높은 쪽을 따릅니다.',
    ])
    expect(compare(estimate(60), estimate(8), 'analysis')).toEqual([
      'The model analysis says 8, good. The advice follows the higher of the two.',
      '모델 분석은 8, ‘좋음’입니다. 조언은 둘 중 높은 쪽을 따릅니다.',
    ])
  })

  it('says how far apart they are on the same level', () => {
    // These are 5.8 apart, but what is on the screen is 20 and 25.
    expect(compare(estimate(19.6), estimate(25.4), 'forecast')?.[0]).toMatch(/within 5/)
    expect(compare(estimate(20), estimate(25), 'forecast')?.[0]).toBe(
      'The two models are within 5 of each other.',
    )
    expect(compare(estimate(17.6), estimate(33.4), 'forecast')).toEqual([
      'The two models are 15 apart but on the same level.',
      '두 모델이 15만큼 다르지만 등급은 같습니다.',
    ])
    expect(compare(estimate(9.6), estimate(15), 'forecast')).toEqual([
      'The two models are 5.4 apart but on the same level.',
      '두 모델이 5.4만큼 다르지만 등급은 같습니다.',
    ])
    // To a computer this is 5.000000000000001.
    expect(compare(estimate(8.3), estimate(3.3), 'forecast')?.[0]).toMatch(/within 5/)
  })

  it('compares nothing with an old value, or with none', () => {
    expect(compare(estimate(8), null, 'forecast')).toBeNull()
    expect(compare(estimate(8), estimate(60, { stale: true }), 'forecast')).toBeNull()
    expect(compare(estimate(8, { stale: true }), estimate(9), 'forecast')).toBeNull()
  })

  it('still names a new value on another level next to an old one', () => {
    expect(compare(estimate(8, { stale: true }), estimate(60), 'forecast')).toEqual([
      'The city forecast says 60, unhealthy.',
      '도시 예보는 60, ‘나쁨’입니다.',
    ])
  })
})

it.each<[Partial<Estimate>, string, string]>([
  [
    { range: [41.2, 88.6] },
    'Eight times out of ten it is between 41 and 89.',
    '열 번 중 여덟 번은 41에서 89 사이입니다.',
  ],
  [
    {},
    'This model gives no range or quality score.',
    '이 모델은 값의 범위나 품질 점수를 주지 않습니다.',
  ],
])('writes how wrong a value with %j may be', (more, en, ko) => {
  expect(writeDoubt(estimate(60, more))).toEqual([en, ko])
})

it.each([
  [0, '0'],
  [7.34, '7.3'],
  [9.97, '10'],
  [12.4, '12'],
  [255.5, '256'],
])('writes a PM2.5 value of %d as %s', (pm25, written) => {
  expect(writeValue(pm25)).toBe(written)
})

it.each([15, 35, 55, 75, 150])('never writes a value above %d as if it were on the limit', (limit) => {
  for (const over of [0.01, 0.2, 0.49, 0.5, 1]) {
    const written = Number(writeValue(limit + over))
    expect(tierFromPm25(written), `${limit + over}`).toBe(tierFromPm25(limit + over))
    expect(Math.abs(written - limit - over)).toBeLessThanOrEqual(0.5)
  }
  expect(writeValue(limit)).toBe(String(limit))
  expect(writeValue(limit - 0.4)).toBe(String(limit))
})

it.each([
  [0.1, '1 hour ago', '1시간 전'],
  [5.4, '5 hours ago', '5시간 전'],
  [47, '47 hours ago', '47시간 전'],
  [50, '2 days ago', '2일 전'],
])('writes an age of %d hours in both languages', (hours, en, ko) => {
  const age = hours * HOUR
  expect([writeAge(age, 'en'), writeAge(age, 'ko')]).toEqual([en, ko])
})
