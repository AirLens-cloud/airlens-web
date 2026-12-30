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

/** Whether a page is what the feed calls so: by its address, or by the name in that. */
const isAt = (to: string, ref: string) => to === ref || to.split(/[/?]/).includes(ref)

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
    const heading = (marked ?? bold)?.replaceAll('**', '')
    if (!heading) parts.at(-1)!.text += `${line}\n`
    // One of them begins with its title once more.
    else if (heading !== title) parts.push({ heading, text: '' })
  }
  return parts.filter(({ heading, text }) => heading || text.trim())
}

/** An address without the marks for counting that a feed reader puts behind it. */
const plain = (to: string) =>
  to
    .replace(/#.*/, '')
    .replace(/([?&])(?:utm_[^&]*(?:&|$))+/g, '$1')
    .replace(/[?&]$/, '')

/** Where the articles are that a story links to. Our page about one is gone once 400 newer ones
    are in: the story stays, and has the address of the article itself in another place. */
function originals({ heroImage, bodyKo, bodyEn, sourceRefs }: BlogPost) {
  const known = [
    heroImage?.sourceUrl,
    ...[...`${bodyKo} ${bodyEn}`.matchAll(LINK)].map(([, , to]) => to),
    ...sourceRefs.map(({ ref }) => ref),
  ]
    .filter(isWeb)
    .map(plain)
  return (slug: string) => known.find((to) => isAt(to, slug)) ?? FOUND[slug]
}

/** The language that a story is read in: the one that is asked for, if it was written in that. */
const langIn = ({ bodyKo, bodyEn }: BlogPost, asked: Lang): Lang =>
  (asked === 'ko' ? bodyKo : !bodyEn) ? 'ko' : 'en'

export const langsOf = (post: BlogPost): Lang[] =>
  (['en', 'ko'] as const).filter((lang) => langIn(post, lang) === lang)

export function readingOf(post: BlogPost, asked: Lang): Reading {
  const { title, titleEn, dekKo, dekEn, bodyKo, bodyEn, sourceRefs } = post
  const lang = langIn(post, asked)
  const heading = lang === 'ko' ? title : (titleEn ?? title)
  const original = originals(post)
  const body = ((lang === 'ko' ? bodyKo : bodyEn) ?? '').replace(LINK, (link, name, to) => {
    const slug = slugIn(to)
    const there = slug && original(slug)
    return there ? `[${name}](${there})` : link
  })

  // The pages that it links to. The feed can name more than that, articles that were only close at
  // hand: without a link to go by, it is to be trusted with a single one.
  const cited = [...body.matchAll(LINK)]
    .map(([, name, to]) => ({ name, to }))
    .filter(({ to }) => isWeb(to) || slugIn(to))
    .filter(({ to }, at, all) => all.findIndex((one) => one.to === to) === at)
  const only = sourceRefs.length === 1 ? sourceRefs[0] : undefined
  const nameOf = (to: string) =>
    (
      sourceRefs.find(({ ref }) => isAt(plain(to), plain(ref))) ??
      (cited.length === 1 ? only : undefined)
    )?.label
  const given = only && {
    name: only.label,
    to: only.type === 'data' ? only.ref : (original(only.ref) ?? `/news/${only.ref}`),
  }
  const sources =
    cited.length > 0
      ? cited.map(({ name, to }) => ({ name: nameOf(to) ?? name, to }))
      : given
        ? [given]
        : []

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
