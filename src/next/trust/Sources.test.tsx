import { act, cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAnalysis } from '../lib/analysis'
import { useForecast } from '../lib/forecast'
import { useLang } from '../lib/lang'
import { useRanges } from '../lib/ranges'
import { useReadings } from '../lib/readings'
import { plainOf } from '../plain/pages'
import Sources from './Sources'
import { useTime } from './time'

vi.mock(import('../lib/analysis'), async (load) => ({ ...(await load()), useAnalysis: vi.fn() }))
vi.mock(import('../lib/forecast'), async (load) => ({ ...(await load()), useForecast: vi.fn() }))
vi.mock(import('../lib/ranges'), async (load) => ({ ...(await load()), useRanges: vi.fn() }))
vi.mock(import('../lib/readings'), async (load) => ({ ...(await load()), useReadings: vi.fn() }))
vi.mock('./time', () => ({ useTime: vi.fn() }))

const ago = (hours: number) => Date.now() - hours * 3_600_000
const written = (hours: number) => new Date(ago(hours)).toISOString()
/** Only what the table asks of them. */
const some = <T,>(of: object) => of as T

/** Whether the reader is near the parts that wait for them. */
let isNear: boolean

beforeEach(() => {
  isNear = true
  vi.stubGlobal('IntersectionObserver', class {
    observe: () => void
    constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
      this.observe = () => tell([{ isIntersecting: isNear }])
    }
    disconnect() {}
  })
  vi.mocked(useAnalysis).mockReturnValue(some({ ms: ago(6) }))
  vi.mocked(useForecast).mockReturnValue(some({ generated_at: written(3) }))
  vi.mocked(useRanges).mockReturnValue(some({ generated_at: written(1), cities: Array(62) }))
  vi.mocked(useReadings).mockReturnValue(some({ hourMs: ago(2), stations: Array(653) }))
  vi.mocked(useTime).mockImplementation((file) => ago(file.includes('fires') ? 4 : 30))
  useLang.setState({ lang: 'en' })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

const rows = () => within(document.querySelector<HTMLElement>('.nx-ages')!).getAllByRole('listitem')
/** The name of each, its age in words, and how much of a day its line is long. */
const ages = () =>
  rows().map((row) => {
    const [name, age] = row.children
    const line = age.querySelector('i')
    return [
      name.textContent,
      age.textContent,
      line && Math.round(Number(line.style.getPropertyValue('--share')) * 24 * 10) / 10,
    ]
  })

it('says how old each of them is, in words and as a line', () => {
  render(<Sources />)
  expect(ages()).toEqual([
    ['Model analysis', 'from 6 hours ago', 6],
    ['City forecast', 'fetched 3 hours ago', 3],
    ['Hours on the map', 'from 6 hours ago', 6],
    ['Forecast range', 'made 1 hour ago for 62 cities', 1],
    ['Ground stations', 'measured 2 hours ago at 653 stations', 2],
    ['Weather', 'fetched when you open Today', null],
    // It goes no further back than its scale.
    ['Wind on the map', 'from 30 hours ago', 24],
    ['Fires on the map', 'fetched 4 hours ago', 4],
    ['Yearly averages', 'end in 2025, for South Korea in 2024', null],
  ])
})

it('says the same in Korean', () => {
  useLang.setState({ lang: 'ko' })
  render(<Sources />)
  expect(ages().map(([name, age]) => [name, age])).toEqual([
    ['모델 분석', '6시간 전 값'],
    ['도시 예보', '3시간 전에 받음'],
    ['지도의 시각', '6시간 전 값'],
    ['예측 범위', '62개 도시를 1시간 전에 계산'],
    ['관측 지점', '653곳에서 2시간 전에 측정'],
    ['날씨', '‘오늘’ 화면을 열 때 받음'],
    ['지도의 바람', '30시간 전 값'],
    ['지도의 불', '4시간 전에 받음'],
    ['나라별 연평균', '2025년까지, 한국은 2024년까지'],
  ])
})

it('says of each whose it is, what it cannot tell and what its license is', () => {
  render(<Sources />)
  for (const row of rows()) {
    expect(row.children).toHaveLength(5)
    expect(row.lastElementChild!.textContent).toMatch(/^License: \S/)
    // All but our own forecast lead to their makers.
    expect(row.querySelectorAll('a').length > 0).toBe(!row.textContent!.includes('Made by AirLens'))
  }
  const [, forecast, , range, stations, , , , years] = rows().map((row) =>
    [...row.children].slice(2).map((part) => part.textContent),
  )
  expect(forecast).toEqual([
    'Copernicus CAMS, through Open-Meteo: every hour, for cities',
    'The run behind it began ten hours or more before we fetched it, and it does not say how sure it is.',
    'License: CC BY 4.0',
  ])
  expect(range).toEqual([
    'Our own forecast, made with TimesFM, of what the stations of a city will read',
    'It is meant to hold 8 readings out of 10, so about 2 out of 10 fall outside.',
    'License: Made by AirLens',
  ])
  // They come through somebody else, and with the terms of those who measured them.
  expect(stations).toEqual([
    'AirKorea, through OpenAQ: live readings, before they are final',
    'A reading is about the air around its station only, and so far we have none from outside South Korea.',
    'License: KOGL Type 3 (name the source, change nothing)',
  ])
  const pages = [...rows()[4].querySelectorAll('a')].map(({ href }) => href)
  expect(pages.at(-1)).toBe('https://www.data.go.kr/data/15073861/openapi.do')
  expect(years[0]).toBe(
    'WashU SatPM V5.GL.07.02, 170 countries from 1998 on, and for South Korea the averages its government measured',
  )
  expect(screen.getByRole('link', { name: /government measured/ }).getAttribute('href')).toContain('index.go.kr')
  // Nothing says under what terms those of the government come.
  expect(years[2]).toBe('License: CC BY 4.0 (WashU) van Donkelaar et al. (2021)')
  act(() => useLang.setState({ lang: 'ko' }))
  expect(rows()[4].textContent).toContain('에어코리아, OpenAQ를 거쳐 받는 실시간 측정값(확정 전)')
  expect(rows()[8].textContent).toContain('1998년부터의 170개국 값. 한국은 정부가 관측 지점에서 잰 연평균도 함께 씁니다')
})

it('has nobody that the words of the server leave out', () => {
  render(<Sources />)
  // Those of the values. The government's averages are named on the page of its country.
  const makers = rows()
    .flatMap((row) => [...row.querySelectorAll('p:nth-of-type(1) a, div + p a')])
    .map((link) => link.textContent!.replace(/ V[\d.GL]+$/, ''))
    .filter((name) => !name.includes('government'))
  expect(new Set(makers).size).toBeGreaterThan(6)
  const { body } = plainOf(
    { kind: 'screen', screen: 'trust', params: {} },
    { lang: 'en', path: '/trust' },
  )
  for (const word of new Set(makers.flatMap((name) => name.split(' ')))) expect(body).toContain(word)
})

it('draws no line for a time that is still on its way, that is not to be had or that makes no sense', () => {
  vi.mocked(useAnalysis).mockReturnValue('loading')
  vi.mocked(useForecast).mockReturnValue(some({ generated_at: '' }))
  vi.mocked(useRanges).mockReturnValue('failed')
  vi.mocked(useReadings).mockReturnValue('loading')
  vi.mocked(useTime).mockReturnValue('failed')
  render(<Sources />)
  expect(ages().map(([, age, line]) => [age, line])).toEqual([
    ['Loading…', null],
    ['age unknown', null],
    ['Loading…', null],
    ['Could not be loaded', null],
    ['Loading…', null],
    ['fetched when you open Today', null],
    ['Could not be loaded', null],
    ['Could not be loaded', null],
    ['end in 2025, for South Korea in 2024', null],
  ])
  cleanup()
  vi.mocked(useReadings).mockReturnValue('none')
  render(<Sources />)
  expect(ages()[4].slice(1)).toEqual(['None for now', null])
})

it('asks for what only this table needs once the reader comes near', () => {
  isNear = false
  render(<Sources />)
  for (const ask of [useRanges, useReadings, useTime]) expect(ask).not.toHaveBeenCalled()
  expect(ages()[0][1]).toBe('from 6 hours ago')
  expect(screen.getByRole('heading', { level: 2 }).closest('section')!.id).toBe('sources')
})
