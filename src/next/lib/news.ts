/** What other newsrooms write about the environment, in their own words. */
import { useState } from 'react'
import { fetchDispatchFeed } from '../../api/news'
import { useCachedResource } from '../../hooks/useCachedResource'
import { FEED_CACHE_TTL_MS } from '../../lib/config/feeds'
import type { DispatchFeedResult } from '../../types/news'
import { toHeadline } from './feeds'
import { lookUpArticle, readGiven, type ArticleLookup } from './lookup'

/** The newest first. */
export function useNews() {
  const feed = useCachedResource<DispatchFeedResult | null>('news', fetchDispatchFeed, FEED_CACHE_TTL_MS, null)
  return {
    status: feed?.status ?? 'loading',
    headlines: feed?.status === 'ready' ? feed.articles.flatMap(toHeadline) : [],
  }
}

/** One of them, and three others about air. */
export function useArticle(slug: string) {
  const [inPage] = useState(readGiven<ArticleLookup>)
  const given = inPage?.slug === slug ? inPage : null
  const loaded = useCachedResource(
    `article:${slug}`,
    async () => given ?? lookUpArticle(slug),
    FEED_CACHE_TTL_MS,
    given,
  )
  const found = loaded?.found
  return {
    status: found?.status ?? 'loading',
    article: found?.status === 'found' ? found.article : undefined,
    others: loaded?.others ?? [],
  }
}
