/// <reference types="node" />
// The address that robots.txt and llms.txt announce has to be one that this project really
// answers, with XML and with pages that are there. A search engine drops what is neither.
import fs from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetBlogFeedCache, fetchBlogPostBySlug } from '../src/api/blog'
import { RECORD } from '../src/next/countries/record'
import { plainOf } from '../src/next/plain/pages'
import { DOCUMENT_NAMES, resolve, SCREEN_PATHS } from '../src/next/routes'
import { PATIENCE_MS } from './sitemap-dynamic.xml'
import { onRequest } from './sitemap.xml'

const ROOT = path.resolve(__dirname, '..')
const HOME = 'https://airlens.cloud'

/** Every AirLens sitemap address a public text file tells crawlers about. */
function announcedPaths(file: string): string[] {
  const text = fs.readFileSync(path.join(ROOT, 'public', file), 'utf8')
  return [...text.matchAll(/https:\/\/airlens\.cloud(\/[\w-]*sitemap[\w-]*\.xml)/g)].map((m) => m[1])
}

const story = (slug: string, more: object = {}) => ({
  slug,
  title: '연기 & 열기',
  title_en: 'Smoke & heat',
  body_ko: '본문',
  body_en: 'Body',
  published_at: '2026-12-01T00:00:00Z',
  ...more,
})

/** The map, with these stories or with a feed that cannot be read. */
async function read(posts?: object[]) {
  const answer = posts ? () => Response.json({ posts }) : () => new Response('', { status: 503 })
  vi.stubGlobal('fetch', vi.fn(async () => answer()))
  const next = vi.fn()
  const { headers, ...map } = await onRequest({ request: new Request(`${HOME}/sitemap.xml`), next }).then(
    async (page) => ({ headers: page.headers, text: await page.text() }),
  )
  expect(headers.get('content-type')).toContain('application/xml')
  // One without the stories is not to be kept.
  expect(headers.get('cache-control')).toMatch(posts ? /max-age=3600/ : /^no-store$/)
  expect(next).not.toHaveBeenCalled()
  const xml = new DOMParser().parseFromString(map.text, 'application/xml')
  expect(xml.querySelector('parsererror')).toBeNull()
  return [...xml.getElementsByTagName('url')].map((page) => ({
    url: page.getElementsByTagName('loc')[0].textContent,
    changed: page.getElementsByTagName('lastmod')[0]?.textContent,
    others: [...page.getElementsByTagName('xhtml:link')].map((link) => [
      link.getAttribute('hreflang'),
      link.getAttribute('href'),
    ]),
  }))
}

beforeEach(__resetBlogFeedCache)
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('/sitemap.xml', () => {
  it.each(['robots.txt', 'llms.txt'])('%s announces only sitemap addresses this project serves', (file) => {
    const announced = announcedPaths(file)
    expect(announced.length).toBeGreaterThan(0)
    for (const p of announced) {
      const served = [path.join(ROOT, 'functions', `${p}.ts`), path.join(ROOT, 'public', p)].some((f) => fs.existsSync(f))
      expect(served, `${p} is announced in ${file} but nothing answers it`).toBe(true)
    }
  })

  it('has every page that is always there, also when the stories cannot be read', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const urls = (await read()).map(({ url }) => url)
    const both = ['/', ...Object.values(SCREEN_PATHS), '/legal/model-card', ...RECORD.countries.map(({ code }) => `/country/${code}`)]
    const english = Object.keys(DOCUMENT_NAMES).filter((doc) => doc !== 'model-card')
    expect(urls.toSorted()).toEqual(
      [
        ...both.flatMap((at) => [`${HOME}${at}`, `${HOME}${at}?lang=ko`]),
        ...english.map((doc) => `${HOME}/legal/${doc}`),
      ].toSorted(),
    )
  })

  it('goes out without the stories when they do not come', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', () => new Promise(() => {}))
    const asked = onRequest({ request: new Request(`${HOME}/sitemap.xml`), next: vi.fn() })
    await vi.advanceTimersByTimeAsync(PATIENCE_MS)
    const map = await asked
    expect(await map.text()).toContain(`<loc>${HOME}/today</loc>`)
    expect(map.headers.get('cache-control')).toBe('no-store')
  })

  it('can be read whatever the feed says', async () => {
    const pages = await read([story('odd', { published_at: '2026-12-01\u0000\ud800' })])
    expect(pages.find(({ url }) => url === `${HOME}/blog/odd`)!.changed).toBe('2026-12-01')
  })

  it('has the stories in the languages that they are written in, and when that was', async () => {
    const pages = await read([
      story('smoke'),
      story('london', { body_en: null }),
      story('undated', { published_at: null }),
      story('unwritten', { body_en: null, body_ko: null }),
    ])
    const found = pages.filter(({ url }) => url.includes('/blog/'))
    expect(found.map(({ url, changed }) => [url, changed])).toEqual([
      [`${HOME}/blog/smoke`, '2026-12-01T00:00:00Z'],
      [`${HOME}/blog/smoke?lang=ko`, '2026-12-01T00:00:00Z'],
      [`${HOME}/blog/london?lang=ko`, '2026-12-01T00:00:00Z'],
      [`${HOME}/blog/undated`, undefined],
      [`${HOME}/blog/undated?lang=ko`, undefined],
    ])
  })

  it('says of each page what the page says of itself', async () => {
    const pages = await read([story('smoke'), story('london', { body_en: null })])
    for (const { url, others } of pages) {
      const { pathname, search, searchParams } = new URL(url)
      const place = resolve({ pathname, search, hash: '' })
      if (place.kind !== 'screen') throw new Error(`${url} is ${place.kind}`)
      const read = await fetchBlogPostBySlug(place.params.slug)
      const plain = plainOf(place, {
        lang: searchParams.get('lang') === 'ko' ? 'ko' : 'en',
        path: pathname,
        story: read.status === 'found' ? read.post : undefined,
      })
      expect([plain.listed, plain.url, plain.others]).toEqual([true, url, others])
    }
  })

  it('is only read', async () => {
    const answer = new Response(null, { status: 405 })
    const request = new Request(`${HOME}/sitemap.xml`, { method: 'POST' })
    expect(await onRequest({ request, next: async () => answer })).toBe(answer)
  })
})
