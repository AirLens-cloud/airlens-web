import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useTodayCams, type TodayCamsState } from '../../hooks/useTodayCams'
import { tierFromPm25 } from '../../lib/reading/tier'
import { useLocationChoiceStore, type LocationChoice } from '../../store/locationChoiceStore'
import { useAnalysis, type Frame } from '../lib/analysis'
import { useLang } from '../lib/lang'
import { startScene } from '../scene/scene'
import type Below from './Below'
import Home from './Home'

vi.mock('../../hooks/useTodayCams', () => ({ useTodayCams: vi.fn() }))
vi.mock('../lib/analysis', async (load) => ({
  ...(await load<typeof import('../lib/analysis')>()),
  useAnalysis: vi.fn(),
}))
vi.mock('../scene/scene', { spy: true })
vi.mock('./Below', () => ({
  default: ({ city, analysis }: ComponentProps<typeof Below>) => (
    <p data-testid="below">
      {city?.[0]} {analysis?.pm25 ?? 'no value'}
    </p>
  ),
}))
vi.mock('../../lib/cityCatalog', () => ({
  loadCityCatalog: () => new Promise(() => {}),
  filterCities: () => [],
}))

const SEOUL: LocationChoice = { lat: 37.57, lon: 126.98, label: 'Seoul, KR', source: 'search' }
const MISSING = { status: 'missing' } as const
const LOADING = { status: 'loading' } as const

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()

/** The same value everywhere. */
const analysis = (pm25: number, age = 5): Frame => ({
  ms: Date.now() - age * 3_600_000,
  lead: 0,
  south: -90,
  west: -180,
  size: 90,
  columns: 4,
  tenths: new Int16Array(12).fill(pm25 * 10),
})
/** The cell that Tokyo lies in: the 180th meridian is closer to it than 90°E is. */
const IN_TOKYO = 4

/** The start of the hour that is `ahead` of this one. */
const hourAhead = (ahead: number) =>
  new Date((Math.floor(Date.now() / 3_600_000) + ahead) * 3_600_000).toISOString()

const forecast = (pm25: number, cityName = 'Seoul', distanceKm = 3, age = 5): TodayCamsState => ({
  status: 'ready',
  cityName,
  countryCode: 'KR',
  distanceKm,
  current: pm25,
  tier: tierFromPm25(pm25),
  series24h: [{ time: hourAhead(0), p10: null, p50: pm25, p90: null }],
  updatedAt: hoursAgo(age),
  stale: false,
})

/** The same forecast with values for the next `count` hours, this one included. */
const withHours = (cams: TodayCamsState, count = 25): TodayCamsState => ({
  ...(cams as Extract<TodayCamsState, { status: 'ready' }>),
  series24h: Array.from({ length: count }, (_, i) => ({
    time: hourAhead(i),
    p10: null,
    p50: 20 + i,
    p90: null,
  })),
})

/** Opens the first screen in Seoul, unless `place` says otherwise. */
function open(frame: Frame | 'loading' | 'failed', cams: TodayCamsState, place = {}) {
  vi.mocked(useAnalysis).mockReturnValue(frame)
  vi.mocked(useTodayCams).mockReturnValue(cams)
  useLocationChoiceStore.setState({
    choice: SEOUL,
    approxRequested: true,
    requesting: false,
    denied: false,
    ...place,
  })
  return render(<Home />).container
}

const question = () => screen.getByRole('heading', { level: 1 }).textContent
const sky = () => screen.queryByRole('img')?.getAttribute('aria-label')
const panel = () => document.querySelector('.nx-value')!.textContent
/** The two values with what is written next to them, the leading one first. */
const reads = () => [...document.querySelectorAll('.nx-read')].map((read) => read.textContent)
const meaning = () => document.querySelector('.nx-meaning')!.textContent
const radio = (name: RegExp) => screen.getByRole<HTMLInputElement>('radio', { name })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

/** What waits for the reader to come near, with a way to come. */
const waiting: { near: IntersectionObserverInit; come: (isIntersecting: boolean) => void }[] = []

class Watch {
  constructor(tell: IntersectionObserverCallback, near: IntersectionObserverInit) {
    const come = (isIntersecting: boolean) =>
      tell([{ isIntersecting } as IntersectionObserverEntry], this as never)
    waiting.push({ near, come })
  }
  observe() {}
  disconnect() {
    waiting.length = 0
  }
}

