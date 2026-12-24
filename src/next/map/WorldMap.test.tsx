import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLocationChoiceStore, type LocationChoice } from '../../store/locationChoiceStore'
import { useAnalysis, type Frame, type Spot } from '../lib/analysis'
import { useLang } from '../lib/lang'
import { useMotion } from '../lib/motion'
import { useCities } from './cities'
import { loadFires } from './fires'
import { startGround, type Ground } from './ground'
import { loadLands, type Lands } from './lands'
import type { Name } from './names'
import { loadHours } from './useHours'
import { loadWind, type Wind } from './wind'
import WorldMap from './WorldMap'

vi.mock('../lib/analysis', async (load) => ({
  ...(await load<typeof import('../lib/analysis')>()),
  useAnalysis: vi.fn(),
}))
vi.mock('./ground', () => ({ startGround: vi.fn() }))
vi.mock('./lands', () => ({ loadLands: vi.fn() }))
vi.mock('./wind', () => ({ loadWind: vi.fn() }))
vi.mock('./fires', () => ({ loadFires: vi.fn() }))
vi.mock('./useHours', async (load) => ({
  ...(await load<typeof import('./useHours')>()),
  loadHours: vi.fn(),
}))
vi.mock('./cities', async (load) => ({
  ...(await load<typeof import('./cities')>()),
  useCities: vi.fn(),
}))
vi.mock('../../lib/cityCatalog', () => ({
  loadCityCatalog: () => new Promise(() => {}),
  filterCities: () => [],
}))

const SEOUL: LocationChoice = { lat: 37.57, lon: 126.98, label: 'Seoul, KR', source: 'search' }
const TOKYO: LocationChoice = { lat: 35.68, lon: 139.65, label: 'Tokyo, JP', source: 'search' }
const MCMURDO: LocationChoice = { lat: -77.85, lon: 166.67, label: 'McMurdo, AQ', source: 'search' }
const LANDS: Lands = { coasts: [], borders: [], countries: [] }
const SEOUL_CITY = { name: 'Seoul', countryCode: 'KR', lat: 37.57, lon: 126.98 }
const TOKYO_CITY = { name: 'Tokyo', countryCode: 'JP', lat: 35.68, lon: 139.65 }
const LONDON_CITY = { name: 'London', countryCode: 'GB', lat: 51.51, lon: -0.13 }
const CITIES = [SEOUL_CITY, TOKYO_CITY, LONDON_CITY]
const NEVER = () => new Promise<never>(() => {})

/** Blew this many hours before or after the values of `analysis`. */
const windOf = (hours: number): Wind => ({
  ms: Date.now() + (hours - 5) * 3_600_000,
  columns: 1,
  pairs: new Float32Array(2),
})

/** 38 in Seoul, 12 in Tokyo, 3 everywhere else. */
function analysis(seoul = 380, hours = 5, lead = 0): Frame {
  const tenths = new Int16Array(12).fill(30)
  tenths[7] = seoul
  tenths[4] = 120
  const ms = Date.now() - hours * 3_600_000
  return { ms, lead, south: -90, west: -180, size: 90, columns: 4, tenths }
}

const ground = {
  show: vi.fn(),
  blow: vi.fn(),
  burn: vi.fn(),
  name: vi.fn(),
  outline: vi.fn(),
  go: vi.fn(),
  mark: vi.fn(),
  zoom: vi.fn(),
  play: vi.fn(),
  destroy: vi.fn(),
} satisfies Ground
/** What the ground tells the screen. */
const told = () => vi.mocked(startGround).mock.lastCall![3]
/** The names on the map with their values, and which of them can be pressed. */
const names = () =>
  ground.name.mock.lastCall![0].map(
    ({ text, value, city }: Name) => `${text} ${value}${city ? '' : ' (here)'}`,
  )

const pick = (choice: LocationChoice) => act(() => useLocationChoiceStore.setState({ choice }))

/** Opens the map in Seoul, unless `place` says otherwise. */
async function open(frame: Frame | 'loading' | 'failed', place = {}) {
  vi.mocked(useAnalysis).mockReturnValue(frame)
  useLocationChoiceStore.setState({
    choice: SEOUL,
    approxRequested: true,
    requesting: false,
    denied: false,
    ...place,
  })
  const view = render(<WorldMap />)
  await act(async () => {})
  return view
}

