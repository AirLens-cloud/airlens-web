/** Our own stories, in the language of the page. */
import { fetchBlogFeed } from '../../api/blog'
import { useCachedResource } from '../../hooks/useCachedResource'
import { FEED_CACHE_TTL_MS } from '../../lib/config/feeds'
import { isAiWriter } from '../../lib/content/blogByline'
import type { BlogFeedResult, BlogPostSummary, BlogTopic } from '../../types/blog'
import { useLang, type Both, type Lang } from './lang'

export interface Story {
  slug: string
  heading: string
  about: string | null | undefined
  topic: BlogTopic
  /** NaN where the feed has no date. */
  publishedMs: number
  byAi: boolean
}

/** None where it was not written in this language. */
function inLang(post: BlogPostSummary, lang: Lang): Story[] {
  const { slug, title, titleEn, dek, dekKo, dekEn, topic, publishedAt, writtenBy } = post
  const heading = lang === 'ko' ? title : titleEn
  if (!heading) return []
  return [
    {
      slug,
      heading,
      about: lang === 'ko' ? (dekKo ?? dek) : dekEn,
      topic,
      publishedMs: Date.parse(publishedAt ?? ''),
      byAi: isAiWriter(writtenBy),
    },
  ]
}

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
  const day = new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' })
  return {
    status: feed?.status ?? 'loading',
    stories: feed?.status === 'ready' ? feed.posts.flatMap((post) => inLang(post, lang)) : [],
    why: without(feed),
    writeDay: (ms: number) => day.format(ms),
  }
}
