/** What other newsrooms write about the environment, in their own words. */
import { fetchArticleBySlug, fetchDispatchFeed } from '../../api/news'
import { useCachedResource } from '../../hooks/useCachedResource'
import { FEED_CACHE_TTL_MS } from '../../lib/config/feeds'
import type { DispatchFeedResult } from '../../types/news'
import { toHeadline } from './feeds'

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
