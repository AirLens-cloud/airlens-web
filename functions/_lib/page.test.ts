/// <reference types="node" />
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetBlogFeedCache } from '../../src/api/blog'
import { __resetNewsFeedCache } from '../../src/api/news'
import { FEED_FRESH_MS } from '../../src/lib/config/feeds'
import * as pages from '../../src/next/plain/pages'
import { onRequest } from '../[[path]]'
import { PATIENCE_MS } from './page'

vi.mock(import('../../src/next/plain/pages'), { spy: true })

const START = readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8')
const HTML = { 'content-type': 'text/html; charset=utf-8' }
const start = () =>
  new Response(START, { headers: { ...HTML, etag: '"start"', 'last-modified': 'now', 'x-frame-options': 'DENY' } })

const POSTS = {
  posts: [
    {
      slug: 'smoke',
      title: '연기',
      title_en: 'A story of smoke',
      dek_en: 'What it is.',
      body_en: 'Body',
      body_ko: '본문',
      topic: 'pm25',
      published_at: '2026-12-01T00:00:00Z',
      written_by: 'hermes',
    },
  ],
}
const ARTICLES = {
  articles: [
    {
      slug: 'haze',
      title: 'Haze over the city',
      summary: 'Thick air.',
      source_name: 'Mongabay',
      article_url: 'https://news.example/haze',
      published_at: '2026-12-24T01:00:00Z',
    },
  ],
}

/** Does to a page what Cloudflare's own does, as far as it is asked to here. */
class Rewriter {
  private readonly handlers: [selector: string, element: (element: unknown) => void][] = []

  on(selector: string, { element }: { element: (element: unknown) => void }) {
    this.handlers.push([selector, element])
    return this
  }

  transform(page: Response) {
    const write = async () => {
      const text = new DOMParser().parseFromString(await page.text(), 'text/html')
      const put = (into: Element, content: string, html = false) => {
        const holder = text.createElement('template')
        if (html) holder.innerHTML = content
        else holder.content.textContent = content
        into.append(holder.content)
      }
      for (const [selector, handle] of this.handlers) {
        const found = [...text.querySelectorAll(selector)]
        for (const element of found) {
          handle({
            setAttribute: (name: string, value: string) => element.setAttribute(name, value),
            setInnerContent(content: string, options?: { html: boolean }) {
              element.replaceChildren()
              put(element, content, options?.html)
            },
            append: (content: string, options?: { html: boolean }) => put(element, content, options?.html),
            remove: () => element.remove(),
          })
        }
      }
      return new TextEncoder().encode(text.documentElement.outerHTML)
    }
    const body = new ReadableStream({
      async start(out) {
        out.enqueue(await write())
        out.close()
      },
    })
    return new Response(body, page)
  }
}

let next: ReturnType<typeof vi.fn<(request: Request) => Promise<Response>>>
let file: ReturnType<typeof vi.fn<(address: string) => Promise<Response>>>
let kept: Promise<unknown>[]

const ask = (address: string, method = 'GET') =>
  onRequest({
    request: new Request(new URL(address, 'https://airlens.cloud'), { method }),
    env: { ASSETS: { fetch: file } },
    next,
    waitUntil: (work) => void kept.push(work),
  })

async function read(address: string) {
  const answer = await ask(address)
  const page = new DOMParser().parseFromString(await answer.text(), 'text/html')
  const meta = (name: string) =>
    page.querySelector(`meta[name="${name}"], meta[property="${name}"]`)?.getAttribute('content')
  return { answer, page, meta, preloads: page.querySelectorAll('link[rel="preload"][as="fetch"]').length }
}

const feeds = (answer = async (body: object) => Response.json(body)) =>
  vi.stubGlobal(
    'fetch',
    vi.fn((address: string) => answer(String(address).includes('posts.json') ? POSTS : ARTICLES)),
  )

