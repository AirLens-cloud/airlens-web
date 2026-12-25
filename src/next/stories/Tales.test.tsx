import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ForecastPayload } from '../../types/forecast'
import { useAnalysis, type Frame } from '../lib/analysis'
import { useForecast } from '../lib/forecast'
import { useLang } from '../lib/lang'
import type { Story } from '../lib/stories'
import type Sky from '../scene/Sky'
import { PLACES } from './places'
import Tales from './Tales'

vi.mock(import('../lib/analysis'), async (load) => ({ ...(await load()), useAnalysis: vi.fn() }))
vi.mock(import('../lib/forecast'), async (load) => ({ ...(await load()), useForecast: vi.fn() }))

/** What the picture was last told. */
let sky: ComponentProps<typeof Sky>
vi.mock('../scene/Sky', () => ({
  default: (told: ComponentProps<typeof Sky>) => {
    sky = told
    return null
  },
}))

const HOUR = 3_600_000
const ago = (hours: number) => Date.now() - hours * HOUR

const [DELHI, DHAKA, ALMORA, LONDON] = Object.keys(PLACES)
const NOWHERE = 'a-storm-in-space'

/** The value of the analysis in the cell of each place, and 0 in the others. `null` is off the scale. */
function analysis(values: Record<string, number | null>, hours = 5): Frame {
  const tenths = new Int16Array(180 * 360)
  for (const [slug, value] of Object.entries(values)) {
    const { lat, lon } = PLACES[slug]!
    tenths[(Math.round(lat) + 90) * 360 + Math.round(lon) + 180] = value === null ? -1 : value * 10
  }
  return { ms: ago(hours), lead: 0, south: -90, west: -180, size: 1, columns: 360, tenths }
}
const forecast = (values: Record<string, number>, hours = 3): ForecastPayload => ({
  generated_at: new Date(ago(hours)).toISOString(),
  model_version: 'v1',
  cities: Object.entries(values).map(([name, pm25]) => ({
    name,
    country_code: 'XX',
    lat: 0,
    lon: 0,
    hourly: [{ time: new Date(ago(0.5)).toISOString(), pm25 }],
  })),
})

const AIR = analysis({ [DELHI]: 69, [DHAKA]: 32.4, [ALMORA]: 3.3, [LONDON]: 7.62 })
const CITIES = forecast({ Delhi: 147, Dhaka: 92, London: 6.8 })

const story = (slug: string): Story => ({
  slug,
  heading: `On ${slug}`,
  about: `About ${slug}`,
  topic: 'pm25',
  publishedMs: Date.UTC(2026, 8, 17),
  byAi: true,
})

interface Given {
  values?: ReturnType<typeof useAnalysis>
  said?: ReturnType<typeof useForecast>
  stories?: Story[]
}

const FIVE = [DELHI, DHAKA, ALMORA, LONDON, NOWHERE].map((slug) => story(slug))
const writeDay = (ms: number) => `day ${new Date(ms).getUTCDate()}`

function open({ values = AIR, said = CITIES, stories = FIVE }: Given = {}) {
  vi.mocked(useAnalysis).mockReturnValue(values)
  vi.mocked(useForecast).mockReturnValue(said)
  return render(<Tales stories={stories} writeDay={writeDay} />)
}

const list = () => document.querySelector<HTMLElement>('.nx-tales-list')!
const row = (at: number) => list().children[at] as HTMLElement
/** What the lines under a story say, piece by piece. */
const foot = (at: number) =>
  [...row(at).querySelectorAll('.nx-tales-foot')].map((line) =>
    [...line.querySelectorAll(':scope > time, :scope > span:not(.nx-tales-values), .nx-tales-values > span')]
      .concat(line.children.length ? [] : line)
      .map((part) => part.textContent),
  )
