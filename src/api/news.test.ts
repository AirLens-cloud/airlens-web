// news feed reader (AAA). Pins: unavailable vs empty vs found-vs-not-found are
// distinct results, editorial trust is a source heuristic (never a data
// quality grade), and rows without slug/title are dropped rather than
// rendered broken.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fetchDispatchFeed, fetchArticleBySlug, __resetNewsFeedCache } from './news'
import { FEED_CACHE_TTL_MS, FEED_FRESH_MS } from '../lib/config/feeds'

function mockFetch(response: { ok: boolean; status?: number; body?: unknown; throws?: boolean }) {
  const spy = vi.fn(async () => {
    if (response.throws) throw new Error('network down')
    return {
      ok: response.ok,
      status: response.status ?? (response.ok ? 200 : 500),
      json: async () => response.body,
    } as unknown as Response
  })
  vi.stubGlobal('fetch', spy)
  return spy
}

beforeEach(() => {
  __resetNewsFeedCache()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const ROW_A = {
  slug: 'a', title: 'Article A', category: 'policy', source_name: 'Reuters',
  published_at: '2026-08-01T00:00:00Z', article_url: 'https://example.com/a',
}
const ROW_B = {
  slug: 'b', title: 'Article B', category: 'research', source_name: 'AirLens Team',
  published_at: '2026-08-02T00:00:00Z', article_url: 'https://example.com/b',
}

describe('fetchDispatchFeed', () => {
  it('returns unavailable when the fetch throws', async () => {
    mockFetch({ ok: false, throws: true })
    const result = await fetchDispatchFeed()
    expect(result.status).toBe('unavailable')
  })

  it('returns unavailable on a non-2xx response', async () => {
    mockFetch({ ok: false, status: 500 })
    const result = await fetchDispatchFeed()
    expect(result.status).toBe('unavailable')
  })

  it('returns unavailable when the file is something else', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const body of [{ error: 'busy' }, null, 'busy']) {
      mockFetch({ ok: true, body })
      expect((await fetchDispatchFeed()).status).toBe('unavailable')
    }
  })

  it('returns empty (not unavailable) when the feed loads with zero rows', async () => {
    mockFetch({ ok: true, body: { articles: [] } })
    const result = await fetchDispatchFeed()
    expect(result.status).toBe('empty')
  })

  it('returns ready with newest-first articles and derived categories', async () => {
    mockFetch({ ok: true, body: { refTime: '2026-08-02T00:00:00Z', articles: [ROW_A, ROW_B] } })
    const result = await fetchDispatchFeed()
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.articles.map((a) => a.slug)).toEqual(['b', 'a']) // newest first
    expect(result.categories.sort()).toEqual(['policy', 'research'])
    expect(result.refTime).toBe('2026-08-02T00:00:00Z')
  })

  it('drops rows without a slug or a title', async () => {
    mockFetch({
      ok: true,
      body: { articles: [ROW_A, { title: 'No slug' }, { slug: 'no-title' }] },
    })
    const result = await fetchDispatchFeed()
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.articles).toHaveLength(1)
  })

  it('marks an AirLens-sourced row verified and everything else external by default', async () => {
    mockFetch({ ok: true, body: { articles: [ROW_A, ROW_B] } })
    const result = await fetchDispatchFeed()
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    const a = result.articles.find((x) => x.slug === 'a')!
    const b = result.articles.find((x) => x.slug === 'b')!
    expect(a.editorialTrust).toBe('external')
    expect(b.editorialTrust).toBe('verified')
  })
})

describe('fetchDispatchFeed — HTML-fragment summary (QA finding 2026-09-01)', () => {
  it('derives plain text from a summary that carries a raw HTML fragment, with no tags or entities left', async () => {
    mockFetch({
      ok: true,
      body: {
        articles: [
          {
            ...ROW_A,
            summary: '<p>Critically endangered species threatened.</p><a href="https://example.com">Read more</a>',
          },
        ],
      },
    })
    const result = await fetchDispatchFeed()
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    const summary = result.articles[0].summary!
    expect(summary).not.toMatch(/<|&lt;/)
    expect(summary).toBe('Critically endangered species threatened. Read more')
  })
})

