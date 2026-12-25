import { useRef } from 'react'
import { newsExcerpt } from '../../lib/content/newsExcerpt'
import { daysIn, langOf, newsroomOf, NOT_KEPT, NOT_OURS } from '../lib/feeds'
import { isWeb } from '../lib/isWeb'
import { useLang, useT } from '../lib/lang'
import { useArticle } from '../lib/news'
import { fullCountryName, isNamed } from '../lib/place'
import { useTitle } from '../lib/useTitle'
import { href } from '../routes'
import type { ScreenProps } from '../screens'
import SkyOver from '../stories/SkyOver'
import { useOwn } from '../stories/useHere'
import { HEADS } from '../titles'
import Outside, { Sill, WindowNote } from './Outside'
import Room from './Room'
import '../shell/rows.css'
import './story.css'

/** An article of another newsroom: how it begins, and the way there. */
export default function Article({ params: { slug } }: ScreenProps) {
  const t = useT()
  const writeDay = daysIn(useLang((s) => s.lang))
  const text = useRef<HTMLElement>(null)
  const here = useOwn()
  const { status, article, others } = useArticle(slug)
  // Until it is here, the tab keeps the title that the server wrote.
  useTitle(article?.title ?? (status === 'not-found' ? t(...HEADS.noArticle) : undefined))

  const newsroom = article && newsroomOf(article)
  const day = Date.parse(article?.publishedAt ?? '')
  const begins = article && newsExcerpt(article.summaryEn, article.summaryKo, article.summary)
  // The feed goes by parts of words, and finds the USA in "thousands".
  const code = article?.countryCode ?? ''
  const [country, countryKo] = fullCountryName(code)

  return (
    <Room outside={<SkyOver here={here} text={text} />} sill={<Sill here={here} />}>
      <article ref={text} className="nx-story">
        {article ? (
          <>
            <h1 lang={langOf(article.title)}>{article.title}</h1>
            <p className="nx-story-by">
              <span lang="en">{newsroom}</span>
              {newsroom && !Number.isNaN(day) && ', '}
              {!Number.isNaN(day) && writeDay(day)}
            </p>
            {begins && (
              <p className="nx-lead" lang={langOf(begins)}>
                {begins}
              </p>
            )}
            <p className="nx-story-by">{t(...NOT_OURS)}</p>
            {isWeb(article.articleUrl) && (
              <a className="nx-button" href={article.articleUrl}>
                {t(`Read it at ${newsroom}`, `${newsroom}에서 읽기`)}
              </a>
            )}
            {isNamed(code, `${article.title} ${begins ?? ''}`) && (
              <p>
                <a href={href(`/country/${code}`)}>
                  {t(`${country}: the air there, year by year`, `${countryKo}의 공기, 해마다`)}
                </a>
              </p>
            )}
          </>
        ) : status === 'loading' ? (
          <p className="nx-wait" role="status">
            {t('Loading…', '불러오는 중입니다…')}
          </p>
        ) : status === 'not-found' ? (
          <>
            <h1>{t(...HEADS.noArticle)}</h1>
            <p className="nx-lead">{t(...NOT_KEPT)}</p>
          </>
        ) : (
          <>
            <h1>{t('The article could not be loaded', '기사를 불러오지 못했습니다')}</h1>
            <button type="button" className="nx-button" onClick={() => window.location.reload()}>
              {t('Try again', '다시 불러오기')}
            </button>
          </>
        )}
        {status !== 'loading' && (
          <p className="nx-story-by">
            <WindowNote here={here} />
          </p>
        )}
      </article>
      {article && here && <Outside here={here} />}
      {others.length > 0 && (
        <section className="nx-story-next">
          <h2>{t('More from other newsrooms', '다른 매체의 소식 더 보기')}</h2>
          <ul className="nx-rows">
            {others.slice(0, 3).map(({ slug, url, title, newsroom, publishedMs }) => (
              <li key={slug}>
                <a href={url} lang={langOf(title)}>
                  {title}
                </a>
                <span>
                  <span lang="en">{newsroom}</span>, {writeDay(publishedMs)}
                </span>
              </li>
            ))}
          </ul>
          <a className="nx-button" href={href('/dispatch')}>
            {t('All headlines', '모두 보기')}
          </a>
        </section>
      )}
    </Room>
  )
}