const opened = () => [...list().children].findIndex((one) => (one as HTMLElement).dataset.open)
const pane = () => document.querySelector<HTMLElement>('.nx-tales-now')!
const values = () => [...pane().querySelectorAll('.nx-value-number')].map((one) => one.textContent)
const levels = () => [...pane().querySelectorAll<HTMLElement>('.nx-level')].map((one) => [one.dataset.level, one.textContent])
const note = () => document.querySelector<HTMLElement>('.nx-tales-note')!
const about = () => document.querySelector('.nx-tales > p')?.textContent
const retry = () => screen.queryByRole('button', { name: 'Try again' })

/** Which row the reader is at. */
let near: () => void
/** Brings the focus to the row at this place: with the keyboard, or by a press. */
let byKeyboard: boolean
const goTo = (at: number, way: 'keyboard' | 'press' = 'keyboard') =>
  act(() => {
    byKeyboard = way === 'keyboard'
    row(at).querySelector('a')!.focus()
  })

let frames: Map<unknown, Partial<DOMRect>>

beforeEach(() => {
  useLang.setState({ lang: 'en' })
  frames = new Map()
  // jsdom never says so of a link.
  const find = document.querySelector.bind(document)
  vi.spyOn(document, 'querySelector').mockImplementation((what: string) =>
    what === ':focus-visible' ? (byKeyboard ? document.activeElement : null) : find(what),
  )
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(tell: (entries: object[]) => void) {
        near = () => tell([{ isIntersecting: true }])
      }
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(tell: () => void) {
        this.observe = tell
      }
      observe: () => void
      disconnect() {}
    },
  )
  // Rows of 300 px next to a view of 600 px, all within the window.
  vi.stubGlobal('innerHeight', 5000)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.matches('.nx-tales-pane')) return { left: 0, right: 600, top: 0, bottom: 600 } as DOMRect
    const rows = list().children
    const at = [...rows].indexOf(this)
    const [top, bottom] = at < 0 ? [0, 300 * rows.length] : [300 * at, 300 * (at + 1)]
    return { left: 700, right: 1300, top, bottom, ...frames.get(this) } as DOMRect
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('The list of stories', () => {
  it('has each with its day, and the latest air at its place', () => {
    open()
    const titles = within(list()).getAllByRole('heading', { level: 3 })
    expect(titles.map((title) => title.textContent)).toEqual(
      [DELHI, DHAKA, ALMORA, LONDON, NOWHERE].map((slug) => `On ${slug}`),
    )
    expect(titles[0].querySelector('a')!.getAttribute('href')).toBe(`/blog/${DELHI}`)
    expect(row(0).querySelector('p')!.textContent).toBe(`About ${DELHI}`)
    expect(row(0).querySelector('time')!.dateTime).toBe('2026-09-17T00:00:00.000Z')
    expect(foot(0)).toEqual([
      ['day 17', 'Latest PM2.5 for Delhi', '69, Unhealthy Model analysis', '147, Very unhealthy City forecast'],
      ['The story is about all of India, and this is one of its cities.'],
    ])
    expect(within(row(0)).getByRole('link', { name: 'Delhi' }).getAttribute('href')).toBe('/today?city=delhi')
  })

  it('has only the analysis for a place that we do not follow, and no day to open', () => {
    open()
    expect(foot(2)).toEqual([
      ['day 17', 'Latest PM2.5 for Almora', '3.3, Good Model analysis'],
      ['The fire season there usually starts in mid-March.'],
    ])
    expect(within(row(2)).getAllByRole('link')).toHaveLength(1)
  })

  it('has no air for a story that is not about a place', () => {
    open()
    expect(foot(4)).toEqual([
      ['day 17'],
      ['We have no place for this story, so its sky stays covered.'],
    ])
  })

  it('does without a summary, and without a date that is none', () => {
    open({ stories: [{ ...story(NOWHERE), about: undefined, publishedMs: NaN }] })
    expect(row(0).textContent).toMatch(new RegExp(`^On ${NOWHERE}We have no place`))
  })

  it('reads the same in Korean', () => {
    useLang.setState({ lang: 'ko' })
    open()
    expect(foot(0)).toEqual([
      ['day 17', '델리의 최근 PM2.5', '69, 나쁨 모델 분석', '147, 매우 나쁨 도시 예보'],
      ['글은 인도 전체를 다루고, 이 값은 그중 한 도시의 것입니다.'],
    ])
    expect(pane().textContent).toBe('델리의 최근 PM2.5 µg/m³모델 분석69나쁨도시 예보147매우 나쁨')
  })

  it('says when the values are from, and what they are not', () => {
    open()
    expect(about()).toBe(
      'Values are in µg/m³. The model analysis is from 5 hours ago. The city forecast is for this hour, and was fetched 3 hours ago. ' +
        'The values come without a range or a quality score. Each value of the analysis covers a cell of 1°, roughly 100 km across.',
    )
    expect(retry()).toBeNull()
    // The first two of them have no forecast.
    cleanup()
    open({ said: forecast({ Dhaka: 92 }), stories: [story(ALMORA), story(DELHI), story(DHAKA)] })
    expect(about()).toContain('The city forecast is for this hour, and was fetched 3 hours ago.')
    cleanup()
    open({ said: forecast({ Delhi: 147 }, 60) })
    expect(about()).toContain('3 days ago. Some of these values are old. The air may be different now. The values')
    cleanup()
    open({ values: analysis({ [ALMORA]: 3.3 }, 60), stories: [story(ALMORA)] })
    expect(about()).toContain('Some of these values are old.')
  })

  it('does not speak of the forecast where no story has one', () => {
    open({ stories: [story(ALMORA), story(NOWHERE)] })
    expect(about()).toMatch(/The model analysis is from 5 hours ago\. The values come/)
    cleanup()
    open({ said: 'failed', stories: [story(ALMORA)] })
    expect(about()).not.toContain('forecast')
    expect(retry()).toBeNull()
    cleanup()
    // Nor does it wait for one.
    open({ said: 'loading', stories: [story(ALMORA)] })
    expect(about()).toContain('The model analysis is from')
  })

  it('tells a forecast that could not be loaded from one that has nothing to say of now', () => {
    open({ said: 'failed' })
    expect(about()).toContain('The city forecast could not be loaded.')
    cleanup()
    open({ said: forecast({}) })
    expect(about()).toContain('The city forecast has no value for this hour.')
    expect(retry()).toBeNull()
  })

  it('offers to try again below, where a mouse gets without passing another story', () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { reload })
    for (const given of [{ said: 'failed' }, { values: 'failed' }] as const) {
      open(given)
      fireEvent.click(retry()!)
      cleanup()
    }
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('says nothing of the values before both are in, and keeps the room for it', () => {
    const covered = () => document.querySelector<HTMLElement>('.nx-tales > p')!.dataset.covered
    const usual = 'The model analysis is from 12 hours ago. '
    open()
    expect(covered()).toBeUndefined()
    cleanup()
    open({ values: 'loading', said: 'failed' })
    expect([covered(), retry()]).toEqual(['true', null])
    expect(about()).toContain(`${usual}The city forecast is for this hour, and was fetched 3 hours ago.`)
    // A row that waits does not say that there is nothing.
    expect(foot(0)[0].slice(2)).toEqual(['…loading Model analysis', '–no value City forecast'])
    cleanup()
    open({ said: 'loading' })
    expect(covered()).toBe('true')
    cleanup()
    open({ values: 'loading', stories: [story(ALMORA)] })
    expect(about()).toContain(`${usual}The values come`)
    cleanup()
    // There are none to wait for.
    open({ said: 'loading', stories: [story(NOWHERE)] })
    expect(about()).toBeUndefined()
  })
})