// Code review finding (Wave 1 SSR port): the SSR Cloudflare Pages Function
// reuses this module's cache in a `workerd` isolate that can stay warm for a
// long time. Without a TTL, a new article would never reach a crawler
// response until the isolate happened to recycle — this pins that the cache
// actually expires, not just that it exists.
describe('fetchDispatchFeed — title entity decode (QA finding 2026-09-02)', () => {
  it('decodes a numeric character reference in title, matching the existing summary decode', async () => {
    mockFetch({
      ok: true,
      body: { articles: [{ ...ROW_A, title: 'El Ni&#xF1;o Risks Rising' }] },
    })
    const result = await fetchDispatchFeed()
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.articles[0].title).toBe('El Niño Risks Rising')
  })
})

describe('fetchDispatchFeed — cache TTL (code review finding, Wave 1 SSR port)', () => {
  it('reuses the cached feed within the TTL, then refetches once it expires', async () => {
    vi.useFakeTimers()
    try {
      const spy = mockFetch({ ok: true, body: { articles: [ROW_A] } })
      const first = await fetchDispatchFeed()
      expect(first.status).toBe('ready')
      expect(spy).toHaveBeenCalledTimes(1)

      // Still within the TTL — same in-memory result, no second fetch.
      await fetchDispatchFeed()
      expect(spy).toHaveBeenCalledTimes(1)

      // Past the TTL — a stale cache would otherwise hide this new article
      // forever in a long-lived SSR isolate (the bug this test pins).
      vi.advanceTimersByTime(FEED_CACHE_TTL_MS + 1)
      mockFetch({ ok: true, body: { articles: [ROW_A, ROW_B] } })
      const second = await fetchDispatchFeed()
      expect(second.status).toBe('ready')
      if (second.status !== 'ready') return
      expect(second.articles).toHaveLength(2)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('fetchArticleBySlug', () => {
  it('takes a feed without anything for one that cannot be read, not for one that lacks this', async () => {
    for (const body of [{ error: 'busy' }, { articles: [] }, []]) {
      __resetNewsFeedCache()
      mockFetch({ ok: true, body })
      expect((await fetchArticleBySlug('a')).status).toBe('unavailable')
    }
  })

  it('returns unavailable when the feed cannot be read', async () => {
    mockFetch({ ok: false, throws: true })
    const result = await fetchArticleBySlug('a')
    expect(result.status).toBe('unavailable')
  })

  it('returns not-found for a slug absent from a feed that loaded fine', async () => {
    mockFetch({ ok: true, body: { articles: [ROW_A] } })
    const result = await fetchArticleBySlug('does-not-exist')
    expect(result.status).toBe('not-found')
  })

  it('reads the feed again before it says that there is no such article, unless it is new', async () => {
    vi.useFakeTimers()
    try {
      const first = mockFetch({ ok: true, body: { articles: [ROW_A] } })
      expect((await fetchArticleBySlug('new')).status).toBe('not-found')
      vi.advanceTimersByTime(FEED_FRESH_MS - 1)
      expect((await fetchArticleBySlug('new')).status).toBe('not-found')
      expect(first).toHaveBeenCalledTimes(1)

      const then = mockFetch({ ok: true, body: { articles: [ROW_A, { ...ROW_A, slug: 'new' }] } })
      vi.advanceTimersByTime(1)
      expect((await fetchArticleBySlug(ROW_A.slug)).status).toBe('found')
      expect(then).not.toHaveBeenCalled()
      expect((await fetchArticleBySlug('new')).status).toBe('found')
      expect(then).toHaveBeenCalledTimes(1)

      // It has what it read before, if it cannot do so.
      const failed = mockFetch({ ok: false, throws: true })
      vi.advanceTimersByTime(FEED_FRESH_MS)
      expect((await fetchArticleBySlug('newer')).status).toBe('not-found')
      expect(failed).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('returns found with the mapped article for a matching slug', async () => {
    mockFetch({ ok: true, body: { articles: [ROW_A] } })
    const result = await fetchArticleBySlug('a')
    expect(result.status).toBe('found')
    if (result.status !== 'found') return
    expect(result.article.title).toBe('Article A')
  })
})