beforeEach(() => {
  waiting.length = 0
  vi.stubGlobal('IntersectionObserver', Watch)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  Element.prototype.scrollIntoView = vi.fn()
  useLang.setState({ lang: 'en' })
})

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('First screen', () => {
  it('asks about no city, and draws no sky, until it knows the place', () => {
    open(analysis(8), LOADING, { choice: null, approx: { status: 'pending' } })
    expect(question()).toBe('Can you see the air today?')
    expect(sky()).toBeUndefined()
    expect(reads()).toEqual(['– µg/m³Model analysis Loading…', '– µg/m³City forecast Loading…'])
    expect(meaning()).toBe('Loading the value…')
    expect(panel()).toContain('Finding the place…')
  })

  it('shows both values, and draws the haze from the analysis', () => {
    open(analysis(33.4), forecast(30))
    expect(question()).toBe('Can you see Seoul today?')
    expect(sky()).toBe('A landscape with haze drawn from a PM2.5 value of 33.')
    expect(screen.getByRole('group', { name: 'PM2.5 in Seoul' })).toBeDefined()
    expect(reads()).toEqual([
      '33 µg/m³Model analysis 5 hours ago',
      '30 µg/m³City forecast fetched 5 hours ago',
    ])
    expect(meaning()).toBe(
      'ModerateMost people can go about their day outside.' +
        'The two models are within 5 of each other. This model gives no range or quality score.',
    )
    expect(panel()).toContain('Showing Seoul, South Korea.')
  })

  it('shows the forecast in its own place while the analysis is on its way', () => {
    open('loading', forecast(20))
    // Drawn from the first value to come in, the sky would change its mind.
    expect(sky()).toBe('A covered sky: there is no value to draw yet.')
    expect(reads()).toEqual([
      '– µg/m³Model analysis Loading…',
      '20 µg/m³City forecast fetched 5 hours ago',
    ])
    expect(radio(/Model analysis/).disabled).toBe(true)
    // A reader who does not want to wait can pick it.
    fireEvent.click(radio(/City forecast/))
    expect(sky()).toBe('A landscape with haze drawn from a PM2.5 value of 20.')
  })

  it('leaves what is there in its place when the other value comes in', () => {
    const last = () => [...document.querySelector('.nx-meaning p:last-child')!.childNodes]
    open(analysis(8), LOADING)
    const [room, doubt] = last() as [HTMLElement, Text]
    // Out of sight, on the line that this will be on.
    expect(room.textContent).toBe('')
    expect(room.dataset.longest).toBe('The two models are within 5 of each other.')
    expect(doubt.data).toBe('This model gives no range or quality score.')

    vi.mocked(useTodayCams).mockReturnValue(forecast(10))
    act(() => useLocationChoiceStore.setState({ denied: true })) // whatever draws it anew
    expect(last()).toEqual([room, doubt])
    expect(room.children).toHaveLength(1)
    expect(room.children[0].textContent).toBe('The two models are within 5 of each other. ')
    expect(room.dataset.longest).toBeUndefined()
    cleanup()
    // An old value is only compared with one on another level, and that is not the usual.
    open(analysis(8, 60), LOADING)
    expect((last()[0] as HTMLElement).dataset.longest).toBeUndefined()
  })

  it('draws the haze, and explains the air, from the value the reader picks', () => {
    const frame = analysis(8)
    frame.tenths[IN_TOKYO] = 120
    open(frame, forecast(60))
    expect(meaning()).toBe(
      'GoodConsider limiting time outside.' +
        'The city forecast says 60, unhealthy. The advice follows the higher of the two. ' +
        'This model gives no range or quality score.',
    )
    fireEvent.click(radio(/City forecast/))
    expect(radio(/City forecast/).checked).toBe(true)
    expect(sky()).toBe('A landscape with haze drawn from a PM2.5 value of 60.')
    expect(meaning()).toContain('UnhealthyConsider limiting time outside.The model analysis says 8, good.')
    // The numbers stay where they are.
    expect(reads()[0]).toContain('Model analysis')

    press('Tokyo')
    expect(question()).toBe('Can you see Tokyo today?')
    expect(radio(/Model analysis/).checked).toBe(true)
    expect(sky()).toContain('of 12.')
  })

  it('keeps the picked value when the rough place comes in after it', () => {
    // A reader who has been here before starts from the city of the last visit.
    open(analysis(8), forecast(60), { approx: { status: 'pending' } })
    fireEvent.click(radio(/City forecast/))
    act(() => useLocationChoiceStore.setState({ approx: { status: 'failed' } }))
    expect(radio(/City forecast/).checked).toBe(true)
    cleanup()
    // And one who has not can pick as well.
    open(analysis(8), forecast(60), { choice: null, approx: { status: 'failed' } })
    fireEvent.click(radio(/City forecast/))
    expect(radio(/City forecast/).checked).toBe(true)
  })

  it('goes back to the leading value when the picked one is gone', () => {
    open(analysis(8), forecast(60))
    fireEvent.click(radio(/City forecast/))
    vi.mocked(useTodayCams).mockReturnValue(MISSING)
    act(() => useLocationChoiceStore.setState({ denied: true })) // whatever draws it anew
    expect(radio(/Model analysis/).checked).toBe(true)
    expect(sky()).toContain('of 8.')
  })

  it('leads with the forecast where there is no analysis, and names its city', () => {
    open('failed', LOADING)
    // Before it is in: later, the two would change places.
    expect(reads()[0]).toContain('City forecast')
    cleanup()
    open('failed', forecast(20, 'Incheon', 27.4))
    expect(sky()).toContain('of 20.')
    expect(reads()).toEqual([
      '20 µg/m³Forecast for Incheon 27 km away, fetched 5 hours ago',
      '– µg/m³Model analysis Could not be loaded',
    ])
    expect(radio(/Incheon/).checked).toBe(true)
    expect(meaning()).toContain('ModerateMost people can go about their day outside.This model')
  })

  it('leads with the forecast where the analysis does not reach', () => {
    const far = { ...analysis(3), south: 90 }
    open(far, forecast(60))
    expect(sky()).toContain('of 60.')
    expect(reads()).toEqual([
      '60 µg/m³City forecast fetched 5 hours ago',
      '– µg/m³Model analysis None within 100 km',
    ])
    cleanup()
    open(far, MISSING)
    expect(screen.getByRole('alert').textContent).toContain('We could not load the air in Seoul.')
  })

  it('gives no advice on an old value, but still says what the other one is', () => {
    open(analysis(8, 60), forecast(60))
    expect(reads()[0]).toContain('3 days ago')
    expect(meaning()).toBe(
      'GoodThis value is old. The air may be different now.' +
        'The city forecast says 60, unhealthy. This model gives no range or quality score.',
    )
  })

  it('says why a value is missing', () => {
    open(analysis(8), forecast(5, 'Busan', 320))
    expect(reads()[1]).toBe('– µg/m³City forecast None within 100 km')
    expect(radio(/City forecast/).disabled).toBe(true)
    expect(meaning()).toBe(
      'GoodA fine time to be outside.This model gives no range or quality score.',
    )
  })

  it('covers the sky and offers another try when there is no value at all', () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { reload })
    // The clean air of a city far away is no value for this one.
    open('failed', forecast(5, 'Busan', 1900))
    expect(sky()).toBe('A covered sky: there is no value to draw yet.')
    expect(reads()).toEqual([])
    expect(screen.getByRole('alert').textContent).toMatch(/^We could not load the air in Seoul\.\D+$/)
    press('Try again')
    expect(reload).toHaveBeenCalledOnce()
    // Another city may have one.
    press('Tokyo')
    expect(screen.getByRole('alert').textContent).toContain('the air in Tokyo.')
  })

  it('does not show a value its scale does not reach', () => {
    open(analysis(900), MISSING)
    expect(sky()).toBe('A covered sky: there is no value to draw yet.')
    expect(screen.getByRole('alert').textContent).toMatch(/^The value here is off our scale\D+$/)
    cleanup()
    // Nor does it call the day a fine one because the other value is low.
    open(analysis(900), forecast(8))
    expect(reads()[1]).toBe('– µg/m³Model analysis Off our scale, so not used')
    expect(meaning()).toMatch(/^GoodThe model analysis is off the top of our scale\. Check a local source/)
    cleanup()
    // The advice is about the other value then, so the age of an old one is next to it.
    open(analysis(900), {
      ...forecast(8, 'Seoul', 3, 60),
      stale: true,
    } as TodayCamsState)
    expect(meaning()).toMatch(/^GoodThe model analysis is off the top of our scale\./)
    expect(reads()[0]).toBe('8 µg/m³City forecast fetched 3 days ago')
  })

  it('reads the same in Korean', () => {
    useLang.setState({ lang: 'ko' })
    open(analysis(8), forecast(60))
    expect(question()).toBe('오늘, 서울이 보이나요?')
    expect(sky()).toBe('PM2.5 8만큼 뿌옇게 그린 풍경.')
    expect(panel()).toBe(
      '서울 초미세먼지(PM2.5)8 µg/m³모델 분석 5시간 전60 µg/m³도시 예보 5시간 전에 받음' +
        '좋음밖에 있는 시간을 줄이는 편이 좋습니다.' +
        '도시 예보는 60, ‘나쁨’입니다. 조언은 둘 중 높은 쪽을 따릅니다. ' +
        '이 모델은 값의 범위나 품질 점수를 주지 않습니다.' +
        '지금 보는 곳은 한국 서울입니다.내 위치로 보기도쿄델리런던카이로',
    )
    cleanup()
    open('failed', forecast(20, 'Incheon', 27.4))
    expect(reads()[0]).toBe('20 µg/m³인천 예보 27km 거리, 5시간 전에 받음')
  })

  it('says where the scene is from, and that it is no live camera', () => {
    const about = () => document.querySelector('.nx-ask-side')!.textContent
    open('loading', LOADING)
    expect(about()).toMatch(/ This is not a live camera\. Jongmyo and Bukhansan, Seoul\. Video from Pexels\.$/)
    const film = screen.getByRole<HTMLAnchorElement>('link', { name: 'Video from Pexels' })
    expect(film.href).toBe('https://www.pexels.com/video/31758221/')
    cleanup()
    const tokyo: LocationChoice = { lat: 35.68, lon: 139.65, label: 'Tokyo, JP', source: 'search' }
    open(analysis(8), MISSING, { choice: tokyo })
    expect(about()).toMatch(/ The skyline of Tokyo\. Video from Pexels\.$/)
    // Without the footage the scene is another one, and says so.
    const still = document.querySelector<HTMLImageElement>('.nx-sky img')!
    expect(still.src).toContain('/tokyo-')
    fireEvent.error(still)
    expect(still.src).toContain('plain')
    expect(about()).toMatch(/ This is not a live camera\. AI-made scene, not a real place\.$/)
  })
})

