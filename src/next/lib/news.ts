/** What other newsrooms write about the environment, in their own words. */
import { fetchDispatchFeed } from '../../api/news'
import { useCachedResource } from '../../hooks/useCachedResource'
import { FEED_CACHE_TTL_MS } from '../../lib/config/feeds'
import type { DispatchFeedResult, NewsArticle } from '../../types/news'

export interface Headline {
  slug: string
  title: string
  url: string
  newsroom: string
  /** What the feed takes it for: policy, research, or environment for all the rest. */
  kind: string | null
  aboutAir: boolean
  publishedMs: number
}

/** The words in a title or a summary that make it one about dirty air. */
const AIR = new RegExp(
  `\\b(${[
    'air[- ]?(pollut\\w+|quality)',
    '(clean|cleaner|dirty|polluted|toxic|indoor|ambient) air',
    'airborne|smog|haze|soot|smoke|aerosols?|black carbon',
    'pm ?(2\\.5|10)|particulates?|(fine|ultrafine) particles',
    'nitrogen (di)?oxides?|no[x2]|sul(ph|f)ur dioxide|sul(ph|f)ate pollution',
    '(ground-level|surface) ozone|ozone pollution',
    '(exhaust|diesel|toxic) fumes|clean cooking|cookstoves?',
    '(stubble|crop|waste|trash) burning|(dust|sand) ?storms?',
  ].join('|')})\\b`,
  'i',
)

/** None without a day, or without an address on the web: there would be nothing to open. */
function toHeadline(article: NewsArticle): Headline[] {
  const { slug, title, summary, sourceName, articleUrl, category, publishedAt } = article
  const publishedMs = Date.parse(publishedAt ?? '')
  if (Number.isNaN(publishedMs) || !articleUrl || !/^https?:\/\//i.test(articleUrl)) return []
  return [
    {
      slug,
      title,
      url: articleUrl,
      // The feed names the section: "The Guardian Environment".
      newsroom: (sourceName ?? '').replace(/ Environment$/, ''),
      kind: category,
      aboutAir: AIR.test(`${title} ${summary ?? ''}`),
      publishedMs,
    },
  ]
}

/** The newest first. */
export function useNews() {
  const feed = useCachedResource<DispatchFeedResult | null>('news', fetchDispatchFeed, FEED_CACHE_TTL_MS, null)
  return {
    status: feed?.status ?? 'loading',
    headlines: feed?.status === 'ready' ? feed.articles.flatMap(toHeadline) : [],
  }
}
