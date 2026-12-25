import { act, cleanup, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LITERATURE_REFS } from '../../content/literature'
import type { ResolvedLocation } from '../../lib/location/resolveLocation'
import type { ForecastPayload } from '../../types/forecast'
import type { ForecastBandResponse } from '../../types/forecastBand'
import { RECORD } from '../countries/record'
import type { Estimate, Estimates } from '../lib/air'
import { useAnalysis, type Frame } from '../lib/analysis'
import { useForecast } from '../lib/forecast'
import { useLang } from '../lib/lang'
import { useRanges } from '../lib/ranges'
import { useAir } from '../lib/useAir'
import { DOCUMENT_NAMES, resolve } from '../routes'
import type Sky from '../scene/Sky'
import About from './About'
import type Documents from './Documents'
import { lostLinks } from './leads'
import type Questions from './Questions'
import { DOCS } from './texts'

vi.mock(import('../lib/analysis'), async (load) => ({ ...(await load()), useAnalysis: vi.fn() }))
vi.mock(import('../lib/forecast'), async (load) => ({ ...(await load()), useForecast: vi.fn() }))
vi.mock(import('../lib/ranges'), async (load) => ({ ...(await load()), useRanges: vi.fn() }))
vi.mock(import('../lib/useAir'), () => ({ useAir: vi.fn() }))

/** What the picture, the questions and the documents were last told. */
let sky: ComponentProps<typeof Sky>
let questions: ComponentProps<typeof Questions>
let documents: ComponentProps<typeof Documents>
vi.mock('../scene/Sky', () => ({
  default: (told: ComponentProps<typeof Sky>) => {
    sky = told
    return null
  },
}))
vi.mock('./Questions', () => ({
  default: (told: ComponentProps<typeof Questions>) => {
    questions = told
    return null
  },
}))
vi.mock('./Documents', () => ({
  default: (told: ComponentProps<typeof Documents>) => {
    documents = told
    return null
  },
}))

const HOUR = 3_600_000
const estimate = (pm25: number, more: Partial<Estimate> = {}): Estimate => ({
  pm25,
  tier: 'moderate',
  ageMs: 5 * HOUR,
  stale: false,
  ...more,
})
const SEOUL: ResolvedLocation = { lat: 37.5665, lon: 126.978, label: 'Seoul, KR', source: 'default' }
const TOKYO: ResolvedLocation = { lat: 35.6, lon: 139.7, label: 'Tokyo, JP', source: 'search' }

/** The reader is there, and the models say this. */
function be(location: ResolvedLocation | null, said: Partial<Estimates> = {}) {
  vi.mocked(useAir).mockReturnValue({
    now: Date.now(),
    location,
    choice: null,
    said: { analysis: estimate(22), forecast: estimate(31), ...said },
    lead: 'analysis',
    ahead: null,
  })
}

const open = (doc?: string) => render(<About params={doc ? { doc } : {}} />)
const part = (selector: string) => document.querySelector<HTMLElement>(selector)!
/** The lines below the title. */
const told = () =>
  [...part('.nx-about-view .nx-about-can').querySelectorAll('p')].map((line) => line.textContent.trim())
/** Each entry of a list, name first. */
const listed = (list: HTMLElement) =>
  [...list.querySelectorAll('li')].map((entry) => [...entry.children].map((one) => one.textContent))
const missing = () => listed(part('.nx-about-state .nx-about-cannot'))

/** So many cities, each with a range for the hour that begins so many hours from now. */
const ranges = (count: number, hours = 6) =>
  ({
    generated_at: new Date(Date.now() - 5 * HOUR).toISOString(),
    cities: Array.from({ length: count }, (_, i) => ({
      name: `City ${i}`,
      horizons: [
        {
          lead_hours: 6,
          valid_time: new Date(Date.now() + hours * HOUR).toISOString(),
          ...{ p10: 8, p50: 10, p90: 14 },
        },
      ],
    })),
  }) as unknown as ForecastBandResponse

let phone: boolean

