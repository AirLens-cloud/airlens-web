import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useTodayCams, type TodayCamsState } from '../../hooks/useTodayCams'
import { tierFromPm25 } from '../../lib/reading/tier'
import { clearResourceCache } from '../../lib/resourceCache'
import { useLocationChoiceStore, type LocationChoice } from '../../store/locationChoiceStore'
import { useAnalysis, type Frame } from '../lib/analysis'
import { useLang } from '../lib/lang'
import { useMotion } from '../lib/motion'
import { fetchWeatherHours, type WeatherHour } from './weatherHours'
import Today from './Today'

vi.mock('../../hooks/useTodayCams', () => ({ useTodayCams: vi.fn() }))
vi.mock('../lib/analysis', async (load) => ({
  ...(await load<typeof import('../lib/analysis')>()),
  useAnalysis: vi.fn(),
}))
vi.mock('./weatherHours', async (load) => ({
  ...(await load<typeof import('./weatherHours')>()),
  fetchWeatherHours: vi.fn(),
}))
vi.mock('../../lib/cityCatalog', () => ({
  loadCityCatalog: () => new Promise(() => {}),
  filterCities: () => [],
}))

const HOUR = 3_600_000
/** 08:20 in Seoul. */
const NOW = Date.parse('2026-12-23T23:20:00Z')
const FIRST = Date.parse('2026-12-23T23:00:00Z')
const SEOUL: LocationChoice = { lat: 37.57, lon: 126.98, label: 'Seoul, KR', source: 'search' }
const TOKYO: LocationChoice = { lat: 35.68, lon: 139.65, label: 'Tokyo, JP', source: 'search' }
const MISSING = { status: 'missing' } as const
const LOADING = { status: 'loading' } as const

/** The same value everywhere. */
const analysis = (pm25: number): Frame => ({
  ms: NOW - 5 * HOUR,
  lead: 0,
  south: -90,
  west: -180,
  size: 90,
  columns: 4,
  tenths: new Int16Array(12).fill(pm25 * 10),
})

type Forecast = Extract<TodayCamsState, { status: 'ready' }>

/** 10, 12, 14… from this hour on. */
const forecast = (count = 30, more: Partial<Forecast> = {}): Forecast => ({
  status: 'ready',
  cityName: 'Seoul',
  countryCode: 'KR',
  distanceKm: 3,
  current: 10,
  tier: tierFromPm25(10),
  series24h: Array.from({ length: count }, (_, i) => ({
    time: new Date(FIRST + i * HOUR).toISOString(),
    p10: null,
    p50: 10 + 2 * i,
    p90: null,
  })),
  updatedAt: new Date(NOW - 6 * HOUR).toISOString(),
  stale: false,
  ...more,
})

const weather = (count = 26): WeatherHour[] =>
  Array.from({ length: count }, (_, i) => ({
    ms: FIRST + i * HOUR,
    warmth: i - 2.3,
    wind: 3.2,
    wet: i + 0.2,
  }))

const at = (choice: LocationChoice | null) =>
  act(() => useLocationChoiceStore.setState({ choice, approx: { status: 'pending' } as never }))

/** Opens the screen in Seoul, unless `choice` says otherwise. */
async function open(
  frame: Frame | 'loading' | 'failed',
  cams: TodayCamsState,
  choice: LocationChoice | null = SEOUL,
) {
  vi.mocked(useAnalysis).mockReturnValue(frame)
  vi.mocked(useTodayCams).mockReturnValue(cams)
  useLocationChoiceStore.setState({
    choice,
    approx: { status: 'pending' } as never,
    approxRequested: true,
    requesting: false,
    denied: false,
  })
  const view = render(<Today />)
  await act(async () => {})
  return view
}

