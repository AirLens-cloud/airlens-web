/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { BlogPost } from '../../types/blog'
import type { NewsArticle } from '../../types/news'
import { QUESTIONS } from '../about/asked'
import { MODELS } from '../about/models'
import { DOCS } from '../about/texts'
import { RECORD } from '../countries/record'
import type { Lang } from '../lib/lang'
import { WORDS } from '../methods/glossary'
import { KINDS, NOTES } from '../methods/kinds'
import { DOCUMENT_NAMES, resolve, SCREEN_PATHS } from '../routes'
import { API_SPEC, PATHS } from '../trust/api'
import { plainOf, type Found } from './pages'

const post = (more: Partial<BlogPost> = {}): BlogPost => ({
  slug: 'smoke',
  title: '연기 이야기',
  titleEn: 'A story of smoke',
  dek: null,
  dekKo: '연기가 무엇이고 어디서 오는지.',
  dekEn: 'What smoke is.',
  topic: 'pm25',
  publishedAt: '2026-12-01T00:00:00Z',
  readingMin: 3,
  sourceRefsCount: 1,
  writtenBy: 'airlens-writer',
  bodyLang: 'ko',
  bodyKo: '본문 [자료](https://who.int/a)',
  bodyEn: '## Why\nBody with [data](https://who.int/a) and [the map](/globe).',
  sourceRefs: [],
  ...more,
})

const piece = (more: Partial<NewsArticle> = {}): NewsArticle => ({
  slug: 'haze',
  title: 'Haze over India',
  summary: 'The air in Delhi was thick.',
  summaryEn: 'The air in Delhi was thick.',
  summaryKo: null,
  sourceName: 'The Guardian Environment',
  sourceUrl: null,
  articleUrl: 'https://news.example/haze',
  publishedAt: '2026-12-24T01:00:00Z',
  region: null,
  countryCode: 'IN',
  topic: null,
  imageUrl: null,
  category: 'environment',
  isTopStory: false,
  editorialTrust: 'external',
  ...more,
})

function write(address: string, found: Found = {}) {
  const { pathname, search, searchParams } = new URL(address, 'https://airlens.cloud')
  const place = resolve({ pathname, search, hash: '' })
  if (place.kind === 'moved') throw new Error(`${address} has moved`)
  const lang: Lang = searchParams.get('lang') === 'ko' ? 'ko' : 'en'
  return plainOf(place, { ...found, lang, path: pathname, city: searchParams.get('city') })
}

/** The same, and what a browser makes of it. */
function ask(address: string, found?: Found) {
  const plain = write(address, found)
  const page = new DOMParser().parseFromString(plain.body, 'text/html')
  return { ...plain, page, text: page.body.textContent, head: page.querySelector('h1')?.textContent }
}

const ADDRESSES = [
  '/',
  ...Object.values(SCREEN_PATHS),
  '/country/KR',
  '/country/JP',
  '/country/DE',
  '/blog/smoke',
  ...Object.keys(DOCUMENT_NAMES).map((doc) => `/legal/${doc}`),
]

