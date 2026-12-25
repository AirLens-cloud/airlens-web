// blog feed reader (AAA). Pins: unavailable vs empty vs found-vs-not-found,
// dek/reading-min derived from body (never authored), unknown source_ref
// shapes dropped, unknown topic coerced to 'news-review' (never silently
// filed under a real bucket).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fetchBlogFeed, fetchBlogPostBySlug, __resetBlogFeedCache, __test } from './blog'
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
  __resetBlogFeedCache()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const REAL_POST = {
  slug: 'london-ulez-linked-to-improved-lung-growth-in-children',
  title: '런던 ULEZ 도입, 아동 폐 성장 속도를 높이다',
  body_ko: '**무슨 일인가**\n\n런던의 초저배출존 도입 이후 대기질이 개선되면서 폐 성장 속도가 빨라졌다는 연구 결과가 공개되었다.',
  topic: 'health',
  source_refs: ['https://airqualitynews.com/news/health-news/london-ulez'],
  published_at: '2026-08-26T00:39:00Z',
  written_by: 'airlens-writer',
}

describe('fetchBlogFeed', () => {
  it('returns unavailable when the fetch throws', async () => {
    mockFetch({ ok: false, throws: true })
    expect((await fetchBlogFeed()).status).toBe('unavailable')
  })

  it('returns unavailable when the file is something else', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const body of [{ error: 'busy' }, null, 'busy']) {
      mockFetch({ ok: true, body })
      expect((await fetchBlogFeed()).status).toBe('unavailable')
    }
  })

  it('returns empty when the feed loads with zero posts', async () => {
    mockFetch({ ok: true, body: { posts: [], count: 0 } })
    expect((await fetchBlogFeed()).status).toBe('empty')
  })

  it('takes a bare list for a feed as well', async () => {
    mockFetch({ ok: true, body: [REAL_POST] })
    expect(await fetchBlogFeed()).toMatchObject({ status: 'ready', posts: [{ slug: REAL_POST.slug }] })
  })

  it('returns ready with a mapped post using the real feed shape', async () => {
    mockFetch({ ok: true, body: { posts: [REAL_POST], count: 1 } })
    const result = await fetchBlogFeed()
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.posts).toHaveLength(1)
    expect(result.posts[0].slug).toBe(REAL_POST.slug)
    expect(result.posts[0].topic).toBe('health')
    expect(result.posts[0].sourceRefsCount).toBe(1)
    expect(result.posts[0].dek).not.toBeNull()
    expect(result.posts[0].readingMin).toBeGreaterThanOrEqual(1)
  })

  it('drops rows without a slug or a title', async () => {
    mockFetch({ ok: true, body: { posts: [REAL_POST, { title: 'no slug' }, { slug: 'no-title' }] } })
    const result = await fetchBlogFeed()
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.posts).toHaveLength(1)
  })
})

