/**
 * What our two feeds hold, the stories and the articles of other newsrooms, as the screens write
 * it. The server writes it as well, for search engines, so there is no React in here.
 */
import { isAiWriter } from '../../lib/content/blogByline'
import type { BlogPostSummary, BlogTopic } from '../../types/blog'
import type { NewsArticle } from '../../types/news'
import { isWeb } from './isWeb'
import type { Both, Lang } from './lang'

/** The language of a text that comes without a word of it. */
export const langOf = (text: string): Lang => (/[가-힣]/.test(text) ? 'ko' : 'en')

/** Writes a day as the language does: "September 7, 2026". */
export const daysIn = (lang: Lang) => {
  const day = new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' })
  return (ms: number) => day.format(ms)
}

/** Said with a story that is only in the other language. */
export const NO_VERSION: Both = ['There is no English version of it.', '한국어로 옮긴 글은 없습니다.']

/** Said with an article. */
export const NOT_OURS: Both = [
  'The words are those of the newsroom. AirLens did not write or check them.',
  '매체가 쓴 글을 그대로 옮긴 것입니다. AirLens가 쓰거나 확인하지 않았습니다.',
]

/** Said where an article was. */
export const NOT_KEPT: Both = [
  'We keep only the newest ones. The newsroom that published it may still have it.',
  '목록에는 새로 나온 기사만 둡니다. 기사를 낸 매체에는 남아 있을 수 있습니다.',
]

/** What a list tells of a story. */
export type Listed = Pick<
  BlogPostSummary,
  'slug' | 'title' | 'titleEn' | 'dek' | 'dekKo' | 'dekEn' | 'topic' | 'publishedAt' | 'writtenBy'
>

export interface Story {
  slug: string
  heading: string
  about: string | null | undefined
  topic: BlogTopic
  /** NaN where the feed has no date. */
  publishedMs: number
  byAi: boolean
}

/** Its title, if it was written in this language. */
export const headingIn = (post: Pick<BlogPostSummary, 'title' | 'titleEn'>, lang: Lang) =>
  lang === 'ko' ? post.title : post.titleEn

/** None where it was not written in this language. */
export function inLang(post: Listed, lang: Lang): Story[] {
  const { slug, dek, dekKo, dekEn, topic, publishedAt, writtenBy } = post
  const heading = headingIn(post, lang)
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

export interface Headline {
  slug: string
  title: string
  url: string
  newsroom: string
  /** What the feed takes it for: policy, research, or environment for all the rest. */
  kind: string | null
  aboutAir: boolean
  publishedMs: number
}

/** The words in a title or a summary that make it one about dirty air. */
const AIR = new RegExp(
  `\\b(${[
    'air[- ]?(pollut\\w+|quality)',
    '(clean|cleaner|dirty|polluted|toxic|indoor|ambient) air',
    'airborne|smog|haze|soot|smoke|aerosols?|black carbon',
    'pm ?(2\\.5|10)|particulates?|(fine|ultrafine) particles',
    'nitrogen (di)?oxides?|no[x2]|sul(ph|f)ur dioxide|sul(ph|f)ate pollution',
    '(ground-level|surface) ozone|ozone pollution',
    '(exhaust|diesel|toxic) fumes|clean cooking|cookstoves?',
    '(stubble|crop|waste|trash) burning|(dust|sand) ?storms?',
  ].join('|')})\\b`,
  'i',
)

/** The feed names the section: "The Guardian Environment". Without a name there is the address. */
export const newsroomOf = ({ sourceName, articleUrl }: NewsArticle) =>
  sourceName?.replace(/ Environment$/, '') ||
  (/^https?:\/\/(?:www\.)?([^/?#]+)/i.exec(articleUrl ?? '')?.[1] ?? '')

/** None without a day, or without an address on the web: there would be nothing to open. */
export function toHeadline(article: NewsArticle): Headline[] {
  const { slug, title, summary, articleUrl: url, category, publishedAt } = article
  const publishedMs = Date.parse(publishedAt ?? '')
  if (Number.isNaN(publishedMs) || !isWeb(url)) return []
  return [
    {
      slug,
      title,
      url,
      newsroom: newsroomOf(article),
      kind: category,
      aboutAir: AIR.test(`${title} ${summary ?? ''}`),
      publishedMs,
    },
  ]
}
