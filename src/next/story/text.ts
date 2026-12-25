/** A story as it is read: its parts, and the pages that it is from. */
import { isAiWriter } from '../../lib/content/blogByline'
import type { BlogPost } from '../../types/blog'
import { isWeb } from '../lib/isWeb'
import type { Lang } from '../lib/lang'

export interface Part {
  heading?: string
  text: string
}

export interface Source {
  name: string
  to: string
}

export interface Reading {
  /** Not the one of the page where the story was not written in that. */
  lang: Lang
  title: string
  /** As it was written. The `dek` of the feed is only how the text begins. */
  about: string | null | undefined
  /** NaN where the feed has no date. */
  publishedMs: number
  byAi: boolean
  parts: Part[]
  sources: Source[]
}

/** A heading. In the oldest of the stories it is a line that is all in bold. */
const HEADING = /^(?:#{1,6}\s+(.+?)|\*\*([^*]+)\*\*)\s*$/

const LINK = /\[([^[\]]+)\]\(([^()\s]+)\)/g

/** Our own page about an article of another newsroom. */
const slugIn = (to: string) => /^\/news\/([^/?#]+)/.exec(to)?.[1]

/** An article whose address no story has, only the name of our page about it. */
const FOUND: Partial<Record<string, string>> = {
  'heatwaves-fuel-worsening-air-pollution-in-india':
    'https://airqualitynews.com/health/heatwaves-fuel-worsening-air-pollution-in-india/',
}

function partsOf(body: string, title: string): Part[] {
  const parts: Part[] = [{ text: '' }]
  for (const line of body.split('\n')) {
    const [, marked, bold] = HEADING.exec(line) ?? []
    const heading = marked ?? bold
    if (!heading) parts.at(-1)!.text += `${line}\n`
    // One of them begins with its title once more.
    else if (heading !== title) parts.push({ heading, text: '' })
  }
  return parts.filter(({ heading, text }) => heading || text.trim())
}

/** Where the articles are that a story links to. Our page about one is gone once 400 newer ones
    are in: the story stays, and has the address of the article itself in another place. */
function originals({ heroImage, bodyKo, bodyEn, sourceRefs }: BlogPost) {
  const known = [
    heroImage?.sourceUrl,
    ...[...`${bodyKo} ${bodyEn}`.matchAll(LINK)].map(([, , to]) => to),
    ...sourceRefs.map(({ ref }) => ref),
  ]
    .filter(isWeb)
    .map((to) => to.replace(/[?#].*/, ''))
  return (slug: string) => known.find((to) => to.split('/').includes(slug)) ?? FOUND[slug]
}

export function readingOf(post: BlogPost, asked: Lang): Reading {
  const { title, titleEn, dekKo, dekEn, bodyKo, bodyEn, sourceRefs } = post
  const lang = (asked === 'ko' ? bodyKo : !bodyEn) ? 'ko' : 'en'
  const heading = lang === 'ko' ? title : (titleEn ?? title)
  const original = originals(post)
  const body = ((lang === 'ko' ? bodyKo : bodyEn) ?? '').replace(LINK, (link, name, to) => {
    const slug = slugIn(to)
    const there = slug && original(slug)
    return there ? `[${name}](${there})` : link
  })

  // What it links to, by the names that came with it. The feed can name more than that: articles
  // that were only close at hand.
  const nameOf = (to: string) =>
    (sourceRefs.find(({ ref }) => to.includes(ref)) ?? (sourceRefs.length === 1 ? sourceRefs[0] : null))
      ?.label
  const cited = [...body.matchAll(LINK)]
    .filter(([, , to]) => isWeb(to) || slugIn(to))
    .map(([, name, to]) => ({ name: nameOf(to) ?? name, to }))
  const given = sourceRefs.map(({ type, ref, label }) => ({
    name: label,
    to: type === 'data' ? ref : (original(ref) ?? `/news/${ref}`),
  }))
  const sources = (cited.length > 0 ? cited : given).filter(
    ({ to }, at, all) => all.findIndex((one) => one.to === to) === at,
  )

  return {
    lang,
    title: heading,
    about: lang === 'ko' ? dekKo : dekEn,
    publishedMs: Date.parse(post.publishedAt ?? ''),
    byAi: isAiWriter(post.writtenBy),
    parts: partsOf(body, heading),
    sources,
  }
}