describe('The day ahead under the first screen', () => {
  const day = () => screen.queryByRole('heading', { name: /hours over/ })?.textContent
  const hour = () => document.querySelector('.nx-day-number')!.textContent

  it('goes on with the hours of the forecast, whichever value is picked', () => {
    open(analysis(8), withHours(forecast(20, 'Incheon', 27.4)))
    expect(day()).toBe('The next 24\u00a0hours over Incheon')
    expect(hour()).toBe('20 µg/m³')
    expect(sky()).toBe(
      'A landscape with haze drawn from a PM2.5 value of 8. Further down the page it follows the hours ahead.',
    )
    fireEvent.click(radio(/Incheon/))
    expect(day()).toBe('The next 24\u00a0hours over Incheon')
  })

  it('takes the sky along', () => {
    const show = vi.fn()
    const scene = { show, play: vi.fn(), destroy: vi.fn() }
    vi.mocked(startScene).mockReturnValueOnce(scene).mockReturnValueOnce(scene)
    open(analysis(8), withHours(forecast(20)))
    // Nothing has a height here, which is a page scrolled to the start of the day.
    expect(show.mock.lastCall![0].moment()).toMatchObject({ light: 1, pm25: 20 })
    cleanup()
    open(analysis(8), forecast(20))
    expect(show.mock.lastCall![0].moment).toBeUndefined()
  })

  it('says how many hours the forecast has left', () => {
    open('failed', withHours(forecast(20), 21))
    expect(day()).toBe('The next 20\u00a0hours over Seoul')
  })

  it('leaves the day out where the forecast cannot tell', () => {
    for (const cams of [
      LOADING,
      MISSING,
      withHours(forecast(20), 2), // nearly over
      withHours(forecast(20, 'Busan', 320)), // the air of another place
      withHours({ ...forecast(20), stale: true } as TodayCamsState),
    ]) {
      open(analysis(8), cams)
      expect(day()).toBeUndefined()
      cleanup()
    }
  })
})

