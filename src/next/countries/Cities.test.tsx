import { act, cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ForecastPayload } from '../../types/forecast'
import { useAnalysis, type Frame } from '../lib/analysis'
import { useForecast } from '../lib/forecast'
import { useLang } from '../lib/lang'
import Cities from './Cities'

vi.mock(import('../lib/analysis'), async (load) => ({ ...(await load()), useAnalysis: vi.fn() }))
vi.mock(import('../lib/forecast'), async (load) => ({ ...(await load()), useForecast: vi.fn() }))

const HOUR = 3_600_000
const ago = (hours: number) => Date.now() - hours * HOUR

/** Each city lies in a cell of its own, on the equator. */
const CELLS = ['Seoul', 'Busan', 'Jeju', 'Paris', 'Ho Chi Minh City']
const analysis = (values: Record<string, number>, hours = 5): Frame => ({
  ms: ago(hours),
  lead: 0,
  south: 0,
  west: 0,
  size: 10,
  columns: 36,
  tenths: Int16Array.from({ length: 36 }, (_, i) => (values[CELLS[i]] ?? 0) * 10),
})
const forecast = (values: Record<string, number | null>, hours = 3): ForecastPayload => ({
  generated_at: new Date(ago(hours)).toISOString(),
  model_version: 'v1',
  cities: Object.entries(values).map(([name, pm25]) => ({
    name,
    country_code: { Paris: 'FR', 'Ho Chi Minh City': 'VN' }[name] ?? 'KR',
    lat: 0,
    lon: CELLS.indexOf(name) * 10,
    hourly: pm25 === null ? [] : [{ time: new Date(ago(0.5)).toISOString(), pm25 }],
  })),
})

const KOREA = { Seoul: 40.4, Busan: 12, Jeju: 8.24, Paris: 7 }

interface Given {
  code?: string
  known?: boolean
  values?: ReturnType<typeof useAnalysis>
  said?: ReturnType<typeof useForecast>
}

function open({
  code = 'KR',
  known = true,
  values = analysis({ Seoul: 27.6, Busan: 15.2, Jeju: 6, Paris: 9 }),
  said = forecast(KOREA),
}: Given = {}) {
  vi.mocked(useAnalysis).mockReturnValue(values)
  vi.mocked(useForecast).mockReturnValue(said)
  return render(<Cities code={code} known={known} />)
}

const section = () => document.querySelector('section')
const title = () => screen.getByRole('heading', { level: 2 }).textContent
const lead = () => document.querySelector('.nx-lead')!.textContent
const about = () => document.querySelector('.nx-country-source')!.textContent
/** What is read out of each row: the city and both of its values. */
const rows = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      ['rowheader', 'cell'].flatMap((role) =>
        within(row)
          .getAllByRole(role)
          .map((cell) => cell.textContent),
      ),
    )
const at = (mark: Element) => Number((mark as HTMLElement).style.getPropertyValue('--at'))
/** Where the marks of a row stand on the scale, from 0 to 1. */
const marks = (row: number) =>
  Object.fromEntries(
    [...document.querySelectorAll('[role=rowheader] + .nx-table-way')[row].children].map((mark) => [
      (mark as HTMLElement).dataset.model,
      at(mark),
    ]),
  )
/** From where to where the line of a row goes. */
const line = (row: number) => {
  const way = document.querySelectorAll<HTMLElement>('[role=rowheader] + .nx-table-way')[row]
  return ['--from', '--to'].map((end) => Number(way.style.getPropertyValue(end))).sort()
}
const levels = () =>
  [...document.querySelectorAll<HTMLElement>('.nx-cities-level')].map((level) => [
    level.textContent,
    at(level),
  ])

beforeEach(() => useLang.setState({ lang: 'en' }))
afterEach(cleanup)

it('has both values of each city of the country, from the clearest on', () => {
  open()
  expect(title()).toBe('The air in this country’s cities now')
  expect(screen.getByRole('table', { name: 'The air in this country’s cities now' })).toBeDefined()
  expect(rows()).toEqual([
    ['Jeju', '6, Good', '8.2, Good'],
    ['Busan', '15.2, Moderate', '12, Good'],
    ['Seoul', '28, Moderate', '40, Unhealthy for sensitive groups'],
  ])
  expect(screen.getAllByRole('columnheader').map((head) => head.textContent)).toEqual([
    'CityPM2.5, µg/m³',
    'Model analysis, µg/m³',
    'City forecast, µg/m³',
  ])
  expect(lead()).toMatch(/^These are the newest values of two models, not yearly averages\./)
  expect(about()).toMatch(
    /^The model analysis is from 5 hours ago\. The city forecast is for this hour, and was made 3 hours ago\. Neither model gives a range or a quality score\./,
  )
})

it('does the same in Korean', () => {
  useLang.setState({ lang: 'ko' })
  open()
  expect(title()).toBe('지금 이 나라 도시들의 공기')
  expect(rows()).toEqual([
    ['제주', '6, 좋음', '8.2, 좋음'],
    ['부산', '15.2, 보통', '12, 좋음'],
    ['서울', '28, 보통', '40, 민감군 주의'],
  ])
  expect(lead()).toMatch(/^연평균이 아니라 두 모델의 가장 새 값입니다\./)
  expect(about()).toMatch(
    /^모델 분석은 5시간 전 값입니다\. 도시 예보는 3시간 전에 계산한 지금 시각의 값입니다\. 두 모델 모두 값의 범위나 품질 점수를 주지 않습니다\./,
  )
})

it('leads to the day of a city', () => {
  open({ code: 'VN', said: forecast({ 'Ho Chi Minh City': 30 }) })
  expect(screen.getByRole('link', { name: 'Ho Chi Minh City' }).getAttribute('href')).toBe(
    '/today?city=ho-chi-minh-city',
  )
})

