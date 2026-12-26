/**
 * Answers for every page of the site: the start page, with the title, the words and the links of
 * the address that was asked for. So a search engine, a shared link and a browser without
 * scripts get what a reader sees, and an address that leads nowhere is a 404.
 */
import { fetchBlogFeed } from '../../src/api/blog'
import { fetchDispatchFeed } from '../../src/api/news'
import { ldScriptJson } from '../../src/lib/seo/jsonld'
import type { Lang } from '../../src/next/lib/lang'
import {
  listOf,
  lookUpArticle,
  lookUpStory,
  type ArticleLookup,
  type StoryList,
  type StoryLookup,
} from '../../src/next/lib/lookup'
import { html } from '../../src/next/plain/html'
import { plainOf, type Found, type Plain } from '../../src/next/plain/pages'
import { resolve, type Place } from '../../src/next/routes'
import { withSite } from '../../src/next/titles'
import { inTime } from './inTime'

interface Ctx {
  request: Request
  env: { ASSETS: { fetch: (address: string) => Promise<Response> } }
  next: (request: Request) => Promise<Response>
  waitUntil: (work: Promise<unknown>) => void
}

/** The part of Cloudflare's own HTMLRewriter that is used here. */
interface Element {
  setAttribute(name: string, value: string): void
  setInnerContent(content: string, options?: { html: boolean }): void
  append(content: string, options?: { html: boolean }): void
  remove(): void
}
interface Rewriter {
  on(selector: string, handlers: { element(element: Element): void }): Rewriter
  transform(page: Response): Response
}
declare const HTMLRewriter: new () => Rewriter

type Shown = Exclude<Place, { kind: 'moved' }>

interface Texts extends Found {
  /** For the screen, so that it does not have to ask again. Not if there is none of that name:
      the feed that is kept here can be older than the text, and then the screen still finds it. */
  given?: StoryList | StoryLookup | ArticleLookup
}

/** Fills in the texts that a page is about. One that cannot be read is left out. */
async function read({ screen, params: { slug } }: Shown & { kind: 'screen' }, texts: Texts) {
  if (screen === 'story') {
    const story = await lookUpStory(slug)
    if (story.found.status === 'not-found') texts.story = null
    if (story.found.status === 'found') {
      texts.story = story.found.post
      texts.given = story
    }
  } else if (screen === 'article') {
    const article = await lookUpArticle(slug)
    if (article.found.status === 'not-found') texts.article = null
    if (article.found.status === 'found') {
      texts.article = article.found.article
      texts.given = article
    }
  } else if (screen === 'stories') {
    await Promise.all([
      fetchBlogFeed().then((feed) => {
        if (feed.status !== 'ready') return
        texts.stories = feed.posts
        texts.given = listOf(feed.posts)
      }),
      fetchDispatchFeed().then((feed) => {
        if (feed.status === 'ready') texts.articles = feed.articles
      }),
    ])
  }
}

/** How long a page waits for them. It goes out without them then, and the screen asks again. */
export const PATIENCE_MS = 1500

async function find(place: Shown, waitUntil: Ctx['waitUntil']): Promise<Texts> {
  const texts: Texts = {}
  if (place.kind === 'missing') return texts
  const reading = read(place, texts)
  // Too late for this reader, they are there for the next one: both feeds are kept for a while.
  waitUntil(reading)
  await inTime(reading, PATIENCE_MS)
  return texts
}

/** The screens that open with a value of now. The others open with a text, which should not have
    to share the line with the values, and ask for those themselves. */
const OF_NOW = new Set(['home', 'today', 'map', 'trust', 'methods', 'missing'])

/** Or Cloudflare hides our address from whoever has no scripts, and adds one that uncovers it:
    https://developers.cloudflare.com/waf/tools/scrape-shield/email-address-obfuscation/ */
const openly = (words: string) => `<!--email_off-->${words}<!--/email_off-->`