describe('every page', () => {
  it.each(ADDRESSES.flatMap((address) => [address, `${address}?lang=ko`]))('%s says what it is', (address) => {
    const korean = address.endsWith('ko')
    const { title, about, page, listed, gone } = ask(address, {
      story: post(),
      stories: [post()],
      articles: [piece()],
    })
    expect(gone).toBe(false)
    expect(listed).toBe(true)
    expect(title).not.toBe('')
    expect(about.length).toBeGreaterThan(12)
    // Search results cut what is longer. The Korean letters are twice as wide.
    expect(about.length).toBeLessThan(korean ? 130 : 200)
    expect(page.querySelectorAll('h1')).toHaveLength(1)
    expect(/[가-힣]/.test(title)).toBe(korean)
    // None of our own links leads nowhere, or out of the language.
    const ours = [...page.querySelectorAll('a')].map((a) => a.getAttribute('href')!)
    expect(ours.length).toBeGreaterThan(12)
    for (const to of ours.filter((to) => !/^(https?:|mailto:)/.test(to))) {
      const { pathname, search, searchParams } = new URL(to, 'https://airlens.cloud')
      expect(resolve({ pathname, search, hash: '' }).kind, to).toBe('screen')
      expect(searchParams.get('lang'), to).toBe(korean ? 'ko' : null)
    }
  })

  it('has the place that a link to a part of it names', () => {
    const links = ADDRESSES.flatMap((address) =>
      [...ask(address).page.querySelectorAll('a[href^="/"][href*="#"]')].map((a) => a.getAttribute('href')!),
    )
    // Without scripts there is nobody to ask.
    const named = new Set(links.filter((to) => to !== '/methodology#ask'))
    expect(named.size).toBeGreaterThan(5)
    for (const to of [...named, '/about#faq', '/methodology#reading']) {
      const { pathname, hash } = new URL(to, 'https://airlens.cloud')
      expect(ask(pathname).page.getElementById(hash.slice(1)), to).not.toBeNull()
    }
    const ids = [...KINDS, ...NOTES, ...WORDS.flatMap(([, words]) => words)].flatMap(({ id }) => id ?? [])
    expect([...ask('/glossary').page.querySelectorAll('dt[id]')].map(({ id }) => id)).toEqual(ids)
  })

  it('has a name of its own', () => {
    const titles = ADDRESSES.map((address) => write(address, { story: post() }).title)
    expect(new Set(titles).size).toBe(titles.length)
  })
})

describe('where a page is listed', () => {
  it('is one address in each language, however it was asked for', () => {
    const both = [
      ['en', 'https://airlens.cloud/methodology'],
      ['ko', 'https://airlens.cloud/methodology?lang=ko'],
      ['x-default', 'https://airlens.cloud/methodology'],
    ]
    expect(ask('/glossary/?utm_source=x')).toMatchObject({ url: both[0][1], shared: both[0][1], others: both })
    expect(ask('/glossary?lang=ko')).toMatchObject({ url: both[1][1], shared: both[1][1], others: both })
    expect(ask('/dispatch').url).toBe('https://airlens.cloud/blog')
    expect(ask('/country/kr').url).toBe('https://airlens.cloud/country/KR')
    expect(ask('/').url).toBe('https://airlens.cloud/')
    expect(ask('/?lang=ko').url).toBe('https://airlens.cloud/?lang=ko')
  })

  it('is only where it was written', () => {
    const english = { url: 'https://airlens.cloud/legal/terms', others: [] }
    expect(ask('/legal/terms?lang=ko')).toMatchObject(english)
    expect(ask('/legal/model-card').others).toHaveLength(3)
    const korean = { story: post({ titleEn: null, bodyEn: null }) }
    expect(ask('/blog/smoke', korean)).toMatchObject({
      url: 'https://airlens.cloud/blog/smoke?lang=ko',
      title: '연기 이야기',
      others: [],
    })
  })

  it('is nowhere yet under /next, and all links stay there', () => {
    const { listed, url, page } = ask('/next/country/KR?lang=ko')
    expect(listed).toBe(false)
    expect(url).toBe('https://airlens.cloud/next/country/KR?lang=ko')
    const links = [...page.querySelectorAll('nav a')].map((a) => a.getAttribute('href'))
    expect(links.slice(0, 3)).toEqual(['/next?lang=ko', '/next/insights?lang=ko', '/next/today?lang=ko'])
    expect(ask('/next').url).toBe('https://airlens.cloud/next')
    expect(ask('/nextdoor')).toMatchObject({ gone: true, url: 'https://airlens.cloud/nextdoor' })
  })
})

describe('today', () => {
  it('names a city that was asked for, and shares that, but is one page', () => {
    expect(ask('/today?city=Sao-Paulo')).toMatchObject({
      title: 'PM2.5 in São Paulo today',
      head: 'São Paulo today',
      url: 'https://airlens.cloud/today',
      shared: 'https://airlens.cloud/today?city=sao-paulo',
    })
    expect(ask('/today?city=seoul&lang=ko')).toMatchObject({
      title: '오늘 서울 초미세먼지',
      shared: 'https://airlens.cloud/today?city=seoul&lang=ko',
    })
  })

  it('leaves out one that it does not know', () => {
    for (const city of ['', 'atlantis', '%22%3E%3Cscript%3E', '서울']) {
      const { title, shared } = ask(`/today?city=${city}`)
      expect(title).toBe('PM2.5 today, hour by hour')
      expect(shared).toBe('https://airlens.cloud/today')
    }
  })
})

