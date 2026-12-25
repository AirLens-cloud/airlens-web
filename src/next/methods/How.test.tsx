import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useTodayCams, type TodayCamsState } from '../../hooks/useTodayCams'
import { SEOUL_DEFAULT as SEOUL } from '../../lib/location/resolveLocation'
import type { ForecastBandResponse } from '../../types/forecastBand'
import { useAnalysis, type Frame } from '../lib/analysis'
import { useLang } from '../lib/lang'
import { useRanges } from '../lib/ranges'
import { useReadings, type Readings } from '../lib/readings'
import { veilOf } from '../scene/haze'
import type Sky from '../scene/Sky'
import How from './How'

vi.mock('../../hooks/useTodayCams', () => ({ useTodayCams: vi.fn() }))
vi.mock(import('../lib/analysis'), async (load) => ({ ...(await load()), useAnalysis: vi.fn() }))
vi.mock(import('../lib/readings'), async (load) => ({ ...(await load()), useReadings: vi.fn() }))
vi.mock(import('../lib/ranges'), async (load) => ({ ...(await load()), useRanges: vi.fn() }))

/** What the picture was last told. */
let sky: ComponentProps<typeof Sky>
vi.mock('../scene/Sky', () => ({
  default: (told: ComponentProps<typeof Sky>) => {
    sky = told
    return <div role="img" aria-label={told.label} />
  },
}))

/** 20 past noon in Seoul. */
const NOW = Date.parse('2026-12-25T03:20:00Z')
const HOUR = 3_600_000
/** The start of an hour, counted from the one it is. */
const hour = (ahead: number) => new Date(NOW - HOUR / 3 + ahead * HOUR).toISOString()

/** The same value everywhere. */
const analysis = (pm25: number): Frame => ({
  ms: NOW - 10 * HOUR,
  lead: 0,
  south: -90,
  west: -180,
  size: 90,
  columns: 4,
  tenths: new Int16Array(12).fill(pm25 * 10),
})

const forecast = (values: number[], more = {}): TodayCamsState => ({
  status: 'ready',
  cityName: 'Seoul',
  countryCode: 'KR',
  distanceKm: 1,
  current: 1,
  tier: 'good',
  series24h: values.map((p50, i) => ({ time: hour(i), p10: null, p50, p90: null })),
  updatedAt: new Date(NOW - 3 * HOUR).toISOString(),
  stale: false,
  ...more,
})

/** Stations from the middle of Seoul on, each 5 km further north and 5 km further east. */
const readings = (...values: number[]): Readings => ({
  hourMs: NOW - 7 * HOUR,
  stations: values.map((pm25, i) => ({
    lat: SEOUL.lat + (5 * i) / 111.195,
    lon: SEOUL.lon + (5 * i) / 88.14,
    pm25,
  })),
})

const band = (
  ends: [hours: number, low: number, high: number][],
  share: number | null = 0.86,
): ForecastBandResponse => ({
  schema_version: 'w3-band-v1',
  generated_at: new Date(NOW - 3 * HOUR).toISOString(),
  model: 'm',
  issue_time: hour(-4),
  cities: [
    { name: 'Tokyo', horizons: [] },
    {
      name: 'Seoul',
      horizons: ends.map(([hours, p10, p90]) => ({
        lead_hours: 24,
        valid_time: hour(hours),
        p10,
        p50: 40,
        p90,
      })),
    },
  ],
  uncertainty: {
    method: null,
    provisional_horizons: [],
    picp80_claim_by_horizon: { 24: { picp80_holdout: share, n_holdout: 1000, status: 'ok' } },
  },
  dqss: null,
})

const HOURS = [65, 42.4, 20, 7.7]

interface Given {
  value?: ReturnType<typeof useAnalysis>
  cams?: TodayCamsState
  measured?: ReturnType<typeof useReadings>
  ranges?: ReturnType<typeof useRanges>
}

function open({
  value = analysis(16.4),
  cams = forecast(HOURS),
  measured = readings(25, 76, 31),
  ranges = band([
    [2, 40, 60],
    [21, 31, 74.2],
  ]),
}: Given = {}) {
  vi.mocked(useAnalysis).mockReturnValue(value)
  vi.mocked(useTodayCams).mockReturnValue(cams)
  vi.mocked(useReadings).mockReturnValue(measured)
  vi.mocked(useRanges).mockReturnValue(ranges)
  return render(<How />)
}

