import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useTodayCams, type TodayCamsState } from '../../hooks/useTodayCams'
import { useTodayGrid, type TodayGridState } from '../../hooks/useTodayGrid'
import { tierFromPm25 } from '../../lib/reading/tier'
import { useLocationChoiceStore, type LocationChoice } from '../../store/locationChoiceStore'
import { useLang } from '../lib/lang'
import Home from './Home'

vi.mock('../../hooks/useTodayGrid', () => ({ useTodayGrid: vi.fn() }))
vi.mock('../../hooks/useTodayCams', () => ({ useTodayCams: vi.fn() }))

const SEOUL: LocationChoice = { lat: 37.57, lon: 126.98, label: 'Seoul, KR', source: 'search' }
const MISSING = { status: 'missing' } as const
const LOADING = { status: 'loading' } as const

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()

const analysis = (pm25: number, age = 5): TodayGridState => ({
  status: 'ready',
  pm25,
  updatedAt: hoursAgo(age),
  stale: false,
  distanceKm: 48,
})

const forecast = (pm25: number, cityName = 'Seoul', distanceKm = 3, age = 5): TodayCamsState => ({
  status: 'ready',
  cityName,
  countryCode: 'KR',
  distanceKm,
  current: pm25,
  tier: tierFromPm25(pm25),
  series24h: [],
  updatedAt: hoursAgo(age),
  stale: false,
})

/** Opens the first screen in Seoul, unless `place` says otherwise. */
function open(grid: TodayGridState, cams: TodayCamsState, place = {}) {
  vi.mocked(useTodayGrid).mockReturnValue(grid)
  vi.mocked(useTodayCams).mockReturnValue(cams)
  useLocationChoiceStore.setState({ choice: SEOUL, approxRequested: true, ...place })
  return render(<Home />).container
}

const question = () => screen.getByRole('heading', { level: 1 }).textContent
const sky = () => screen.queryByRole('img')?.getAttribute('aria-label')
const value = (container: Element) => container.querySelector('.nx-value')!.textContent

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  useLang.setState({ lang: 'en' })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('First screen', () => {
  it('asks about no city, and draws no sky, until it knows the place', () => {
    const container = open(LOADING, LOADING, { choice: null, approx: { status: 'pending' } })
    expect(question()).toBe('Can you see the air today?')
    expect(sky()).toBeUndefined()
    expect(value(container)).toContain('–')
    expect(value(container)).toContain('Loading the value…')
  })

  it('covers the sky until there is a value', () => {
    open(LOADING, forecast(20))
    expect(question()).toBe('Can you see Seoul today?')
    expect(sky()).toBe('A covered sky: there is no value to draw yet.')
  })

  it('shows one value: in the haze, as a number, with its level and its source', () => {
    const container = open(analysis(33.4), forecast(30))
    expect(sky()).toBe('A landscape with haze drawn from a PM2.5 value of 33.')
    expect(value(container)).toBe('PM2.5 in Seoul33 µg/m³ModerateModel analysis, 5 hours ago')
  })

  it('says so when the city forecast lands on another level', () => {
    const container = open(analysis(8), forecast(60))
    expect(value(container)).toContain('GoodModel analysis')
    expect(value(container)).toContain('The city forecast says 60, unhealthy.')
  })

  it.each([
    ['about a faraway city', forecast(60, 'Busan', 320)],
    ['old', forecast(60, 'Seoul', 3, 60)],
  ])('leaves out a forecast that is %s', (_, cams) => {
    expect(value(open(analysis(8), cams))).not.toContain('The city forecast says')
  })

  it('warns that an old value may be wrong by now', () => {
    const container = open(analysis(8, 60), MISSING)
    expect(value(container)).toContain('3 days agoThis value is old.')
  })

  it('falls back on the forecast, and names its city when that is another one', () => {
    expect(value(open(MISSING, forecast(20)))).toContain(
      'ModerateCity forecast, made 5 hours ago',
    )
    cleanup()
    expect(value(open(MISSING, forecast(20, 'Incheon', 27.4)))).toContain(
      'City forecast for Incheon, 27 km away, made 5 hours ago',
    )
  })

  it('draws and shows nothing from a forecast for a faraway city', () => {
    const container = open(MISSING, forecast(5, 'Busan', 1900))
    expect(sky()).toBe('A covered sky: there is no value to draw yet.')
    expect(value(container)).toContain('We could not load the air in Seoul.')
    expect(value(container)).not.toMatch(/Good|\d/)
  })

  it('covers the sky and offers another try when nothing could be loaded', () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { reload })
    open(MISSING, MISSING)
    expect(sky()).toBe('A covered sky: there is no value to draw yet.')
    expect(screen.getByRole('alert').textContent).toContain('We could not load the air in Seoul.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(reload).toHaveBeenCalledOnce()
  })

  it('says when the place is a default or a guess', () => {
    const seoul = open(analysis(8), MISSING, { choice: null, approx: { status: 'failed' } })
    expect(value(seoul)).toContain('Showing Seoul by default, not your location.')
    cleanup()
    const location = { lat: 35.18, lon: 129.08, city: 'Busan' }
    const busan = open(analysis(8), MISSING, { choice: null, approx: { status: 'ready', location } })
    expect(question()).toBe('Can you see Busan today?')
    expect(value(busan)).toContain('Placed roughly, from your connection.')
    cleanup()
    // Offline, neither the place nor the value can be found.
    const offline = open(MISSING, MISSING, { choice: null, approx: { status: 'failed' } })
    expect(value(offline)).toContain('We could not load the air in Seoul.')
    expect(value(offline)).toContain('Showing Seoul by default, not your location.')
  })

  it('reads the same in Korean', () => {
    useLang.setState({ lang: 'ko' })
    const container = open(analysis(8), forecast(60))
    expect(question()).toBe('오늘, 서울이 보이나요?')
    expect(sky()).toBe('PM2.5 8만큼 뿌옇게 그린 풍경.')
    expect(value(container)).toBe(
      '서울 초미세먼지(PM2.5)8 µg/m³좋음모델 분석, 5시간 전도시 예보는 60, ‘나쁨’입니다.',
    )
    cleanup()
    expect(value(open(MISSING, forecast(20, 'Incheon', 27.4)))).toContain(
      '27km 떨어진 인천의 도시 예보, 5시간 전에 계산',
    )
  })

  it('says that the scene is made by AI and is no live camera', () => {
    open(LOADING, LOADING)
    expect(screen.getByText('AI-made scene, not a real place.')).toBeDefined()
    expect(screen.getByText('This is not a live camera.')).toBeDefined()
  })
})