beforeEach(() => {
  phone = false
  useLang.setState({ lang: 'en' })
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: phone && query.includes('768'),
    addEventListener() {},
    removeEventListener() {},
  }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.mocked(useAnalysis).mockReturnValue({} as Frame)
  vi.mocked(useForecast).mockReturnValue({ cities: Array(91).fill({}) } as unknown as ForecastPayload)
  vi.mocked(useRanges).mockReset()
  vi.mocked(useRanges).mockReturnValue(ranges(62))
  be(SEOUL)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the view', () => {
  it('is as hazy as the air where the reader is, and covered at the right', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(1000)
    open()
    expect(sky).toMatchObject({ picture: 'seoul', word: 'AirLens', pm25: 22 })
    // So far is the cover drawn aside. The scene asks for it on every frame.
    expect(sky.aside!()).toBe(580)
    expect(part('.nx-about').style.getPropertyValue('--split')).toBe('580px')
    expect(sky.text.current).toBe(part('.nx-about-view .nx-about-can'))
    expect(sky.label).toBe(
      'A view with haze drawn from the PM2.5 value of Seoul, 22. To its right, a covered sky.',
    )
    expect(told()).toEqual([
      'The haze is drawn from the air over Seoul: 22 µg/m³ of PM2.5, by the latest model analysis.',
      'Jongmyo and Bukhansan, Seoul. Video from Pexels.',
    ])
    act(() => useLang.setState({ lang: 'ko' }))
    expect(sky.label).toBe('서울의 PM2.5 값 22만큼 뿌옇게 그린 풍경. 그 오른쪽은 덮인 하늘.')
    expect(told()).toEqual([
      '서울의 공기만큼 뿌옇게 그렸습니다. 최근 모델 분석의 초미세먼지는 22 µg/m³입니다.',
      '서울 종묘와 북한산. Pexels 영상.',
    ])
  })

  it('has its cover below it on a phone, and not at its side', () => {
    phone = true
    open()
    expect(sky.aside).toBeUndefined()
    expect(sky.label).toBe('A view with haze drawn from the PM2.5 value of Seoul, 22.')
  })

  it('names the model that it goes by, and says when its value is old', () => {
    be(TOKYO, { analysis: 'failed', forecast: estimate(8.25, { stale: true }) })
    open()
    expect(sky).toMatchObject({ picture: 'tokyo', pm25: 8.25 })
    expect(told()[0]).toBe(
      'The haze is drawn from the air over Tokyo: 8.3 µg/m³ of PM2.5, by the latest city forecast. This value is old. The air may be different now.',
    )
    act(() => useLang.setState({ lang: 'ko' }))
    expect(told()[0]).toBe(
      '도쿄의 공기만큼 뿌옇게 그렸습니다. 최근 도시 예보의 초미세먼지는 8.3 µg/m³입니다. 오래된 값입니다. 지금 공기와 다를 수 있습니다.',
    )
  })

  it.each([
    ['nobody knows where the reader is', () => be(null)],
    ['the value is on its way', () => be(SEOUL, { analysis: 'loading', forecast: 'loading' })],
  ])('is covered while %s, and says so', (_when, set) => {
    set()
    open()
    expect(sky.pm25).toBeNull()
    expect(sky.label).toBe('A covered sky.')
    expect(told()).toEqual([
      'Getting the air where you are. Until then the whole view is covered.',
    ])
  })

  it('is covered where there is no value, and says for where', () => {
    be(SEOUL, { analysis: 'failed', forecast: 'failed' })
    open()
    expect(sky.pm25).toBeNull()
    expect(told()).toEqual([
      'We have no value for Seoul right now, so the whole view is covered.',
    ])
    act(() => useLang.setState({ lang: 'ko' }))
    expect(told()).toEqual(['지금은 서울의 값이 없어 풍경 전체를 덮었습니다.'])
  })
})