/** The lines of the panel about the place, without what only holds the room for others. */
const here = () => {
  const panel = document.querySelector('.nx-map-here')!.cloneNode(true) as Element
  for (const hidden of panel.querySelectorAll('[aria-hidden]')) hidden.remove()
  return [...panel.children].map((e) => e.textContent)
}
const world = () => screen.queryByRole('application')
/** What is said of the map, without the keys that move it. */
const map = () => world()?.getAttribute('aria-label')!.replace(/ (The arrow keys|화살표로) .*/, '')
const head = () => document.querySelector('.nx-map-head')!.textContent
const button = (name: string) => screen.getByRole('button', { name })
const today = () => within(document.querySelector('.nx-map-here')!).getByRole('link')

beforeEach(() => {
  vi.mocked(startGround).mockReturnValue(ground)
  vi.mocked(loadLands).mockResolvedValue(LANDS)
  vi.mocked(loadWind).mockImplementation(NEVER)
  vi.mocked(loadHours).mockImplementation(NEVER)
  vi.mocked(useCities).mockReturnValue(CITIES)
  useLang.setState({ lang: 'en' })
  useMotion.setState({ paused: false })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it("reads the value of the reader's place, and says where it comes from", async () => {
  await open(analysis())
  expect(here()).toEqual([
    'PM2.5 in Seoul',
    '38 µg/m³',
    'Unhealthy for sensitive groups',
    'Model analysis, 5 hours ago. This model gives no range or quality score.',
    'Today in Seoul',
  ])
  expect(today().getAttribute('href')).toBe('/today')
  expect(map()).toBe('A world map, hazier where there is more PM2.5. Seoul is marked.')
  expect(world()!.getAttribute('aria-label')).toMatch(/The arrow keys move it, plus and minus zoom/)
  expect(world()!.tabIndex).toBe(0)
  expect(head()).toContain(
    'What looks like cloud is PM2.5. Not live. NOAA GEFS-Aerosols, NASA Blue Marble',
  )
})

it('does the same in Korean', async () => {
  useLang.setState({ lang: 'ko' })
  await open(analysis())
  expect(here()).toEqual([
    '서울 초미세먼지(PM2.5)',
    '38 µg/m³',
    '민감군 주의',
    '모델 분석, 5시간 전. 이 모델은 값의 범위나 품질 점수를 주지 않습니다.',
    '서울의 오늘',
  ])
  expect(map()).toBe('PM2.5가 많은 곳일수록 뿌연 세계 지도. 서울에 표시가 있습니다.')
})

it('says so when the value is too old to act on', async () => {
  await open(analysis(380, 60))
  expect(here()[3]).toBe(
    'Model analysis, 3 days ago. This value is old. The air may be different now. This model gives no range or quality score.',
  )
})

it('has a line for all of that while it loads, and asks for no picture', async () => {
  const { rerender } = await open('loading')
  expect(here()).toEqual([
    'PM2.5 in Seoul',
    '– µg/m³',
    'Loading the value…',
    'Model analysis. This model gives no range or quality score.',
    'Today in Seoul',
  ])
  expect(startGround).not.toHaveBeenCalled()
  expect(loadLands).not.toHaveBeenCalled()
  // There is no map to speak of yet.
  expect(map()).toBeUndefined()
  expect(button('Zoom in').getAttribute('aria-disabled')).toBe('true')

  const frame = analysis()
  vi.mocked(useAnalysis).mockReturnValue(frame)
  rerender(<WorldMap />)
  await act(async () => {})
  expect(startGround).toHaveBeenCalledOnce()
  const [host, panel, others] = vi.mocked(startGround).mock.lastCall!
  expect(host).toBe(world())
  expect(panel).toBe(document.querySelector('.nx-map-panel'))
  // No name is written on the buttons, or on what tells of the haze.
  expect(others).toEqual([
    document.querySelector('.nx-map-tools'),
    document.querySelector('.nx-map-note'),
    document.querySelector('.nx-map-frame .nx-legend'),
  ])
  expect(ground.show).toHaveBeenCalledWith(frame)
  expect(ground.go).toHaveBeenCalledWith({ lat: 37.57, lon: 126.98 })
  expect(ground.play).toHaveBeenLastCalledWith(true)
  expect(ground.outline).toHaveBeenCalledWith(LANDS)
  expect(button('Zoom in').getAttribute('aria-disabled')).toBe('false')
})

it('waits for the place', async () => {
  await open(analysis(), { choice: null, approx: { status: 'pending' } })
  expect(here().slice(0, 4)).toEqual([
    'PM2.5 where you are',
    '– µg/m³',
    'Loading the value…',
    'Model analysis, 5 hours ago. This model gives no range or quality score.',
  ])
  expect(map()).toBe('A world map, hazier where there is more PM2.5.')
  expect(ground.go).not.toHaveBeenCalled()
  await pick(SEOUL)
  expect(ground.go).toHaveBeenCalledOnce()
})

it('goes along to another place, and back to one that is asked for again', async () => {
  await open(analysis())
  await pick(TOKYO)
  expect(here().slice(0, 2)).toEqual(['PM2.5 in Tokyo', '12 µg/m³'])
  expect(ground.go).toHaveBeenLastCalledWith({ lat: 35.68, lon: 139.65 })
  expect(ground.go).toHaveBeenCalledTimes(2)
  await pick({ ...TOKYO })
  expect(ground.go).toHaveBeenCalledTimes(3)
  expect(startGround).toHaveBeenCalledOnce()
})

describe('the names on the map', () => {
  it('begin with the place that is shown, and have the values of the model', async () => {
    await open(analysis())
    expect(names()).toEqual(['Seoul 38 (here)', 'Tokyo 12', 'London 3'])
    await pick(TOKYO)
    expect(names()).toEqual(['Tokyo 12 (here)', 'Seoul 38', 'London 3'])
    act(() => useLang.setState({ lang: 'ko' }))
    expect(names()).toEqual(['도쿄 12 (here)', '서울 38', '런던 3'])
  })

  it('stay as they are while nothing changes', async () => {
    const { rerender } = await open(analysis())
    rerender(<WorldMap />)
    expect(ground.name).toHaveBeenCalledOnce()
  })

  it('have all of them for a reader without a city, and for one whose city is not among them', async () => {
    await open(analysis(), { choice: { ...SEOUL, label: 'My location', source: 'geolocation' } })
    expect(names()).toEqual(['Seoul 38', 'Tokyo 12', 'London 3'])
    await pick({ lat: 1, lon: 1, label: 'Libreville, GA', source: 'search' })
    expect(names()).toEqual(['Libreville 3 (here)', 'Seoul 38', 'Tokyo 12', 'London 3'])
    // Another one, in Canada.
    await pick({ lat: 42.98, lon: -81.25, label: 'London', source: 'search' })
    expect(names()).toEqual(['London 3 (here)', 'Seoul 38', 'Tokyo 12', 'London 3'])
  })

  it('say so where a value is off the scale, and leave out what the model does not reach', async () => {
    await open(analysis(-1))
    expect(names()[0]).toBe('Seoul off the scale (here)')
    await pick(MCMURDO)
    vi.mocked(useAnalysis).mockReturnValue({ ...analysis(-1), south: 0 })
    await pick({ ...MCMURDO })
    expect(names()).not.toContainEqual(expect.stringContaining('McMurdo'))
  })
})

it('does without the cities until they are in', async () => {
  vi.mocked(useCities).mockReturnValue(null)
  await open(analysis())
  expect(names()).toEqual(['Seoul 38 (here)'])
  expect(document.querySelector('.nx-clear')).toBeNull()
})

it('tells of the wind without them too', async () => {
  vi.mocked(useCities).mockReturnValue([])
  vi.mocked(loadWind).mockResolvedValue(windOf(0))
  await open(analysis())
  expect(screen.getByText(/The streaks in the haze go with the wind .+, but much faster/)).toBeDefined()
  expect(screen.queryByRole('heading', { level: 2, name: /cities/ })).toBeNull()
})

it("has one value for the reader's city, however far the list has it from them", async () => {
  // The next cell begins at 45°, and has 3.
  vi.mocked(useCities).mockReturnValue([{ ...SEOUL_CITY, lat: 45.3 }, TOKYO_CITY])
  const here = { status: 'ready' as const, location: { city: 'Seoul', lat: 44.8, lon: 126.98 } }
  await open(analysis(), { choice: null, approx: here })
  expect(names()).toEqual(['Seoul 38 (here)', 'Tokyo 12'])
  act(() => told().onCity(TOKYO_CITY))
  expect(names()).toEqual(['Tokyo 12 (here)', 'Seoul 38'])
  const link = screen.getByRole('link', { name: 'Seoul 38' })
  // They are there already, and stay where they are.
  fireEvent.click(link)
  expect(useLocationChoiceStore.getState().choice).toBeNull()
})

it('takes the choice of a city that was only shown by default', async () => {
  vi.mocked(useCities).mockReturnValue([SEOUL_CITY, TOKYO_CITY])
  await open(analysis(), { choice: null, approx: { status: 'failed' } })
  fireEvent.click(screen.getByRole('link', { name: 'Seoul 38' }))
  expect(useLocationChoiceStore.getState().choice).toMatchObject({ label: 'Seoul, KR', source: 'search' })
})

describe('a city pressed on the map', () => {
  const press = (city = TOKYO_CITY) => act(() => told().onCity(city))

  it('is read with its country, and leads on to its day', async () => {
    await open(analysis())
    press()
    expect(here()).toEqual([
      'PM2.5 in Tokyo, Japan',
      '12 µg/m³',
      'Good',
      'Model analysis, 5 hours ago. This model gives no range or quality score.',
      'Today in TokyoBack to Seoul',
    ])
    expect(ground.mark).toHaveBeenLastCalledWith(expect.objectContaining({ lat: 35.68, lon: 139.65 }))
    expect(names()).toEqual(['Tokyo 12 (here)', 'Seoul 38', 'London 3'])
    // Only a look so far.
    expect(useLocationChoiceStore.getState().choice).toBe(SEOUL)
    fireEvent.click(today())
    expect(useLocationChoiceStore.getState().choice).toMatchObject({ label: 'Tokyo, JP' })
  })

  it('does the same in Korean', async () => {
    useLang.setState({ lang: 'ko' })
    await open(analysis())
    press()
    expect(here()[0]).toBe('일본 도쿄 초미세먼지(PM2.5)')
    expect(here()[4]).toBe('도쿄의 오늘서울 다시 보기')
  })

  it("leaves the reader's own city its name, before larger ones", async () => {
    await open(analysis(), {
      choice: { lat: 51.5, lon: -0.1, label: 'London', source: 'search' },
    })
    press()
    expect(names()).toEqual(['Tokyo 12 (here)', 'London 3', 'Seoul 38'])
  })

  it('goes back when it is their own', async () => {
    await open(analysis())
    press()
    press(SEOUL_CITY)
    expect(here()[0]).toBe('PM2.5 in Seoul')
    expect(here()[4]).toBe('Today in Seoul')
    expect(names()[0]).toBe('Seoul 38 (here)')
    expect(ground.go).toHaveBeenCalledTimes(2)
  })
})

describe('the wind', () => {
  const moves = () => useMotion.getState().onScreen

  it('streaks the haze, and gives the header something to pause', async () => {
    const wind = windOf(-6)
    vi.mocked(loadWind).mockResolvedValue(wind)
    const { unmount } = await open(analysis())
    expect(ground.blow).toHaveBeenLastCalledWith(wind)
    expect(head()).toContain('streaked by the wind')
    expect(moves()).toBe(true)
    expect(screen.getByText(/The streaks in the haze go with the wind/)).toBeDefined()
    unmount()
    expect(moves()).toBe(false)
  })

  it('is spoken of while it is on its way, but there is nothing to pause yet', async () => {
    await open(analysis())
    expect(head()).toContain('streaked by the wind')
    expect(moves()).toBe(false)
  })

  it.each([
    ['is from another day', () => vi.mocked(loadWind).mockResolvedValue(windOf(-13))],
    ['is from a later one', () => vi.mocked(loadWind).mockResolvedValue(windOf(13))],
    ['does not come', () => vi.mocked(loadWind).mockRejectedValue(new TypeError('offline'))],
  ])('is not spoken of when it %s', async (_, prepare) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    prepare()
    await open(analysis())
    expect(ground.blow).not.toHaveBeenCalledWith(expect.anything())
    expect(head()).toContain('follows the PM2.5 value')
    expect(moves()).toBe(false)
    expect(screen.queryByText(/The streaks in the haze/)).toBeNull()
  })

  it('has nothing to move where the haze could not be drawn', async () => {
    vi.mocked(loadWind).mockResolvedValue(windOf(0))
    await open(analysis())
    act(() => told().onPlain())
    expect(moves()).toBe(false)
  })
})

describe('the other hours', () => {
  /** 21 in Seoul 27 hours after the analysis, and 5.4 a day before it. */
  const LATER = () => analysis(210, 5 - 27, 27)
  const BEFORE = () => analysis(54, 29)
  const slider = () => screen.getByRole('slider', { name: 'Time on the map' })
  const slide = (to: number) => act(async () => void fireEvent.change(slider(), { target: { value: to } }))
  /** Whether a screen reader speaks of what changes in the panel. */
  const speaks = () => document.querySelector('.nx-map-here')!.getAttribute('aria-live')
  const lines = () => document.querySelector('.nx-hours')!.textContent
  const longest = () => document.querySelector<HTMLElement>('.nx-map-about')!.dataset.longest

  async function openAll() {
    const [later, before, newest] = [LATER(), BEFORE(), analysis()]
    vi.mocked(loadHours).mockResolvedValue([later, before])
    const view = await open(newest)
    await act(async () => told().onOpen())
    return { ...view, later, before, newest }
  }

  it('are asked for once the ground is there', async () => {
    await open(analysis())
    expect(loadHours).not.toHaveBeenCalled()
    expect(lines()).toContain('Loading the other hours…')
    await act(async () => told().onOpen())
    expect(loadHours).toHaveBeenCalledOnce()
  })

  it('change the map, its names and the panel, but not the list of the clearest', async () => {
    const { later, before } = await openAll()
    expect(ground.show).toHaveBeenCalledOnce()
    await slide(2)
    expect(ground.show).toHaveBeenLastCalledWith(later)
    expect(names()[0]).toBe('Seoul 21 (here)')
    expect(here()).toEqual([
      'PM2.5 in Seoul',
      '21 µg/m³',
      'Moderate',
      'Model forecast, from the analysis 5 hours ago. This model gives no range or quality score.',
      'Today in Seoul',
    ])
    expect(screen.getByRole('link', { name: 'Seoul 38' })).toBeDefined()
    await slide(0)
    expect(ground.show).toHaveBeenLastCalledWith(before)
    expect(here()[1]).toBe('5.4 µg/m³')
    expect(here()[3]).toMatch(/^Model analysis, 29 hours ago\. This model/)
    act(() => useLang.setState({ lang: 'ko' }))
    await act(async () => void fireEvent.change(screen.getByRole('slider'), { target: { value: 2 } }))
    expect(here()[3]).toBe(
      '모델 예보, 5시간 전 분석에서 계산. 이 모델은 값의 범위나 품질 점수를 주지 않습니다.',
    )
  })

  it('have the room for all that they say, and that from the beginning', async () => {
    const words = /^Model forecast, from the analysis 12 hours ago\. This model/
    await open('loading')
    expect(longest()).toMatch(words)
    cleanup()
    await openAll()
    expect(longest()).toMatch(words)
  })

  // A dot is wider than nothing, and not as wide as a digit.
  it.each([
    [54, 210, '5.4'],
    [210, 54, '5.4'],
    [54, 1500, '150'],
    [1500, 54, '150'],
  ])('have the room for the widest number of %i, 380 and %i tenths', async (before, after, widest) => {
    vi.mocked(loadHours).mockResolvedValue([analysis(before, 29), analysis(after, 5 - 27, 27)])
    await open(analysis())
    await act(async () => told().onOpen())
    const room = document.querySelector('.nx-map-here [aria-hidden]')!
    expect(room.textContent).toBe(`${widest} µg/m³`)
  })

  it('are told by the slider, and not by the value as well', async () => {
    const { rerender } = await open('loading')
    vi.mocked(useAnalysis).mockReturnValue(analysis())
    vi.mocked(loadHours).mockResolvedValue([LATER(), BEFORE()])
    rerender(<WorldMap />)
    // The value has come.
    expect(speaks()).toBe('polite')
    await act(async () => told().onOpen())
    expect(speaks()).toBe('polite')
    await slide(2)
    expect(speaks()).toBe('off')
    await pick(TOKYO)
    expect(speaks()).toBe('polite')
  })

  it('go by at a press, and stop at another', async () => {
    const observe = vi.fn()
    vi.stubGlobal('IntersectionObserver', class {
      observe = observe
      disconnect() {}
    })
    const { later } = await openAll()
    fireEvent.click(button('Play the hours'))
    // With the map or with the panel: on a phone there may be no room for both.
    expect(observe).toHaveBeenCalledExactlyOnceWith(document.querySelector('.nx-map'))
    expect(ground.show).toHaveBeenLastCalledWith(later)
    fireEvent.click(button('Stop'))
    expect(button('Play the hours')).toBeDefined()
    vi.unstubAllGlobals()
  })

  it('have no streaks from a wind that blew at another time', async () => {
    const wind = windOf(0)
    vi.mocked(loadWind).mockResolvedValue(wind)
    await openAll()
    expect(ground.blow).toHaveBeenLastCalledWith(wind)
    await slide(2)
    expect(ground.blow).toHaveBeenLastCalledWith(null)
    expect(head()).toContain('follows the PM2.5 value')
    // They come back with the hour, so the button that pauses them stays.
    expect(useMotion.getState().onScreen).toBe(true)
    expect(screen.getByText(/The streaks in the haze go with the wind/)).toBeDefined()
    await slide(1)
    expect(ground.blow).toHaveBeenLastCalledWith(wind)
    expect(head()).toContain('streaked by the wind')
  })

  it('are those of the place that is pressed, by its clock', async () => {
    await openAll()
    expect(lines()).toContain('in Seoul')
    act(() => told().onCity(TOKYO_CITY))
    expect(lines()).toContain('in Tokyo')
    expect(slider().getAttribute('aria-valuetext')).toMatch(/ in Tokyo, analysis, PM2\.5 12, Good$/)
    const hour = () => Number(slider().getAttribute('aria-valuetext')!.slice(0, 2))
    const inTokyo = hour()
    act(() => told().onCity({ name: 'Dubai', countryCode: 'AE', lat: 25.2, lon: 55.27 }))
    expect((inTokyo - hour() + 24) % 24).toBe(5)
    act(() => told().onPick({ lat: 0, lon: 0 }))
    expect(lines()).toContain('your time')
    expect(slider().getAttribute('aria-valuetext')).toMatch(/, your time, analysis, PM2\.5 3, Good$/)
  })

  it('say that the newest analysis is old, also of the hours that it foretold', async () => {
    vi.mocked(loadHours).mockResolvedValue([analysis(210, 60 - 27, 27)])
    await open(analysis(380, 60))
    await act(async () => told().onOpen())
    await slide(1)
    expect(here()[3]).toContain('from the analysis 3 days ago. This value is old.')
  })

  it('say that one of them is old where the newest is not yet', async () => {
    vi.mocked(loadHours).mockResolvedValue([analysis(54, 40 + 18)])
    await open(analysis(380, 40))
    expect(longest()).not.toContain('This value is old.')
    await act(async () => told().onOpen())
    // The room for that is there before the reader goes to it.
    expect(longest()).toContain('This value is old.')
    expect(here()[3]).toMatch(/^Model analysis, 40 hours ago\. This model/)
    await slide(0)
    expect(here()[3]).toMatch(/^Model analysis, 2 days ago\. This value is old\./)
  })

  it('have the room for that also where only a forecast of an old analysis has a value', async () => {
    vi.mocked(loadHours).mockResolvedValue([analysis(210, 49 - 3, 3)])
    await open(analysis(-1, 49))
    await act(async () => told().onOpen())
    expect(here()[3]).not.toContain('This value is old.')
    expect(longest()).toContain('This value is old.')
    await slide(1)
    expect(here()[3]).toContain('This value is old.')
  })

  it.each([
    [-1, 'The value is off the top of our scale. Check a local source before you go out.'],
    [900, ''],
  ])('have the room for what stands in place of a level, at %i tenths', async (later, words) => {
    vi.mocked(loadHours).mockResolvedValue([analysis(later, 5 - 27, 27)])
    await open(analysis())
    await act(async () => told().onOpen())
    const level = document.querySelector('.nx-map-here .nx-level [data-longest]')!
    expect(level.getAttribute('data-longest')).toBe(words)
    expect(level.textContent).toBe('Unhealthy for sensitive groups')
  })

  it('do not call a forecast that is off the scale an analysis', async () => {
    vi.mocked(loadHours).mockResolvedValue([analysis(-1, 5 - 27, 27)])
    await open(analysis())
    await act(async () => told().onOpen())
    await slide(1)
    expect(here().slice(1, 4)).toEqual([
      '– µg/m³',
      'The value is off the top of our scale. Check a local source before you go out.',
      'Model forecast, from the analysis 5 hours ago. This model gives no range or quality score.',
    ])
    act(() => useLang.setState({ lang: 'ko' }))
    expect(here()[2]).toBe('값이 눈금 맨 위를 넘었습니다. 나가기 전에 가까운 곳의 측정값을 확인하세요.')
  })

  it('take over from an analysis that is days older than all of them, and say so', async () => {
    const fresh = analysis()
    vi.mocked(loadHours).mockResolvedValue([fresh, LATER(), BEFORE()])
    await open(analysis(900, 99))
    expect(here()[1]).toBe('90 µg/m³')
    expect(here()[3]).toContain('This value is old.')
    await act(async () => told().onOpen())
    expect(ground.show).toHaveBeenLastCalledWith(fresh)
    expect(here()[1]).toBe('38 µg/m³')
    expect(here()[3]).toMatch(/^Model analysis, 5 hours ago\. This model/)
    // Nobody has moved the slider.
    expect(speaks()).toBe('polite')
    expect(screen.getByRole('link', { name: 'Seoul 38' })).toBeDefined()
  })

  it('are done without if they do not come', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(loadHours).mockRejectedValue(new TypeError('offline'))
    await open(analysis())
    await act(async () => told().onOpen())
    expect(lines()).toContain('The other hours did not load.')
    expect(here()[1]).toBe('38 µg/m³')
  })
})