describe('a country', () => {
  it('has its years, what they are and whose', () => {
    const { page, about, facts } = ask('/country/KR')
    expect(about).toMatch(/^In 2024 the measured yearly average was 16 µg\/m³, down from 26 in 2015\./)
    const rows = [...page.querySelectorAll('tr')].map((row) => row.textContent)
    expect(rows[0]).toBe('YearPM2.5 (µg/m³)')
    expect(rows).toHaveLength(11)
    expect(rows.at(-1)).toMatch(/^202416satellite estimate/)
    expect(page.querySelectorAll('p')[1].textContent).toBe(
      '3.2 times the WHO guideline. Over today’s national standard of 15.',
    )
    expect([...page.querySelectorAll('ul a')].map((a) => a.textContent)).toEqual([
      'National Institute of Environmental Research, Annual Report of Air Quality in Korea',
      'WashU SatPM V5.GL.07.02',
      '환경정책기본법 시행령 별표 1',
    ])
    expect(facts[0]).toMatchObject({
      '@type': 'Dataset',
      temporalCoverage: '2015/2024',
      isBasedOn: expect.stringContaining('index.go.kr'),
    })
    // The license of the estimates is not that of the measurements.
    expect(facts[0]).not.toHaveProperty('license')
    expect(ask('/country/JP').facts[0]).toMatchObject({
      temporalCoverage: `${RECORD.from}/${RECORD.to}`,
      creator: { name: 'Washington University in St. Louis' },
      license: expect.stringContaining('creativecommons.org/licenses/by/4.0'),
    })
  })

  it('writes a year just over a limit so that it is over that', () => {
    const last = (code: string) => ask(`/country/${code}`).page.querySelector('tr:last-child')!.textContent
    expect(last('SG')).toMatch(/^202512\.2/)
    expect(last('JP')).toMatch(/^20258\.7/)
    expect(last('PK')).toMatch(/^2025\d\d(?!\.)/)
  })

  it('never says what a policy did', () => {
    for (const { code } of RECORD.countries) {
      for (const lang of ['en', 'ko']) {
        const { title, about, body } = write(`/country/${code}?lang=${lang}`)
        // Without the links: some of the laws that set a standard have the word in their name.
        const text = [title, about, body.replace(/<a .*?<\/a>|<[^>]*>/g, ' ')].join(' ')
        expect(text).toContain('PM2.5')
        expect(text).not.toMatch(/polic|synthetic|effect|정책|효과/i)
      }
    }
  })

  it('is gone where we have no averages', () => {
    expect(ask('/country/XX')).toMatchObject({ gone: true, listed: false, others: [], facts: [] })
    // Nor does it take what is no code for a name.
    const odd = ask('/country/Call 555-0100')
    expect([odd.gone, odd.title, odd.body]).toEqual([true, ask('/nothing').title, ask('/nothing').body])
  })
})

describe('the list of countries', () => {
  it('has all of them, the clearest first', () => {
    const items = [...ask('/insights').page.querySelectorAll('ol li')].map((item) => item.textContent)
    expect(items).toHaveLength(RECORD.countries.length)
    expect(items[0]).toBe('Iceland 3.1')
    expect(ask('/insights').facts[0]).toMatchObject({
      '@type': 'Dataset',
      url: 'https://airlens.cloud/insights',
      temporalCoverage: `${RECORD.from}/${RECORD.to}`,
    })
  })
})