describe('what works and what does not', () => {
  it('names screens that there are, each by its own name', () => {
    open()
    const links = [...part('.nx-about-state .nx-about-can').querySelectorAll('a')]
    expect(links.map((link) => link.textContent)).toEqual([
      'Today',
      'Map',
      'Countries',
      'Stories',
      'Trust',
      'Methods',
      'Open API',
    ])
    expect(lostLinks(document.body)).toEqual([])
    // The last is a part of one of the others.
    const screens = links.map((link) => (resolve(link) as { screen: string }).screen)
    expect(new Set(screens).size).toBe(6)
  })

  it('counts what the screens have', () => {
    open()
    const works = part('.nx-about-state .nx-about-can').textContent
    expect(works).toContain(`Yearly averages of ${RECORD.countries.length} countries since ${RECORD.from}`)
    expect(works).toContain(`${LITERATURE_REFS.length} papers that we looked at`)
    act(() => useLang.setState({ lang: 'ko' }))
    const inKorean = part('.nx-about-state .nx-about-can').textContent
    expect(inKorean).toContain(`${RECORD.countries.length}개국의 ${RECORD.from}년 이후 연평균`)
    expect(inKorean).toContain(`살펴본 논문 ${LITERATURE_REFS.length}편`)
  })

  it('counts the documents, and those that are in English only', () => {
    open()
    const all = Object.keys(DOCUMENT_NAMES)
    const english = Object.values(DOCS).filter(({ parts }) => parts.length > 0)
    expect([all.length, english.length]).toEqual([6, 5])
    expect(missing().at(-1)).toEqual([
      'Documents that a lawyer has checked',
      'Our six are drafts, five of them in English only.',
    ])
  })

  it('counts the cities that have a range', () => {
    open()
    expect(missing()[0]).toEqual(['A range for every city', '62 of 91 have one now.'])
    act(() => useLang.setState({ lang: 'ko' }))
    expect(missing()[0]).toEqual(['모든 도시의 예측 범위', '지금은 91곳 중 62곳에 있습니다.'])
  })

  it('does not count a range that is over, or a city that has none', () => {
    vi.mocked(useRanges).mockReturnValue(ranges(62, -2))
    open()
    expect(missing()[0][1]).toBe('0 of 91 have one now.')
    cleanup()
    const file = ranges(62)
    file.cities[0].horizons = []
    vi.mocked(useRanges).mockReturnValue(file)
    open()
    expect(missing()[0][1]).toBe('61 of 91 have one now.')
  })

  it('asks for them only after the value, for which a slow connection needs its time', () => {
    vi.mocked(useAnalysis).mockReturnValue('loading')
    const { rerender } = open()
    expect(useRanges).not.toHaveBeenCalled()
    expect(missing()[0][1]).toBe('Only some of them have one now.')
    vi.mocked(useAnalysis).mockReturnValue('failed')
    rerender(<About params={{}} />)
    expect(missing()[0][1]).toBe('62 of 91 have one now.')
  })

  it.each(['loading', 'failed'] as const)('says it without a number while they are %s', (state) => {
    vi.mocked(useRanges).mockReturnValue(state)
    open()
    expect(missing()[0][1]).toBe('Only some of them have one now.')
  })

  it('says when the list was last compared with the site', () => {
    open()
    expect(part('.nx-about-state .nx-about-cannot > p').textContent).toMatch(
      /It was last checked against the code on [A-Z][a-z]+ \d+, 20\d\d\.$/,
    )
  })
})

describe('below', () => {
  it('leads from what we do not take to all that we do', () => {
    open()
    const heading = screen.getByRole('heading', { name: 'No account, no bill, no ads' })
    expect(heading.nextElementSibling?.textContent).toMatch(
      /^There is no account to make.* is kept in your browser\. All of it is in Privacy$/,
    )
    const link = within(heading.parentElement!).getByRole('link')
    expect(link.getAttribute('href')).toBe('/legal/privacy')
  })

  it('opens the document of the address, and tells the questions when the value is there', () => {
    open('terms')
    expect(documents.asked).toBe('terms')
    expect(questions.settled).toBe(true)
    cleanup()
    vi.mocked(useAnalysis).mockReturnValue('loading')
    open()
    expect(documents.asked).toBeUndefined()
    expect(questions.settled).toBe(false)
  })
})
