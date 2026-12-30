/**
 * Every page that search engines may list, in each language that it is written in. Each address
 * names the others, as the page itself does (src/next/plain/pages.ts).
 */
import { fetchBlogFeed, fetchBlogPostBySlug } from '../src/api/blog'
import { html } from '../src/next/plain/html'
import { allPages, listingOf } from '../src/next/plain/pages'
import { inTime } from './_lib/inTime'

interface Ctx {
  request: Request
  next: () => Promise<Response>
}

/** How long this waits for the stories. A search engine has more time than a reader. */
export const PATIENCE_MS = 10_000

/** Nothing if the feed cannot be read. */
async function stories() {
  const feed = await fetchBlogFeed()
  if (feed.status !== 'ready') return undefined
  // One file has them all, with their texts: this asks for nothing more.
  const found = await Promise.all(feed.posts.map(({ slug }) => fetchBlogPostBySlug(slug)))
  return found.flatMap((one) => (one.status === 'found' ? one.post : []))
}

export async function onRequest({ request, next }: Ctx): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return next()

  // The pages that are always there do not wait for them any longer.
  const posts = await inTime(stories(), PATIENCE_MS)
  const urls = allPages(posts ?? []).flatMap(({ path, langs, changed }) => {
    const { urls, others } = listingOf(path, langs)
    return urls.map(
      (url) => html`
<url><loc>${url}</loc>${changed && html`<lastmod>${changed}</lastmod>`}${others.map(
        ([lang, to]) => html`<xhtml:link rel="alternate" hreflang="${lang}" href="${to}"/>`,
      )}</url>`,
    )
  })
  const map = html`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls}
</urlset>
`
  // With a single character in it that XML does not know, none of it could be read.
  const text = map.text.replace(/[^\t\n\r -\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${text}`, {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      // Nobody should keep a map that lacks the stories.
      'cache-control': posts ? 'public, max-age=3600, stale-while-revalidate=600' : 'no-store',
    },
  })
}
