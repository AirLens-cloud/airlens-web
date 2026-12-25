import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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
    predictions: values.map((observed_pm25, i) => ({
      lat: SEOUL_DEFAULT.lat + (4 * i) / 111.195,
      lon: SEOUL_DEFAULT.lon + (4 * i) / 88.14,
      observed_pm25,
      input_updated_at: HOUR,
    })),
  })

const ONLY_IN_BUSAN = () =>
  Response.json({
    predictions: [{ lat: 35.18, lon: 129.08, observed_pm25: 20, input_updated_at: HOUR }],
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
/** What is said under the first heading. */
const lead = () => document.querySelector('.nx-lead')!.textContent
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
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('Where the number comes from', () => {
  it('says what the stations near the city read, with a hole at each', async () => {
    open({ readings: () => stations(20, 41.6, 8.25) })
    await screen.findByText(/within/)
    expect(texts(source('Stations on the ground'))).toEqual([
      'Instruments that measure the air where they stand. We have readings from 3 of them within ' +
        '20\u00a0km of Seoul: 8.3 to 42\u00a0µg/m³ in the same hour. Where there is no station nothing ' +
        'is measured. We do not mix this into the two values at the top.',
      'AirKorea, through OpenAQ, 10 hours ago',
    ])
    // 4 km are a fifth of the way to the edge. North is up.
    expect(holes()).toEqual([[50, 50], [59, 41], [68, 32]])
  })

  it('writes a value they share only once', async () => {
    open({ readings: () => stations(20, 20.2) })
    expect(
      await screen.findByText(/from 2 of them within 20\skm of Seoul: 20\sµg\/m³ in the same hour\./),
    ).toBeDefined()
  })

  it('leaves the picture covered where no station is near, and says so', async () => {
    open({ city: ['Tokyo', '도쿄'], readings: ONLY_IN_BUSAN })
    await screen.findByText(
      /no reading from any near Tokyo, so this part stays empty\. .* from South Korea only\.$/,
    )
    expect(holes()).toEqual([])
    // Nothing was measured here ten hours ago either.
    expect(texts(source('Stations on the ground'))[1]).toBe('AirKorea, through OpenAQ')
  })

  it('does not take a failed request for a place without stations', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    open({ readings: GONE })
    await screen.findByText(/Their readings could not be loaded\.$/)
    expect(texts(source('Stations on the ground'))[1]).toBe('AirKorea, through OpenAQ')
    cleanup()
    clearResourceCache()
    open({ readings: NEVER })
    expect(screen.getByText(/Loading their readings…$/)).toBeDefined()
  })

  it('says so when no station anywhere has sent a reading', async () => {
    open({ readings: () => Response.json({ predictions: [] }) })
    await screen.findByText(/For now we have no reading from any of them, so this part stays empty\.$/)
    expect(holes()).toEqual([])
    act(() => useLang.setState({ lang: 'ko' }))
    expect(texts(source('땅 위의 관측 지점'))[0]).toBe(
      '서 있는 자리의 공기를 직접 잽니다. 지금은 들어오는 관측값이 없어 이 칸을 비워 둡니다.',
    )
  })

  it('writes the value of the analysis on one square, once there is one', () => {
    const square = () => source('Model analysis').querySelector('b')?.textContent
    open({ readings: NEVER, posts: NEVER })
    expect(square()).toBe('28')
    cleanup()
    open({ readings: NEVER, posts: NEVER, analysis: null })
    expect(square()).toBeUndefined()
  })

  it('draws the landscape of the first screen three times, and says where it is from', () => {
    const images = () => [...document.querySelectorAll('ol img')]
    // Without the hash that a file from outside has in its name.
    const pictures = () =>
      images().map((img) => /([a-z-]+?)(-[0-9a-f]{8})?\.webp/.exec(img.getAttribute('src')!)![1])
    open({ readings: NEVER, posts: NEVER })
    expect(pictures()).toEqual(['seoul-cells', 'seoul-far', 'seoul'])
    // As the first screen asks for them, or the browser would load them twice.
    expect(images().map((img) => img.getAttribute('crossorigin'))).toEqual(Array(3).fill('anonymous'))
    expect(lead()).toBe(
      'One view, drawn only as well as each source knows it. Jongmyo and Bukhansan, Seoul. Video from Pexels.',
    )
    cleanup()
    open({ readings: NEVER, posts: NEVER, city: null })
    expect(pictures()).toEqual(['plain-cells', 'plain-far', 'plain'])
    expect(lead()).toMatch(/ AI-made scene, not a real place\.$/)
    cleanup()
    // One of them does not come: they are still all of one view.
    open({ readings: NEVER, posts: NEVER, city: ['Tokyo', '도쿄'] })
    expect(pictures()).toEqual(['tokyo-cells', 'tokyo-far', 'tokyo'])
    fireEvent.error(images()[1])
    expect(pictures()).toEqual(['plain-cells', 'plain-far', 'plain'])
    expect(lead()).toMatch(/ AI-made scene, not a real place\.$/)
  })

  it('reads the same in Korean', async () => {
    useLang.setState({ lang: 'ko' })
    open({ readings: () => stations(20, 41.6) })
    await screen.findByText(/안에서는/)
    expect(texts(source('땅 위의 관측 지점'))).toEqual([
      '서 있는 자리의 공기를 직접 잽니다. 서울 20km 안에서는 2곳의 값을 받고 있고, 같은 시각에 잰 값은 ' +
        '20~42\u00a0µg/m³입니다. 지점이 없는 자리에는 잰 값이 없습니다. 맨 위의 두 값에는 섞지 않습니다.',
      '에어코리아(OpenAQ 경유), 10시간 전',
    ])
    expect(lead()).toBe('한 풍경을 세 가지 자료가 아는 만큼만 그렸습니다. 서울 종묘와 북한산. Pexels 영상.')
  })

  it('has words for one station, and for a place without a name', async () => {
    open({ city: null })
    expect(
      await screen.findByText(/a reading from one of them within 20\skm of this place: 20\sµg\/m³\. /),
    ).toBeDefined()
    cleanup()
    clearResourceCache()
    open({ city: null, readings: ONLY_IN_BUSAN })
    expect(await screen.findByText(/no reading from any near this place/)).toBeDefined()
    cleanup()
    useLang.setState({ lang: 'ko' })
    open({ city: null, readings: ONLY_IN_BUSAN })
    expect(await screen.findByText(/이곳 가까이에서 .* 지금은 한국의 지점 값만/)).toBeDefined()
    cleanup()
    clearResourceCache()
    open({ city: null })
    expect(
      await screen.findByText(/이곳 20km 안에서는 1곳의 값을 받고 있고, 잰 값은 20\sµg\/m³입니다\./),
    ).toBeDefined()
  })
})

describe('The API', () => {
  it('shows an answer as it is, says that it is an example, and leads to the guide', () => {
    open({ readings: NEVER, posts: NEVER })
    const [ask, , ...answer] = document.querySelector('pre')!.textContent.split('\n')
    expect(ask).toBe('GET https://api.airlens.cloud/v1/grid/latest?variable=pm25')
    expect(JSON.parse(answer.join('\n').replace(/…, |, …/g, ''))).toMatchObject({
      unit: 'µg/m³',
      provenance: 'model-forecast',
      points: [{ value: 27.66 }],
    })
    expect(document.querySelector('figcaption')!.textContent).toBe(
      'An example: the answer of December 24, 2026, shortened.',
    )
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
    // Where the next day has begun when a story comes out.
    vi.stubEnv('TZ', 'Asia/Seoul')
    open({ posts: () => stories(story(8), story(17), story(2), story(15)) })
    await screen.findByText('Story 17')
    expect(shown()).toEqual([
      ['/blog/story-17', 'Story 17', 'About 17', 'September 17, 2026'],
      ['/blog/story-15', 'Story 15', 'About 15', 'September 15, 2026'],
      ['/blog/story-8', 'Story 8', 'About 8', 'September 8, 2026'],
    ])
    expect(document.querySelector('time')!.dateTime).toBe('2026-09-17T23:30:00.000Z')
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
    open({ posts: () => stories(korean, story(8, { published_at: 'soon' })) })
    await screen.findByText('글 17')
    // Older posts have no summary of their own: their first lines stand in. And a
    // date that is none must not take the page away.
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