/** The page once `at` steps have gone by, each of them as high as the screen. */
function goTo(at: number) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const place = [...(this.parentElement?.children ?? [])].indexOf(this)
    return { bottom: (place + 1 - at) * innerHeight, height: innerHeight } as DOMRect
  })
  fireEvent.scroll(window)
}

const find = <E extends HTMLElement>(css: string) => document.querySelector<E>(css)
const all = (css: string) => [...document.querySelectorAll<HTMLElement>(css)]
/** What each step says, from the first one after the question. */
const cards = () => all('.nx-how-step').map((step) => step.querySelector('.nx-how-card')!)
const said = (step: number) => [...cards()[step - 1].children].map((part) => part.textContent)
/** How much of the view is given to a step. */
const share = (step: string) => Number(find('.nx-view')!.style.getPropertyValue(`--${step}`))
const air = () => sky.cut!.slices.map(({ pm25 }) => pm25)
const moment = () => sky.moment!()!
const korean = () => act(() => useLang.setState({ lang: 'ko' }))
const slider = () => screen.getByRole<HTMLInputElement>('slider')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  useLang.setState({ lang: 'en' })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('opens on Seoul as every screen would draw it, and says so', () => {
  open()
  goTo(0)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('How a number becomes a view')
  expect(sky).toMatchObject({ picture: 'seoul', word: '16' })
  expect(sky.pm25).toBeCloseTo(16.4)
  expect(moment()).toMatchObject({ light: 0, sunk: 0, clock: null, square: 0 })
  expect(find('.nx-ask-side')!.textContent).toBe(
    'This is Seoul, drawn from 16 µg/m³ of PM2.5. Scroll to see where the 16 comes from, and what it leaves out. This is not a live camera. Jongmyo and Bukhansan, Seoul. Video from Pexels.',
  )
  expect(sky.label).toContain('A view of Seoul that changes with each step')
  korean()
  expect(find('.nx-ask-side')!.textContent).toBe(
    'PM2.5 16 µg/m³로 그린 서울입니다. 내려가면 이 숫자가 어디서 왔고 무엇을 빠뜨리는지 보입니다. 실시간 카메라가 아닙니다. 서울 종묘와 북한산. Pexels 영상.',
  )
})

it('says so where the value that it opens with is old', () => {
  open({ value: { ...analysis(16.4), ms: NOW - 60 * HOUR } })
  expect(find('.nx-ask-side')!.textContent).toContain(
    'This value is old. The air may be different now. This is not a live camera.',
  )
  expect(said(2)[2]).toBe('Model analysis, from 3 days ago')
  korean()
  expect(find('.nx-ask-side')!.textContent).toContain(
    '오래된 값입니다. 지금 공기와 다를 수 있습니다. 실시간 카메라가 아닙니다.',
  )
})

it('has what each source says, whose it is and how old', () => {
  open()
  expect(cards().map((card) => card.querySelector('h2')!.textContent)).toEqual([
    'No number, no sky',
    'One number for a wide square',
    'A second model fills in the hours',
    'Stations measure only where they stand',
    'A range admits how far off it could be',
    'Haze takes the far things first',
  ])
  expect(said(2)[1]).toContain('the city and the hills share the 16.')
  expect(said(2)[2]).toBe('Model analysis, from 10 hours ago')
  expect(said(3)[1]).toContain('Over the next 3 hours it has Seoul at 7.7 to 65 µg/m³.')
  expect(said(3)[2]).toBe('City forecast, fetched 3 hours ago')
  expect(said(4)[1]).toContain(
    'Within 20 km of the middle of Seoul we have readings from 3: 25 to 76 µg/m³.',
  )
  expect(said(4)[2]).toBe('AirKorea, through OpenAQ, measured 7 hours ago')
  // The furthest one, and rounded down: 86 in 100 is not nine in ten.
  expect(said(5)[1]).toContain('For tomorrow 09:00 in Seoul we say 31 to 74 µg/m³.')
  expect(said(5)[1]).toContain(
    'On past days, in all the cities we forecast, that reading was inside the range about 8 times in 10.',
  )
  expect(said(5)[2]).toBe('Made by AirLens with TimesFM 3 hours ago, for 2 cities')
  expect(screen.getByRole('link', { name: 'See how often the two models agree' })).toHaveProperty(
    'pathname',
    '/trust',
  )
})

