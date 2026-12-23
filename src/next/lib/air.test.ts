import { describe, expect, it } from 'vitest'
import type { TodayCamsState } from '../../hooks/useTodayCams'
import type { TodayGridState } from '../../hooks/useTodayGrid'
import { resolvePrimaryReading } from '../../lib/reading/resolvePrimaryReading'
import { tierFromPm25 } from '../../lib/reading/tier'
import {
  adviseOn,
  compare,
  estimatesHere,
  known,
  LEVEL_ENDS,
  writeAge,
  writeDoubt,
  writeValue,
  type Estimate,
} from './air'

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

describe('estimatesHere', () => {
  const analysis: Extract<TodayGridState, { status: 'ready' }> = {
    status: 'ready',
    pm25: 33.4,
    updatedAt: hoursAgo(5),
    stale: false,
    distanceKm: 48,
  }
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

  function here(grid: TodayGridState, cams: TodayCamsState) {
    const location = { lat: 37.57, lon: 126.98, label: 'Seoul, KR', source: 'search' } as const
    const reading = resolvePrimaryReading({ grid, cams, location, nowMs: NOW })
    return estimatesHere({ reading, grid, cams }, NOW)
  }

  it('has what both models say', () => {
    expect(here(analysis, forecast)).toEqual({
      analysis: estimate(33.4),
      forecast: estimate(60, { ageMs: 6 * HOUR, city: 'Seoul', km: 3 }),
    })
  })

  it('does not hold one value back until the other is in', () => {
    const early = here({ status: 'loading' }, forecast)
    expect(early.analysis).toBe('loading')
    expect(known(early.forecast)?.pm25).toBe(60)
    const late = here(analysis, { status: 'loading' })
    expect(known(late.analysis)?.pm25).toBe(33.4)
    expect(late.forecast).toBe('loading')
  })

  it('says why there is no value', () => {
    expect(here({ status: 'missing' }, { status: 'missing' })).toEqual({
      analysis: 'failed',
      forecast: 'failed',
    })
    const plausibility = { verdict: 'beyond-scale', reason: '' } as const
    const smoke = here({ ...analysis, pm25: 15_868, plausibility }, { status: 'missing' })
    expect(smoke.analysis).toBe('beyond-scale')
  })

  it('takes no value from too far away to tell', () => {
    expect(known(here({ ...analysis, distanceKm: 100 }, forecast).analysis)).not.toBeNull()
    expect(here({ ...analysis, distanceKm: 101 }, forecast).analysis).toBe('too-far')
    expect(known(here(analysis, { ...forecast, distanceKm: 100 }).forecast)).not.toBeNull()
    expect(here(analysis, { ...forecast, distanceKm: 101 }).forecast).toBe('too-far')
    expect(here({ status: 'missing' }, { ...forecast, distanceKm: 101 }).forecast).toBe('too-far')
  })

  it('takes a value of unknown age for an old one', () => {
    const said = here(
      { ...analysis, updatedAt: '' },
      { ...forecast, updatedAt: '', stale: null },
    )
    expect(said).toMatchObject({
      analysis: { ageMs: null, stale: true },
      forecast: { ageMs: null, stale: true },
    })
  })

  it('has the value of the hour it is by now in a tab left open', () => {
    const [hour] = forecast.series24h
    const open = (...hours: [ago: number, pm25: number][]) =>
      here(analysis, {
        ...forecast,
        series24h: hours.map(([ago, p50]) => ({ ...hour, time: hoursAgo(ago), p50 })),
      }).forecast
    expect(open([1.5, 60], [0.5, 20], [-0.5, 8])).toMatchObject({ pm25: 20, tier: 'moderate', stale: false })
    // Once it has run out, its first value is what we last knew.
    expect(open([2, 60], [1, 20])).toMatchObject({ pm25: 60, tier: 'unhealthy', stale: true })
  })

  it('passes on the range and the quality score where a model gives them', () => {
    const hour = { time: hoursAgo(0), p10: 41, p50: 60, p90: 88 }
    const said = here({ ...analysis, dqss: 82 }, { ...forecast, series24h: [hour] })
    expect(said).toMatchObject({ analysis: { quality: 82 }, forecast: { range: [41, 88] } })
    // Half a range is none.
    const half = here(analysis, { ...forecast, series24h: [{ ...hour, p90: null }] })
    expect(known(half.forecast)?.range).toBeUndefined()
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
    { range: [41.2, 88.6], quality: 82 },
    'Eight times out of ten it is between 41 and 89.',
    '열 번 중 여덟 번은 41에서 89 사이입니다.',
  ],
  [{ quality: 81.6 }, 'Data quality: 82 out of 100.', '자료 품질은 100점 중 82점입니다.'],
  // The lowest score is a score, and not a missing one.
  [{ quality: 0 }, 'Data quality: 0 out of 100.', '자료 품질은 100점 중 0점입니다.'],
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
