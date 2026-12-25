/**
 * Every page that search engines may list, in each language that it is written in. Each address
 * names the others, as the page itself does (src/next/plain/pages.ts).
 */
import { fetchBlogFeed, fetchBlogPostBySlug } from '../src/api/blog'
import { html } from '../src/next/plain/html'
import { allPages, listingOf } from '../src/next/plain/pages'

interface Ctx {
  request: Request
  next: () => Promise<Response>
}

/** None while the feed cannot be read. The pages that are always there do not wait for that. */
async function stories() {
  const feed = await fetchBlogFeed()
  // One file has them all, with their texts: this asks for nothing more.
  const found = feed.status === 'ready' ? feed.posts.map(({ slug }) => fetchBlogPostBySlug(slug)) : []
  return (await Promise.all(found)).flatMap((one) => (one.status === 'found' ? one.post : []))
}

export async function onRequest({ request, next }: Ctx): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return next()

  const urls = allPages(await stories()).flatMap(({ path, langs, changed }) => {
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
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${map.text}`, {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=3600, stale-while-revalidate=600',
    },
  })
}
