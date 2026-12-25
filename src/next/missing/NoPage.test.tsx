/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { act, cleanup, createEvent, fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ResolvedLocation } from '../../lib/location/resolveLocation'
import type { Estimate, Estimates } from '../lib/air'
import { useLang } from '../lib/lang'
import { useMotion } from '../lib/motion'
import { useAir } from '../lib/useAir'
import type Sky from '../scene/Sky'
import NoPage from './NoPage'
import type { Steam } from './steam'

vi.mock(import('../lib/useAir'), () => ({ useAir: vi.fn() }))
/** What the picture was last told. */
let sky: ComponentProps<typeof Sky>
vi.mock('../scene/Sky', () => ({
  default: (told: ComponentProps<typeof Sky>) => {
    sky = told
    return <i className="nx-sky" />
  },
}))

const estimate = (pm25: number, more: Partial<Estimate> = {}): Estimate => ({
  pm25,
  tier: 'moderate',
  ageMs: 5 * 3_600_000,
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

function open(path = '/today/soeul', lang: 'en' | 'ko' = 'en') {
  window.history.replaceState(null, '', path)
  useLang.setState({ lang })
  return render(<NoPage />)
}
const part = (selector: string) => document.querySelector<HTMLElement>(selector)!
const said = (selector: string) => part(selector).textContent.replaceAll('\u00a0', ' ').trim()
/** What is said about the address, and where that leads. */
const meant = () => {
  const line = part('code').nextElementSibling
  return line && [line.textContent, line.querySelector('a')?.getAttribute('href') ?? null]
}

/** The callback of what watches the sizes, and what it watches. */
let resized = () => {}
let watched: Element[]

beforeEach(() => {
  watched = []
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(run: () => void) {
        resized = run
      }
      observe(one: Element) {
        watched.push(one)
      }
      disconnect() {
        watched = []
      }
    },
  )
  Element.prototype.scrollIntoView = () => {}
  useMotion.setState({ moving: ['the sky'] })
  be(SEOUL)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('what it says about the address', () => {
  it('shows it as it was typed', () => {
    open('/%EC%84%9C%EC%9A%B8/%20x?lang=ko#y')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('There is no page here')
    expect(part('code').textContent).toBe('localhost:3000/서울/%20x')
  })

  it.each([
    ['/today/soeul', ['Did you mean Seoul today?', '/today?city=seoul'], ['혹시 서울의 오늘 화면을 찾으셨나요?', '/today?city=seoul']],
    ['/germnay', ['Did you mean Germany?', '/country/DE'], ['혹시 독일 화면을 찾으셨나요?', '/country/DE']],
    ['/trsut', ['Did you mean Trust?', '/trust'], ['혹시 신뢰 화면을 찾으셨나요?', '/trust']],
    ['/home', ['Did you mean Home?', '/'], ['혹시 처음 화면을 찾으셨나요?', '/']],
    ['/report/scenario/12', ['We no longer have this page. The nearest to it is Countries.', '/insights'], ['없어진 화면입니다. 지금은 나라별 화면이 가장 가깝습니다.', '/insights']],
    ['/login', ['AirLens has no accounts, so there is nothing to sign in to.', null], ['AirLens에는 계정이 없어서 로그인할 곳도 없습니다.', null]],
  ])('%s', (path, en, ko) => {
    open(path)
    expect(meant()).toEqual(en)
    act(() => useLang.setState({ lang: 'ko' }))
    expect(meant()).toEqual(ko)
  })

  it('has nothing to say where nothing is like it', () => {
    open('/xyz')
    expect(meant()).toBeNull()
  })

  it('looks past the /next that every address has for now', () => {
    open('/next/report/scenario')
    expect(meant()![0]).toMatch(/^We no longer have this page/)
    cleanup()
    open('/nextseoul')
    expect(meant()).toBeNull()
  })
})

describe('the sky', () => {
  it('is that of the reader, behind steam', () => {
    open()
    expect(sky).toMatchObject({ picture: 'seoul', word: '404', pm25: 22 })
    expect(sky.text.current).toBe(part('.nx-ask'))
    expect(sky.label).toBe('A covered sky, wiped clear in the middle. 404 stands behind the hills.')
    expect(said('.nx-ask-side')).toBe(
      'Where we have nothing to show, we cover the sky. Wipe it to see Seoul at 22 µg/m³ of PM2.5, by the latest model analysis. Jongmyo and Bukhansan, Seoul. Video from Pexels.',
    )
  })

  it('names the place and the model that it is drawn from, and says when the value is old', () => {
    be(TOKYO, { analysis: 'failed', forecast: estimate(8.25, { stale: true }) })
    open('/x')
    expect(said('.nx-ask-side')).toContain('Wipe it to see Tokyo at 8.3 µg/m³ of PM2.5, by an old city forecast.')
    act(() => useLang.setState({ lang: 'ko' }))
    expect(sky).toMatchObject({ picture: 'tokyo', pm25: 8.25 })
    expect(sky.label).toBe('덮인 하늘의 가운데가 닦여 있고, 산 뒤에 404가 서 있습니다.')
    expect(said('.nx-ask-side')).toMatch(
      /^보여 드릴 것이 없으면 하늘을 덮어 둡니다\. 닦으면 오래된 도시 예보의 초미세먼지 8\.3 µg\/m³로 그린 도쿄가 보입니다\. /,
    )
  })

  it.each([
    ['without a value', () => be(SEOUL, { analysis: 'failed', forecast: 'failed' }), null],
    ['while nobody knows where the reader is', () => be(null), null],
    ['where nothing can be drawn', () => useMotion.setState({ moving: [] }), 22],
  ])('stays covered %s, and does not ask to be wiped', (_when, set, pm25) => {
    set()
    open()
    expect(sky.pm25).toBe(pm25)
    expect(sky.label).toBe('A covered sky.')
    expect(said('.nx-ask-side')).toBe('Where we have nothing to show, we cover the sky.')
  })

  it('has the room of all that it may say, or the page would move when the value comes', () => {
    const room = () => part('.nx-ask-side.nx-steady').dataset.longest!
    be(SEOUL, { analysis: 'loading', forecast: 'loading' })
    open()
    expect(room()).toBe(
      'Where we have nothing to show, we cover the sky. Wipe it to see Seoul at 188 µg/m³ of PM2.5, by the latest model analysis. Jongmyo and Bukhansan, Seoul. Video from Pexels.',
    )
    act(() => useLang.setState({ lang: 'ko' }))
    expect(room()).toBe(
      '보여 드릴 것이 없으면 하늘을 덮어 둡니다. 닦으면 오래된 모델 분석의 초미세먼지 188 µg/m³로 그린 부에노스아이레스가 보입니다. AI로 만든 장면이며 실제 장소가 아닙니다.',
    )
    cleanup()
    for (const lang of ['en', 'ko'] as const) {
      for (const place of [SEOUL, TOKYO]) {
        for (const stale of [false, true]) {
          be(place, { analysis: estimate(22, { stale }) })
          open('/x', lang)
          expect(said('.nx-ask-side')).toContain('22')
          expect(said('.nx-ask-side').length).toBeLessThanOrEqual(room().length)
          cleanup()
        }
      }
    }
  })
})

describe('wiping', () => {
  const window_ = () => part('.nx-missing')
  const move = (target: Element, clientX: number, clientY: number, at: number) => {
    const event = createEvent.pointerMove(target, { clientX, clientY })
    Object.defineProperty(event, 'timeStamp', { value: at })
    fireEvent(target, event)
  }

  it('is told where on the window the hand is, and when', () => {
    open()
    const rub = vi.spyOn(sky.pane as Steam, 'rub')
    vi.spyOn(window_(), 'getBoundingClientRect').mockReturnValue({ top: -40 } as DOMRect)
    move(part('.nx-sky'), 300, 200, 1234)
    // Text is no reason to stop.
    move(screen.getByRole('heading', { level: 1 }), 310, 90, 1250)
    expect(rub.mock.calls).toEqual([
      [300, 240, 1234],
      [310, 130, 1250],
    ])
  })

  it('stops over what can be used, and at the edge', () => {
    open()
    const rub = vi.spyOn(sky.pane as Steam, 'rub')
    const lift = vi.spyOn(sky.pane as Steam, 'lift')
    move(screen.getByRole('link', { name: 'Seoul today' }), 300, 200, 1)
    move(part('.nx-missing-panel'), 300, 800, 2)
    move(screen.getByRole('combobox'), 300, 800, 3)
    expect(lift).toHaveBeenCalledTimes(3)
    fireEvent.pointerLeave(window_())
    expect(lift).toHaveBeenCalledTimes(4)
    expect(rub).not.toHaveBeenCalled()
  })

  it('has room between the text and the panel', () => {
    const { unmount } = open()
    const fit = vi.spyOn(sky.pane as Steam, 'fit')
    const parts = [window_(), part('.nx-ask'), part('.nx-missing-panel')]
    expect(watched).toEqual(parts)
    const size = (element: HTMLElement, sizes: Record<string, number>) => {
      for (const [name, value] of Object.entries(sizes)) Object.defineProperty(element, name, { value })
    }
    size(parts[0], { offsetWidth: 1440, offsetHeight: 900 })
    size(parts[1], { offsetTop: 110, offsetHeight: 130 })
    size(parts[2], { offsetTop: 772 })
    resized()
    expect(fit.mock.calls).toEqual([[{ width: 1440, height: 900, top: 240, bottom: 772 }]])
    unmount()
    expect(watched).toEqual([])
  })

  it('leaves one finger that goes down, and two, to the browser, and marks no text', () => {
    open()
    // From the disk: Vitest leaves nothing of a sheet that a module imports.
    const sheet = document.head.appendChild(document.createElement('style'))
    sheet.textContent = readFileSync('src/next/missing/missing.css', 'utf8')
    expect(getComputedStyle(window_()).touchAction).toBe('pan-y pinch-zoom')
    expect(getComputedStyle(part('.nx-sky')).userSelect).toBe('none')
    // The address can still be copied.
    expect(getComputedStyle(part('code')).userSelect).not.toBe('none')
    sheet.remove()
  })
})

describe('the ways on', () => {
  it('are the screens', () => {
    open('/xyz')
    const nav = screen.getByRole('navigation', { name: 'Pages' })
    const links = () => within(nav).getAllByRole('link').map((link) => link.textContent)
    expect(links()).toEqual(['Today', 'Map', 'Countries', 'Stories', 'Trust', 'Methods', 'Who we are'])
    act(() => useLang.setState({ lang: 'ko' }))
    expect(links()).toEqual(['오늘', '지도', '나라별', '글', '신뢰', '방법', '소개'])
  })

  it('can be found by name: a page, a city or a country', () => {
    open('/xyz')
    const go = vi.fn()
    vi.stubGlobal('location', { assign: go })
    const field = screen.getByRole('combobox', { name: 'Find a city, country or page' })
    const options = () => screen.getAllByRole('option').map((one) => one.textContent)
    fireEvent.click(field)
    expect(options()).toEqual([
      'TodayPage', 'MapPage', 'CountriesPage', 'StoriesPage', 'TrustPage', 'MethodsPage', 'Who we arePage',
    ])
    const find = (query: string) => fireEvent.change(field, { target: { value: query } })
    find('mexico')
    expect(options()).toEqual(['MexicoCountry, year by year', 'Mexico CityCity, hour by hour'])
    find('glossary')
    expect(options()).toEqual(['GlossaryPage'])
    find('한국')
    expect(options()[0]).toBe('South KoreaCountry, year by year')
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(go.mock.calls).toEqual([['/country/KR']])
    find('qqqq')
    expect(screen.getByRole('status').textContent).toBe('Nothing here goes by that name.')
  })
})
