import { describe, expect, it } from 'vitest'
import type { BlogPost } from '../../types/blog'
import { readingOf } from './text'

const post = (more: Partial<BlogPost> = {}): BlogPost => ({
  slug: 'a-story',
  title: '연기 이야기',
  titleEn: 'A story of smoke',
  dek: '첫 문단입니다.',
  dekKo: '무엇을 다루는지',
  dekEn: 'What it is about',
  topic: 'pm25',
  publishedAt: '2026-09-17T22:24:25Z',
  readingMin: 3,
  sourceRefsCount: 0,
  bodyKo: '첫 문단입니다.',
  bodyEn: 'The first paragraph.',
  writtenBy: 'Hermes',
  sourceRefs: [],
  ...more,
})
const english = (more?: Partial<BlogPost>) => readingOf(post(more), 'en')
const parts = (bodyEn: string) =>
  english({ bodyEn }).parts.map(({ heading, text }) => [heading, text.trim()])
const news = (ref: string, label = `About ${ref}`) => ({ type: 'news' as const, ref, label })
const data = (ref: string, label: string) => ({ type: 'data' as const, ref, label })

describe('the language of a story', () => {
  it('is that of the page', () => {
    expect(english()).toMatchObject({ lang: 'en', title: 'A story of smoke', about: 'What it is about' })
    expect(readingOf(post(), 'ko')).toMatchObject({
      lang: 'ko',
      title: '연기 이야기',
      about: '무엇을 다루는지',
    })
  })

  it('is the other one where it was not written in that', () => {
    const { lang, title, parts } = english({ titleEn: null, bodyEn: null })
    expect([lang, title, parts[0].text.trim()]).toEqual(['ko', '연기 이야기', '첫 문단입니다.'])
    expect(readingOf(post({ bodyKo: null }), 'ko')).toMatchObject({
      lang: 'en',
      title: 'A story of smoke',
    })
  })

  it('keeps the title that there is', () => {
    expect(english({ titleEn: null }).title).toBe('연기 이야기')
  })
})

it('does not say what a story is about where the feed only repeats how it begins', () => {
  expect(readingOf(post({ dekKo: null }), 'ko').about).toBeNull()
})

it('knows who wrote it and when, as far as the feed does', () => {
  expect(english()).toMatchObject({ byAi: true, publishedMs: Date.UTC(2026, 8, 17, 22, 24, 25) })
  expect(english({ writtenBy: 'Joy', publishedAt: null })).toMatchObject({ byAi: false, publishedMs: NaN })
})

describe('the parts of a story', () => {
  it('begin at its headings', () => {
    expect(parts('Before.\n\nStill.\n\n## One\n\nA line.\n\n### Two \n\nAnother.')).toEqual([
      [undefined, 'Before.\n\nStill.'],
      ['One', 'A line.'],
      ['Two', 'Another.'],
    ])
  })

  it('begin at a line that is all in bold, but not at one that only starts so', () => {
    expect(parts('**What happened**\n\n**Air** got better.')).toEqual([
      ['What happened', '**Air** got better.'],
    ])
  })

  it('keep a heading that another follows right away', () => {
    expect(parts('## One\n\n### Two\n\nA line.')).toEqual([
      ['One', ''],
      ['Two', 'A line.'],
    ])
  })

  it('have headings without the marks for bold', () => {
    expect(parts('## **What** happened\n\nA line.')).toEqual([['What happened', 'A line.']])
  })

  it('do without the title, which one of them has again', () => {
    expect(parts('# A story of smoke\n\nIt begins.\n\n## One\n\nA line.')).toEqual([
      [undefined, 'It begins.'],
      ['One', 'A line.'],
    ])
  })

  it('are none where there is no text', () => {
    expect(english({ bodyEn: null, bodyKo: null }).parts).toEqual([])
  })
})

