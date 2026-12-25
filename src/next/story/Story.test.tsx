import { act, cleanup, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetBlogFeedCache } from '../../api/blog'
import type { ResolvedLocation } from '../../lib/location/resolveLocation'
import { clearResourceCache } from '../../lib/resourceCache'
import type { ForecastPayload } from '../../types/forecast'
import type { Estimate, Estimates } from '../lib/air'
import { useAnalysis, type Frame } from '../lib/analysis'
import { useForecast } from '../lib/forecast'
import { useLang } from '../lib/lang'
import { lookUpStory } from '../lib/lookup'
import { useAir } from '../lib/useAir'
import type Sky from '../scene/Sky'
import { PLACES, SMOKY } from '../stories/places'
import type SmokyRoom from './SmokyRoom'
import Story from './Story'

vi.mock(import('../lib/analysis'), async (load) => ({ ...(await load()), useAnalysis: vi.fn() }))
vi.mock(import('../lib/forecast'), async (load) => ({ ...(await load()), useForecast: vi.fn() }))
vi.mock(import('../lib/useAir'), () => ({ useAir: vi.fn() }))

/** What the picture was last told, if it is there. */
let sky: ComponentProps<typeof Sky> | undefined
/** The same for the room that has a view of its own. */
let smoky: ComponentProps<typeof SmokyRoom> | undefined
vi.mock('../scene/Sky', () => ({
  default: (told: ComponentProps<typeof Sky>) => {
    sky = told
    return null
  },
}))
vi.mock('./SmokyRoom', () => ({
  default: (told: ComponentProps<typeof SmokyRoom>) => {
    smoky = told
    return told.children
  },
}))

const HOUR = 3_600_000
const ago = (hours: number) => Date.now() - hours * HOUR

const [DELHI, , ALMORA] = Object.keys(PLACES)
const NOWHERE = 'a-storm-in-space'

/** The value of the analysis at the place of the story, and 0 elsewhere. */
function analysis(slug: string, value: number): Frame {
  const tenths = new Int16Array(180 * 360)
  const { lat, lon } = PLACES[slug]!
  tenths[(Math.round(lat) + 90) * 360 + Math.round(lon) + 180] = value * 10
  return { ms: ago(5), lead: 0, south: -90, west: -180, size: 1, columns: 360, tenths }
}
const CITIES: ForecastPayload = {
  generated_at: new Date(ago(3)).toISOString(),
  model_version: 'v1',
  cities: [
    {
      name: 'Delhi',
      country_code: 'IN',
      lat: 0,
      lon: 0,
      hourly: [{ time: new Date(ago(0.5)).toISOString(), pm25: 147 }],
    },
  ],
}

const estimate = (pm25: number, more: Partial<Estimate> = {}): Estimate => ({
  pm25,
  tier: 'moderate',
  ageMs: 5 * HOUR,
  stale: false,
  ...more,
})
const SEOUL: ResolvedLocation = { lat: 37.5665, lon: 126.978, label: 'Seoul, KR', source: 'default' }
/** It has no forecast of its own. */
const BUCHEON: ResolvedLocation = { ...SEOUL, label: 'Bucheon, KR', source: 'search' }
const INCHEON = estimate(32, { city: 'Incheon', km: 11.6 })

/** The reader is there, and the models say this. */
function be(location: ResolvedLocation | null, said: Partial<Estimates> = {}) {
  vi.mocked(useAir).mockReturnValue({
    now: Date.now(),
    location,
    choice: null,
    said: { analysis: estimate(19), forecast: estimate(32, { ageMs: 3 * HOUR }), ...said },
    lead: 'analysis',
    ahead: null,
  })
}

const row = (slug: string, more: object = {}) => ({
  slug,
  title: `${slug} 제목`,
  title_en: `The title of ${slug}`,
  dek_ko: '무엇을 다루는지',
  dek_en: 'What it is about',
  body_ko: '첫 문단입니다.',
  body_en: 'It begins.\n\n## What happened\n\nSee [the report](https://news.example/1) and [the map](/globe).',
  topic: 'pm25',
  source_refs: [{ type: 'data', ref: 'https://news.example/1', label: 'Example News' }],
  published_at: '2026-09-17T22:24:25Z',
  written_by: 'Hermes',
  ...more,
})

const ask = vi.fn<() => Promise<Response>>()

