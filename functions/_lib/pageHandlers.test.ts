/**
 * functions/_lib/pageHandlers.ts — a page must go out even when the data host
 * accepts the request and then goes quiet.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  blogListHandler,
  blogPostHandler,
  countryHandler,
  dispatchHandler,
  newsArticleHandler,
  type Ctx,
} from './pageHandlers'
import { __resetNewsFeedCache } from '../../src/api/news'
import { __resetBlogFeedCache } from '../../src/api/blog'

const NEWS = {
  articles: [
    { slug: 'seoul-smog', title: 'Smog', summary: 'Smog over the city', published_at: '2026-12-01T00:00:00Z', country_code: 'KR' },
  ],
}
const COUNTRIES = [{ countryCode: 'KR', country: 'South Korea' }]

let kept: Promise<unknown>[]

function ctx(params: Record<string, string> = {}): Ctx {
  return {
    request: new Request('https://airlens.cloud/page'),
    env: { ASSETS: { fetch: async () => new Response('shell', { headers: { 'content-type': 'text/html' } }) } },
    params,
    next: async () => new Response('next'),
    waitUntil: (work) => void kept.push(work),
  }
}

const silent = () => new Promise<Response>(() => {})
/** Headers and the first bytes arrive, the rest never does. */
const stalled = async () =>
  new Response(new ReadableStream({ start: (body) => body.enqueue(new TextEncoder().encode('{"articles":[')) }))
const after = (ms: number, data: unknown) => () =>
  new Promise<Response>((resolve) => setTimeout(() => resolve(new Response(JSON.stringify(data))), ms))

/** Answers each file as told and everything else with `otherwise`. */
function stubDataHost(otherwise: () => Promise<Response>, files: Record<string, () => Promise<Response>> = {}) {
  const fetchMock = vi.fn(async (url: string) => {
    const name = Object.keys(files).find((end) => String(url).endsWith(end))
    return (name ? files[name] : otherwise)()
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

beforeEach(() => {
  kept = []
  __resetNewsFeedCache()
  __resetBlogFeedCache()
  vi.useFakeTimers()
  // Exists only in the Workers runtime. This one marks a page that was filled in.
  vi.stubGlobal(
    'HTMLRewriter',
    class {
      on() {
        return this
      }
      transform() {
        return new Response('filled in')
      }
    },
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('a data host that goes quiet', () => {
  const PAGES = [
    ['/blog', blogListHandler, {}],
    ['/blog/:slug', blogPostHandler, { slug: 'london-ulez' }],
    ['/dispatch', dispatchHandler, {}],
    ['/news/:slug', newsArticleHandler, { slug: 'seoul-smog' }],
    ['/country/:code', countryHandler, { code: 'KR' }],
  ] as const

  it.each(PAGES)('%s goes out as the plain page after 3 s when there is no answer', async (_route, handler, params) => {
    stubDataHost(silent)
    const page = handler(ctx(params))
    await vi.advanceTimersByTimeAsync(3_000)
    expect(await (await page).text()).toBe('shell')
  })

  it.each(PAGES)('%s goes out as the plain page after 3 s when the body stops halfway', async (_route, handler, params) => {
    stubDataHost(stalled)
    const page = handler(ctx(params))
    await vi.advanceTimersByTimeAsync(3_000)
    expect(await (await page).text()).toBe('shell')
  })

  it('a news article is filled in when only the figures of its country are missing', async () => {
    stubDataHost(silent, { 'articles.json': after(0, NEWS) })
    const page = newsArticleHandler(ctx({ slug: 'seoul-smog' }))
    await vi.advanceTimersByTimeAsync(3_000)
    expect(await (await page).text()).toBe('filled in')
  })

  it('a country page stays plain without its figures, rather than giving a reason that may not be true', async () => {
    stubDataHost(silent, { 'index.json': after(0, COUNTRIES) })
    const page = countryHandler(ctx({ code: 'KR' }))
    await vi.advanceTimersByTimeAsync(3_000)
    expect(await (await page).text()).toBe('shell')
  })
})

describe('a data host that answers', () => {
  it('fills in the page at once and leaves no timer behind', async () => {
    stubDataHost(async () => new Response(JSON.stringify(NEWS)))
    const page = await dispatchHandler(ctx())
    expect(await page.text()).toBe('filled in')
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each([
    ['/dispatch', dispatchHandler, {}, NEWS],
    ['/country/:code', countryHandler, { code: 'KR' }, COUNTRIES],
  ] as const)('%s is still filled in when every file takes 2.9 s', async (_route, handler, params, data) => {
    stubDataHost(after(2_900, data))
    const page = handler(ctx(params))
    await vi.advanceTimersByTimeAsync(2_900)
    expect(await (await page).text()).toBe('filled in')
  })

  it('too late for one visitor is in time for the next', async () => {
    // Arrange
    const fetchMock = stubDataHost(after(5_000, NEWS))
    const first = dispatchHandler(ctx())
    await vi.advanceTimersByTimeAsync(3_000)
    expect(await (await first).text()).toBe('shell')
    // Act — the runtime cancels a read that nothing waits for.
    expect(kept).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(2_000)
    await kept[0]
    const second = await dispatchHandler(ctx())
    // Assert
    expect(await second.text()).toBe('filled in')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