it('marks the fires on the map while the reader wants to see them', async () => {
  const spots = [{ lat: 7, lon: 20 }]
  vi.mocked(loadFires).mockResolvedValue({ spots, count: 20_000, until: Infinity })
  await open(analysis())
  await act(async () => void fireEvent.click(button('Fires, last 2 days')))
  expect(ground.burn).toHaveBeenLastCalledWith(spots)
  fireEvent.click(button('Fires, last 2 days'))
  expect(ground.burn).toHaveBeenLastCalledWith([])
})

describe('a place pressed on the map', () => {
  const press = (spot: Spot, country?: string) => act(() => told().onPick(spot, country))

  it('is read instead, until the reader wants their own again', async () => {
    await open(analysis())
    expect(screen.getByRole('combobox', { name: 'Find a city or press the map' })).toBeDefined()
    press({ lat: 35.6, lon: 139.7 }, 'JP')
    expect(here()).toEqual([
      'PM2.5 at 36°N 140°E, Japan',
      '12 µg/m³',
      'Good',
      'Model analysis, 5 hours ago. This model gives no range or quality score.',
      'Back to Seoul',
    ])
    expect(screen.getByText('Showing the place you pressed on the map.')).toBeDefined()
    expect(map()).toBe('A world map, hazier where there is more PM2.5. The place you pressed is marked.')
    expect(ground.mark).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ lat: 35.6, lon: 139.7 }))
    expect(ground.go).toHaveBeenCalledOnce()

    fireEvent.click(button('Back to Seoul'))
    expect(here().slice(0, 2)).toEqual(['PM2.5 in Seoul', '38 µg/m³'])
    expect(ground.go).toHaveBeenCalledTimes(2)
    // The button is gone.
    expect(document.activeElement).toBe(world())
  })

  it('does the same in Korean, and for a reader without a city', async () => {
    useLang.setState({ lang: 'ko' })
    await open(analysis(), { choice: { ...SEOUL, label: 'My location', source: 'geolocation' } })
    press({ lat: -12.2, lon: -45.4 })
    expect(here()[0]).toBe('남위 12도 서경 45도 초미세먼지(PM2.5)')
    expect(map()).toBe('PM2.5가 많은 곳일수록 뿌연 세계 지도. 누른 곳에 표시가 있습니다.')
    expect(button('지금 있는 곳 다시 보기')).toBeDefined()
  })

  it('gives way to a city that is asked for, also to the same one', async () => {
    await open(analysis())
    press({ lat: 35.6, lon: 139.7 })
    await pick({ ...SEOUL })
    expect(here()[0]).toBe('PM2.5 in Seoul')
    expect(ground.go).toHaveBeenCalledTimes(2)
  })
})