/** Opens a story, with what the feed has. */
async function open(slug: string, rows: object[] = [row(slug)]) {
  ask.mockImplementation(async () => Response.json({ posts: rows }))
  render(<Story params={{ slug }} />)
  await act(async () => {})
}

const article = () => document.querySelector('article')!
const title = () => screen.getByRole('heading', { level: 1 })
/** The small lines below the title. */
const by = () => [...document.querySelectorAll('.nx-story-by')].map((line) => line.textContent.trim())
const sill = () => document.querySelector('.nx-room-sill')!.textContent
const sheet = () => document.querySelector<HTMLElement>('.nx-room-sheet')
const next = () => document.querySelector<HTMLElement>('.nx-story-next')
const linksOf = (part: Element) =>
  [...part.querySelectorAll('a')].map((link) => [link.textContent, link.getAttribute('href')])

beforeEach(() => {
  clearResourceCache()
  __resetBlogFeedCache()
  sky = smoky = undefined
  useLang.setState({ lang: 'en' })
  vi.stubGlobal('fetch', ask.mockReset())
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.mocked(useAnalysis).mockReturnValue(analysis(DELHI, 69))
  vi.mocked(useForecast).mockReturnValue(CITIES)
  be(SEOUL)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('a story', () => {
  it('has its title, what it is about, its parts and where it is from', async () => {
    await open(DELHI)
    expect(title().textContent).toBe(`The title of ${DELHI}`)
    expect(document.title).toBe(`The title of ${DELHI} · AirLens`)
    expect(document.querySelector('.nx-lead')!.textContent).toBe('What it is about')
    expect(by()[0]).toBe('Published September 17, 2026. Written by AI from the source below.')
    expect([...article().querySelectorAll('h2')].map((h2) => h2.textContent)).toEqual([
      'What happened',
      'Source',
    ])
    expect(linksOf(article())).toEqual([
      ['the report', 'https://news.example/1'],
      ['the map', '/globe'],
      ['Example News', 'https://news.example/1'],
    ])
    // All the stories come in one file.
    expect(ask).toHaveBeenCalledOnce()
  })

  it('is the one of the address, also after another', async () => {
    const rows = [row(DELHI), row(NOWHERE)]
    await open(DELHI, rows)
    cleanup()
    await open(NOWHERE, rows)
    expect(title().textContent).toBe(`The title of ${NOWHERE}`)
  })

  it('keeps words with a hyphen whole in its title, but for the longest', async () => {
    const title_en = 'Air-quality and a waste-to-energy plan for not-in-my-backyard towns'
    await open(NOWHERE, [row(NOWHERE, { title_en })])
    expect(title().textContent).toBe(title_en)
    expect([...title().children].map((one) => one.textContent)).toEqual(['Air-quality', 'waste-to-energy'])
  })

  it('leads nowhere with an address that is none of a page', async () => {
    const body_en =
      'See [this](javascript:alert(1)), [that](//evil.example), [these](/\\evil.example) and [mail](mailto:a@b.example).'
    await open(NOWHERE, [row(NOWHERE, { body_en, source_refs: [] })])
    expect(article().querySelector('.nx-marked')!.textContent).toBe(
      'See [this](javascript:alert(1)), that, these and mail.',
    )
    expect(linksOf(article().querySelector('.nx-marked')!)).toEqual([])
  })

  it('comes in the language that it has, and says so', async () => {
    await open(NOWHERE, [row(NOWHERE, { title_en: null, body_en: null, dek_en: null })])
    expect(title().lang).toBe('ko')
    expect([...article().querySelectorAll('section')][0].lang).toBe('ko')
    expect(by()[0]).toContain('There is no English version of it.')
    act(() => useLang.setState({ lang: 'ko' }))
    expect(by()[0]).toBe('2026년 9월 17일에 올렸습니다. 아래 출처를 바탕으로 AI가 썼습니다.')
  })

  it('has a title and sources in the language that they are in', async () => {
    useLang.setState({ lang: 'ko' })
    const body_ko = '[보도](https://news.example/1)와 [지도 자료](https://news.example/2)를 보세요.'
    await open(NOWHERE, [row(NOWHERE, { body_ko })])
    const sources = [...article().querySelectorAll<HTMLElement>('.nx-story-sources li')]
    expect(sources.map((one) => [one.textContent, one.lang])).toEqual([
      ['Example News', 'en'],
      ['지도 자료', 'ko'],
    ])
    cleanup()
    clearResourceCache()
    __resetBlogFeedCache()
    useLang.setState({ lang: 'en' })
    await open(NOWHERE, [row(NOWHERE, { title_en: null })])
    expect([title().lang, article().querySelector('section')!.lang]).toEqual(['ko', 'en'])
  })

  it('says only what is known of who wrote it and when', async () => {
    const bare = { published_at: null, source_refs: [], body_en: 'It begins.' }
    await open(NOWHERE, [row(NOWHERE, { ...bare, written_by: 'Joy' })])
    expect(by()[0]).toBe('')
    expect(article().querySelector('.nx-story-sources')).toBeNull()
    cleanup()
    clearResourceCache()
    __resetBlogFeedCache()
    await open(NOWHERE, [row(NOWHERE, bare)])
    expect(by()[0]).toBe('Written by AI.')
  })

  it('is followed by the two newest of the others, in the language of the page', async () => {
    const others = ['first', 'second', 'third', 'fourth'].map((slug, at) =>
      row(slug, { published_at: `2026-09-2${3 - at}T00:00:00Z`, title_en: at === 0 ? null : `On the ${slug}` }),
    )
    await open(NOWHERE, [row(NOWHERE), ...others])
    expect(linksOf(next()!)).toEqual([
      ['On the second', '/blog/second'],
      ['On the third', '/blog/third'],
      ['All stories', '/blog'],
    ])
    expect(next()!.querySelector('li')!.textContent).toBe('On the secondSeptember 22, 2026')
  })

  it('is followed by nothing where it is the only one', async () => {
    await open(NOWHERE)
    expect(next()).toBeNull()
  })
})

describe('a story that the server has put into the page', () => {
  /** What it puts there, for what the feed has. */
  async function give(slug: string, rows: object[]) {
    ask.mockImplementation(async () => Response.json({ posts: rows }))
    const given = Object.assign(document.createElement('script'), { type: 'application/json', id: 'given' })
    given.textContent = JSON.stringify(await lookUpStory(slug))
    document.head.append(given)
    __resetBlogFeedCache()
    ask.mockReset()
  }
  afterEach(() => document.getElementById('given')!.remove())

  it('is there at once, in both languages, and the feed is not asked for', async () => {
    await give(NOWHERE, [row(NOWHERE), row('korean', { title_en: null }), row('another'), row('third')])
    render(<Story params={{ slug: NOWHERE }} />)
    expect(title().textContent).toBe(`The title of ${NOWHERE}`)
    expect(document.title).toBe(`The title of ${NOWHERE} · AirLens`)
    expect(linksOf(next()!)).toEqual([
      ['The title of another', '/blog/another'],
      ['The title of third', '/blog/third'],
      ['All stories', '/blog'],
    ])
    act(() => useLang.setState({ lang: 'ko' }))
    await act(async () => {})
    expect(title().textContent).toBe(`${NOWHERE} 제목`)
    expect(article().textContent).toContain('첫 문단입니다.')
    // The newest two in this language, though three have come.
    expect(linksOf(next()!)).toEqual([
      ['korean 제목', '/blog/korean'],
      ['another 제목', '/blog/another'],
      ['모든 글', '/blog'],
    ])
    expect(ask).not.toHaveBeenCalled()
  })

  it('is not taken for the one at another address', async () => {
    const rows = [row(NOWHERE), row('another')]
    await give(NOWHERE, rows)
    await open('another', rows)
    expect(title().textContent).toBe('The title of another')
    expect(linksOf(next()!)[0]).toEqual([`The title of ${NOWHERE}`, `/blog/${NOWHERE}`])
    expect(ask).toHaveBeenCalledOnce()
  })

  it('makes up no day for one without: 1970 is not one', async () => {
    await give(NOWHERE, [row(NOWHERE), row('another', { published_at: null })])
    render(<Story params={{ slug: NOWHERE }} />)
    expect(next()!.querySelector('li')!.textContent).toBe('The title of another')
    await act(async () => {})
  })
})

describe('without the story', () => {
  it('waits for it, and keeps the footer away', () => {
    ask.mockReturnValue(new Promise(() => {}))
    document.title = 'As the server wrote it'
    render(<Story params={{ slug: SMOKY }} />)
    expect(screen.getByRole('status').textContent).toBe('Loading…')
    expect(document.querySelector('.nx-wait')).not.toBeNull()
    expect(document.title).toBe('As the server wrote it')
    // A film would hold the text up.
    expect(smoky!.begun).toBe(false)
    expect(sheet()).toBeNull()
  })

  it('says that there is none at the address, and names others', async () => {
    await open(NOWHERE, [row('another')])
    expect(title().textContent).toBe('There is no story at this address')
    expect(document.title).toBe('There is no story at this address · AirLens')
    expect(linksOf(next()!)[0]).toEqual(['The title of another', '/blog/another'])
    // The room is there all the same.
    expect(by()).toEqual([expect.stringContaining('The room is an AI-made picture')])
    expect(sheet()).toBeNull()
    expect(document.querySelector('.nx-wait')).toBeNull()
  })

  it('says that it did not come, and offers to try again', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    ask.mockImplementation(async () => new Response(null, { status: 503 }))
    render(<Story params={{ slug: NOWHERE }} />)
    await act(async () => {})
    expect(title().textContent).toBe('The story could not be loaded')
    screen.getByRole('button', { name: 'Try again' }).click()
    expect(reload).toHaveBeenCalledOnce()
    // Not twice for the two things that it needs of the file.
    expect(ask).toHaveBeenCalledOnce()
  })
})

describe('the window', () => {
  it('looks out on the place that the story is about, as hazy as it is there now', async () => {
    await open(DELHI)
    expect(sky).toMatchObject({ picture: 'plain', pm25: 69, word: '' })
    expect(sky!.text.current).toBe(article())
    expect(sill()).toBe('Outside: Delhi, PM2.5 69 µg/m³')
    expect(by()[1]).toBe(
      'The room and the view are AI-made pictures, not a real place. The haze outside follows the latest PM2.5 for Delhi, not that of the day this was written.',
    )
    expect(smoky).toBeUndefined()
  })

  it('has the values of both models below the text, and leads to the hours of the city', async () => {
    await open(DELHI)
    const air = within(sheet()!)
    expect([...sheet()!.querySelectorAll('.nx-value-number')].map((one) => one.textContent)).toEqual(['69', '147'])
    expect(sheet()!.textContent).toContain('one of its cities')
    expect(sheet()!.textContent).not.toContain('These values are not from the text.')
    expect(sheet()!.querySelector('.nx-told-for')).toBeNull()
    expect(sheet()!.textContent).toContain('The city forecast is for this hour, and was fetched 3 hours ago.')
    expect(air.getByRole('link').getAttribute('href')).toBe('/today?city=delhi')
    expect(air.getByRole('link').textContent).toBe('See the hours ahead in Delhi')
  })

  it('leads to no hours of a place that we do not follow', async () => {
    vi.mocked(useAnalysis).mockReturnValue(analysis(ALMORA, 3.3))
    await open(ALMORA)
    expect(sill()).toBe('Outside: Almora, PM2.5 3.3 µg/m³')
    expect(sheet()!.querySelector('a')).toBeNull()
    expect(sheet()!.textContent).not.toContain('forecast')
  })

  it('is covered where there is no value, and says so once that is clear', async () => {
    vi.mocked(useAnalysis).mockReturnValue('loading')
    vi.mocked(useForecast).mockReturnValue('loading')
    await open(DELHI)
    expect(sky!.pm25).toBeNull()
    expect(sill()).toBe('')
    const before = by()
    cleanup()
    vi.mocked(useAnalysis).mockReturnValue('failed')
    vi.mocked(useForecast).mockReturnValue('failed')
    await open(DELHI)
    expect(sky!.pm25).toBeNull()
    expect(sill()).toBe('Outside: no value for Delhi')
    // The text below these lines stays where it is.
    expect(by()).toEqual(before)
  })
})

describe('the window of a story that is about no place', () => {
  it('looks out on where the reader is', async () => {
    be({ ...SEOUL, label: 'Tokyo, JP', source: 'search' })
    await open(NOWHERE)
    expect(sky).toMatchObject({ picture: 'tokyo', pm25: 19 })
    expect(sill()).toBe('Outside: Tokyo, PM2.5 19 µg/m³')
    expect(by()[1]).toContain('The room is an AI-made picture, but the view is not. The skyline of Tokyo.')
    expect(by()[1]).toContain('The haze outside has nothing to do with the text.')
    expect(sheet()!.textContent).toContain('Showing Tokyo, Japan.')
    expect(linksOf(sheet()!)).toEqual([['See the hours ahead, or another city', '/today']])
  })

  it('does not pass a default off as that, or its values off as those of the story', async () => {
    await open(NOWHERE)
    expect(sheet()!.textContent).toContain(
      'These values are not from the text. Showing Seoul by default, not your location.',
    )
  })

  it('says which city a forecast is for where there is none for the place itself', async () => {
    be(BUCHEON, { forecast: INCHEON })
    await open(NOWHERE)
    expect(sheet()!.querySelector('.nx-told-for')!.textContent).toBe('For Incheon, 12\u00a0km away')
    // The haze is that of the analysis.
    expect(sill()).toBe('Outside: Bucheon, PM2.5 19 µg/m³')
    act(() => useLang.setState({ lang: 'ko' }))
    expect(sheet()!.querySelector('.nx-told-for')!.textContent).toBe('12km 떨어진 인천의 값')
  })

  it('does not pass the haze of that city off as the one here', async () => {
    be(BUCHEON, { analysis: 'too-far', forecast: INCHEON })
    await open(NOWHERE)
    expect(sky).toMatchObject({ pm25: 32, label: expect.stringContaining('the PM2.5 value of Incheon, 32') })
    expect(sill()).toBe('Outside: Incheon, PM2.5 32 µg/m³')
  })

  it('has no value from a forecast that has run out', async () => {
    be(SEOUL, { analysis: 'too-far', forecast: estimate(32, { stale: true, over: true }) })
    await open(NOWHERE)
    expect(sky!.pm25).toBeNull()
    expect(sill()).toBe('Outside: no value for Seoul')
    expect(sheet()!.textContent).toContain('The city forecast has no value for this hour.')
  })

  it('has no name for a spot that only the device knows', async () => {
    be({ ...SEOUL, label: '', source: 'geolocation' })
    await open(NOWHERE)
    expect(sill()).toBe('Outside: your place, PM2.5 19 µg/m³')
    act(() => useLang.setState({ lang: 'ko' }))
    expect(sill()).toBe('창밖: 지금 있는 곳의 최근 PM2.5 19 µg/m³')
  })

  it('leaves out the forecast where the nearest city is too far', async () => {
    be(SEOUL, { forecast: 'too-far' })
    await open(NOWHERE)
    expect(sheet()!.querySelectorAll('.nx-value-number')).toHaveLength(1)
    expect(sheet()!.textContent).not.toContain('forecast')
  })

  it('says when that forecast did not come', async () => {
    be(SEOUL, { forecast: 'failed' })
    await open(NOWHERE)
    expect(sheet()!.textContent).toContain('The city forecast could not be loaded.')
    expect(within(sheet()!).getByRole('button', { name: 'Try again' })).toBeDefined()
  })

  it('is covered until it is known where that is', async () => {
    be(null)
    await open(NOWHERE)
    expect(sky!.pm25).toBeNull()
    expect(sill()).toBe('')
    expect(sheet()).toBeNull()
  })
})

describe('the story about smoke', () => {
  /** With this many headings below its first lines. */
  const parted = (headings: number) => [
    row(SMOKY, { body_en: `It begins.${'\n\n## What happened\n\nThere was smoke.'.repeat(headings)}` }),
  ]

  it('has a view that goes with its text, and stands for no value', async () => {
    await open(SMOKY, parted(4))
    expect(sky).toBeUndefined()
    expect(smoky!.begun).toBe(true)
    expect(smoky!.text.current).toBe(article())
    expect(by()[1]).toBe(
      'The room and the sky outside are AI-made pictures. The sky goes with the text, not with a reading.',
    )
    // The air where the reader is goes with it.
    expect(sheet()!.textContent).toContain('Latest PM2.5 for Seoul')
    expect(sheet()!.textContent).toContain('These values are not from the text.')
  })

  // Its views are told apart by which part is being read, and there are five of them.
  it.each([3, 5])('has an ordinary window with %i headings instead of four', async (headings) => {
    await open(SMOKY, parted(headings))
    expect(sky).toMatchObject({ pm25: 19 })
    expect(by()[1]).toContain('The haze outside has nothing to do with the text.')
  })
})
