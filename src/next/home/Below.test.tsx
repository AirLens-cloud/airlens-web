import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetBlogFeedCache } from '../../api/blog'
import { SEOUL_DEFAULT } from '../../lib/location/resolveLocation'
import { clearResourceCache } from '../../lib/resourceCache'
import type { Estimate } from '../lib/air'
import { useLang, type Both } from '../lib/lang'
import Below from './Below'

const HOUR = '2026-12-23T09:00:00Z'
const SEOUL: Both = ['Seoul', '서울']
const ANALYSIS: Estimate = { pm25: 27.66, tier: 'moderate', ageMs: 0, stale: false }

const NEVER = () => new Promise<Response>(() => {})
const GONE = () => Promise.reject(new TypeError('offline'))

/** Stations from the middle of Seoul on, each 4 km further north and 4 km further east. */
const stations = (...values: number[]) =>
  Response.json({
    observation_slot: HOUR,
    predictions: values.map((observed_pm25, i) => ({
      lat: SEOUL_DEFAULT.lat + (4 * i) / 111.195,
      lon: SEOUL_DEFAULT.lon + (4 * i) / 88.14,
      observed_pm25,
      input_updated_at: HOUR,
    })),
  })

const story = (day: number, more: object = {}) => ({
  slug: `story-${day}`,
  title: `글 ${day}`,
  title_en: `Story ${day}`,
  dek_ko: `요약 ${day}`,
  dek_en: `About ${day}`,
  body_ko: `본문 ${day}`,
  published_at: `2026-09-${String(day).padStart(2, '0')}T23:30:00Z`,
  ...more,
})

const stories = (...posts: object[]) => Response.json({ posts })

type Answer = () => Response | Promise<Response>

/** The lower part for Seoul, ten hours after the stations' hour. */
function open({
  city = SEOUL,
  analysis = ANALYSIS,
  readings = () => stations(20),
  posts = () => stories(story(17)),
}: {
  city?: Both | null
  analysis?: Estimate | null
  readings?: Answer
  posts?: Answer
} = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => (url.includes('/predictions/') ? readings() : posts())),
  )
  const now = Date.parse(HOUR) + 10 * 3_600_000
  return render(<Below location={SEOUL_DEFAULT} city={city} analysis={analysis} now={now} />)
    .container
}

/** The column of one source. */
const source = (name: string) =>
  screen.getByRole('heading', { level: 3, name }).closest<HTMLElement>('li')!
const texts = (of: HTMLElement) => [...of.querySelectorAll(':scope > p')].map((p) => p.textContent)
const holes = () =>
  [...document.querySelectorAll('mask circle')].map((hole) =>
    ['cx', 'cy'].map((at) => Math.round(parseFloat(hole.getAttribute(at)!))),
  )

beforeEach(() => {
  clearResourceCache()
  __resetBlogFeedCache()
  useLang.setState({ lang: 'en' })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Where the number comes from', () => {
  it('says what the stations near the city read, with a hole at each', async () => {
    open({ readings: () => stations(20, 41.6, 8.25) })
    await screen.findByText(/within/)
    expect(texts(source('Stations on the ground'))).toEqual([
      'Instruments that measure the air where they stand. Seoul has 3 of them within 20\u00a0km, ' +
        'which read 8.3 to 42\u00a0µg/m³ in the same hour. Between them there is no measurement. ' +
        'We do not mix them into the two values at the top.',
      'OpenAQ, 10 hours ago',
    ])
    // 4 km are a fifth of the way to the edge. North is up.
    expect(holes()).toEqual([[50, 50], [59, 41], [68, 32]])
  })

  it('writes a value they share only once', async () => {
    open({ readings: () => stations(20, 20.2) })
    expect(
      await screen.findByText(/2 of them within 20\skm, which read 20\sµg\/m³\. We do not mix/),
    ).toBeDefined()
  })

  it('leaves the picture covered where no station is near, and says so', async () => {
    open({ city: ['Tokyo', '도쿄'], readings: () => stations() })
    await screen.findByText(/no reading from any near Tokyo, so this part stays empty\.$/)
    expect(holes()).toEqual([])
    // Nothing was measured here ten hours ago either.
    expect(texts(source('Stations on the ground'))[1]).toBe('OpenAQ')
  })

  it('does not take a failed request for a place without stations', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    open({ readings: GONE })
    await screen.findByText(/Their readings could not be loaded\.$/)
    expect(texts(source('Stations on the ground'))[1]).toBe('OpenAQ')
    cleanup()
    clearResourceCache()
    open({ readings: NEVER })
    expect(screen.getByText(/Loading their readings…$/)).toBeDefined()
  })

  it('writes the value of the analysis on one square, once there is one', () => {
    const square = () => source('Model analysis').querySelector('b')?.textContent
    open({ readings: NEVER, posts: NEVER })
    expect(square()).toBe('28')
    cleanup()
    open({ readings: NEVER, posts: NEVER, analysis: null })
    expect(square()).toBeUndefined()
  })

  it('draws the landscape of the first screen three times, and says who made it', () => {
    const pictures = () =>
      [...document.querySelectorAll('ol img')].map((img) => /[\w-]+(?=\.webp)/.exec(img.getAttribute('src')!)![0])
    open({ readings: NEVER, posts: NEVER })
    expect(pictures()).toEqual(['hills-cells', 'hills-far', 'hills'])
    expect(screen.getByText(/The view is AI-made, not a real place\.$/)).toBeDefined()
    cleanup()
    open({ readings: NEVER, posts: NEVER, city: null })
    expect(pictures()).toEqual(['plain-cells', 'plain-far', 'plain'])
  })

  it('reads the same in Korean', async () => {
    useLang.setState({ lang: 'ko' })
    open({ readings: () => stations(20, 41.6) })
    await screen.findByText(/안에/)
    expect(texts(source('땅 위의 관측 지점'))).toEqual([
      '서 있는 자리의 공기를 직접 잽니다. 서울에는 20km 안에 2곳이 있고, 같은 시각에 20부터 42\u00a0µg/m³까지 ' +
        '나왔습니다. 그 사이에는 잰 값이 없습니다. 맨 위의 두 값에는 섞지 않습니다.',
      'OpenAQ, 10시간 전',
    ])
    expect(screen.getByText(/풍경은 AI로 만든 장면이며 실제 장소가 아닙니다\.$/)).toBeDefined()
  })

  it('has words for a place without a name', async () => {
    open({ city: null })
    expect(await screen.findByText(/There are 1 of them within 20\skm, which read 20/)).toBeDefined()
    cleanup()
    clearResourceCache()
    open({ city: null, readings: () => stations() })
    expect(await screen.findByText(/no reading from any near this place/)).toBeDefined()
  })
})

