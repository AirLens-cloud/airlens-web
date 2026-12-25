/**
 * One story or one article whole, and the few to go on with. Either feed is a single file with
 * all of them in it, and a title should not wait for that. So the server looks it up as well and
 * puts what it finds into the page (functions/_lib/page.ts).
 */
import { fetchBlogFeed, fetchBlogPostBySlug } from '../../api/blog'
import { fetchArticleBySlug, fetchDispatchFeed } from '../../api/news'
import type { BlogPostLookupResult, BlogPostSummary } from '../../types/blog'
import type { ArticleLookupResult } from '../../types/news'
import { headingIn, toHeadline, type Headline } from './feeds'

export interface StoryLookup {
  found: BlogPostLookupResult
  /** The newest two in each of the two languages. */
  others: Pick<BlogPostSummary, 'slug' | 'title' | 'titleEn' | 'publishedAt'>[]
}

export async function lookUpStory(slug: string): Promise<StoryLookup> {
  const found = await fetchBlogPostBySlug(slug)
  // They all came in one file: this asks for nothing more.
  const feed = found.status === 'unavailable' ? found : await fetchBlogFeed()
  const rest = feed.status === 'ready' ? feed.posts.filter((post) => post.slug !== slug) : []
  const newest = (['en', 'ko'] as const).flatMap((lang) =>
    rest.filter((post) => headingIn(post, lang)).slice(0, 2),
  )
  return {
    found,
    others: rest
      .filter((post) => newest.includes(post))
      .map(({ slug, title, titleEn, publishedAt }) => ({ slug, title, titleEn, publishedAt })),
  }
}

export interface ArticleLookup {
  found: ArticleLookupResult
  /** The newest three about air. */
  others: Headline[]
}

export async function lookUpArticle(slug: string): Promise<ArticleLookup> {
  const found = await fetchArticleBySlug(slug)
  const feed = found.status === 'unavailable' ? found : await fetchDispatchFeed()
  const all = feed.status === 'ready' ? feed.articles.flatMap(toHeadline) : []
  return { found, others: all.filter((one) => one.aboutAir && one.slug !== slug).slice(0, 3) }
}

/** What the server has put into the page. Nothing if it could not read the feed in time, or did
    not find it there. Every page is a document of its own: it is always the text of this address. */
export function readGiven<T extends StoryLookup | ArticleLookup>(): T | null {
  const given = document.getElementById('given')
  return given && (JSON.parse(given.textContent) as T)
}