/** Texts and attributes are escaped here, and what goes in as HTML has been (plain/html.ts). */
function fill(start: Response, plain: Plain, name: string, lang: Lang, given: Texts['given']) {
  const title = withSite(plain.title)
  const names = {
    'meta[name="description"]': plain.about,
    'meta[name="robots"]': plain.listed ? 'index, follow, max-image-preview:large' : 'noindex',
    'meta[property="og:type"]': plain.isArticle ? 'article' : 'website',
    'meta[property="og:title"]': title,
    'meta[property="og:description"]': plain.about,
    'meta[property="og:url"]': plain.shared,
    'meta[name="twitter:title"]': title,
    'meta[name="twitter:description"]': plain.about,
  }
  const added = [
    ...plain.others.map(([to, url]) => html`<link rel="alternate" hreflang="${to}" href="${url}">`.text),
    ...plain.facts.map((fact) => `<script type="application/ld+json">${ldScriptJson(fact)}</script>`),
    given ? `<script type="application/json" id="given">${ldScriptJson({ ...given })}</script>` : '',
  ]

  const rewriter = new HTMLRewriter()
    .on('html', { element: (page) => page.setAttribute('lang', lang) })
    .on('title', { element: (words) => words.setInnerContent(title) })
    .on('link[rel="canonical"]', { element: (link) => link.setAttribute('href', plain.url) })
    .on('head', { element: (head) => head.append(added.join(''), { html: true }) })
    .on('#root', { element: (root) => root.setInnerContent(openly(plain.body), { html: true }) })
  for (const [selector, content] of Object.entries(names)) {
    rewriter.on(selector, { element: (meta) => meta.setAttribute('content', content) })
  }
  if (!OF_NOW.has(name)) {
    rewriter.on('link[rel="preload"][as="fetch"]', { element: (link) => link.remove() })
  }

  const headers = new Headers(start.headers)
  // These are of the file, and the page is no longer that.
  headers.delete('etag')
  headers.delete('last-modified')
  return rewriter.transform(new Response(start.body, { status: plain.gone ? 404 : 200, headers }))
}

/** This site stood at /next while it was built. An earlier one had its Korean pages at /ko, and
    search engines still know them. */
const FORMERLY = /^\/(next|ko)(?:\/|$)/

export async function onRequest({ request, env, next, waitUntil }: Ctx): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return next(request)

  const url = new URL(request.url)
  const { pathname, search, searchParams, origin } = url
  const [before, name] = FORMERLY.exec(pathname) ?? []
  if (before) {
    url.pathname = pathname.slice(before.length)
    if (name === 'ko') searchParams.set('lang', 'ko')
    // What is new here is no 301 yet: a browser keeps that for good, and it may have to be taken back.
    return Response.redirect(url.href, name === 'ko' ? 301 : 302)
  }

  try {
    const place = resolve({ pathname, search, hash: '' })
    // Nor is this.
    if (place.kind === 'moved') return Response.redirect(new URL(place.to, origin).href, 302)

    let file: Response | undefined
    if (place.kind === 'missing') {
      // It can be a file, or an address of public/_redirects. For all others the start page comes.
      // Without its body, as HEAD would have it, there would be nothing to know it by.
      file = await next(new Request(request, { method: 'GET' }))
      if (!file.ok || !file.headers.get('content-type')?.includes('text/html')) return file
    }
    const start = await env.ASSETS.fetch(`${origin}/`)
    if (!start.ok) return start
    if (file && (await file.clone().text()) !== (await start.clone().text())) return file

    const lang = searchParams.get('lang') === 'ko' ? 'ko' : 'en'
    const { given, ...found } = await find(place, waitUntil)
    const plain = plainOf(place, { ...found, lang, path: pathname, city: searchParams.get('city') })
    return fill(start, plain, place.kind === 'screen' ? place.screen : place.kind, lang, given)
  } catch (error) {
    // Every page goes through here. The start page does without this: the screen finds the rest.
    console.error('No words for the page:', error)
    return next(request)
  }
}