describe('What is below the day ahead', () => {
  const below = () => screen.queryByTestId('below')?.textContent
  const come = async (near = true) => act(async () => waiting.at(-1)?.come(near))

  it('comes when both values are in and the reader is near', async () => {
    for (const [frame, cams] of [
      ['loading', forecast(20)],
      [analysis(8), LOADING],
    ] as const) {
      open(frame, cams)
      expect(waiting).toEqual([])
      cleanup()
    }
    open(analysis(8), forecast(20))
    await come(false)
    expect(below()).toBeUndefined()
    // A screen and a half ahead, so that it is there before the reader is.
    expect(waiting[0].near.rootMargin).toBe('150%')
    await come()
    expect(below()).toBe('Seoul 8')
    expect(waiting).toEqual([])
  })

  it('stays, and follows, when the reader goes to another place', async () => {
    const frame = analysis(8)
    frame.tenths[IN_TOKYO] = 120
    open(frame, forecast(20))
    await come()
    press('Tokyo')
    expect(below()).toBe('Tokyo 12')
  })

  it('comes even where there is no value', async () => {
    open('failed', MISSING)
    await come()
    expect(below()).toBe('Seoul no value')
  })
})

describe('Another place on the first screen', () => {
  it('leads from the city in the question to the search', async () => {
    open(analysis(8), MISSING)
    await act(async () => press('Seoul'))
    const field = screen.getByRole('combobox', { name: 'Find your city' })
    expect(document.activeElement).toBe(field)
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toEqual([field])
    expect(screen.getByRole('status').textContent).toBe('Loading the cities…')
  })

  it('offers four cities to look around in, and never the one on the screen', () => {
    open(analysis(8), MISSING)
    const quick = () => screen.getAllByRole('button').slice(-4)
    expect(quick().map((city) => city.textContent)).toEqual(['Tokyo', 'Delhi', 'London', 'Cairo'])
    quick()[1].focus()
    fireEvent.click(quick()[1])
    expect(question()).toBe('Can you see Delhi today?')
    expect(quick().map((city) => city.textContent)).toEqual(['Seoul', 'Tokyo', 'London', 'Cairo'])
    // The keyboard goes on from where it was.
    expect(document.activeElement).toBe(quick()[1])
    // The second press of a double click lands on the city that moved up.
    fireEvent.click(quick()[1], { detail: 2 })
    expect(question()).toBe('Can you see Delhi today?')
  })

  it('goes to where the reader is, when asked to', () => {
    const getCurrentPosition = vi.fn()
    vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition } })
    open(analysis(8), MISSING)
    expect(getCurrentPosition).not.toHaveBeenCalled()
    press('Use my location')
    // Some browsers never answer when their question is waved away.
    press('Finding you…')
    expect(getCurrentPosition).toHaveBeenCalledTimes(2)
    act(() => getCurrentPosition.mock.calls[1][1]())
    expect(panel()).toContain('Your browser did not share your location.')
    press('Use my location')
    expect(panel()).not.toContain('did not share')
    act(() => getCurrentPosition.mock.calls[2][0]({ coords: { latitude: 35.2, longitude: 129.1 } }))
    expect(question()).toBe('Can you see far from here today?')
    expect(panel()).toMatch(/^PM2.5 where you are.*Showing your location\.Use my location/)
  })

  it('says when the place is a default or a guess', () => {
    open(analysis(8), MISSING, { choice: null, approx: { status: 'failed' } })
    expect(panel()).toContain('Showing Seoul by default, not your location.')
    cleanup()
    const location = { lat: 35.18, lon: 129.08, city: 'Busan' }
    open(analysis(8), MISSING, { choice: null, approx: { status: 'ready', location } })
    expect(question()).toBe('Can you see Busan today?')
    expect(panel()).toContain('Placed roughly, from your connection.')
    cleanup()
    // Offline, neither the place nor the value can be found.
    open('failed', MISSING, { choice: null, approx: { status: 'failed' } })
    expect(panel()).toContain('We could not load the air in Seoul.')
    expect(panel()).toContain('Showing Seoul by default, not your location.')
  })
})