it('reads the same in Korean', () => {
  open()
  korean()
  expect(said(2)).toEqual([
    '넓은 칸 하나에 숫자 하나',
    'NOAA의 GEFS-Aerosols 모델을 가로세로 1도, 약 100km 칸으로 씁니다. 칸마다 값은 하나입니다. 여기 보이는 풍경은 모두 칸 하나 안에 있어, 도시와 산이 같은 16입니다.',
    '모델 분석, 10시간 전 값',
  ])
  expect(said(3)[1]).toContain('앞으로 3시간 동안 서울은 7.7~65 µg/m³입니다.')
  expect(said(3)[2]).toBe('도시 예보, 3시간 전에 받음')
  expect(said(4)[1]).toContain('20km 안에서는 3곳의 값을 받고 있고, 잰 값은 25~76 µg/m³입니다.')
  expect(said(4)[2]).toBe('에어코리아(OpenAQ 경유), 7시간 전에 측정')
  expect(said(5)[1]).toContain('서울의 내일 09:00 값은 31~74 µg/m³로 봅니다.')
  expect(said(5)[1]).toContain(
    '우리가 예측하는 모든 도시에서 지난 날짜로 시험했을 때, 실제 가운뎃값은 10번 중 8번쯤 범위 안에 들었습니다.',
  )
  expect(said(5)[2]).toBe('AirLens가 TimesFM으로 3시간 전에 계산, 2개 도시')
  expect(all('.nx-how-ends p').map((end) => end.textContent)).toEqual(['낮은 쪽31', '높은 쪽74'])
})

it('counts the hours from the start of the one it is', () => {
  vi.setSystemTime(NOW + HOUR / 2)
  open()
  expect(said(3)[1]).toContain('Over the next 3 hours')
})

it('says so where a range has not been tested enough', () => {
  open({ ranges: band([[5, 31, 74]], null) })
  expect(said(5)[1]).toContain('For 17:00 in Seoul we say 31 to 74 µg/m³.')
  expect(said(5)[1]).toContain('It has not been tested enough to say how often it is right.')
  korean()
  expect(said(5)[1]).toContain('서울의 17:00 값은')
  expect(said(5)[1]).toContain('얼마나 자주 맞는지 말할 만큼 시험하지는 못했습니다.')
})

