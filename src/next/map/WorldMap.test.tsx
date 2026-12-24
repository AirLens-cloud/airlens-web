import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLocationChoiceStore, type LocationChoice } from '../../store/locationChoiceStore'
import { useAnalysis, type Frame, type Spot } from '../lib/analysis'
import { useLang } from '../lib/lang'
import { useMotion } from '../lib/motion'
import { startGround, type Ground } from './ground'
import { loadLands, type Lands } from './lands'
import WorldMap from './WorldMap'

vi.mock('../lib/analysis', async (load) => ({
  ...(await load<typeof import('../lib/analysis')>()),
  useAnalysis: vi.fn(),
}))
vi.mock('./ground', () => ({ startGround: vi.fn() }))
vi.mock('./lands', () => ({ loadLands: vi.fn() }))
vi.mock('../../lib/cityCatalog', () => ({
  loadCityCatalog: () => new Promise(() => {}),
  filterCities: () => [],
}))

const SEOUL: LocationChoice = { lat: 37.57, lon: 126.98, label: 'Seoul, KR', source: 'search' }
const TOKYO: LocationChoice = { lat: 35.68, lon: 139.65, label: 'Tokyo, JP', source: 'search' }
const MCMURDO: LocationChoice = { lat: -77.85, lon: 166.67, label: 'McMurdo, AQ', source: 'search' }
const LANDS: Lands = { coasts: [], borders: [], countries: [] }

/** 38 in Seoul, 12 in Tokyo, 3 everywhere else. */
function analysis(seoul = 380, hours = 5): Frame {
  const tenths = new Int16Array(12).fill(30)
  tenths[7] = seoul
  tenths[4] = 120
  return { ms: Date.now() - hours * 3_600_000, south: -90, west: -180, size: 90, columns: 4, tenths }
}

const ground = {
  show: vi.fn(),
  outline: vi.fn(),
  go: vi.fn(),
  mark: vi.fn(),
  zoom: vi.fn(),
  play: vi.fn(),
  destroy: vi.fn(),
} satisfies Ground
/** What the ground tells the screen. */
const told = () => vi.mocked(startGround).mock.lastCall![2]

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

/** The lines of the panel about the place. */
const here = () => [...document.querySelector('.nx-map-here')!.children].map((e) => e.textContent)
const world = () => screen.queryByRole('application')
/** What is said of the map, without the keys that move it. */
const map = () => world()?.getAttribute('aria-label')!.replace(/ (The arrow keys|화살표로) .*/, '')
const head = () => document.querySelector('.nx-map-head')!.textContent
const button = (name: string) => screen.getByRole('button', { name })

beforeEach(() => {
  vi.mocked(startGround).mockReturnValue(ground)
  vi.mocked(loadLands).mockResolvedValue(LANDS)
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
  expect(screen.getByRole('link').getAttribute('href')).toBe('/today')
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
  expect(startGround).toHaveBeenCalledWith(
    screen.getByRole('application'),
    document.querySelector('.nx-map-panel'),
    expect.anything(),
  )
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
  expect(head()).toContain('no values to show, so all of the map stays covered')
  expect(head()).not.toContain('looks like cloud')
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
    'The model analysis is off the top of our scale. Check a local source before you go out.',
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
  act(() => told().onPlain())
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