const find = <E extends HTMLElement>(css: string) => document.querySelector<E>(css)
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const sky = () => screen.getByRole('img').getAttribute('aria-label')
const parts = () => document.querySelectorAll('.nx-slices-view .nx-slices-row > *')
/** What the open one says, and which one that is. */
const says = () => [...find('.nx-slices-text')!.children].map((line) => line.textContent)
const which = () => [...parts()].findIndex((part) => part.hasAttribute('data-open'))
const byDay = () => find('.nx-slices-text')!.hasAttribute('data-day')
const slider = () => screen.queryByRole<HTMLInputElement>('slider', { name: 'Hour' })
const notes = () =>
  [...document.querySelectorAll('.nx-today-notes > p')].map((p) =>
    p.textContent.replaceAll('\u00a0', ' ').trim(),
  )
const slide = (to: number) => fireEvent.change(slider()!, { target: { value: to } })

/** Lays 24 parts out 1000 px wide, the open one 310, and the others 30. */
function layOut() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (!this.matches('.nx-slices-row > *')) return { left: 100, width: 1000 } as DOMRect
    const row = [...this.parentElement!.children]
    const i = row.indexOf(this)
    const opened = row.findIndex((part) => part.hasAttribute('data-open'))
    return { left: 100 + i * 30 + (i > opened ? 280 : 0) } as DOMRect
  })
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.stubGlobal('fetch', () => new Promise(() => {})) // the stations and the ranges
  Element.prototype.setPointerCapture = vi.fn()
  vi.mocked(fetchWeatherHours).mockResolvedValue(weather())
  useLang.setState({ lang: 'en' })
})

afterEach(() => {
  cleanup()
  useMotion.setState({ paused: false })
  Reflect.deleteProperty(Element.prototype, 'setPointerCapture')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.mocked(fetchWeatherHours).mockReset()
  vi.useRealTimers()
})

