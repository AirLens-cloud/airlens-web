import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLocationChoiceStore, type LocationChoice } from '../../store/locationChoiceStore'
import type { ForecastPayload } from '../../types/forecast'
import { useAnalysis, type Frame } from '../lib/analysis'
import { useForecast } from '../lib/forecast'
import { useLang } from '../lib/lang'
import type Sky from '../scene/Sky'
import Trust from './Trust'

vi.mock(import('../lib/analysis'), async (load) => ({ ...(await load()), useAnalysis: vi.fn() }))
vi.mock(import('../lib/forecast'), async (load) => ({ ...(await load()), useForecast: vi.fn() }))
/** The table of what there is to know, which has tests of its own. */
vi.mock('./Sources', () => ({ default: () => <i id="sources" /> }))

/** What the picture was last told. */
let sky: ComponentProps<typeof Sky>
vi.mock('../scene/Sky', () => ({
  default: (told: ComponentProps<typeof Sky>) => {
    sky = told
    return <div role="img" aria-label={told.label} />
  },
}))

const HOUR = 3_600_000
const ago = (hours: number) => Date.now() - hours * HOUR
const written = (hours: number) => new Date(ago(hours)).toISOString()

/** What the analysis and the forecast say, or nothing. Each city lies ten degrees east of the
    one before it, on the equator. */
type Air = Record<string, [analysis: number | null, forecast: number | null]>
const AIR: Air = {
  Seoul: [16, 92],
  Busan: [15.2, 12],
  Tokyo: [20, null],
  Paris: [30, 36],
  London: [null, 14],
  Jeju: [6, 8.24],
}
const analysis = (air: Air): Frame => ({
  ms: ago(5),
  lead: 0,
  south: 0,
  west: 0,
  size: 10,
  columns: 36,
  tenths: Int16Array.from({ length: 36 }, (_, i) => (Object.values(air)[i]?.[0] ?? -0.1) * 10),
})
const forecast = (air: Air): ForecastPayload => ({
  generated_at: written(3),
  model_version: 'v1',
  cities: Object.entries(air).map(([name, [, pm25]], i) => ({
    name,
    country_code: 'KR',
    lat: 0,
    lon: i * 10,
    hourly: pm25 === null ? [] : [{ time: written(0.5), pm25 }],
  })),
})

const near = (lon: number): LocationChoice => ({ lat: 0, lon, label: 'Somewhere, KR', source: 'search' })
const BUSAN = near(10)

interface Given {
  air?: Air
  values?: ReturnType<typeof useAnalysis>
  said?: ReturnType<typeof useForecast>
  /** Where the reader is, or what is known of that. */
  place?: LocationChoice | 'loading' | 'failed'
}

function open({ air = AIR, values = analysis(air), said = forecast(air), place = 'failed' }: Given = {}) {
  vi.mocked(useAnalysis).mockReturnValue(values)
  vi.mocked(useForecast).mockReturnValue(said)
  useLocationChoiceStore.setState({
    choice: typeof place === 'string' ? null : place,
    approx: { status: place === 'loading' ? 'pending' : 'failed' },
    approxRequested: true,
    requesting: false,
    denied: false,
  })
  return render(<Trust />)
}

const find = <E extends HTMLElement>(css: string) => document.querySelector<E>(css)
const texts = (css: string) => [...find(css)!.children].map((part) => part.textContent)
const title = () => screen.getByRole('heading', { level: 1 }).textContent
/** The name of the city that is open, and its values. */
const says = () => texts('.nx-slices-text')
const notes = () => texts('.nx-compare-notes')
const slider = () => screen.getByRole<HTMLInputElement>('slider')
const goTo = (value: number) => fireEvent.change(slider(), { target: { value } })
const type = (value: string) => {
  fireEvent.click(screen.getByRole('combobox'))
  fireEvent.change(screen.getByRole('combobox'), { target: { value } })
}
const korean = () => act(() => useLang.setState({ lang: 'ko' }))
const pairs = () => [...document.querySelectorAll<HTMLElement>('.nx-dots > *')]
const at = (mark: Element) => Number((mark as HTMLElement).style.getPropertyValue('--at'))
const sixths = (...ends: number[]) => ends.map((end) => expect.closeTo(end / 6, 6))

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  Element.prototype.setPointerCapture = vi.fn()
  useLang.setState({ lang: 'en' })
})

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  Reflect.deleteProperty(Element.prototype, 'setPointerCapture')
  vi.restoreAllMocks()
})

it('says in how many cities the two models agree, of those that both have a value for', () => {
  open()
  expect(title()).toBe('Two models agree in 2 of 4 cities')
  korean()
  expect(title()).toBe('두 모델이 맞아떨어지는 도시는 4곳 중 2곳입니다')
})

