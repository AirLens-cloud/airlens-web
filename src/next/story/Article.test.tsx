import { act, cleanup, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetNewsFeedCache } from '../../api/news'
import { clearResourceCache } from '../../lib/resourceCache'
import { useAnalysis } from '../lib/analysis'
import { useLang } from '../lib/lang'
import { lookUpArticle } from '../lib/lookup'
import { useAir } from '../lib/useAir'
import type Sky from '../scene/Sky'
import Article from './Article'

vi.mock(import('../lib/analysis'), async (load) => ({ ...(await load()), useAnalysis: vi.fn() }))
vi.mock(import('../lib/useAir'), () => ({ useAir: vi.fn() }))

/** What the picture was last told. */
let sky: ComponentProps<typeof Sky>
vi.mock('../scene/Sky', () => ({
  default: (told: ComponentProps<typeof Sky>) => {
    sky = told
    return null
  },
}))

const HOUR = 3_600_000

const row = (slug: string, more: object = {}) => ({
  slug,
  title: 'Smoke over the hills',
  summary: 'It came in the night.',
  summary_en: 'It came in the night.',
  source_name: 'The Guardian Environment',
  article_url: `https://news.example/${slug}`,
  published_at: '2026-12-24T13:00:25Z',
  country_code: null,
  category: 'environment',
  ...more,
})

const ask = vi.fn<() => Promise<Response>>()

async function open(rows: object[], slug = 'smoke') {
  ask.mockImplementation(async () => Response.json({ articles: rows }))
  render(<Article params={{ slug }} />)
  await act(async () => {})
}

const article = () => document.querySelector('article')!
const title = () => screen.getByRole('heading', { level: 1 })
const sheet = () => document.querySelector<HTMLElement>('.nx-room-sheet')
const linksOf = (part: Element) =>
  [...part.querySelectorAll('a')].map((link) => [link.textContent, link.getAttribute('href')])
const more = () => linksOf(document.querySelector('.nx-story-next')!)
const countries = () => linksOf(article()).filter(([, to]) => to!.startsWith('/country/'))