describe('the view, as far as the reader has come', () => {
  const STEPS = ['whole', 'nothing', 'squares', 'hours', 'stations', 'range', 'tried']

  it.each(STEPS.map((step, i) => [step, i] as const))('is given to "%s"', (step, at) => {
    open()
    goTo(at)
    expect(STEPS.map(share)).toEqual(STEPS.map((one) => (one === step ? 1 : 0)))
  })

  it('has the haze and the light of every hour, each in its part', () => {
    open()
    goTo(3)
    expect(air()).toEqual(HOURS)
    expect(moment()).toMatchObject({ light: 1, sunk: 1, square: 0 })
    // From noon to three o'clock on Christmas Day.
    expect(sky.cut!.slices.map(({ sun }) => sun)).toEqual(
      [28.6, 28.7, 25.6, 19.8].map((height) => expect.closeTo(height, 1)),
    )
    const hours = all('.nx-how-hours p')
    expect(hours.map((one) => one.textContent)).toEqual(['65now', '4213:00', '2014:00', '7.715:00'])
    expect(hours.map(({ dataset }) => dataset.day)).toEqual(Array(4).fill('true'))
    // Their size leaves room for the longest of them: "7.7".
    const { style } = find('.nx-how-hours')!
    expect(['--count', '--chars'].map((name) => style.getPropertyValue(name))).toEqual(['4', '3'])
  })

  it('writes the hours on a dark shade where it is dark', () => {
    open({ cams: forecast(Array(9).fill(20)) })
    // The sun is down before six.
    expect(all('.nx-how-hours p').map(({ dataset }) => dataset.day)).toEqual([
      ...Array(6).fill('true'),
      ...Array(3).fill(undefined),
    ])
  })

  it('has both ends of the range, half of it each', () => {
    open()
    goTo(5)
    expect(air()).toEqual([31, 74.2])
    vi.spyOn(find('.nx-view')!, 'clientWidth', 'get').mockReturnValue(1000)
    expect(sky.cut!.edges()).toEqual([0, 500])
    expect(moment()).toMatchObject({ light: 0, sunk: 1 })
  })

  it('is in squares as wide as the one with the value', () => {
    open()
    expect(find('.nx-how-square')!.textContent).toBe('16')
    vi.spyOn(find('.nx-how-square')!, 'getBoundingClientRect').mockReturnValue({
      width: 130.9,
    } as DOMRect)
    expect(moment().square).toBe(0)
    goTo(1.7)
    expect(moment().square).toBeLessThan(130)
    goTo(2)
    expect(moment().square).toBe(130.9)
  })

  it('shows through at the stations, which stand as on a map', () => {
    open({ measured: readings(25, 76, 31, 30) })
    // The fourth is more than 20 km away.
    const holes = all('circle.nx-how-station')
    expect(holes).toHaveLength(3)
    const place = (mark: Element) =>
      ['--east', '--north'].map((way) => Number((mark as HTMLElement).style.getPropertyValue(way)))
    expect(holes.map(place)).toEqual(
      [0, 0.25, 0.5].map((far) => [expect.closeTo(far, 2), expect.closeTo(far, 2)]),
    )
    // The lowest and the highest have their reading beside them.
    const rings = all('b.nx-how-station')
    expect(rings.map((ring) => ring.textContent)).toEqual(['25', '76'])
    expect(rings.map(place)).toEqual([place(holes[0]), place(holes[1])])
  })

  it('writes the two readings away from each other, and never off the view', () => {
    const sides = (...ends: [pm25: number, east: number][]) => {
      cleanup()
      open({
        measured: {
          hourMs: NOW,
          stations: ends.map(([pm25, east]) => ({
            lat: SEOUL.lat,
            lon: SEOUL.lon + (20 * east) / 88.14,
            pm25,
          })),
        },
      })
      return all('b.nx-how-station').map(({ dataset }) => dataset.left ?? 'right')
    }
    expect(sides([25, -0.5], [76, 0.5])).toEqual(['true', 'right'])
    expect(sides([25, 0.5], [76, -0.5])).toEqual(['right', 'true'])
    expect(sides([25, -0.9], [76, -0.5])).toEqual(['right', 'right'])
    expect(sides([25, 0.5], [76, 0.9])).toEqual(['true', 'true'])
  })

  it('writes the reading of a single station once', () => {
    open({ measured: readings(25) })
    expect(all('b.nx-how-station').map((ring) => ring.textContent)).toEqual(['25'])
    expect(said(4)[1]).toContain('we have readings from 1: 25 µg/m³.')
  })

  it('has the haze of its own on each part, for a picture without a canvas', () => {
    open()
    goTo(6)
    fireEvent.change(slider(), { target: { value: 50 } })
    const hazes = (css: string) =>
      all(css).map((part) => Number(part.style.getPropertyValue('--haze')))
    expect(hazes('.nx-how-whole')).toEqual([expect.closeTo(veilOf(16.4))])
    expect(hazes('.nx-how-tried')).toEqual([veilOf(82)])
    expect(hazes('.nx-how-hours > div')).toEqual(HOURS.map(veilOf))
    expect(hazes('.nx-how-ends > div')).toEqual([31, 74.2].map(veilOf))
  })

  it('goes with a phone that is turned, and lets go of the page with the reader', () => {
    const { unmount } = open()
    goTo(2)
    vi.mocked(Element.prototype.getBoundingClientRect).mockReturnValue({ bottom: 0 } as DOMRect)
    fireEvent(window, new Event('resize'))
    expect(share('tried')).toBe(1)
    unmount()
    expect(() => fireEvent.scroll(window)).not.toThrow()
  })
})

