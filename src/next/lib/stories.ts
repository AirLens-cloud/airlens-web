/** Our own stories, in the language of the page. */
import { fetchBlogFeed, fetchBlogPostBySlug } from '../../api/blog'
import { useCachedResource } from '../../hooks/useCachedResource'
import { FEED_CACHE_TTL_MS } from '../../lib/config/feeds'
import type { BlogFeedResult } from '../../types/blog'
import { daysIn, inLang } from './feeds'
import { useLang, type Both } from './lang'

/** Why there is no story to show. */
function without(feed: BlogFeedResult | null): Both {
  if (!feed) return ['Loading…', '불러오는 중…']
  return feed.status === 'unavailable'
    ? ['The stories could not be loaded.', '글을 불러오지 못했습니다.']
    : ['There are none in English yet.', '아직 올린 글이 없습니다.']
}

/** The newest first. Without any, `why` says why. */
export function useStories() {
  const lang = useLang((s) => s.lang)
  const feed = useCachedResource<BlogFeedResult | null>('stories', fetchBlogFeed, FEED_CACHE_TTL_MS, null)
  return {
    status: feed?.status ?? 'loading',
    stories: feed?.status === 'ready' ? feed.posts.flatMap((post) => inLang(post, lang)) : [],
    why: without(feed),
    writeDay: daysIn(lang),
  }
}

async function loadStory(slug: string) {
  const found = await fetchBlogPostBySlug(slug)
  // They all came in one file: this asks for nothing more.
  return { found, feed: found.status === 'unavailable' ? found : await fetchBlogFeed() }
}

/** One of them whole, and the others to go on with. */
export function useStory(slug: string) {
  const lang = useLang((s) => s.lang)
  const loaded = useCachedResource<Awaited<ReturnType<typeof loadStory>> | null>(
    `story:${slug}`,
    () => loadStory(slug),
    FEED_CACHE_TTL_MS,
    null,
  )
  const { found, feed } = loaded ?? {}
  return {
    status: found?.status ?? 'loading',
    post: found?.status === 'found' ? found.post : undefined,
    others:
      feed?.status === 'ready'
        ? feed.posts.filter((post) => post.slug !== slug).flatMap((post) => inLang(post, lang))
        : [],
    writeDay: daysIn(lang),
  }
}
