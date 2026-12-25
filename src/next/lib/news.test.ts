import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { __resetNewsFeedCache } from '../../api/news'
import { clearResourceCache } from '../../lib/resourceCache'
import { useNews } from './news'

const row = (title: string, more: object = {}) => ({
  slug: title.toLowerCase().replaceAll(' ', '-'),
  title,
  summary: null,
  source_name: 'Mongabay',
  article_url: 'https://news.mongabay.com/2026/12/a-story/',
  published_at: '2026-12-24T01:57:00Z',
  category: 'environment',
  ...more,
})

async function read(answer: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(answer))
  const { result } = renderHook(useNews)
  await act(async () => {})
  return result.current
}
const readRows = (articles: object[]) => read(() => Promise.resolve(Response.json({ articles })))

beforeEach(() => {
  clearResourceCache()
  __resetNewsFeedCache()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('has what a headline is and where it leads', async () => {
  const { status, headlines } = await readRows([
    row('Older', { published_at: '2026-12-15T08:00:00Z', category: 'policy' }),
    row('Clean air for all', { source_name: 'The Guardian Environment' }),
  ])
  expect(status).toBe('ready')
  expect(headlines).toEqual([
    {
      slug: 'clean-air-for-all',
      title: 'Clean air for all',
      url: 'https://news.mongabay.com/2026/12/a-story/',
      newsroom: 'The Guardian',
      kind: 'environment',
      aboutAir: true,
      publishedMs: Date.UTC(2026, 11, 24, 1, 57),
    },
    expect.objectContaining({ title: 'Older', newsroom: 'Mongabay', kind: 'policy', aboutAir: false }),
  ])
})

it('leaves out what cannot be opened or has no day, and goes by the address without a name', async () => {
  const { headlines } = await readRows([
    row('No address', { article_url: null }),
    row('Not on the web', { article_url: 'javascript:alert(1)' }),
    row('No day', { published_at: null }),
    row('Yale', { source_name: 'Yale Environment 360' }),
    row('No name', { source_name: null, article_url: 'https://www.paper.example/air?page=1' }),
    row('Empty name', { source_name: '', article_url: 'HTTPS://paper.example' }),
  ])
  expect(headlines.map(({ title, newsroom }) => [title, newsroom])).toEqual([
    ['Yale', 'Yale Environment 360'],
    ['No name', 'paper.example'],
    ['Empty name', 'paper.example'],
  ])
})

it.each([
  ['Air pollution linked to faster aging', true],
  ['Lemmings and toxic air', true],
  ['Traffic NO2 pollution has halved', true],
  ['Sulphur dioxide from ships', true],
  ['PM2.5 and eye scarring', true],
  ['Haze-causing fires in court', true],
  ['The smoke season of Chiang Mai', true],
  ['Ground-level ozone in summer', true],
  ['Bans on stubble burning', true],
  ['Dust storms reach the capital', true],
  ['Air travel is back', false],
  ['An airline in court', false],
  ['Dove population grows after air rifle ban', false],
  ['The ozone layer heals', false],
  ['Scientists turn CO2 from thin air into plastic', false],
  ['Oil pollution in the delta', false],
  ['Smoked fish from the lake', false],
  ['Crops burn in the heat', false],
  ['The council meets at 3pm 10 times a year', false],
])('takes “%s” for one about dirty air: %s', async (title, is) => {
  expect((await readRows([row(title)])).headlines[0].aboutAir).toBe(is)
  clearResourceCache()
  __resetNewsFeedCache()
  // Its summary counts, too.
  expect((await readRows([row('Untitled', { summary: title })])).headlines[0].aboutAir).toBe(is)
})

it('tells a feed that could not be loaded from one with nothing in it', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  expect(await read(() => new Promise(() => {}))).toEqual({ status: 'loading', headlines: [] })
  clearResourceCache()
  expect(await read(() => Promise.reject(new TypeError('offline')))).toEqual({
    status: 'unavailable',
    headlines: [],
  })
  clearResourceCache()
  expect(await readRows([])).toEqual({ status: 'empty', headlines: [] })
})