beforeEach(() => {
  __resetBlogFeedCache()
  __resetNewsFeedCache()
  kept = []
  // Where there is no file, Pages answers with the start page, or with only its headers.
  next = vi.fn(async ({ method }: Request) =>
    method === 'HEAD' ? new Response(null, { headers: start().headers }) : start(),
  )
  file = vi.fn(async () => start())
  vi.stubGlobal('HTMLRewriter', Rewriter)
  feeds()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('a page', () => {
  it('has its own names in every place that the start page has for them', async () => {
    const { answer, page, meta } = await read('/today?city=seoul&lang=ko')
    expect(answer.status).toBe(200)
    expect(page.documentElement.lang).toBe('ko')
    expect(page.title).toBe('오늘 서울 초미세먼지 · AirLens')
    for (const name of ['og:title', 'twitter:title']) expect(meta(name)).toBe(page.title)
    for (const name of ['og:description', 'twitter:description']) expect(meta(name)).toBe(meta('description'))
    expect(meta('description')).toMatch(/^앞으로 24시간 동안 내 도시의/)
    expect(meta('og:url')).toBe('https://airlens.cloud/today?city=seoul&lang=ko')
    expect(page.querySelector('link[rel="canonical"]')!.getAttribute('href')).toBe(
      'https://airlens.cloud/today?lang=ko',
    )
    expect(page.querySelectorAll('link[rel="alternate"]')).toHaveLength(3)
    expect(meta('robots')).toBe('index, follow, max-image-preview:large')
    expect(meta('og:type')).toBe('website')
    expect(page.querySelector('#root > .nx-plain h1')!.textContent).toBe('오늘의 서울')
    // The scripts of the start page are all still there.
    expect(page.querySelector('script[type="module"]')).not.toBeNull()
    expect(file.mock.calls).toEqual([['https://airlens.cloud/']])
  })

  it('keeps Cloudflare from hiding our mail address', async () => {
    const { page } = await read('/about')
    const root = page.getElementById('root')!
    expect(root.innerHTML).toMatch(/^<!--email_off--><div class="nx-plain">[^]+<\/div><!--\/email_off-->$/)
    expect(root.querySelector('a[href="mailto:joy@airlens.cloud"]')).not.toBeNull()
  })

  it('is not for search results where the words are those of others', async () => {
    const { answer, meta } = await read('/news/haze')
    expect([answer.status, meta('robots')]).toEqual([200, 'noindex'])
  })

  it('keeps the headers of the site, but not what belongs to the file', async () => {
    const { headers } = await ask('/globe')
    expect(headers.get('x-frame-options')).toBe('DENY')
    expect(headers.get('etag')).toBeNull()
    expect(headers.get('last-modified')).toBeNull()
  })

  it('asks early for the values of now only where it shows them', async () => {
    expect((await read('/')).preloads).toBe(2)
    expect((await read('/today')).preloads).toBe(2)
    expect((await read('/nothing')).preloads).toBe(2)
    expect((await read('/country/KR')).preloads).toBe(0)
    expect((await read('/about')).preloads).toBe(0)
    expect((await read('/blog/smoke')).preloads).toBe(0)
  })

  it('has facts that no text in them can break out of', async () => {
    POSTS.posts[0].title_en = '</script><img src=x>'
    const { page } = await read('/blog/smoke')
    POSTS.posts[0].title_en = 'A story of smoke'
    const facts = [...page.querySelectorAll('script[type="application/ld+json"]')].map((fact) =>
      JSON.parse(fact.textContent),
    )
    expect(facts).toHaveLength(3)
    expect(facts[1].headline).toBe('</script><img src=x>')
    expect(page.querySelector('img')).toBeNull()
    expect(page.title).toBe('</script><img src=x> · AirLens')
  })
})

describe('its text', () => {
  it('comes from the feeds', async () => {
    const story = await read('/blog/smoke')
    expect(story.page.title).toBe('A story of smoke · AirLens')
    expect(story.meta('og:type')).toBe('article')
    expect((await read('/news/haze')).page.title).toBe('Haze over the city · AirLens')
    const list = (await read('/blog')).page
    expect([...list.querySelectorAll('.nx-plain ul a')].map((a) => a.textContent)).toEqual([
      'A story of smoke',
      'Haze over the city',
    ])
  })

  it('is there for the screen as well, which then asks for no feed', async () => {
    POSTS.posts[0].body_en = '</script><img src=x>'
    const { page } = await read('/blog/smoke')
    POSTS.posts[0].body_en = 'Body'
    const given = page.querySelector('head > script#given')!
    expect(given.getAttribute('type')).toBe('application/json')
    // The code of the page comes after it.
    const code = page.querySelector('script[type="module"]')!
    expect(given.compareDocumentPosition(code)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(page.querySelector('img')).toBeNull()
    expect(JSON.parse(given.textContent)).toMatchObject({
      found: { status: 'found', post: { slug: 'smoke', bodyKo: '본문', bodyEn: '</script><img src=x>' } },
      others: [],
    })
    const givenAt = async (address: string) => {
      const [text] = [...(await read(address)).page.querySelectorAll('#given')].map((e) => e.textContent)
      return text && JSON.parse(text)
    }
    expect(await givenAt('/news/haze')).toMatchObject({ found: { article: { slug: 'haze' } } })
    // That there is none can be old news, so the screen has a look of its own.
    expect(await givenAt('/blog/none')).toBeUndefined()
    expect(await givenAt('/news/none')).toBeUndefined()
    expect(await givenAt('/today')).toBeUndefined()
    // A list needs no text of a story, which is most of the feed.
    const { status, posts } = await givenAt('/blog')
    expect([status, posts]).toEqual(['ready', [expect.objectContaining({ slug: 'smoke' })]])
    expect(posts[0]).not.toHaveProperty('bodyKo')
  })

  it('is found as soon as it is out, also with a feed that is kept', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    expect((await read('/next/blog/later')).answer.status).toBe(404)
    vi.setSystemTime(Date.now() + FEED_FRESH_MS)
    POSTS.posts.push({ ...POSTS.posts[0], slug: 'later', title_en: 'A later one' })
    const { answer, page } = await read('/next/blog/later')
    POSTS.posts.pop()
    expect([answer.status, page.title]).toEqual([200, 'A later one · AirLens'])
  })

  it('is a 404 where a feed has nothing of that name', async () => {
    for (const address of ['/blog/none', '/news/none', '/country/XX']) {
      const { answer, meta } = await read(address)
      expect([address, answer.status, meta('robots')]).toEqual([address, 404, 'noindex'])
    }
  })

  it.each([
    ['cannot be read', () => Promise.reject(new Error('offline'))],
    ['is refused', async () => new Response('', { status: 500 })],
    ['says something else', async () => Response.json({ error: 'busy' })],
    ['is empty', async () => Response.json([])],
  ])('is left to the screen when a feed %s', async (_how, answer) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    feeds(answer)
    for (const [address, title] of [
      ['/blog/smoke', 'Story · AirLens'],
      ['/news/haze', 'Article · AirLens'],
      ['/blog', 'Stories about the air · AirLens'],
    ]) {
      const { answer, page } = await read(address)
      expect([answer.status, page.title]).toEqual([200, title])
      expect(page.querySelector('#given')).toBeNull()
    }
  })

  it('is not waited for longer than a moment, but kept for the next reader', async () => {
    vi.useFakeTimers()
    feeds((body) => new Promise((done) => setTimeout(() => done(Response.json(body)), PATIENCE_MS + 1000)))
    const first = ask('/blog/smoke')
    await vi.advanceTimersByTimeAsync(PATIENCE_MS)
    expect(await (await first).text()).toContain('<title>Story · AirLens</title>')
    expect(kept).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1000)
    await kept[0]
    vi.useRealTimers()
    expect((await read('/blog/smoke')).page.title).toBe('A story of smoke · AirLens')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('leaves no timer behind once it is there', async () => {
    vi.useFakeTimers()
    await ask('/blog/smoke')
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('an address', () => {
  it('that has moved leads on, with what stands behind it', async () => {
    for (const [from, to] of [
      ['/insights?country=kr&lang=ko', '/country/KR?lang=ko'],
      ['/data-sources', '/trust#sources'],
    ]) {
      const { status, headers } = await ask(from)
      expect([status, headers.get('location')]).toEqual([302, `https://airlens.cloud${to}`])
    }
  })

  it('that leads nowhere is a 404 with the page for that', async () => {
    const { answer, page, meta } = await read('/nothing')
    expect(answer.status).toBe(404)
    expect(page.title).toBe('There is no page here · AirLens')
    expect(meta('robots')).toBe('noindex')
    // Also for whoever only asks whether it is there.
    expect((await ask('/nothing', 'HEAD')).status).toBe(404)
  })

  it('of a file, or one that Pages itself leads on, is left to Pages', async () => {
    for (const other of [
      new Response(START, { headers: { 'content-type': 'text/plain' } }),
      new Response('Another page', { headers: HTML }),
      new Response(START, { headers: HTML, status: 500 }),
      Response.redirect('https://airlens.cloud/today', 301),
    ]) {
      next.mockResolvedValueOnce(other)
      expect(await ask('/robots.txt')).toBe(other)
      expect(other.bodyUsed).toBe(false)
    }
  })

  it('where this site stood while it was built leads on, and so does one of an earlier site', async () => {
    for (const [from, code, to] of [
      ['/next', 302, '/'],
      ['/next/', 302, '/'],
      ['/next/today?city=seoul&lang=ko', 302, '/today?city=seoul&lang=ko'],
      ['/ko', 301, '/?lang=ko'],
      ['/ko/insights?country=kr', 301, '/insights?country=kr&lang=ko'],
      ['/ko/today?lang=en', 301, '/today?lang=ko'],
      // It never leaves this site.
      ['/next//example.com', 302, '/example.com'],
      ['/ko///example.com', 301, '//example.com?lang=ko'],
    ]) {
      const { status, headers } = await ask(String(from))
      expect([from, status, headers.get('location')]).toEqual([from, code, `https://airlens.cloud${to}`])
    }
    expect(next).not.toHaveBeenCalled()
    for (const address of ['/nextdoor', '/korea']) expect((await ask(address)).status).toBe(404)
  })

  it('that has a screen does not ask Pages for a file', async () => {
    await ask('/today')
    expect(next).not.toHaveBeenCalled()
  })

  it('is only read here', async () => {
    const answer = new Response(null, { status: 405 })
    next.mockResolvedValue(answer)
    expect(await ask('/today', 'POST')).toBe(answer)
    expect((await ask('/today', 'HEAD')).status).toBe(200)
  })
})

it.each([
  [
    'its words cannot be written',
    () =>
      vi.mocked(pages.plainOf).mockImplementationOnce(() => {
        throw new Error('odd')
      }),
  ],
  ['the start page does not come', () => file.mockRejectedValueOnce(new Error('offline'))],
])('is answered by Pages alone when %s', async (_why, breakIt) => {
  const said = vi.spyOn(console, 'error').mockImplementation(() => {})
  breakIt()
  const answer = await ask('/today')
  expect([answer.status, await answer.text()]).toEqual([200, START])
  expect(said).toHaveBeenCalled()
})

it('hands on that the start page itself could not be had', async () => {
  file.mockResolvedValue(new Response('', { status: 503 }))
  expect((await ask('/today')).status).toBe(503)
})
