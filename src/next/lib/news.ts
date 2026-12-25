/** What other newsrooms write about the environment, in their own words. */
import { fetchArticleBySlug, fetchDispatchFeed } from '../../api/news'
import { useCachedResource } from '../../hooks/useCachedResource'
import { FEED_CACHE_TTL_MS } from '../../lib/config/feeds'
import type { DispatchFeedResult, NewsArticle } from '../../types/news'
import { isWeb } from './isWeb'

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

/** The feed names the section: "The Guardian Environment". Without a name there is the address. */
export const newsroomOf = ({ sourceName, articleUrl }: NewsArticle) =>
  sourceName?.replace(/ Environment$/, '') ||
  (/^https?:\/\/(?:www\.)?([^/?#]+)/i.exec(articleUrl ?? '')?.[1] ?? '')

/** None without a day, or without an address on the web: there would be nothing to open. */
function toHeadline(article: NewsArticle): Headline[] {
  const { slug, title, summary, articleUrl: url, category, publishedAt } = article
  const publishedMs = Date.parse(publishedAt ?? '')
  if (Number.isNaN(publishedMs) || !isWeb(url)) return []
  return [
    {
      slug,
      title,
      url,
      newsroom: newsroomOf(article),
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

async function loadArticle(slug: string) {
  const found = await fetchArticleBySlug(slug)
  // They all came in one file: this asks for nothing more.
  return { found, feed: found.status === 'unavailable' ? found : await fetchDispatchFeed() }
}

/** One of them, and the others about air. */
export function useArticle(slug: string) {
  const loaded = useCachedResource<Awaited<ReturnType<typeof loadArticle>> | null>(
    `article:${slug}`,
    () => loadArticle(slug),
    FEED_CACHE_TTL_MS,
    null,
  )
  const { found, feed } = loaded ?? {}
  return {
    status: found?.status ?? 'loading',
    article: found?.status === 'found' ? found.article : undefined,
    others:
      feed?.status === 'ready'
        ? feed.articles.flatMap(toHeadline).filter((one) => one.aboutAir && one.slug !== slug)
        : [],
  }
}