describe('The sky next to it', () => {
  it('waits until the reader is near', () => {
    sky = undefined!
    open()
    expect(sky).toBeUndefined()
    act(() => near())
    expect(sky).toBeDefined()
  })

  it('is as hazy as the analysis for the place of the open story', () => {
    open()
    act(() => near())
    expect(opened()).toBe(0)
    expect(sky).toMatchObject({
      picture: 'plain',
      word: 'Delhi',
      pm25: 69,
      label: 'A view with haze drawn from the PM2.5 value of Delhi, 69.',
    })
    expect(values()).toEqual(['69', '147'])
    expect(levels()).toEqual([
      ['unhealthy', 'Unhealthy'],
      ['very-unhealthy', 'Very unhealthy'],
    ])
    expect(pane().textContent).toMatch(/^Latest PM2\.5 for Delhi µg\/m³Model analysis69/)
    // The list says it already.
    expect(pane().getAttribute('aria-hidden')).toBe('true')
    expect(note().textContent).toBe('The haze follows the model analysis. AI-made scene, not a real place.')
    expect(note().dataset.covered).toBeUndefined()

    goTo(2)
    expect(sky).toMatchObject({ picture: 'hills', word: 'Almora', pm25: 3.3 })
    expect(values()).toEqual(['3.3'])
  })

  it('is covered for a story without a place, and says why', () => {
    open()
    act(() => near())
    goTo(4)
    expect(sky).toMatchObject({ word: '', pm25: null, label: 'A covered sky.' })
    expect(pane().textContent).toBe('No air value goes with this one')
    // Out of sight, but in its place.
    expect(note().dataset.covered).toBe('true')
    expect(note().textContent).not.toBe('')
  })

  it('follows the forecast where the analysis has no value', () => {
    open({ values: 'failed' })
    act(() => near())
    expect(sky).toMatchObject({ word: 'Delhi', pm25: 147 })
    expect(values()).toEqual(['–', '147'])
    expect(pane().textContent).toContain('Could not be loaded')
    expect(note().textContent).toContain('The haze follows the city forecast.')
    expect(foot(0)[0]).toContain('–no value Model analysis')
    // There is no forecast for this one.
    goTo(2)
    expect(sky.pm25).toBeNull()
    expect(pane().textContent).toContain('We could not load the air in Almora.')
    // It would be gone before the mouse is there.
    expect(pane().querySelector('button')).toBeNull()
    expect(note().dataset.covered).toBe('true')
  })

  it('keeps the analysis where the forecast has no value', () => {
    open({ said: 'failed' })
    act(() => near())
    expect(sky.pm25).toBe(69)
    expect(values()).toEqual(['69', '–'])
    expect(pane().textContent).toContain('City forecast–Could not be loaded')
    cleanup()
    // This one came, but has nothing to say of Delhi.
    open({ said: forecast({ Dhaka: 92 }) })
    expect(values()).toEqual(['69', '–'])
    expect(pane().textContent).toContain('City forecast–No value for this hour')
  })

  it('says that a value is off the scale', () => {
    open({ values: analysis({ [DELHI]: null, [ALMORA]: null }) })
    act(() => near())
    expect(foot(0)[0]).toContain('off the scale Model analysis')
    expect(sky.pm25).toBe(147)
    goTo(2)
    expect(pane().textContent).toContain('The value here is off our scale, so we do not show it.')
  })

  it('stays covered while the values are on their way, without a word of failure', () => {
    open({ values: 'loading' })
    act(() => near())
    expect(sky).toMatchObject({ word: '', pm25: null })
    expect(values()).toEqual(['–', '147'])
    cleanup()
    // The forecast may still have one.
    open({ values: 'failed', said: 'loading' })
    act(() => near())
    expect(sky.pm25).toBeNull()
    expect(values()).toEqual(['–', '–'])
    // There will be none for this one.
    goTo(2)
    expect(pane().textContent).toContain('We could not load the air in Almora.')
    cleanup()
    open({ values: 'failed', said: 'failed' })
    expect(pane().textContent).toContain('We could not load the air in Delhi.')
  })
})