it('names the one city that there is', () => {
  open({ code: 'FR' })
  expect(title()).toBe('The air in Paris now')
  expect(rows()).toEqual([['Paris', '9, Good', '7, Good']])
  act(() => useLang.setState({ lang: 'ko' }))
  expect(title()).toBe('지금 파리의 공기')
  cleanup()
  open({ said: forecast({ Seoul: 40, Busan: 12 }) })
  expect(title()).toBe('지금 이 나라 도시들의 공기')
})

it('has all of them on one scale, which goes up to 60 at least', () => {
  open()
  expect(marks(0)).toEqual({ analysis: 0.1, forecast: 8.24 / 60 })
  expect(marks(2)).toEqual({ analysis: 0.46, forecast: 40.4 / 60 })
  expect(levels()).toEqual([
    ['Good', 0],
    ['Moderate', 0.25],
    ['Sensitive', 35 / 60],
    // The next one begins so near to its end that there is no room for a name.
    ['Unhealthy', 55 / 60],
  ])
  const lines = screen.getByRole('table').style.getPropertyValue('--lines')
  expect([...lines.matchAll(/#0000 ([\d.]+)%, var/g)].map(([, line]) => Number(line))).toEqual([
    25,
    (35 / 60) * 100,
    (55 / 60) * 100,
  ])
})

it('ends a little after the highest value, so that its ring has room', () => {
  open({ said: forecast({ ...KOREA, Seoul: 192 }) })
  expect(marks(2).forecast).toBeCloseTo(0.96)
  expect(marks(2).analysis).toBeCloseTo(27.6 / 200)
  expect(levels().at(-1)).toEqual(['Hazardous', 0.75])
})

it('has the line of a row go from one value to the other', () => {
  open()
  expect(line(2)).toEqual([0.46, 40.4 / 60])
})

it('puts what is off the scale last, without a mark', () => {
  open({
    values: analysis({ Seoul: 2000, Busan: 15.2, Jeju: 6 }),
    said: forecast({ ...KOREA, Seoul: 3 }),
  })
  expect(rows()[2]).toEqual(['Seoul', 'off the scale', '3, Good'])
  expect(marks(2)).toEqual({ forecast: 0.05 })
})

it('goes by the forecast without the analysis', () => {
  open({ values: 'failed' })
  expect(rows()).toEqual([
    ['Jeju', '–', '8.2, Good'],
    ['Busan', '–', '12, Good'],
    ['Seoul', '–', '40, Unhealthy for sensitive groups'],
  ])
  expect(marks(0)).toEqual({ forecast: 8.24 / 60 })
  expect(about()).toMatch(/^The model analysis could not be loaded\. The city forecast is for this hour/)
  expect(about()).not.toContain('old')
  act(() => useLang.setState({ lang: 'ko' }))
  expect(about()).toMatch(/^모델 분석은 불러오지 못했습니다\. 도시 예보는/)
})

it('has a city whose forecast has run out', () => {
  open({ said: forecast({ ...KOREA, Jeju: null }) })
  expect(rows()[0]).toEqual(['Jeju', '6, Good', '–'])
  expect(marks(0)).toEqual({ analysis: 0.1 })
  expect(line(0)).toEqual([0.1, 0.1])
})

it.each([
  ['the analysis', { values: analysis({ Seoul: 20 }, 49) }],
  ['the forecast', { said: forecast(KOREA, 49) }],
])('says so when %s is too old to act on', (_, given) => {
  open(given)
  expect(about()).toContain('Some of these values are old. The air may be different now.')
  act(() => useLang.setState({ lang: 'ko' }))
  expect(about()).toContain('오래된 값이 있습니다. 지금 공기와 다를 수 있습니다.')
})

it('says nothing of age while they are new, and says so when it is not known', () => {
  const { unmount } = open()
  expect(about()).not.toContain('old')
  unmount()
  open({ said: { ...forecast(KOREA), generated_at: '' } })
  expect(about()).toContain('does not say when it was made. Some of these values are old.')
})

it('holds its room until both have come', () => {
  for (const given of [{ values: 'loading' as const }, { said: 'loading' as const }]) {
    const { unmount } = open(given)
    expect(section()!.className).toContain('nx-wait')
    expect(section()!.childElementCount).toBe(0)
    unmount()
  }
})

it('leads on to the map where we follow no city', () => {
  open({ code: 'GH' })
  expect(title()).toBe('The air now is on the map')
  expect(lead()).toBe('We do not follow a city here yet, but the model has a value for any place.')
  expect(screen.getByRole('link', { name: 'Open the map' }).getAttribute('href')).toBe('/globe')
  expect(screen.queryByRole('table')).toBeNull()
  act(() => useLang.setState({ lang: 'ko' }))
  expect(title()).toBe('지금 공기는 지도에 있습니다')
  expect(lead()).toContain('이 나라에는 아직 살피는 도시가 없지만')
})

it('does not say that there is none where the list did not come', () => {
  open({ said: 'failed' })
  expect(lead()).toBe('We could not load the cities of this country.')
  expect(screen.getByRole('link', { name: 'Open the map' })).toBeDefined()
  act(() => useLang.setState({ lang: 'ko' }))
  expect(lead()).toBe('이 나라의 도시들을 불러오지 못했습니다.')
})

it('is all that there is for a country without years, and nothing without a city as well', () => {
  const { unmount } = open({ code: 'FR', known: false })
  expect(title()).toBe('The air in Paris now')
  unmount()
  open({ code: 'ZZ', known: false })
  expect(section()).toBeNull()
})
