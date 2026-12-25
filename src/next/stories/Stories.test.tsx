import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetBlogFeedCache, fetchBlogFeed } from '../../api/blog'
import { clearResourceCache } from '../../lib/resourceCache'
import { useLang } from '../lib/lang'
import { listOf } from '../lib/lookup'
import type Smoke from './Smoke'
import Stories from './Stories'
import type Tales from './Tales'

/** What the scene was last told, and the list, which has tests of its own. */
let smoke: ComponentProps<typeof Smoke>
let list: string[] | undefined
vi.mock('./Smoke', () => ({
  default: (told: ComponentProps<typeof Smoke>) => {
    smoke = told
    return null
  },
}))
vi.mock('./Elsewhere', () => ({ default: () => <p>Elsewhere</p> }))
vi.mock('./Tales', () => ({
  default: ({ stories, writeDay }: ComponentProps<typeof Tales>) => {
    list = stories.map(({ slug, publishedMs }) => `${slug}, ${writeDay(publishedMs)}`)
    return null
  },
}))

const SMOKY = 'wildfire-smoke-and-heat-are-testing-the-limits-of-air-quality-progress'

const post = (slug: string, day: number, more: object = {}) => ({
  slug,
  title: `글 ${slug}`,
  title_en: `Story ${slug}`,
  dek_ko: `요약 ${slug}`,
  dek_en: `About ${slug}`,
  body_ko: `본문 ${slug}`,
  topic: 'pm25',
  // The next day has begun in Korea by then.
  published_at: `2026-09-${String(day).padStart(2, '0')}T23:30:00Z`,
  written_by: 'Hermes',
  ...more,
})
const POSTS = [
  post('delhi', 17),
  post('dhaka', 15, { topic: 'policy' }),
  post(SMOKY, 7, { topic: 'news-review' }),
  post('camden', 3, { topic: 'policy' }),
  post('ulez', 1, { topic: 'health', title_en: undefined }),
]

const reload = vi.fn()

/** With this at the end of the address. */
async function open(posts: object[] | 'lost' | 'late' = POSTS, search = '') {
  vi.stubGlobal('location', { search, reload })
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      posts === 'lost'
        ? Promise.reject(new TypeError('offline'))
        : posts === 'late'
          ? new Promise(() => {})
          : Promise.resolve(Response.json({ posts })),
    ),
  )
  const view = render(<Stories />)
  await act(async () => {})
  return view
}

/** Once more, with others. */
function openNext(posts: Parameters<typeof open>[0]) {
  cleanup()
  clearResourceCache()
  __resetBlogFeedCache()
  return open(posts)
}

/** What is said of the stories, up to the way to those of other newsrooms. */
const status = () =>
  screen
    .getByRole('status')
    .textContent!.replace(/\s+/g, ' ')
    .replace(/(News from elsewhere|다른 매체 소식)$/, '')
    .trim()
const lead = () => document.querySelector<HTMLElement>('.nx-smoke-foot')
const waits = () => document.querySelector('.nx-wait') !== null
/** Whether those of other newsrooms are there. */
const hasMore = () => screen.queryByText('Elsewhere') !== null