describe('a number to try', () => {
  const goes = (along: number) => fireEvent.change(slider(), { target: { value: along } })

  it('starts as the one that it has', () => {
    open()
    goTo(6)
    expect(slider().getAttribute('aria-valuetext')).toBe('16 µg/m³, Moderate')
    expect(slider().value).toBe('14')
    expect(new Set(air())).toEqual(new Set([expect.closeTo(16.4)]))
    expect(moment()).toMatchObject({ clock: '16', sunk: 0 })
  })

  it('is there as soon as the text of the last step is: the slider comes after the steps', () => {
    open()
    goTo(6)
    expect(cards()).toHaveLength(6)
    expect(share('tried')).toBe(1)
    const steps = find('.nx-how-steps')!
    expect(steps.contains(slider())).toBe(false)
    expect(steps.compareDocumentPosition(slider())).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('is in the haze, behind the hills and next to the slider', () => {
    open()
    goTo(6)
    goes(50)
    expect(slider().value).toBe('50')
    expect(slider().getAttribute('aria-valuetext')).toBe('82 µg/m³, Very unhealthy')
    expect(find('.nx-how-try .nx-value-number')!.textContent).toBe('82 µg/m³')
    expect(find('.nx-how-try .nx-level')!.dataset.level).toBe('very-unhealthy')
    expect(air()).toEqual([82, 82])
    expect(moment().clock).toBe('82')
    korean()
    expect(slider().getAttribute('aria-valuetext')).toBe('82 µg/m³, 매우 나쁨')
  })

  it('leaves the other steps as they are', () => {
    open()
    goTo(6)
    goes(100)
    expect(air()).toEqual([350, 350])
    goTo(0.5)
    expect(moment()).toMatchObject({ clock: null, sunk: 0 })
    goTo(0)
    expect(air()).toEqual(HOURS.map(() => expect.closeTo(16.4)))
    expect(sky.word).toBe('16')
  })
})

describe('where a source has nothing', () => {
  const NOTHING = 'There is no value to draw right now, so this part of the view stays covered.'
  /** The slider is there for a number, and has none yet. */
  const expectNone = () => {
    expect(slider().value).toBe('0')
    expect(slider().getAttribute('aria-valuetext')).toBe('No value')
    expect(find('.nx-how-try .nx-value-number')!.textContent).toBe('– µg/m³')
    expect(find('.nx-how-try .nx-level')).toBeNull()
  }

  it.each([
    ['the forecast failed', 3, { cams: { status: 'missing' } }],
    ['the forecast is old', 3, { cams: forecast(HOURS, { stale: true }) }],
    ['the forecast is for a place far away', 3, { cams: forecast(HOURS, { distanceKm: 300 }) }],
    ['the forecast is for the city next to it', 3, { cams: forecast(HOURS, { cityName: 'Incheon' }) }],
    ['the forecast is about to end', 3, { cams: forecast([20, 21]) }],
    ['the readings failed', 4, { measured: 'failed' }],
    ['there are no readings for now', 4, { measured: 'none' }],
    ['no station is near', 4, { measured: readings() }],
    ['the ranges failed', 5, { ranges: 'failed' }],
    ['the ranges are over', 5, { ranges: band([[0, 31, 74]]) }],
  ] as [string, number, Given][])('covers its step and says so: %s', (_, step, given) => {
    open(given)
    goTo(step)
    expect(share('nothing')).toBe(1)
    expect(new Set(air())).toEqual(new Set([0]))
    expect(cards()[step - 1].textContent).toContain(NOTHING)
    // Nor is it told whose value it is.
    expect(find(`.nx-how-step:nth-of-type(${step}) .nx-how-source`)).toBeNull()
    // The others stay as they are.
    for (const other of [3, 4, 5].filter((one) => one !== step)) {
      goTo(other)
      expect(share('nothing')).toBe(0)
      expect(cards()[other - 1].textContent).not.toContain(NOTHING)
    }
    korean()
    expect(cards()[step - 1].textContent).toContain('지금 그릴 수 있는 값이 없어 풍경의 이 부분을 덮어 둡니다.')
  })

  it.each([
    [3, { cams: { status: 'loading' } }, 'Over the next – hours it has Seoul at – to – µg/m³.'],
    [4, { measured: 'loading' }, 'Within 20 km of the middle of Seoul we have readings from –: – to – µg/m³.'],
    [5, { ranges: 'loading' }, 'For tomorrow –:– in Seoul we say – to – µg/m³.'],
    [5, { ranges: 'loading' }, 'inside the range about – times in 10.'],
  ] as [number, Given, string][])(
    'keeps the room of what is on its way: step %d',
    (step, given, words) => {
      open(given)
      goTo(step)
      expect(share('nothing')).toBe(1)
      expect(said(step)[1]).toContain(words)
      expect(said(step)[2]).toBe('Loading…')
    },
  )

  it('shows it as soon as it is there, to a reader who does not move', () => {
    const { rerender } = open({ cams: { status: 'loading' } as TodayCamsState })
    goTo(3)
    expect(find('.nx-how-nothing')!.textContent).toBe('No value')
    expect([share('nothing'), share('hours')]).toEqual([1, 1])
    vi.mocked(useTodayCams).mockReturnValue(forecast(HOURS))
    rerender(<How />)
    expect([share('nothing'), share('hours')]).toEqual([0, 1])
    expect(air()).toEqual(HOURS)
  })

  it('covers all of it while the value is on its way, with the steps in place', () => {
    open({ value: 'loading' })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(sky.pm25).toBeNull()
    expect(sky.label).toBe('A covered sky: there is no value to draw yet.')
    expect(find('.nx-how-marks')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading…')
    expect(cards()).toHaveLength(6)
    expect(said(2)[1]).toContain('the city and the hills share the –.')
    expect(said(2)[2]).toBe('Loading…')
    expect(sky.word).toBe('')
    expect(find('.nx-ask-side')!.textContent).toBe('')
    expectNone()
  })

  it.each([
    ['could not be loaded', 'failed', 'We could not load the air in Seoul.', '서울의 공기를 불러오지 못했습니다.'],
    [
      'is off the scale',
      analysis(1200),
      'The value here is off our scale, so we do not show it.',
      '이곳의 값이 눈금을 벗어나 보여 드리지 않습니다.',
    ],
  ] as [string, Given['value'], string, string][])('covers what needs the value where that %s', (_, value, why, whyKo) => {
    open({ value })
    const covered = [0, 1, 2, 3, 4, 5, 6].map((at) => {
      goTo(at)
      return share('nothing')
    })
    expect(covered).toEqual([1, 1, 1, 0, 0, 0, 1])
    expect(find('.nx-how-nothing')).not.toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getByRole('alert').textContent).toContain(why)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeDefined()
    expect(said(2)[1]).toContain(`each with a single value. ${NOTHING}`)
    expect(said(2)[2]).toBeUndefined()
    // No square says "0", which nobody sent. The picture is in none either.
    expect(find('.nx-how-square')).toBeNull()
    goTo(2)
    expect(moment().square).toBe(0)
    // The others go on without it.
    goTo(3)
    expect(sky).toMatchObject({ pm25: 0, word: '' })
    expect(sky.label).toContain('A view of Seoul that changes with each step')
    expect(air()).toEqual(HOURS)
    expect(all('.nx-how-hours p')).toHaveLength(HOURS.length)
    expect(said(3)[1]).toContain('it has Seoul at 7.7 to 65 µg/m³.')
    korean()
    expect(screen.getByRole('alert').textContent).toContain(whyKo)
    expect(said(2)[1]).toContain('지금 그릴 수 있는 값이 없어 풍경의 이 부분을 덮어 둡니다.')
  })

  it('draws the number that the reader picks where it has none', () => {
    open({ value: 'failed' })
    goTo(6)
    expect(moment().clock).toBeNull()
    expectNone()
    fireEvent.change(slider(), { target: { value: 50 } })
    expect(share('nothing')).toBe(0)
    expect(new Set(air())).toEqual(new Set([82]))
    expect(moment().clock).toBe('82')
    expect(slider().getAttribute('aria-valuetext')).toBe('82 µg/m³, Very unhealthy')
    goTo(0)
    expect(share('nothing')).toBe(1)
  })

  const NONE: Given = {
    value: 'failed',
    cams: { status: 'missing' } as TodayCamsState,
    measured: 'failed',
    ranges: 'failed',
  }

  it.each([
    ['the hours', { cams: forecast(HOURS) }],
    ['the stations', { measured: readings(25, 76) }],
    ['the range', { ranges: band([[21, 31, 74]]) }],
  ] as [string, Given][])('starts to draw with only %s', (_, given) => {
    open({ ...NONE, ...given })
    expect(sky.pm25).toBe(0)
    expect(sky.label).toContain('A view of Seoul that changes with each step')
  })

  it('starts with the first number where nothing has come at all', () => {
    open(NONE)
    expect(sky.pm25).toBeNull()
    expect(sky.label).toBe('A covered sky: there is no value to draw yet.')
    expect(find('.nx-how-ends')!.style.getPropertyValue('--chars')).toBe('1')
    fireEvent.change(slider(), { target: { value: 50 } })
    expect(sky.pm25).not.toBeNull()
  })
})