beforeEach(() => {
  clearResourceCache()
  __resetNewsFeedCache()
  useLang.setState({ lang: 'en' })
  vi.stubGlobal('fetch', ask.mockReset())
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  const tenths = new Int16Array(0)
  vi.mocked(useAnalysis).mockReturnValue({
    ms: Date.now() - 5 * HOUR,
    ...{ lead: 0, south: -90, west: -180, size: 1, columns: 360, tenths },
  })
  const said = { pm25: 19, tier: 'moderate', ageMs: 5 * HOUR, stale: false } as const
  vi.mocked(useAir).mockReturnValue({
    now: Date.now(),
    location: { lat: 37.5665, lon: 126.978, label: 'Seoul, KR', source: 'default' },
    choice: null,
    said: { analysis: said, forecast: said },
    lead: 'analysis',
    ahead: null,
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('an article', () => {
  it('has its first words, says whose they are, and leads there', async () => {
    await open([row('smoke')])
    expect(title().textContent).toBe('Smoke over the hills')
    expect(document.title).toBe('Smoke over the hills · AirLens')
    expect(article().querySelector('.nx-lead')!.textContent).toBe('It came in the night.')
    // Without the section of it that the feed names.
    expect(article().querySelector('.nx-story-by')!.textContent).toBe('The Guardian, December 24, 2026')
    expect(article().textContent).toContain('AirLens did not write or check them.')
    expect(linksOf(article())[0]).toEqual(['Read it at The Guardian', 'https://news.example/smoke'])
    expect(ask).toHaveBeenCalledOnce()
  })

  it('is there at once if the server has put it into the page', async () => {
    const rows = [row('smoke'), row('soot', { title: 'Soot' })]
    ask.mockImplementation(async () => Response.json({ articles: rows }))
    const given = Object.assign(document.createElement('script'), { type: 'application/json', id: 'given' })
    given.textContent = JSON.stringify(await lookUpArticle('smoke'))
    document.head.append(given)
    __resetNewsFeedCache()
    ask.mockReset()
    render(<Article params={{ slug: 'smoke' }} />)
    expect(title().textContent).toBe('Smoke over the hills')
    expect(more()[0]).toEqual(['Soot', 'https://news.example/soot'])
    await act(async () => {})
    expect(ask).not.toHaveBeenCalled()

    // It is the one of this address, and of no other.
    cleanup()
    await open(rows, 'soot')
    given.remove()
    expect(title().textContent).toBe('Soot')
    expect(ask).toHaveBeenCalledOnce()
  })

  it('is the one of the address, also after another', async () => {
    const rows = [row('smoke'), row('bears', { title: 'Bears wake up' })]
    await open(rows)
    cleanup()
    await open(rows, 'bears')
    expect(title().textContent).toBe('Bears wake up')
  })

  it('stays in English on a page in Korean', async () => {
    useLang.setState({ lang: 'ko' })
    await open([row('smoke')])
    expect([title(), article().querySelector<HTMLElement>('.nx-lead')!].map((one) => one.lang)).toEqual(['en', 'en'])
    expect(linksOf(article())[0][0]).toBe('The Guardian에서 읽기')
  })

  it('is said to be in Korean where it is, also on a page in English', async () => {
    const rows = ['smoke', 'haze'].map((slug) =>
      row(slug, { title: '산을 덮은 PM2.5', summary: '연기가 짙다.', summary_en: null }),
    )
    await open(rows)
    const next = document.querySelector<HTMLElement>('.nx-story-next li a')!
    const texts = [title(), article().querySelector<HTMLElement>('.nx-lead')!, next]
    expect(texts.map((one) => one.lang)).toEqual(['ko', 'ko', 'ko'])
  })

  it('does not end in the middle of a word', async () => {
    const summary = 'It came in the night, and stayed for weeks.'
    await open([row('smoke', { summary, summary_en: summary.slice(0, 30) })])
    expect(article().querySelector('.nx-lead')!.textContent).toBe('It came in the night, and…')
  })

  it('does without what the feed does not have', async () => {
    await open([row('smoke', { summary: null, summary_en: null, published_at: null, article_url: 'javascript:alert(1)' })])
    expect(article().querySelector('.nx-lead')).toBeNull()
    expect(article().querySelector('.nx-story-by')!.textContent).toBe('The Guardian')
    expect(article().querySelector('.nx-button')).toBeNull()
  })

  it.each([
    ['its address', {}, 'news.example, December 24, 2026', 'Read it at news.example'],
    ['nothing without that', { article_url: null }, 'December 24, 2026', undefined],
  ])('goes by %s where the feed has no name of the newsroom', async (_, more, by, button) => {
    await open([row('smoke', { source_name: null, ...more })])
    expect(article().querySelector('.nx-story-by')!.textContent).toBe(by)
    expect(article().querySelector('.nx-button')?.textContent).toBe(button)
  })

  it.each([
    ['its title', 'TZ', { title: 'Tanzania: Heavy rains' }, 'Tanzania'],
    ['its first words', 'US', { summary_en: 'In the US, smoke.', summary: 'In the US, smoke.' }, 'United States'],
  ])('leads to the air of the country that %s names', async (_, country_code, words, name) => {
    await open([row('smoke', { country_code, ...words })])
    expect(countries()).toEqual([[`${name}: the air there, year by year`, `/country/${country_code}`]])
  })

  it.each([
    ['part of a word', 'US', { title: 'Thousands leave' }],
    ['a longer name', 'NE', { title: 'Nigeria: Heavy rains' }],
    ['no name at all', 'IN', {}],
    ['no country', null, { title: 'Tanzania: Heavy rains' }],
  ])('leads to no country for %s', async (_, country_code, words) => {
    await open([row('smoke', { country_code, ...words })])
    expect(countries()).toEqual([])
  })

  it('has the air where the reader is outside, and its values', async () => {
    await open([row('smoke')])
    expect(sky).toMatchObject({ picture: 'seoul', pm25: 19, word: '' })
    expect(sky.text.current).toBe(article())
    expect(document.querySelector('.nx-room-sill')!.textContent).toBe('Outside: Seoul, PM2.5 19 µg/m³')
    expect(article().textContent).toContain('The haze outside has nothing to do with the text.')
    expect(sheet()!.textContent).toContain('Showing Seoul by default')
    expect(sheet()!.textContent).toContain('The model analysis is from 5 hours ago.')
    expect(sheet()!.querySelector('button')).toBeNull()
  })

  it('is followed by nothing where there are no others about air', async () => {
    await open([row('smoke'), row('bears', { title: 'Bears wake up', summary: null, summary_en: null })])
    expect(document.querySelector('.nx-story-next')).toBeNull()
  })

  it('is followed by the newest others about air, on the pages of their newsrooms', async () => {
    const others = ['one', 'two', 'three', 'four'].map((slug, at) =>
      row(slug, { title: `Air quality ${slug}`, published_at: `2026-12-2${3 - at}T00:00:00Z` }),
    )
    await open([row('smoke'), row('bears', { title: 'Bears wake up' }), ...others])
    expect(more()).toEqual([
      ['Air quality one', 'https://news.example/one'],
      ['Air quality two', 'https://news.example/two'],
      ['Air quality three', 'https://news.example/three'],
      ['All headlines', '/dispatch'],
    ])
  })
})

describe('without the article', () => {
  it('waits for it, and keeps the footer away', () => {
    ask.mockReturnValue(new Promise(() => {}))
    document.title = 'As the server wrote it'
    render(<Article params={{ slug: 'smoke' }} />)
    expect(screen.getByRole('status').textContent).toBe('Loading…')
    expect(document.querySelector('.nx-wait')).not.toBeNull()
    expect(document.title).toBe('As the server wrote it')
    expect(document.querySelector('.nx-story-next')).toBeNull()
    expect(document.querySelector('.nx-story-by')).toBeNull()
    expect(sheet()).toBeNull()
  })

  it('says that it has made room for others, and names them', async () => {
    await open([row('haze', { title: 'Haze again' })])
    expect(title().textContent).toBe('This article is not on our list')
    expect(document.title).toBe('This article is not on our list · AirLens')
    expect(article().textContent).toContain('We keep only the newest ones.')
    expect(more()).toEqual([
      ['Haze again', 'https://news.example/haze'],
      ['All headlines', '/dispatch'],
    ])
    expect(sheet()).toBeNull()
  })

  it('says that it did not come, which is something else', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    ask.mockImplementation(async () => new Response(null, { status: 503 }))
    render(<Article params={{ slug: 'smoke' }} />)
    await act(async () => {})
    expect(title().textContent).toBe('The article could not be loaded')
    screen.getByRole('button', { name: 'Try again' }).click()
    expect(reload).toHaveBeenCalledOnce()
    expect(ask).toHaveBeenCalledOnce()
    expect(document.querySelector('.nx-story-next')).toBeNull()
  })
})