beforeEach(() => {
  clearResourceCache()
  __resetBlogFeedCache()
  useLang.setState({ lang: 'en' })
  list = undefined
  reload.mockReset()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Stories', () => {
  it('opens with the one that the smoke is about, and has the others below', async () => {
    await open()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('What the numbers leave out')
    expect(lead()!.querySelector('a')!.getAttribute('href')).toBe(`/blog/${SMOKY}`)
    expect(lead()!.textContent).toBe(`Story ${SMOKY}About ${SMOKY}Read the story`)
    expect(smoke).toMatchObject({ word: 'Smoke', begun: true })
    expect(smoke.text.current!.textContent).toContain('What the numbers leave out')
    expect(list).toEqual(['delhi, September 17, 2026', 'dhaka, September 15, 2026', 'camden, September 3, 2026'])
    expect(status()).toBe('4 AirLens stories, written by AI. See the list')
    expect(screen.getByRole('link', { name: 'See the list' }).getAttribute('href')).toBe('#ours')
    expect(waits()).toBe(false)
  })

  it('says that the smoke is no reading', async () => {
    await open()
    expect(screen.getByText('The smoke scene was made with AI and is not a reading.')).toBeDefined()
  })

  it('has those in Korean for a Korean reader', async () => {
    useLang.setState({ lang: 'ko' })
    await open()
    expect(lead()!.textContent).toBe(`글 ${SMOKY}요약 ${SMOKY}글 읽기`)
    expect(smoke.word).toBe('연기')
    expect(list).toHaveLength(4)
    expect(list![3]).toBe('ulez, 2026년 9월 1일')
    expect(status()).toBe('AI가 쓴 AirLens의 글 5편입니다. 목록 보기')
  })

  it('opens with the newest, and without the word, where there is none about smoke', async () => {
    await open(POSTS.filter(({ slug }) => slug !== SMOKY))
    expect(lead()!.textContent).toContain('Story delhi')
    expect(smoke.word).toBe('')
    expect(list).toEqual(['dhaka, September 15, 2026', 'camden, September 3, 2026'])
  })

  it('has no list where there is only one', async () => {
    await open([post(SMOKY, 7)])
    expect(status()).toBe('1 AirLens story, written by AI.')
    expect(list).toBeUndefined()
    expect(hasMore()).toBe(true)
  })

  it('says how many of them AI wrote, if not all', async () => {
    const ours = post('ours', 1, { written_by: 'Min' })
    await open([...POSTS, ours])
    expect(status()).toBe('5 AirLens stories. AI wrote 4 of them. See the list')
    await openNext([ours])
    expect(status()).toBe('1 AirLens story.')
    useLang.setState({ lang: 'ko' })
    await openNext([post(SMOKY, 7), ours])
    expect(status()).toBe('AirLens의 글 2편입니다. 그중 1편은 AI가 썼습니다. 목록 보기')
  })

  it('leads to the news of others once that is there', async () => {
    const way = () => screen.queryByRole('link', { name: 'News from elsewhere' })
    await open('late')
    expect(way()).toBeNull()
    await openNext(POSTS)
    expect(way()!.getAttribute('href')).toBe('#elsewhere')
  })

  it('keeps the footer out of sight and the scene still while they are on their way', async () => {
    await open('late')
    expect(status()).toBe('Loading…')
    expect(waits()).toBe(true)
    expect(smoke).toMatchObject({ word: '', begun: false })
    expect(lead()).toBeNull()
    // It would be pushed down when they come.
    expect(hasMore()).toBe(false)
  })

  it('offers to try again where they could not be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await open('lost')
    expect(status()).toBe('The stories could not be loaded.')
    expect(waits()).toBe(false)
    expect(hasMore()).toBe(true)
    expect(smoke.begun).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(reload).toHaveBeenCalledOnce()
  })

  it('has nothing to try again where there are none', async () => {
    await open([post('ulez', 1, { title_en: undefined })])
    expect(status()).toBe('There are none in English yet.')
    expect(lead()).toBeNull()
    expect(list).toBeUndefined()
  })
})

describe('the stories that the server has put into the page', () => {
  const give = (it: unknown) => {
    const given = Object.assign(document.createElement('script'), { type: 'application/json', id: 'given' })
    given.textContent = JSON.stringify(it)
    document.head.append(given)
  }
  afterEach(() => document.getElementById('given')!.remove())

  it('are there at once, and look the same as those of the feed, which is not asked for', async () => {
    const view = await open()
    const [before, others] = [view.container.innerHTML, list]
    const feed = await fetchBlogFeed()
    if (feed.status !== 'ready') throw new Error(feed.status)
    give(listOf(feed.posts))
    cleanup()
    clearResourceCache()
    __resetBlogFeedCache()
    vi.mocked(fetch).mockClear()
    list = undefined
    const { container } = render(<Stories />)
    // Nothing has been waited for.
    expect([container.innerHTML, list]).toEqual([before, others])
    await act(async () => {})
    expect([container.innerHTML, list]).toEqual([before, others])
    act(() => useLang.setState({ lang: 'ko' }))
    expect(lead()!.textContent).toContain(`요약 ${SMOKY}`)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('are asked for if it is one story that is in there', async () => {
    give({ slug: 'dhaka', found: { status: 'not-found' }, others: [] })
    await open()
    expect(fetch).toHaveBeenCalled()
    expect(lead()!.textContent).toContain(SMOKY)
    expect(list).not.toHaveLength(0)
  })
})

describe('Stories of one topic', () => {
  it('are the only ones, with a way to the others', async () => {
    await open(POSTS, '?topic=policy&lang=en')
    expect(lead()!.textContent).toContain('Story dhaka')
    expect(smoke.word).toBe('')
    expect(list).toEqual(['camden, September 3, 2026'])
    expect(status()).toBe('2 AirLens stories under “Policy”, written by AI. Show all stories')
    expect(screen.getByRole('link', { name: 'Show all stories' }).getAttribute('href')).toBe('/blog')
    cleanup()
    useLang.setState({ lang: 'ko' })
    await open(POSTS, '?topic=policy')
    expect(status()).toBe('AI가 쓴 AirLens의 ‘정책’ 글 2편입니다. 모든 글 보기')
  })

  it('may be none', async () => {
    await open(POSTS, '?topic=community')
    expect(status()).toBe('There are none in English under “Community” yet. Show all stories')
    expect(lead()).toBeNull()
    expect(list).toBeUndefined()
    cleanup()
    // There is one, in Korean only.
    await open(POSTS, '?topic=health')
    expect(status()).toBe('There are none in English under “Health” yet. Show all stories')
  })

  it('may not have been loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await open('lost', '?topic=community')
    expect(status()).toBe('The stories could not be loaded. Show all stories')
  })

  it('are all of them where we have no such topic', async () => {
    await open(POSTS, '?topic=toString')
    expect(list).toHaveLength(3)
    expect(status()).toContain('See the list')
  })
})