it('cuts the view into the cities, from the closest to the furthest apart, each with both values', () => {
  open()
  // Jeju, Busan, Paris and Seoul.
  expect(sky.cut!.slices.map(({ pm25 }) => pm25)).toEqual([6, 8.24, 15.2, 12, 30, 36, 16, 92])
  // They are to be compared by their haze, whatever the sun does there.
  expect(sky.cut!.even).toBe(true)
  expect(new Set(sky.cut!.slices.map(({ sun }) => sun)).size).toBe(1)
  expect(sky.word).toBe('Same air')
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
    'One view cut into 4 cities, each split between two models. Toward the right the two halves differ more.',
  )
})

it('has the line between the two in the middle of each', () => {
  open()
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const place = [...(this.parentElement?.children ?? [])].indexOf(this)
    const isRow = this.className === 'nx-slices-row'
    return { left: isRow ? 100 : 100 + place * 80, width: 80 } as DOMRect
  })
  expect(sky.cut!.edges()).toEqual([0, 40, 80, 120, 160, 200, 240, 280])
})

it('stands both values of the open one side by side, and says what they mean', () => {
  open()
  expect(says()).toEqual(['Seoul PM2.5, µg/m³', 'Model analysis 16', 'City forecast 92'])
  expect(notes().slice(0, 3)).toEqual([
    '76 apart Moderate by the analysis, very unhealthy by the forecast',
    'Today in Seoul',
    'Model analysisCity forecast5 or less apart',
  ])
  expect(find('.nx-compare-notes .nx-button')!.getAttribute('href')).toBe('/today?city=seoul')
  expect(slider().getAttribute('aria-valuetext')).toBe(
    'Seoul, Model analysis 16, City forecast 92, 76 apart, Moderate by the analysis, very unhealthy by the forecast',
  )
  korean()
  expect(says()).toEqual(['서울 PM2.5, µg/m³', '모델 분석 16', '도시 예보 92'])
  expect(notes().slice(0, 3)).toEqual([
    '차이 76 분석은 ‘보통’, 예보는 ‘매우 나쁨’',
    '서울의 오늘',
    '모델 분석도시 예보차이 5 이하',
  ])
})

it('says so where both mean the same, and where they are the same', () => {
  open({ air: { Seoul: [40, 50], Busan: [8, 8.04] } })
  expect(notes()[0]).toBe('10 apart Both say unhealthy for sensitive groups')
  goTo(0)
  expect(notes()[0]).toBe('The same value Both say good')
  korean()
  expect(notes()[0]).toBe('같은 값 둘 다 ‘좋음’')
})

it('says whose view it is, how old the values are and why they part', () => {
  open()
  expect(notes()[3]).toBe(
    'Each line joins the two values of a city. The faint ones across are where one level of air quality ends and the next begins. ' +
      'All 4 cities share one view: Jongmyo and Bukhansan, Seoul. Video from Pexels. ' +
      'Cities left out because one of the two has no value to draw: 2. ' +
      'The model analysis is from 5 hours ago. The city forecast is for this hour, and was fetched 3 hours ago. ' +
      'They part because they are different models, because the analysis has one value for roughly 100 km, and because it is from an earlier hour. ' +
      'Neither gives a range or a quality score.',
  )
  // Of one and the same city, whichever is open.
  goTo(2)
  expect(says()[0]).toBe('Paris PM2.5, µg/m³')
  expect(notes()[3]).toContain('All 4 cities share one view: Jongmyo and Bukhansan, Seoul.')
  korean()
  expect(notes()[3]).toContain('한쪽에 그릴 값이 없어 뺀 도시: 2곳.')
})

it('speaks of cities that are left out only where there are any', () => {
  open({ air: { Seoul: [16, 92], Busan: [15.2, 12] } })
  expect(notes()[3]).not.toContain('left out')
})

it('has the two of a single city on their scale as well', () => {
  open({ air: { Seoul: [16, 92] } })
  expect(says()).toEqual(['Seoul PM2.5, µg/m³', 'Model analysis 16', 'City forecast 92'])
  expect(pairs().map((pair) => pair.querySelectorAll('small').length)).toEqual([5])
  expect(screen.queryByRole('slider')).toBeNull()
})