describe('the sources of a story', () => {
  const PAGE = 'https://news.example/2026/09/smoke-in-the-hills/'

  it('are the pages that it links to, each once, by the names that came with them', () => {
    const bodyEn = `See [the report](${PAGE}), and [again](${PAGE}). Also [a study](https://science.example/1), [too](https://science.example/1).`
    const sourceRefs = [news('smoke-in-the-hills', 'Smoke in the hills'), news('something-else')]
    expect(english({ bodyEn, sourceRefs }).sources).toEqual([
      { name: 'Smoke in the hills', to: PAGE },
      { name: 'a study', to: 'https://science.example/1' },
    ])
  })

  it('has the only name that came for a page of another address', () => {
    expect(
      english({ bodyEn: `See [this](${PAGE}).`, sourceRefs: [news('peaks', 'The peaks')] }).sources,
    ).toEqual([{ name: 'The peaks', to: PAGE }])
  })

  it('have names of their own where a single one came for two pages', () => {
    const bodyEn = `See [this](${PAGE}) and [that](https://science.example/1).`
    expect(english({ bodyEn, sourceRefs: [news('peaks', 'The peaks')] }).sources).toEqual([
      { name: 'this', to: PAGE },
      { name: 'that', to: 'https://science.example/1' },
    ])
  })

  it('have the names that came with their addresses', () => {
    const bodyEn = `See [this](${PAGE}) and [that](https://science.example/1).`
    const sourceRefs = [data('https://science.example/1', 'The study'), data(`${PAGE}?utm_source=feed`, 'The report')]
    expect(english({ bodyEn, sourceRefs }).sources.map(({ name }) => name)).toEqual(['The report', 'The study'])
  })

  it('go by the whole name in an address, not by a part of it', () => {
    const bodyEn = `See [this](${PAGE}) and [that](https://news.example/smoke?page=2).`
    const sourceRefs = [news('smoke', 'Smoke'), news('else', 'Something else')]
    expect(english({ bodyEn, sourceRefs }).sources.map(({ name }) => name)).toEqual(['this', 'Smoke'])
  })

  it('are not our own pages', () => {
    const bodyEn = 'See [the map](/globe) and [mail](mailto:a@b.example).'
    expect(english({ bodyEn, sourceRefs: [data(PAGE, 'The report')] }).sources).toEqual([
      { name: 'The report', to: PAGE },
    ])
  })

  it.each([
    ['page', data(`${PAGE}?utm_source=rss`, 'The report'), `${PAGE}?utm_source=rss`],
    ['article', news('gone', 'Gone'), '/news/gone'],
  ])('are the one %s that came with it where it links to nothing', (_, ref, to) => {
    expect(english({ sourceRefs: [ref] }).sources).toEqual([{ name: ref.label, to }])
  })

  it('are not known where it links to nothing and more than one came with it', () => {
    expect(english({ sourceRefs: [data(PAGE, 'The report'), news('gone', 'Gone')] }).sources).toEqual([])
  })
})

describe('a link to our page about an article', () => {
  const slug = 'smoke-in-the-hills'
  const PAGE = `https://news.example/2026/09/${slug}/`
  const bodyEn = `See [the report](/news/${slug}).`
  const linked = (more: Partial<BlogPost>) => {
    const { parts, sources } = english({ bodyEn, ...more })
    return [parts[0].text.trim(), sources.map(({ to }) => to)]
  }

  it.each([
    ['its picture', { heroImage: { url: '', sourceName: '', sourceUrl: `${PAGE}?utm_source=rss`, alt: null } }],
    ['its text in the other language', { bodyKo: `[보도](${PAGE}#top)를 보세요.` }],
    ['what came with it', { sourceRefs: [data(PAGE, 'The report')] }],
  ])('leads to the article itself, whose address %s has', (_, more) => {
    expect(linked(more)).toEqual([`See [the report](${PAGE}).`, [PAGE]])
  })

  it.each([
    ['?utm_source=rss&utm_medium=rss&utm_campaign=a', ''],
    ['?utm_source=rss&#038;utm_medium=rss', ''],
    ['?id=7&utm_source=rss&utm_medium=rss', '?id=7'],
    ['?utm_source=rss&utm_medium=rss&id=7', '?id=7'],
    ['?utm_source=rss&id=7&utm_medium=rss&page=2', '?id=7&page=2'],
    ['?id=7&page=2', '?id=7&page=2'],
  ])('goes without the marks for counting, but with all that an address needs: %s', (end, kept) => {
    const page = `https://news.example/${slug}`
    expect(linked({ bodyKo: `[보도](${page}${end})를 보세요.` })[1]).toEqual([page + kept])
  })

  it('leads to the one article that we looked up', () => {
    const { sources } = english({
      bodyEn: 'See [it](/news/heatwaves-fuel-worsening-air-pollution-in-india).',
    })
    expect(sources[0].to).toBe(
      'https://airqualitynews.com/health/heatwaves-fuel-worsening-air-pollution-in-india/',
    )
  })

  it('stays as it is where nobody knows, also next to one of a similar name', () => {
    const similar = data('https://news.example/smoke-in-the-hills-of-peru/', 'Peru')
    expect(linked({ sourceRefs: [similar] })).toEqual([bodyEn, [`/news/${slug}`]])
  })
})