it('zooms, and says when there is no more of it', async () => {
  await open(analysis())
  fireEvent.click(button('Zoom in'))
  expect(ground.zoom).toHaveBeenLastCalledWith(1.8)
  fireEvent.click(button('Zoom out'))
  expect(ground.zoom).toHaveBeenLastCalledWith(1 / 1.8)
  act(() => told().onEnds({ near: true, far: false }))
  expect(button('Zoom in').getAttribute('aria-disabled')).toBe('true')
  expect(button('Zoom out').getAttribute('aria-disabled')).toBe('false')
  fireEvent.click(button('Zoom in'))
  expect(ground.zoom).toHaveBeenCalledTimes(2)
})

it('says so when the values do not come, and leaves the world covered', async () => {
  await open('failed')
  expect(screen.getByRole('alert').textContent).toContain('We could not load the air in Seoul.')
  expect(button('Try again')).toBeDefined()
  expect(startGround).not.toHaveBeenCalled()
  expect(map()).toBeUndefined()
  expect(document.querySelector('.nx-hours')).toBeNull()
  expect(button('Fires, last 2 days').getAttribute('aria-disabled')).toBe('true')
  expect(head()).toContain('no values to show, so all of the map stays covered')
  expect(head()).not.toContain('looks like cloud')
  expect(document.querySelector('.nx-legend')).toBeNull()
  expect(document.querySelector('.nx-clear')).toBeNull()
  // There is nothing to press.
  expect(screen.getByRole('combobox', { name: 'Find your city' })).toBeDefined()
})

