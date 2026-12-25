/**
 * functions/_lib/pageHandlers.ts — a page must go out even when the data host
 * accepts the request and then says nothing.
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

function ctx(params: Record<string, string> = {}): Ctx {
  return {
    request: new Request('https://airlens.cloud/page'),
    env: { ASSETS: { fetch: async () => new Response('shell', { headers: { 'content-type': 'text/html' } }) } },
    params,
    next: async () => new Response('next'),
  }
}

/** Answers the addresses it is given; every other request never gets an answer. */
function stubDataHost(answers: Record<string, unknown> = {}): void {
  vi.stubGlobal('fetch', async (url: string) => {
    const key = Object.keys(answers).find((end) => String(url).endsWith(end))
    return key ? new Response(JSON.stringify(answers[key])) : new Promise<Response>(() => {})
  })
}

beforeEach(() => {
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

describe('a data host that never answers', () => {
  it.each([
    ['/blog', blogListHandler, {}],
    ['/blog/:slug', blogPostHandler, { slug: 'london-ulez' }],
    ['/dispatch', dispatchHandler, {}],
    ['/news/:slug', newsArticleHandler, { slug: 'seoul-smog' }],
    ['/country/:code', countryHandler, { code: 'KR' }],
  ])('%s goes out as the plain shell after 3 s', async (_route, handler, params) => {
    // Arrange
    stubDataHost()
    // Act
    const page = handler(ctx(params as Record<string, string>))
    await vi.advanceTimersByTimeAsync(3_000)
    // Assert
    expect(await (await page).text()).toBe('shell')
  })

  it.each([
    ['/news/:slug', newsArticleHandler, { slug: 'seoul-smog' }, { 'articles.json': NEWS }],
    ['/country/:code', countryHandler, { code: 'KR' }, { 'index.json': [{ countryCode: 'KR', country: 'South Korea' }] }],
  ])('%s is filled in without the country figures when only those are missing', async (_route, handler, params, answers) => {
    stubDataHost(answers)
    const page = handler(ctx(params as Record<string, string>))
    await vi.advanceTimersByTimeAsync(3_000)
    expect(await (await page).text()).toBe('filled in')
  })
})

describe('a data host that answers', () => {
  it('fills in the page at once and leaves no timer behind', async () => {
    stubDataHost({ 'articles.json': NEWS })
    const page = await dispatchHandler(ctx())
    expect(await page.text()).toBe('filled in')
    expect(vi.getTimerCount()).toBe(0)
  })
})