describe('the dots', () => {
  it('have a pair for each city, where every level is as high as the others', () => {
    open()
    expect(pairs().map((pair) => [...pair.querySelectorAll('i')].map(at))).toEqual([
      sixths(6 / 15, 8.24 / 15), // both good
      sixths(1 + 0.2 / 20, 12 / 15), // moderate and good
      sixths(1 + 15 / 20, 2 + 1 / 20), // moderate and unhealthy for sensitive groups
      sixths(1 + 1 / 20, 4 + 17 / 75), // moderate and very unhealthy
    ])
    // They stand where another screen has its bars.
    expect(find('.nx-slices-bars')).toBeNull()
    expect(pairs()[3].querySelector('[data-model=forecast]')).toBe(pairs()[3].querySelectorAll('i')[1])
  })

  it('are joined: straight up where they stand on top of each other, across where the city is open', () => {
    open()
    const lines = pairs().map((pair) =>
      ['x1', 'y1', 'x2', 'y2'].map((end) => Number(pair.querySelector('line')!.getAttribute(end))),
    )
    expect(lines[0]).toEqual([0.5, expect.closeTo(1 - 6 / 90, 6), 0.5, expect.closeTo(1 - 8.24 / 90, 6)])
    expect(lines[3]).toEqual([0, expect.closeTo(1 - 1.05 / 6, 6), 1, expect.closeTo(1 - (4 + 17 / 75) / 6, 6)])
  })

  it('tell those that agree, and have the scale where one is open', () => {
    open()
    expect(pairs().map(({ dataset }) => dataset.agree)).toEqual(['true', 'true', undefined, undefined])
    const ticks = () => pairs().map((pair) => [...pair.querySelectorAll('small')])
    expect(ticks().map((of) => of.length)).toEqual([0, 0, 0, 5])
    expect(ticks()[3].map((tick) => tick.textContent)).toEqual(['15', '35', '55', '75', '150'])
    expect(ticks()[3].map(at)).toEqual(sixths(1, 2, 3, 4, 5))
    goTo(1)
    expect(pairs().map(({ dataset }) => dataset.open)).toEqual([undefined, 'true', undefined, undefined])
    expect(ticks().map((of) => of.length)).toEqual([0, 5, 0, 0])
  })

  it('count 5 as agreeing, and 5.1 not', () => {
    open({ air: { Seoul: [8.3, 3.3], Busan: [8.4, 3.3], Paris: [9, 9] } })
    expect(title()).toBe('Two models agree in 2 of 3 cities')
    expect(pairs().map(({ dataset }) => dataset.agree)).toEqual(['true', 'true', undefined])
  })
})

describe('the city that is open first', () => {
  it.each([
    ['their own', BUSAN, 'Busan'],
    ['the nearest one to them', near(10.8), 'Busan'],
    ['that of the view where none is within 100 km', near(11), 'Seoul'],
    ['that of the view where it is not known where they are', 'failed', 'Seoul'],
  ] as const)('is %s', (_, place, name) => {
    open({ place })
    expect(says()[0]).toBe(`${name} PM2.5, µg/m³`)
  })

  it('is the one with the smallest gap where the view has none', () => {
    open({ air: { Paris: [30, 36], Jeju: [6, 8] } })
    expect(says()[0]).toBe('Jeju PM2.5, µg/m³')
  })

  it('is none while it is not known where they are: it would soon change', () => {
    open({ place: 'loading' })
    expect(find('.nx-slices-text')).toBeNull()
    expect(sky.pm25).toBeNull()
    expect(sky.cut).toBeUndefined()
    expect(screen.getByRole('status').textContent).toBe('Finding out where you are…')
    // How many agree does not depend on it.
    expect(title()).toBe('Two models agree in 2 of 4 cities')
    // Nor is there anything below that would be pushed down.
    expect(find('.nx-wait')).not.toBeNull()
    expect(document.getElementById('sources')).toBeNull()
    korean()
    expect(screen.getByRole('status').textContent).toBe('지금 계신 곳을 알아보는 중입니다…')
    act(() => useLocationChoiceStore.setState({ choice: BUSAN }))
    expect(says()[0]).toBe('부산 PM2.5, µg/m³')
    expect(find('.nx-wait')).toBeNull()
  })

  it('is the one that they look for while it is not known where they are', () => {
    open({ place: 'loading' })
    type('par')
    fireEvent.click(screen.getByRole('option'))
    expect(says()[0]).toBe('Paris PM2.5, µg/m³')
    act(() => useLocationChoiceStore.setState({ choice: BUSAN }))
    expect(says()[0]).toBe('Paris PM2.5, µg/m³')
  })
})

it('finds a city among these, and leaves the place of the reader as it is', () => {
  open({ place: BUSAN })
  type('par')
  fireEvent.click(screen.getByRole('option'))
  expect(says()[0]).toBe('Paris PM2.5, µg/m³')
  expect(useLocationChoiceStore.getState().choice).toBe(BUSAN)
  // One that only one of them has a value for is not here to be found.
  type('tokyo')
  expect(screen.queryAllByRole('option')).toHaveLength(0)
  expect(screen.getByText('No match among these 4 cities.')).toBeDefined()
  korean()
  expect(screen.getByText('이 4개 도시에는 없습니다.')).toBeDefined()
})