describe('a document', () => {
  it('has its own text, in the language that this is in', () => {
    const { page, facts } = ask('/legal/privacy?lang=ko')
    expect(page.querySelector('div[lang="en"]')!.textContent).toMatch(/^There is nothing to sign up for/)
    expect(page.querySelector('a[href^="mailto:"]')).not.toBeNull()
    expect(facts).toHaveLength(1)
    const names = (address: string) =>
      [...ask(address).page.querySelectorAll('h2')].map((name) => name.textContent)
    expect(names('/legal/model-card')).toHaveLength(MODELS.length)
    expect(names('/legal/privacy')).toHaveLength(DOCS.privacy.parts.length)
  })

  it('says first that it is a draft, and which language it is not in', () => {
    const first = (address: string) => ask(address).page.querySelectorAll('p')[1].textContent
    expect(first('/legal/terms')).toBe(
      'Draft 0.1, not checked by a lawyer yet. Last changed on December 25, 2026. It has not been written in Korean yet.',
    )
    expect(first('/legal/terms?lang=ko')).toBe(
      '초안 0.1이고 아직 변호사 검토를 받지 않았습니다. 마지막으로 고친 날은 2026년 12월 25일입니다. 한국어판이 아직 없어 영어 원문을 그대로 싣습니다.',
    )
    expect(first('/legal/model-card')).toMatch(/Last changed on December \d+, 2026\.$/)
  })
})