// Code review finding (Wave 1 SSR port): the SSR Cloudflare Pages Function
// reuses this module's cache in a `workerd` isolate that can stay warm for a
// long time. Without a TTL, a newly published post would never reach a
// crawler response until the isolate happened to recycle — this pins that
// the cache actually expires, not just that it exists.
describe('fetchBlogFeed — cache TTL (code review finding, Wave 1 SSR port)', () => {
  it('reuses the cached feed within the TTL, then refetches once it expires', async () => {
    vi.useFakeTimers()
    try {
      const spy = mockFetch({ ok: true, body: { posts: [REAL_POST], count: 1 } })
      const first = await fetchBlogFeed()
      expect(first.status).toBe('ready')
      expect(spy).toHaveBeenCalledTimes(1)

      // Still within the TTL — same in-memory result, no second fetch.
      await fetchBlogFeed()
      expect(spy).toHaveBeenCalledTimes(1)

      // Past the TTL — a stale cache would otherwise hide this new post
      // forever in a long-lived SSR isolate (the bug this test pins).
      vi.advanceTimersByTime(FEED_CACHE_TTL_MS + 1)
      mockFetch({ ok: true, body: { posts: [REAL_POST, { ...REAL_POST, slug: 'second-post' }], count: 2 } })
      const second = await fetchBlogFeed()
      expect(second.status).toBe('ready')
      if (second.status !== 'ready') return
      expect(second.posts).toHaveLength(2)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('fetchBlogPostBySlug', () => {
  it('takes a feed without anything for one that cannot be read, not for one that lacks this', async () => {
    for (const body of [{ error: 'busy' }, { posts: [] }, []]) {
      __resetBlogFeedCache()
      mockFetch({ ok: true, body })
      expect((await fetchBlogPostBySlug('a')).status).toBe('unavailable')
    }
  })

  it('returns unavailable when the feed cannot be read', async () => {
    mockFetch({ ok: false, throws: true })
    expect((await fetchBlogPostBySlug(REAL_POST.slug)).status).toBe('unavailable')
  })

  it('returns not-found for a slug absent from a feed that loaded fine', async () => {
    mockFetch({ ok: true, body: { posts: [REAL_POST] } })
    expect((await fetchBlogPostBySlug('does-not-exist')).status).toBe('not-found')
  })

  it('reads the feed again before it says that there is no such story, unless it is new', async () => {
    vi.useFakeTimers()
    try {
      const first = mockFetch({ ok: true, body: { posts: [REAL_POST] } })
      expect((await fetchBlogPostBySlug('new')).status).toBe('not-found')
      vi.advanceTimersByTime(FEED_FRESH_MS - 1)
      expect((await fetchBlogPostBySlug('new')).status).toBe('not-found')
      expect(first).toHaveBeenCalledTimes(1)

      const then = mockFetch({ ok: true, body: { posts: [REAL_POST, { ...REAL_POST, slug: 'new' }] } })
      vi.advanceTimersByTime(1)
      expect((await fetchBlogPostBySlug(REAL_POST.slug)).status).toBe('found')
      expect(then).not.toHaveBeenCalled()
      expect((await fetchBlogPostBySlug('new')).status).toBe('found')
      expect(then).toHaveBeenCalledTimes(1)

      // It has what it read before, if it cannot do so.
      const failed = mockFetch({ ok: false, throws: true })
      vi.advanceTimersByTime(FEED_FRESH_MS)
      expect((await fetchBlogPostBySlug('newer')).status).toBe('not-found')
      expect(failed).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('returns found with body/source_refs for a matching slug', async () => {
    mockFetch({ ok: true, body: { posts: [REAL_POST] } })
    const result = await fetchBlogPostBySlug(REAL_POST.slug)
    expect(result.status).toBe('found')
    if (result.status !== 'found') return
    expect(result.post.bodyKo).toContain('런던')
    expect(result.post.sourceRefs).toEqual([
      { type: 'data', ref: REAL_POST.source_refs[0], label: 'airqualitynews.com' },
    ])
  })

  it('treats content-pending (empty body) as an honest null dek/reading-min, not a crash', async () => {
    mockFetch({ ok: true, body: { posts: [{ ...REAL_POST, body_ko: '' }] } })
    const result = await fetchBlogPostBySlug(REAL_POST.slug)
    expect(result.status).toBe('found')
    if (result.status !== 'found') return
    expect(result.post.dek).toBeNull()
    expect(result.post.readingMin).toBeNull()
    expect(result.post.bodyKo).toBeNull() // empty string is not a real body — str() rejects it
  })
})

describe('mapPost — field derivation', () => {
  it("keeps the writer's own title and summaries in both languages", () => {
    const own = { title_en: 'Cleaner air', dek_ko: '요약', dek_en: 'A summary' }
    expect(__test.mapPost({ ...REAL_POST, ...own })).toMatchObject({
      titleEn: 'Cleaner air',
      dekKo: '요약',
      dekEn: 'A summary',
    })
    // Older posts have none, and an empty one is none.
    expect(__test.mapPost({ ...REAL_POST, dek_en: ' ' })).toMatchObject({
      titleEn: null,
      dekKo: null,
      dekEn: null,
    })
  })

  it('coerces an unrecognized topic to news-review rather than a real bucket', () => {
    const mapped = __test.mapPost({ ...REAL_POST, topic: 'not-a-real-topic' })
    expect(mapped?.topic).toBe('news-review')
  })

  it('drops a source_refs entry that is neither a URL string nor a {type,ref,label} object', () => {
    const refs = __test.mapSourceRefs(['not a url', { type: 'news' }, 42, null])
    expect(refs).toEqual([])
  })

  // Review finding 2026-09-01: the bare-string branch validates the URL
  // scheme (`/^https?:\/\//`), but the `{type,ref,label}` object branch
  // only checked `typeof ref === 'string'` — a `javascript:` URI in the
  // `type: 'data'` shape would pass through and reach `SourceRefsBlock`'s
  // `<a href target="_blank">`. Dropped, not rendered, per the "unknown
  // shapes dropped" contract this function already documents.
  it('drops a {type:"data"} source_refs entry whose ref is not an http(s) URL (e.g. javascript: URI)', () => {
    const refs = __test.mapSourceRefs([{ type: 'data', ref: 'javascript:alert(1)', label: 'click me' }])
    expect(refs).toEqual([])
  })

  it('keeps a {type:"news"} source_refs entry whose ref is a slug, not a URL (no scheme required)', () => {
    const refs = __test.mapSourceRefs([{ type: 'news', ref: 'some-article-slug', label: 'Related article' }])
    expect(refs).toEqual([{ type: 'news', ref: 'some-article-slug', label: 'Related article' }])
  })

  it('derives the dek from the opening paragraph, skipping a heading paragraph', () => {
    const excerpt = __test.deriveExcerpt('**무슨 일인가**\n\n실제 첫 문단입니다.')
    expect(excerpt).toBe('실제 첫 문단입니다.')
  })
})

// Wave 4 — hero_image/video mappers. Both drop the whole field on any
// partial break rather than render an uncredited image or a mixed-content
// (http) source.
describe('mapHeroImage', () => {
  const VALID = {
    url: 'https://example.com/photo.jpg',
    source_name: 'Example News',
    source_url: 'https://example.com/article',
  }

  it('maps a well-formed hero_image with attribution', () => {
    expect(__test.mapHeroImage(VALID)).toEqual({
      url: 'https://example.com/photo.jpg',
      sourceName: 'Example News',
      sourceUrl: 'https://example.com/article',
      alt: null,
    })
  })

  it('carries alt text through when present', () => {
    expect(__test.mapHeroImage({ ...VALID, alt: 'A smoggy skyline' })?.alt).toBe('A smoggy skyline')
  })

  it('returns null (not undefined) for a non-object input', () => {
    expect(__test.mapHeroImage(null)).toBeNull()
    expect(__test.mapHeroImage('a string')).toBeNull()
    expect(__test.mapHeroImage(undefined)).toBeNull()
  })

  it('drops the whole field when source_name is missing (no uncredited image)', () => {
    const { source_name: _drop, ...rest } = VALID
    expect(__test.mapHeroImage(rest)).toBeNull()
  })

  it('drops the whole field when source_url is missing (no uncredited image)', () => {
    const { source_url: _drop, ...rest } = VALID
    expect(__test.mapHeroImage(rest)).toBeNull()
  })

  it('drops the whole field when url is missing', () => {
    const { url: _drop, ...rest } = VALID
    expect(__test.mapHeroImage(rest)).toBeNull()
  })

  it('drops the whole field when url is http, not https (no mixed content)', () => {
    expect(__test.mapHeroImage({ ...VALID, url: 'http://example.com/photo.jpg' })).toBeNull()
  })

  it('drops the whole field when source_url is http, not https', () => {
    expect(__test.mapHeroImage({ ...VALID, source_url: 'http://example.com/article' })).toBeNull()
  })
})

describe('mapVideo', () => {
  it('maps a well-formed https source_url', () => {
    expect(__test.mapVideo({ source_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })).toEqual({
      sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    })
  })

  it('returns null for a non-object input', () => {
    expect(__test.mapVideo(null)).toBeNull()
    expect(__test.mapVideo('a string')).toBeNull()
  })

  it('returns null when source_url is missing', () => {
    expect(__test.mapVideo({})).toBeNull()
  })

  it('returns null when source_url is http, not https', () => {
    expect(__test.mapVideo({ source_url: 'http://www.youtube.com/watch?v=dQw4w9WgXcQ' })).toBeNull()
  })
})

describe('mapPost — media fields (Wave 4)', () => {
  it('maps heroImage/video to null when the row carries neither field', () => {
    const mapped = __test.mapPost(REAL_POST)
    expect(mapped?.heroImage).toBeNull()
    expect(mapped?.video).toBeNull()
  })

  it('maps a row that carries both hero_image and video', () => {
    const mapped = __test.mapPost({
      ...REAL_POST,
      hero_image: {
        url: 'https://example.com/photo.jpg',
        source_name: 'Example News',
        source_url: 'https://example.com/article',
      },
      video: { source_url: 'https://vimeo.com/76979871' },
    })
    expect(mapped?.heroImage).toEqual({
      url: 'https://example.com/photo.jpg',
      sourceName: 'Example News',
      sourceUrl: 'https://example.com/article',
      alt: null,
    })
    expect(mapped?.video).toEqual({ sourceUrl: 'https://vimeo.com/76979871' })
  })
})