describe('The open story', () => {
  /** The view has gone down by this much along the list, which is 1500 px long. */
  function scrollTo(gone: number) {
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
      if (this.matches('.nx-tales-pane')) return { left: 0, right: 600, top: 84, bottom: 684 } as DOMRect
      const at = [...list().children].indexOf(this)
      const top = 84 - gone + (at < 0 ? 0 : 300 * at)
      return { left: 700, right: 1300, top, bottom: top + (at < 0 ? 1500 : 300) } as DOMRect
    })
    fireEvent.scroll(window)
  }
  const mouse = (target: Element | Window, x: number, y = 5, pointerType = 'mouse') =>
    act(() => void target.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y, pointerType })))

  it('is the one being read, from the first to the last', () => {
    vi.stubGlobal('innerHeight', 900)
    open()
    const seen = Array.from({ length: 10 }, (_, i) => {
      scrollTo(100 * i)
      return opened()
    })
    expect(seen).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4])
    scrollTo(0)
    expect(opened()).toBe(0)
    // There always is one, even with the whole list still below.
    scrollTo(-1000)
    expect(opened()).toBe(0)
  })

  it('is known without a move, where the page opens in the middle', () => {
    vi.stubGlobal('innerHeight', 900)
    scrollTo(400)
    open()
    expect(opened()).toBe(2)
  })

  it('is the one that the mouse passes, until the page moves', () => {
    vi.stubGlobal('innerHeight', 900)
    open()
    scrollTo(400)
    // Safari tells of a mouse that has not moved since the page was opened.
    mouse(row(1).querySelector('p')!, 9)
    expect(opened()).toBe(2)
    mouse(row(1).querySelector('p')!, 10)
    expect(opened()).toBe(1)
    // Not only on a row, but anywhere else it lets go.
    mouse(pane(), 20)
    expect(opened()).toBe(2)
    mouse(row(0), 25)
    expect(opened()).toBe(0)
    mouse(row(3), 30)
    expect(opened()).toBe(3)
    scrollTo(410)
    expect(opened()).toBe(2)
    // Safari tells of a mouse that rests while the page goes by under it.
    mouse(row(1), 30)
    expect(opened()).toBe(2)
    // A finger that scrolls the page picks nothing.
    mouse(row(0), 40, 5, 'touch')
    expect(opened()).toBe(2)
  })

  it('is the one that the keyboard is at, for as long as that can be seen', () => {
    vi.stubGlobal('innerHeight', 900)
    open()
    scrollTo(400)
    goTo(3)
    expect(opened()).toBe(3)
    scrollTo(410)
    expect(opened()).toBe(3)
    // Next to the sky, not under it.
    scrollTo(900)
    expect(opened()).toBe(3)
    // Its row is above the window now.
    scrollTo(1300)
    expect(opened()).toBe(4)
    goTo(4)
    // And here below it.
    scrollTo(0)
    expect(opened()).toBe(0)
  })

  it('is not one whose link was only pressed', () => {
    vi.stubGlobal('innerHeight', 900)
    open()
    goTo(3, 'press')
    expect(document.activeElement).toBe(row(3).querySelector('a'))
    scrollTo(400)
    expect(opened()).toBe(2)
  })

  it('is not one that lies under the sky, where that is above the list', () => {
    vi.stubGlobal('innerHeight', 900)
    open()
    const over = (gone: number) => {
      vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
        if (this.matches('.nx-tales-pane')) return { left: 0, right: 390, top: 0, bottom: 340 } as DOMRect
        const at = [...list().children].indexOf(this)
        const top = 340 - gone + (at < 0 ? 0 : 300 * at)
        return { left: 20, right: 370, top, bottom: top + (at < 0 ? 1500 : 300) } as DOMRect
      })
      fireEvent.scroll(window)
    }
    over(0)
    goTo(0)
    over(290)
    expect(opened()).toBe(0)
    over(310)
    expect(opened()).toBe(1)
  })

  it('is one of those that there are, also in a language that has more or fewer', () => {
    vi.stubGlobal('innerHeight', 900)
    const { rerender } = open()
    act(() => near())
    scrollTo(800)
    expect(sky.word).toBe('')
    rerender(<Tales stories={[story(DELHI), story(ALMORA)]} writeDay={writeDay} />)
    expect(sky.word).toBe('Almora')
    // The rows that are gone count no more, and new ones do.
    scrollTo(0)
    expect(sky.word).toBe('Delhi')
    rerender(<Tales stories={FIVE} writeDay={writeDay} />)
    scrollTo(800)
    expect(opened()).toBe(4)
    mouse(row(3), 8)
    mouse(row(3), 9)
    expect(sky.word).toBe('London')
  })
})