it('opens what the mouse passes for as long as it does, and what was pressed for good', () => {
  open({ place: BUSAN })
  const view = find('.nx-slices')!
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const place = [...(this.parentElement?.children ?? [])].indexOf(this)
    const isRow = this.className === 'nx-slices-row'
    return { left: isRow ? 0 : place * 100, width: isRow ? 400 : 100 } as DOMRect
  })
  const over = (place: number) => ({ clientX: place * 100 + 50, pointerType: 'mouse' })
  fireEvent.pointerMove(view, over(3))
  expect(slider().value).toBe('3')
  fireEvent.pointerLeave(view)
  expect(says()[0]).toBe('Busan PM2.5, µg/m³')
  fireEvent.pointerMove(view, over(2))
  fireEvent.click(view, over(2))
  fireEvent.pointerLeave(view)
  expect(says()[0]).toBe('Paris PM2.5, µg/m³')
  fireEvent.pointerMove(view, over(3))
  expect(says()[0]).toBe('Seoul PM2.5, µg/m³')
  fireEvent.pointerLeave(view)
  expect(says()[0]).toBe('Paris PM2.5, µg/m³')
  // The same for one that was looked for.
  type('jeju')
  fireEvent.click(screen.getByRole('option'))
  fireEvent.pointerLeave(view)
  expect(says()[0]).toBe('Jeju PM2.5, µg/m³')
})

describe('while there are no two values', () => {
  const cover = 'A covered sky: there is no value to draw yet.'

  it.each([
    ['the analysis', { values: 'loading' }],
    ['the forecast', { said: 'loading' }],
  ] as const)('waits for %s, and holds the room of what comes below', (_, given) => {
    open(given)
    expect(title()).toBe('How far do two models agree?')
    expect(screen.getByRole('status').textContent).toBe('Loading the values…')
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(cover)
    expect(find('.nx-wait')).not.toBeNull()
    expect(find('.nx-compare-notes')).toBeNull()
    expect(document.getElementById('sources')).toBeNull()
    korean()
    expect(title()).toBe('두 모델은 얼마나 맞아떨어질까요?')
    expect(screen.getByRole('status').textContent).toBe('값을 불러오는 중입니다…')
    fireEvent.click(screen.getByRole('combobox'))
    expect(screen.getByText('도시 목록을 불러오는 중입니다…')).toBeDefined()
  })

  it.each([
    ['the analysis failed', { values: 'failed', said: 'loading' }],
    ['the forecast failed', { values: 'loading', said: 'failed' }],
  ] as const)('says so once %s, and has the rest all the same', (_, given) => {
    open(given)
    expect(screen.getByRole('alert').textContent).toContain('We could not load the two models.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeDefined()
    expect(title()).toBe('How far do two models agree?')
    expect(find('.nx-wait')).toBeNull()
    expect(document.getElementById('sources')).not.toBeNull()
    expect(document.getElementById('api')).not.toBeNull()
    korean()
    expect(screen.getByRole('alert').textContent).toContain('두 모델의 값을 불러오지 못했습니다.')
  })

  it.each([
    ['they have no city in common', { air: { Seoul: [20, null], Busan: [null, 12] } }],
    ['the analysis is old', { values: { ...analysis(AIR), ms: ago(49) } }],
    ['the forecast is old', { said: { ...forecast(AIR), generated_at: written(49) } }],
  ] as [string, Given][])('says so where %s, whether or not the reader’s place is known', (_, given) => {
    open({ ...given, place: 'loading' })
    expect(screen.getByRole('alert').textContent).toContain(
      'Right now there is no city that both models have a fresh value for.',
    )
    expect(title()).toBe('How far do two models agree?')
    fireEvent.click(screen.getByRole('combobox'))
    expect(screen.getByText('There is no city to find right now.')).toBeDefined()
    korean()
    expect(screen.getByRole('alert').textContent).toContain('두 모델의 새 값이 모두 있는 도시가 없습니다.')
  })

  it('still compares those of two days ago', () => {
    open({ values: { ...analysis(AIR), ms: ago(47) }, said: { ...forecast(AIR), generated_at: written(47) } })
    expect(title()).toBe('Two models agree in 2 of 4 cities')
  })
})

it('tells what the API has, and leads on', () => {
  open()
  expect([...document.querySelectorAll('#api dt')].map((path) => path.textContent)).toEqual([
    '/v1/grid/latest',
    '/v1/predictions/cities',
    '/v1/stations',
    '/mcp',
  ])
  const to = (name: string) => screen.getByRole('link', { name }).getAttribute('href')
  expect(to('Open the API spec')).toBe('https://api.airlens.cloud/v1/openapi.json')
  expect(to('How a number becomes a view')).toBe('/methodology')
  expect(to('The models we run')).toBe('/legal/model-card')
  expect(to('Privacy')).toBe('/legal/privacy')
})
