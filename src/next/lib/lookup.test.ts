import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { __resetBlogFeedCache, fetchBlogFeed } from '../../api/blog'
import { __resetNewsFeedCache } from '../../api/news'
import { listOf, lookUpArticle, lookUpStory, readGiven } from './lookup'

const post = (slug: string, day: number, more: object = {}) => ({
  slug,
  title: `${slug} 제목`,
  title_en: `On ${slug}`,
  body_ko: '본문',
  body_en: 'Body',
  published_at: `2026-12-${10 + day}T00:00:00Z`,
  ...more,
})
const article = (slug: string, day: number, title = `Smog in ${slug}`) => ({
  slug,
  title,
  source_name: 'Mongabay',
  article_url: `https://news.example/${slug}`,
  published_at: `2026-12-${10 + day}T00:00:00Z`,
})

const feed = (body: object) => vi.stubGlobal('fetch', vi.fn(async () => Response.json(body)))

beforeEach(() => {
  __resetBlogFeedCache()
  __resetNewsFeedCache()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.replaceChildren()
})

it('finds a story, and the newest two others of each language by their names', async () => {
  feed({
    posts: [
      post('smoke', 9),
      post('korean', 8, { title_en: null }),
      post('wind', 7, { published_at: null }),
      post('dust', 6),
      post('rain', 5),
      post('old', 1),
    ],
  })
  const { found, others } = await lookUpStory('dust')
  expect(found).toMatchObject({ status: 'found', post: { slug: 'dust', bodyKo: '본문', bodyEn: 'Body' } })
  // Without a day it is the oldest.
  expect(others.map(({ slug }) => slug)).toEqual(['smoke', 'korean', 'rain'])
  expect(others[1]).toEqual({
    slug: 'korean',
    title: 'korean 제목',
    titleEn: null,
    publishedAt: '2026-12-18T00:00:00Z',
  })
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('finds an article, and the newest three others about air', async () => {
  feed({
    articles: [
      article('Lima', 9),
      article('bears', 8, 'Bears wake up'),
      article('Delhi', 7),
      article('Seoul', 6),
      article('Lahore', 5),
      article('Oslo', 4),
    ],
  })
  const { found, others } = await lookUpArticle('Delhi')
  expect(found).toMatchObject({ status: 'found', article: { slug: 'Delhi' } })
  expect(others.map(({ slug }) => slug)).toEqual(['Lima', 'Seoul', 'Lahore'])
  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each([
  ['story', lookUpStory, { posts: [post('smoke', 1)] }],
  ['article', lookUpArticle, { articles: [article('Lima', 1)] }],
])('names others where there is no such %s', async (_, lookUp, body) => {
  feed(body)
  const { found, others } = await lookUp('nothing')
  expect(found).toEqual({ status: 'not-found' })
  expect(others).toHaveLength(1)
})

it.each([
  ['stories', lookUpStory],
  ['articles', lookUpArticle],
])('says that the %s could not be read, and asks for them only once', async (_, lookUp) => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })))
  expect(await lookUp('smoke')).toEqual({
    slug: 'smoke',
    found: { status: 'unavailable' },
    others: [],
  })
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('lists the stories with what is told of them in a list, and no more', async () => {
  feed({ posts: [post('smoke', 9, { dek_en: 'In short', topic: 'pm25', written_by: 'Hermes' })] })
  const stories = await fetchBlogFeed()
  if (stories.status !== 'ready') throw new Error(stories.status)
  expect(listOf(stories.posts)).toEqual({
    status: 'ready',
    posts: [
      {
        slug: 'smoke',
        title: 'smoke 제목',
        titleEn: 'On smoke',
        // How its text begins.
        dek: '본문',
        dekKo: null,
        dekEn: 'In short',
        topic: 'pm25',
        publishedAt: '2026-12-19T00:00:00Z',
        writtenBy: 'Hermes',
      },
    ],
  })
})

it('reads what the server has put into the page, if anything', () => {
  expect(readGiven()).toBeNull()
  document.body.innerHTML = '<script type="application/json" id="given">{"others":["\\u003cb>"]}</script>'
  expect(readGiven()).toEqual({ others: ['<b>'] })
})