describe('a story', () => {
  it('is all there, with its sources and that AI wrote it', () => {
    const { page, title, about, isArticle, facts, text } = ask('/blog/smoke', { story: post() })
    expect([title, about, isArticle]).toEqual(['A story of smoke', 'What smoke is.', true])
    expect(page.querySelector('h2')!.textContent).toBe('Why')
    expect(text).toContain('December 1, 2026. Written by AI.')
    const links = [...page.querySelectorAll('article a')].map((a) => a.getAttribute('href'))
    expect(links).toEqual(['https://who.int/a', '/globe', 'https://who.int/a'])
    expect(facts[0]).toMatchObject({
      '@type': 'BlogPosting',
      headline: 'A story of smoke',
      datePublished: '2026-12-01T00:00:00Z',
      citation: ['https://who.int/a'],
    })
    expect(page.querySelector('article')!.lang).toBe('en')
    expect(ask('/blog/smoke?lang=ko', { story: post() }).text).toContain('2026년 12월 1일. AI가 썼습니다.')
    const byHand = ask('/blog/smoke', { story: post({ writtenBy: 'Kim' }) })
    expect(byHand.page.querySelector('article')!.textContent).not.toContain('AI')
  })

  it('does with what the feed has of it', () => {
    const story = post({
      publishedAt: null,
      dek: 'How it begins.',
      dekEn: null,
      bodyLang: 'en',
      bodyKo: null,
      bodyEn: 'No link.',
      sourceRefs: [{ type: 'news', ref: 'haze', label: 'Haze' }],
    })
    const { page, about, facts } = ask('/blog/smoke', { story })
    expect(about).toBe('How it begins.')
    // That is only for a search result: on the page the text itself begins so.
    expect([...page.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['Written by AI.', 'No link.'])
    // The source is a page of ours, and those are not what it is based on.
    expect(page.querySelector('ul a')!.getAttribute('href')).toBe('/news/haze')
    expect(facts[0]).toMatchObject({ datePublished: undefined, citation: [] })
  })

  it('has no Korean words on its English page', () => {
    const story = post({ dek: '연기는 어디서 오나', dekEn: null })
    const { page, about, facts } = ask('/blog/smoke', { story })
    expect(about).toBe('A story of smoke')
    expect(facts[0]).toMatchObject({ inLanguage: 'en', description: 'A story of smoke' })
    expect(page.querySelector('article')!.textContent).not.toMatch(/[가-힣]/)
  })

  it('says that it is only in the other language', () => {
    const first = (address: string, story = post()) => ask(address, { story }).page.querySelector('p')!.textContent
    expect(first('/blog/smoke', post({ titleEn: null, bodyEn: null }))).toBe('There is no English version of it.')
    expect(first('/blog/smoke?lang=ko', post({ bodyLang: 'en', bodyKo: null }))).toBe('한국어로 옮긴 글은 없습니다.')
    expect(first('/blog/smoke')).toBe('What smoke is.')
  })

  it('is not listed while its text is still to come', () => {
    const story = post({ dek: null, bodyLang: null, bodyKo: null, bodyEn: null })
    for (const lang of ['en', 'ko']) {
      const { gone, listed, url, others } = ask(`/blog/smoke?lang=${lang}`, { story })
      expect([gone, listed]).toEqual([false, false])
      expect(others.map(([, to]) => to)).toContain(url)
    }
  })

  it('never turns into HTML of its own, or leads to another site by a trick', () => {
    const story = post({
      titleEn: '<script>alert(1)</script>',
      bodyEn: '<img src=x onerror=alert(1)> [a](javascript:alert(1)) [b](//evil.example) [c](/\\evil.example)',
    })
    const { page } = ask('/blog/smoke', { story })
    expect(page.querySelector('script, img')).toBeNull()
    expect([...page.querySelectorAll('article a')]).toEqual([])
    expect(page.querySelector('h1')!.textContent).toBe('<script>alert(1)</script>')
    // These have two slashes at the front only once they are put in order.
    const odd = post({ bodyEn: '[a](/..//evil.example/a) [b](/.//evil.example) [c](/x/../..//evil.example)' })
    for (const address of ['/blog/smoke', '/next/blog/smoke', '/blog/smoke?lang=ko']) {
      const links = [...ask(address, { story: { ...odd, bodyKo: odd.bodyEn } }).page.querySelectorAll('article p a')]
      expect(links).toHaveLength(3)
      for (const link of links) {
        const to = link.getAttribute('href')!
        expect(new URL(to, 'https://airlens.cloud').host, to).toBe('airlens.cloud')
      }
    }
  })

  it('is gone only if the feed came without it', () => {
    expect(ask('/blog/smoke', { story: null })).toMatchObject({
      gone: true,
      head: 'There is no story at this address',
    })
    expect(ask('/blog/smoke')).toMatchObject({ gone: false, listed: true, title: 'Story' })
  })
})

describe('an article of another newsroom', () => {
  it('says whose it is and leads there, but is not for search results', () => {
    const { page, listed, gone, about, text } = ask('/news/haze', { article: piece() })
    expect([listed, gone, about]).toEqual([false, false, 'The air in Delhi was thick.'])
    expect(text).toContain('The Guardian, December 24, 2026')
    expect(text).toContain('AirLens did not write or check them.')
    const links = [...page.querySelectorAll('article a')].map((a) => [a.textContent, a.getAttribute('href')])
    expect(links).toEqual([
      ['Read it at The Guardian', 'https://news.example/haze'],
      ['India', '/country/IN'],
    ])
  })

  it('does with a title alone, in any language', () => {
    const { about, page } = ask('/news/haze', {
      article: piece({ title: '서울 하늘', summary: null, summaryEn: null, publishedAt: null }),
    })
    expect(about).toBe('서울 하늘')
    expect(page.querySelector('h1')!.lang).toBe('ko')
    expect(page.querySelector('p')!.textContent).toBe('The Guardian')
  })

  it('leads to a country only if it names that', () => {
    const { page } = ask('/news/haze', { article: piece({ title: 'Haze', countryCode: 'US' }) })
    expect(page.querySelectorAll('article a')).toHaveLength(1)
  })

  it('is gone once newer ones have taken its place, and not while the feed is away', () => {
    const gone = ask('/news/haze', { article: null })
    expect(gone).toMatchObject({ gone: true, listed: false, head: 'This article is not on our list' })
    expect(gone.text).toContain('We keep only the newest ones.')
    expect(ask('/news/haze')).toMatchObject({ gone: false, listed: false, title: 'Article' })
  })
})

it('lists our stories of the language, and the news about air', () => {
  const found = {
    stories: [post(), post({ titleEn: 'A bare one', dekEn: null }), post({ titleEn: null })],
    articles: [piece(), piece({ title: 'A new bridge', summary: null }), piece({ articleUrl: null })],
  }
  const items = (address: string) =>
    [...ask(address, found).page.querySelectorAll('ul')].map((list) =>
      [...list.querySelectorAll('li')].map((item) => item.textContent),
    )
  expect(items('/blog')).toEqual([
    ['A story of smoke: What smoke is.', 'A bare one'],
    ['Haze over India, The Guardian, December 24, 2026'],
  ])
  expect(items('/blog?lang=ko')[0]).toHaveLength(3)
  // The page is for the stories. Of the news it has the first.
  found.articles = Array.from({ length: 40 }, () => piece())
  expect(items('/blog')[1]).toHaveLength(30)
})

it('says what the API has, and leads to its spec', () => {
  const { page } = ask('/trust')
  expect([...page.querySelectorAll('dt')].map((path) => path.textContent)).toEqual(PATHS.map(([path]) => path))
  expect([...page.querySelectorAll('dd')].map((what) => what.textContent)).toEqual(PATHS.map(([, what]) => what[0]))
  expect(page.querySelector(`a[href="${API_SPEC}"]`)!.textContent).toBe('The API spec')
})

it('answers what people ask in the words of the screen', () => {
  const { page, facts } = ask('/about?lang=ko')
  expect([...page.querySelectorAll('h3')].map((ask) => ask.textContent)).toEqual(
    QUESTIONS.map(({ ask }) => ask[1]),
  )
  expect(facts[0]).toMatchObject({ '@type': 'FAQPage' })
  expect(facts[0].mainEntity).toHaveLength(QUESTIONS.length)
  // Each leads to where it is to be seen, and that can be a part of a page.
  const parts = QUESTIONS.flatMap(({ ways }) => ways.map(([to]) => /#.*|$/.exec(to)![0])).filter(Boolean)
  const links = [...page.querySelectorAll('h3 + p a')].map((a) => a.getAttribute('href')!)
  expect(parts.length).toBeGreaterThan(2)
  expect(links.map((to) => /#.*|$/.exec(to)![0]).filter(Boolean)).toEqual(parts)
})

it('has each of the ways on once', () => {
  for (const address of ['/', '/trust', '/country/KR', '/legal/terms']) {
    const links = [...ask(address).page.querySelectorAll('nav a')].map((a) => a.getAttribute('href'))
    expect(new Set(links).size, address).toBe(links.length)
    expect(links).toHaveLength(14)
  }
})

it('has the way back to the pages above it', () => {
  const trail = (address: string) =>
    (ask(address, { story: post() }).facts.at(-1)!.itemListElement as { name: string; item: string }[]).map(
      ({ name, item }) => [name, item],
    )
  // The document itself is in English only.
  expect(trail('/legal/terms?lang=ko')).toEqual([
    ['AirLens', 'https://airlens.cloud/?lang=ko'],
    ['소개', 'https://airlens.cloud/about?lang=ko'],
    ['이용약관', 'https://airlens.cloud/legal/terms'],
  ])
  expect(trail('/blog/smoke')).toEqual([
    ['AirLens', 'https://airlens.cloud/'],
    ['Stories', 'https://airlens.cloud/blog'],
    ['A story of smoke', 'https://airlens.cloud/blog/smoke'],
  ])
  expect(trail('/trust')).toHaveLength(2)
  expect(ask('/').facts).toEqual([])
})

it('knows that an address leads nowhere', () => {
  expect(ask('/nothing/here?lang=ko')).toMatchObject({
    gone: true,
    listed: false,
    title: '이 주소에는 페이지가 없습니다',
    url: 'https://airlens.cloud/nothing/here',
    others: [],
    facts: [],
  })
  // Its name says it all.
  expect(ask('/nothing').page.querySelectorAll('p')).toHaveLength(0)
  // It is not to be taken for one of another site.
  expect(ask('https://airlens.cloud//evil.example/x').url).toBe('https://airlens.cloud//evil.example/x')
})

it('does not make a browser load the web font', () => {
  const style = document.createElement('style')
  style.textContent = ['styles/base.css', 'plain/plain.css']
    .map((file) => readFileSync(`src/next/${file}`, 'utf8'))
    .join('')
  document.head.append(style)
  document.body.innerHTML = write('/about?lang=ko').body
  for (const words of document.querySelectorAll('.nx-plain, .nx-plain *')) {
    expect(getComputedStyle(words).fontFamily).toBe('system-ui, sans-serif')
  }
  document.body.replaceChildren()
  expect(getComputedStyle(document.body).fontFamily).toContain('Wanted Sans')
  style.remove()
})