describe('Today', () => {
  it('names the place in the title, and says what time it is there', async () => {
    await open(analysis(28), forecast())
    expect(title()).toBe('Seoul today')
    expect(document.title).toBe('PM2.5 in Seoul today · AirLens')
    expect(find('.nx-today-head p')!.textContent).toBe('Thursday 24 December, 08:20')
    act(() => useLang.setState({ lang: 'ko' }))
    expect(title()).toBe('오늘의 서울')
    expect(document.title).toBe('오늘 서울 초미세먼지 · AirLens')
    expect(find('.nx-today-head p')!.textContent).toBe('12월 24일 목요일, 08:20')
  })

  it('names in the tab only a city that the reader has picked', async () => {
    // A guess is of whoever looks: for a search engine that would be its own server.
    await open(analysis(28), forecast(), { ...SEOUL, source: 'geolocation' })
    expect(title()).toBe('The air here today')
    expect(document.title).toBe('PM2.5 today, hour by hour · AirLens')
    await at(null)
    act(() =>
      useLocationChoiceStore.setState({
        approx: { status: 'ready', location: { lat: 39, lon: -77.5, city: 'Ashburn', country: 'US' } } as never,
      }),
    )
    expect(title()).toBe('Ashburn today')
    expect(document.title).toBe('PM2.5 today, hour by hour · AirLens')
  })

  it('goes by the clock of the city, not by that of the reader', async () => {
    await open(analysis(28), forecast(30, { cityName: 'London', countryCode: 'GB' }))
    expect(find('.nx-today-head p')!.textContent).toBe('Wednesday 23 December, 23:20')
    expect(says()[0]).toBe('23:00, now')
  })

  it('says whose clock it is where it does not know that of the city', async () => {
    await open(analysis(28), forecast(30, { cityName: 'Atlantis', countryCode: '' }))
    expect(find('.nx-today-head p')!.textContent).toMatch(/, \d\d:20 in your own time zone$/)
  })

  it('offers the ways to another place, and no cities to look around in', async () => {
    await open(analysis(28), forecast())
    const place = find('.nx-place')!
    expect([...place.querySelectorAll('button')].map((button) => button.textContent)).toEqual([
      'Use my location',
    ])
    expect(place.querySelector('input')).not.toBeNull()
  })

  it('waits under a covered sky until it knows the place', async () => {
    await open('loading', LOADING, null)
    expect(title()).toBe('The air today')
    expect(sky()).toBe('A covered sky: there is no value to draw yet.')
    expect(screen.getByRole('status').textContent).toBe('Loading the hours ahead…')
    expect(slider()).toBeNull()
    expect(fetchWeatherHours).not.toHaveBeenCalled()
  })

  it('keeps a line free for the time while it waits, and only then', async () => {
    const line = () => document.querySelector('.nx-today-head h1 + p')?.textContent
    const { rerender } = await open('loading', LOADING)
    expect(line()).toBe('\u00a0')
    vi.mocked(useTodayCams).mockReturnValue(forecast())
    rerender(<Today />)
    expect(line()).toMatch(/08:20/)
    vi.mocked(useAnalysis).mockReturnValue(analysis(28))
    vi.mocked(useTodayCams).mockReturnValue(MISSING)
    rerender(<Today />)
    expect(line()).toBeUndefined()
  })

  it('waits for the forecast, though there is another value', async () => {
    await open(analysis(28), LOADING)
    expect(screen.getByRole('status').textContent).toBe('Loading the hours ahead…')
    expect(find('.nx-slices-text')).toBeNull()
  })

  it('waits for the other value where the forecast has none for here', async () => {
    await open('loading', forecast(30, { distanceKm: 400 }))
    expect(screen.getByRole('status').textContent).toBe('Loading the hours ahead…')
  })

  it('cuts the view into 24 hours, and opens the current one', async () => {
    await open(analysis(28), forecast())
    expect(sky()).toBe('One view cut into the next 24 hours, hazier where the forecast is higher.')
    expect(parts()).toHaveLength(24)
    expect(which()).toBe(0)
    expect(says()).toEqual(['08:00, now', '10 µg/m³', 'Good'])
    expect(slider()!.max).toBe('23')
    expect(slider()!.getAttribute('aria-valuetext')).toBe('08:00, now, PM2.5 10, Good')
    expect(find('.nx-sky img')!.getAttribute('src')).toContain('/seoul-')
    expect(notes()).toEqual([
      '08:00, now −2 °C, wind 3 m/s, 0% chance of rain or snow Open-Meteo',
      expect.stringMatching(
        /^One view cut into 24 hours: .* This is not a live camera\. Jongmyo and Bukhansan, Seoul\. Video from Pexels\.$/,
      ),
      'City forecast, fetched 6 hours ago. This model gives no range or quality score. Model analysis: 28, 5 hours ago.',
    ])
  })

  it('has a bar for each hour, and what their colours stand for', async () => {
    await open(analysis(28), forecast())
    const bars = [...document.querySelectorAll<HTMLElement>('.nx-slices-bars > *')]
    expect(bars).toHaveLength(24)
    expect(bars[16].textContent).toBe('4200:00')
    expect(bars[16].dataset.level).toBe('usg')
    // The last hour is the highest: 56.
    const share = (bar: HTMLElement) => Number(bar.querySelector('i')!.style.getPropertyValue('--share'))
    expect(share(bars[23])).toBe(1)
    expect(share(bars[9])).toBe(0.5)
    expect([...document.querySelectorAll('.nx-today-levels li')].map((li) => li.textContent)).toEqual([
      'Good, up to 15',
      'Moderate, 15 to 35',
      'Unhealthy for sensitive groups, 35 to 55',
      'Unhealthy, 55 to 75',
    ])
  })

  it('writes down the last level without an end', async () => {
    const [first, ...rest] = forecast(3).series24h
    await open(analysis(28), forecast(3, { series24h: [{ ...first, p50: 210 }, ...rest] }))
    expect([...document.querySelectorAll('.nx-today-levels li')].map((li) => li.textContent)).toEqual([
      'Good, up to 15',
      'Hazardous, over 150',
    ])
  })

  it('says how far off an hour may be, where the forecast does', async () => {
    const [first, second, ...rest] = forecast().series24h
    const sure = { ...second, p10: 8, p90: 21 }
    await open(analysis(28), forecast(30, { series24h: [first, sure, ...rest] }))
    expect(notes()[2]).toContain('This model gives no range')
    slide(1)
    expect(notes()[2]).toContain('Eight times out of ten it is between 8 and 21.')
  })

  it('does not make a peak of clean air', async () => {
    await open(analysis(3), forecast(5))
    const share = find('.nx-slices-bars i')!.style.getPropertyValue('--share')
    expect(Number(share)).toBeCloseTo(10 / 30)
  })

  it('opens the hour the reader goes to, with its weather', async () => {
    await open(analysis(28), forecast())
    slide(6)
    expect(which()).toBe(6)
    expect(says()).toEqual(['14:00', '22 µg/m³', 'Moderate'])
    expect(notes()[0]).toBe('14:00 4 °C, wind 3 m/s, 6% chance of rain or snow Open-Meteo')
    slide(16)
    expect(says()).toEqual(['Tomorrow 00:00', '42 µg/m³', 'Unhealthy for sensitive groups'])
  })

  it('opens the hour under the mouse, however wide the open one is', async () => {
    await open(analysis(28), forecast())
    layOut()
    const hours = find('.nx-slices')!
    // The first is open and 310 wide: the third starts 340 in.
    fireEvent.pointerMove(hours, { clientX: 100 + 345, pointerType: 'mouse' })
    expect(which()).toBe(2)
    // Now that one starts 60 in, and the pointer is still on it.
    fireEvent.pointerMove(hours, { clientX: 100 + 345, pointerType: 'mouse' })
    expect(which()).toBe(2)
    fireEvent.pointerMove(hours, { clientX: 90, pointerType: 'mouse' })
    expect(which()).toBe(0)
    // Pressed or not, it is the one under the mouse.
    fireEvent.pointerDown(hours, { clientX: 90, pointerType: 'mouse', buttons: 1 })
    fireEvent.pointerMove(hours, { clientX: 100 + 345, pointerType: 'mouse', buttons: 1 })
    expect(which()).toBe(2)
  })

  it('opens nothing under a mouse that rests while the page scrolls', async () => {
    await open(analysis(28), forecast())
    layOut()
    const hours = find('.nx-slices')!
    const rest = { clientX: 100 + 345, clientY: 300, pointerType: 'mouse' }
    // The hours come to it from further down the page.
    fireEvent.pointerEnter(hours, rest)
    fireEvent.pointerMove(hours, rest)
    expect(which()).toBe(0)
    slide(15)
    fireEvent.pointerMove(hours, rest)
    expect(which()).toBe(15)
    // It moves again: eleven narrow ones are 330 wide.
    fireEvent.pointerMove(hours, { ...rest, clientY: 301 })
    expect(which()).toBe(11)
  })

  it('opens the hour a finger presses, or goes along as it is dragged', async () => {
    await open(analysis(28), forecast())
    layOut()
    const hours = find('.nx-slices')!
    const touch = { pointerType: 'touch', buttons: 1, pointerId: 1 }
    // Passing over them on the way down the page opens nothing.
    fireEvent.pointerMove(hours, { ...touch, buttons: 0, clientX: 700 })
    expect(which()).toBe(0)
    fireEvent.pointerDown(hours, { ...touch, clientX: 600 })
    fireEvent.pointerMove(hours, { ...touch, clientX: 604 })
    expect(which()).toBe(0)
    // Half of the way along is half of the hours.
    fireEvent.pointerMove(hours, { ...touch, clientX: 601 + 20 })
    expect(which()).toBe(12)
    fireEvent.pointerMove(hours, { ...touch, clientX: 2 })
    expect(which()).toBe(0)
    fireEvent.pointerMove(hours, { ...touch, clientX: 5000 })
    expect(which()).toBe(23)
    fireEvent.pointerUp(hours, touch)
    fireEvent.pointerDown(hours, { ...touch, clientX: 100 + 70 })
    fireEvent.pointerUp(hours, touch)
    fireEvent.click(hours, { clientX: 100 + 70 })
    expect(which()).toBe(2)
  })

  it('keeps the hour in another city, and goes back to now once it has passed', async () => {
    const { rerender } = await open(analysis(28), forecast())
    slide(6)
    vi.mocked(useTodayCams).mockReturnValue(
      forecast(30, { cityName: 'Tokyo', countryCode: 'JP' }),
    )
    at(TOKYO)
    expect(title()).toBe('Tokyo today')
    expect(says()[0]).toBe('14:00')
    vi.mocked(useTodayCams).mockReturnValue(
      forecast(30, { series24h: forecast().series24h.slice(8) }),
    )
    rerender(<Today />)
    expect(which()).toBe(0)
  })

  it('shows the one value there is where no forecast can cut the view', async () => {
    await open(analysis(28), forecast(30, { distanceKm: 400 }))
    expect(sky()).toBe('A landscape with haze drawn from a PM2.5 value of 28.')
    expect(parts()).toHaveLength(1)
    expect(says()).toEqual(['Model analysis, 5 hours ago', '28 µg/m³', 'Moderate'])
    expect(slider()).toBeNull()
    expect(find('.nx-slices-bars')).toBeNull()
    expect(find('.nx-today-head p')!.textContent).toBe('Showing Seoul, South Korea.')
    // There is nothing to point at, and pointing does no harm.
    fireEvent.pointerMove(find('.nx-slices')!, { clientX: 700, pointerType: 'mouse' })
    expect(notes()).toEqual([
      '−2 °C, wind 3 m/s, 0% chance of rain or snow Open-Meteo',
      expect.stringMatching(/^There is not enough fresh city forecast to cut the view into hours\. /),
      'This model gives no range or quality score. City forecast: None within 100 km.',
    ])
  })

  it('shows an old forecast as the one value, with its age', async () => {
    await open('failed', forecast(30, { stale: true, updatedAt: new Date(NOW - 40 * HOUR).toISOString() }))
    expect(says()).toEqual(['City forecast, fetched 40 hours ago', '10 µg/m³', 'Good'])
    expect(notes()[2]).toBe(
      'This model gives no range or quality score. Model analysis: Could not be loaded.',
    )
  })

  it('says so when there is no value at all', async () => {
    await open('failed', MISSING)
    expect(sky()).toBe('A covered sky: there is no value to draw yet.')
    expect(find('.nx-slices-blank h2')!.textContent).toBe('We could not load the air in Seoul.')
    expect(notes()).toEqual([])
    expect(fetchWeatherHours).not.toHaveBeenCalled()
  })

  it('has every value and what to do below, once it is clear which there are', async () => {
    const scale = () => screen.queryByRole('heading', { name: 'Every value on one scale' })
    const { rerender } = await open('loading', forecast())
    expect(scale()).toBeNull()
    vi.mocked(useAnalysis).mockReturnValue(analysis(28))
    vi.mocked(useTodayCams).mockReturnValue(LOADING)
    rerender(<Today />)
    expect(scale()).toBeNull()
    vi.mocked(useTodayCams).mockReturnValue(forecast())
    rerender(<Today />)
    expect(scale()).not.toBeNull()
    expect(screen.getByRole('heading', { name: 'Two values, two answers' })).toBeDefined()
    vi.mocked(useAnalysis).mockReturnValue('failed')
    vi.mocked(useTodayCams).mockReturnValue(MISSING)
    rerender(<Today />)
    expect(scale()).toBeNull()
  })

  it('asks for what the parts below need once the view is there, before they are', async () => {
    const asked = vi.fn((_url: string) => new Promise(() => {}))
    vi.stubGlobal('fetch', asked)
    clearResourceCache()
    const { rerender } = await open('loading', LOADING)
    expect(asked).not.toHaveBeenCalled()
    vi.mocked(useTodayCams).mockReturnValue(forecast())
    rerender(<Today />)
    expect(find('.nx-scale')).toBeNull()
    expect(asked.mock.calls.map(([url]) => url)).toEqual([
      expect.stringMatching(/grid_latest\.json$/),
      expect.stringMatching(/forecast-band/),
    ])
    vi.mocked(useAnalysis).mockReturnValue(analysis(28))
    rerender(<Today />)
    expect(find('.nx-scale')).not.toBeNull()
    expect(asked).toHaveBeenCalledTimes(2)
  })

  it('says the same in both parts below while the analysis is off the scale', async () => {
    await open(analysis(900), forecast(30, { stale: true }))
    const below = [...document.querySelectorAll('.nx-section')].map((part) => part.textContent)
    expect(below).toHaveLength(2)
    expect(below[0]).toContain('so the two models cannot be compared.')
    expect(below[0]).not.toContain('no advice')
    expect(below[1]).toContain('Check a local source before you go out.')
  })

  it('lays its words on haze by day and in shadow by night', async () => {
    await open(analysis(28), forecast())
    expect(byDay()).toBe(true)
    slide(6)
    expect(byDay()).toBe(true)
    slide(12)
    expect(says()[0]).toBe('20:00')
    expect(byDay()).toBe(false)
  })

  it('lights the current hour as it is now, not as it began', async () => {
    // 07:50: the sun rose a few minutes ago, and was far below the horizon at 07:00.
    vi.setSystemTime(NOW - HOUR / 2)
    const earlier = forecast().series24h.map((hour) => ({
      ...hour,
      time: new Date(Date.parse(hour.time) - HOUR).toISOString(),
    }))
    await open(analysis(28), forecast(30, { series24h: earlier }))
    expect(says()[0]).toBe('07:00, now')
    expect(byDay()).toBe(true)
  })

  it('gives each hour its own veil for where there is no canvas', async () => {
    await open(analysis(28), forecast())
    const of = (i: number, name: string) =>
      Number((parts()[i] as HTMLElement).style.getPropertyValue(name))
    expect(of(23, '--haze')).toBeGreaterThan(of(0, '--haze'))
    expect(of(5, '--night')).toBe(0)
    expect(of(14, '--night')).toBe(0.7)
    // Then the still has none of its own, and is not covered either.
    fireEvent.load(find('.nx-sky img')!)
    expect(find('.nx-sky-veil')!.style.opacity).toBe('0')
  })

  it('moves nothing on its own once motion is paused', async () => {
    await open(analysis(28), forecast())
    expect(find('.nx-slices')!.hasAttribute('data-still')).toBe(false)
    act(() => useMotion.setState({ paused: true }))
    expect(find('.nx-slices')!.hasAttribute('data-still')).toBe(true)
  })
})