it('does not wait for the place to say so', async () => {
  await open('failed', { choice: null, approx: { status: 'pending' } })
  expect(screen.getByRole('alert').textContent).toContain('We could not load the air here.')
})

it('gives no number for a cell off our scale, and still shows the rest of the world', async () => {
  await open(analysis(-1))
  expect(here()).toEqual([
    'PM2.5 in Seoul',
    '– µg/m³',
    'The value is off the top of our scale. Check a local source before you go out.',
    // Of the map around it too.
    'Model analysis, 5 hours ago. This model gives no range or quality score.',
    'Today in Seoul',
  ])
  expect(startGround).toHaveBeenCalledOnce()
  expect(map()).toContain('Seoul is marked.')
  await pick(TOKYO)
  expect(here()[1]).toBe('12 µg/m³')
})

it('says where the model ends, and marks nothing beyond', async () => {
  await open({ ...analysis(), south: 0 }, { choice: MCMURDO })
  expect(here().slice(1, 3)).toEqual(['– µg/m³', 'The model does not reach this far.'])
  expect(map()).toBe('A world map, hazier where there is more PM2.5.')
})

it('does not speak of haze that it could not draw', async () => {
  await open(analysis())
  expect(document.querySelectorAll('.nx-legend')).toHaveLength(2)
  expect([...document.querySelectorAll('.nx-map-panel .nx-legend li')].map((e) => e.textContent)).toEqual(
    ['5', '15', '35', '75', '150 µg/m³'],
  )
  act(() => told().onPlain())
  expect(document.querySelector('.nx-legend')).toBeNull()
  expect(head()).toContain('could not be drawn')
  expect(head()).not.toContain('looks like cloud')
  expect(map()).toBe('A world map with the borders of the countries. Seoul is marked.')
})

it('goes on without the borders', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.mocked(loadLands).mockRejectedValue(new TypeError('offline'))
  await open(analysis())
  expect(ground.outline).not.toHaveBeenCalled()
  expect(here()[1]).toBe('38 µg/m³')
})

it('holds still when the reader has paused the site', async () => {
  useMotion.setState({ paused: true })
  await open(analysis())
  expect(ground.play).toHaveBeenLastCalledWith(false)
  act(() => useMotion.setState({ paused: false }))
  expect(ground.play).toHaveBeenLastCalledWith(true)
})

it('takes the ground away with it', async () => {
  const { unmount } = await open(analysis())
  unmount()
  expect(ground.destroy).toHaveBeenCalledOnce()
})
