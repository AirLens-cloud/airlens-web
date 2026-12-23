import { fetchBlogFeed } from '../../api/blog'
import { useCachedResource } from '../../hooks/useCachedResource'
import { FEED_CACHE_TTL_MS } from '../../lib/config/feeds'
import type { BlogFeedResult, BlogPostSummary } from '../../types/blog'
import { useLang, useT, type Both, type Lang } from '../lib/lang'
import { href } from '../routes'
import desk from './pictures/desk.webp'

const SHOWN = 3

/** Why there is no story to show. */
function without(feed: BlogFeedResult | null): Both {
  if (!feed) return ['Loading…', '불러오는 중…']
  return feed.status === 'unavailable'
    ? ['The stories could not be loaded.', '글을 불러오지 못했습니다.']
    : ['There are none in English yet.', '아직 올린 글이 없습니다.']
}

/** A story in the language of the page; none where it was not written in it. */
function inLang({ slug, title, titleEn, dek, dekKo, dekEn, publishedAt }: BlogPostSummary, lang: Lang) {
  const heading = lang === 'ko' ? title : titleEn
  if (!heading) return []
  const about = lang === 'ko' ? (dekKo ?? dek) : dekEn
  return [{ slug, heading, about, publishedMs: Date.parse(publishedAt ?? '') }]
}

/** The last stories, the newest one large. */
export default function Stories() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const feed = useCachedResource<BlogFeedResult | null>('stories', fetchBlogFeed, FEED_CACHE_TTL_MS, null)
  const day = new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' })
  const stories =
    feed?.status === 'ready' ? feed.posts.flatMap((post) => inLang(post, lang)).slice(0, SHOWN) : []

  return (
    <section className="nx-wrap nx-section">
      <h2>{t('Latest stories', '최근 글')}</h2>
      {stories.length > 0 ? (
        <ul className="nx-stories">
          {stories.map(({ slug, heading, about, publishedMs }, i) => (
            <li key={slug}>
              <a href={href(`/blog/${slug}`)}>
                {i === 0 && (
                  <img
                    src={desk}
                    width="1280"
                    height="792"
                    loading="lazy"
                    alt={t(
                      'A desk by a window, with mountains far away.',
                      '창 너머로 먼 산이 보이는 책상.',
                    )}
                  />
                )}
                <h3>{heading}</h3>
                {about && <p>{about}</p>}
              </a>
              <p className="nx-story-foot">
                {!Number.isNaN(publishedMs) && (
                  <time dateTime={new Date(publishedMs).toISOString()}>{day.format(publishedMs)}</time>
                )}
                {i === 0 && <span>{t('AI-made picture', 'AI로 만든 그림')}</span>}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="nx-lead">{t(...without(feed))}</p>
      )}
    </section>
  )
}
