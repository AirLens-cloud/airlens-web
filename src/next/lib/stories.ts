/** Our own stories, in the language of the page. */
import { useState } from 'react'
import { fetchBlogFeed } from '../../api/blog'
import { useCachedResource } from '../../hooks/useCachedResource'
import { FEED_CACHE_TTL_MS } from '../../lib/config/feeds'
import type { BlogFeedReady, BlogFeedResult } from '../../types/blog'
import { daysIn, headingIn, inLang } from './feeds'
import { useLang, type Both } from './lang'
import { lookUpStory, readGiven, type StoryList, type StoryLookup } from './lookup'

type Feed = StoryList | Exclude<BlogFeedResult, BlogFeedReady>

/** Why there is no story to show. */
function without(feed: Feed | null): Both {
  if (!feed) return ['Loading…', '불러오는 중…']
  return feed.status === 'unavailable'
    ? ['The stories could not be loaded.', '글을 불러오지 못했습니다.']
    : ['There are none in English yet.', '아직 올린 글이 없습니다.']
}

/** On the page of one story it is that story. */
const readList = () => {
  const given = readGiven<StoryList>()
  return given?.posts ? given : null
}

/**
 * The newest first. Without any, `why` says why. The list that comes with the page is not asked for
 * again: the server reads the feed every five minutes, so a new story can be here that much later.
 */
export function useStories() {
  const lang = useLang((s) => s.lang)
  const [given] = useState(readList)
  const feed = useCachedResource<Feed | null>(
    'stories',
    async () => given ?? fetchBlogFeed(),
    FEED_CACHE_TTL_MS,
    given,
  )
  return {
    status: feed?.status ?? 'loading',
    stories: feed?.status === 'ready' ? feed.posts.flatMap((post) => inLang(post, lang)) : [],
    why: without(feed),
    writeDay: daysIn(lang),
  }
}

/** One of them whole, and two others to go on with. */
export function useStory(slug: string) {
  const lang = useLang((s) => s.lang)
  const [inPage] = useState(readGiven<StoryLookup>)
  const given = inPage?.slug === slug ? inPage : null
  const loaded = useCachedResource(
    `story:${slug}`,
    async () => given ?? lookUpStory(slug),
    FEED_CACHE_TTL_MS,
    given,
  )
  const found = loaded?.found
  const others = (loaded?.others ?? []).flatMap((post) => {
    const heading = headingIn(post, lang)
    return heading ? { slug: post.slug, heading, publishedMs: Date.parse(post.publishedAt ?? '') } : []
  })
  return {
    status: found?.status ?? 'loading',
    post: found?.status === 'found' ? found.post : undefined,
    others: others.slice(0, 2),
    writeDay: daysIn(lang),
  }
}