describe('the weather', () => {
  it('does without', async () => {
    let arrive: (hours: WeatherHour[] | 'failed') => void = () => {}
    vi.mocked(fetchWeatherHours).mockReturnValue(new Promise((resolve) => (arrive = resolve)))
    await open(analysis(28), forecast())
    expect(notes()[0]).toBe('Loading the weather…')
    await act(async () => arrive('failed'))
    expect(notes()[0]).toBe('The weather could not be loaded.')
  })

  it('has none for an hour its source does not have', async () => {
    vi.mocked(fetchWeatherHours).mockResolvedValue(weather(3))
    await open(analysis(28), forecast())
    slide(6)
    expect(notes()[0]).toBe('14:00 There is no weather for this hour. Open-Meteo')
  })

  it('leaves out what the source leaves out', async () => {
    vi.mocked(fetchWeatherHours).mockResolvedValue([{ ms: FIRST, warmth: 0, wind: null, wet: 0 }])
    await open(analysis(28), forecast())
    expect(notes()[0]).toBe('08:00, now 0 °C, 0% chance of rain or snow Open-Meteo')
  })

  it('is that of the place, also when the answer for the last one comes late', async () => {
    const late: ((hours: WeatherHour[]) => void)[] = []
    vi.mocked(fetchWeatherHours).mockImplementation(() => new Promise((resolve) => late.push(resolve)))
    await open(analysis(28), forecast())
    vi.mocked(useTodayCams).mockReturnValue(forecast(30, { cityName: 'Tokyo', countryCode: 'JP' }))
    at(TOKYO)
    expect(vi.mocked(fetchWeatherHours).mock.calls).toEqual([
      [37.57, 126.98],
      [35.68, 139.65],
    ])
    await act(async () => late[0](weather()))
    expect(notes()[0]).toBe('Loading the weather…')
    await act(async () => late[1]([{ ms: FIRST, warmth: 9, wind: 1, wet: 5 }]))
    expect(notes()[0]).toContain('9 °C')
  })
})