describe('The API', () => {
  it('shows an answer as it is, shortened, and leads to the guide', () => {
    open({ readings: NEVER, posts: NEVER })
    const [ask, , ...answer] = document.querySelector('pre')!.textContent.split('\n')
    expect(ask).toBe('GET https://api.airlens.cloud/v1/grid/latest?variable=pm25')
    expect(JSON.parse(answer.join('\n').replace(/…, |, …/g, ''))).toMatchObject({
      unit: 'µg/m³',
      provenance: 'model-forecast',
      points: [{ value: 27.66 }],
    })
    expect(screen.getByRole('link', { name: 'Read the API guide' }).getAttribute('href')).toBe(
      '/trust#api',
    )
  })
})

describe('Latest stories', () => {
  const shown = () =>
    within(document.querySelector<HTMLElement>('.nx-stories')!)
      .getAllByRole('listitem')
      .map((item) => [
        item.querySelector('a')!.getAttribute('href'),
        item.querySelector('h3')!.textContent,
        item.querySelector('a p')?.textContent,
        item.querySelector('time')?.textContent,
      ])

  it('shows the newest three, and a picture with the first', async () => {
    open({ posts: () => stories(story(8), story(17), story(2), story(15)) })
    await screen.findByText('Story 17')
    expect(shown()).toEqual([
      ['/blog/story-17', 'Story 17', 'About 17', 'September 17, 2026'],
      ['/blog/story-15', 'Story 15', 'About 15', 'September 15, 2026'],
      ['/blog/story-8', 'Story 8', 'About 8', 'September 8, 2026'],
    ])
    const [picture, ...more] = screen.getAllByRole('img')
    expect(picture.closest('li')!.textContent).toContain('AI-made picture')
    expect(more).toEqual([])
    expect(screen.getAllByText('AI-made picture')).toHaveLength(1)
  })

  it('shows only what is written in the language of the page', async () => {
    const korean = story(17, { title_en: undefined, dek_en: undefined, dek_ko: undefined })
    open({ posts: () => stories(korean, story(8, { dek_en: undefined })) })
    await screen.findByText('Story 8')
    expect(shown()).toEqual([['/blog/story-8', 'Story 8', undefined, 'September 8, 2026']])
    cleanup()
    clearResourceCache()
    __resetBlogFeedCache()
    useLang.setState({ lang: 'ko' })
    open({ posts: () => stories(korean, story(8, { published_at: undefined })) })
    await screen.findByText('글 17')
    // Older posts have no summary of their own: their first lines stand in.
    expect(shown()).toEqual([
      ['/blog/story-17', '글 17', '본문 17', '2026년 9월 17일'],
      ['/blog/story-8', '글 8', '요약 8', undefined],
    ])
  })

  it('says why there is none', async () => {
    const section = () => screen.getByRole('heading', { name: 'Latest stories' }).parentElement!
    open({ posts: NEVER })
    expect(section().textContent).toBe('Latest storiesLoading…')
    for (const [posts, why] of [
      [GONE, 'The stories could not be loaded.'],
      [() => stories(), 'There are none in English yet.'],
      [() => stories(story(17, { title_en: undefined })), 'There are none in English yet.'],
    ] satisfies [Answer, string][]) {
      cleanup()
      clearResourceCache()
      __resetBlogFeedCache()
      vi.spyOn(console, 'error').mockImplementation(() => {})
      open({ posts })
      await screen.findByText(why)
    }
  })
})
