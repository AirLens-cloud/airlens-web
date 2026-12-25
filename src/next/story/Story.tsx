import { useRef } from 'react'
import { langOf, NO_VERSION } from '../lib/feeds'
import { isWeb } from '../lib/isWeb'
import { useLang, useT } from '../lib/lang'
import { useStory } from '../lib/stories'
import { useTitle } from '../lib/useTitle'
import { href } from '../routes'
import type { ScreenProps } from '../screens'
import Marked, { type LinkProps } from '../shell/Marked'
import { PLACES, SMOKY } from '../stories/places'
import SkyOver from '../stories/SkyOver'
import { useHere, useOwn, type Here } from '../stories/useHere'
import { HEADS } from '../titles'
import Outside, { Sill, WindowNote } from './Outside'
import Room from './Room'
import SmokyRoom from './SmokyRoom'
import { STAGES } from './stages'
import { readingOf } from './text'
import '../shell/rows.css'
import './story.css'

/** A link in a story: out to the web, or to a page of ours. */
function Lead({ name, to }: LinkProps) {
  if (isWeb(to)) return <a href={to}>{name}</a>
  // A browser reads a backslash as a slash, and two of them lead to another site.
  return /^\/(?![/\\])/.test(to) ? <a href={href(to)}>{name}</a> : name
}

/** Words with a hyphen stay whole on a line, unless a small phone has no room for them. */
const unbroken = (title: string) =>
  title
    .split(/(\S*-\S*)/)
    .map((part, at) => (at % 2 === 1 && part.length < 16 ? <span key={at}>{part}</span> : part))

interface ReadingProps {
  slug: string
  here?: Here
}

function Reading({ slug, here }: ReadingProps) {
  const t = useT()
  const asked = useLang((s) => s.lang)
  const text = useRef<HTMLElement>(null)
  const { status, post, others, writeDay } = useStory(slug)
  const story = post && readingOf(post, asked)
  // It has one view for each of its parts. Rewritten in more or fewer, it has the ordinary window.
  const smoky = slug === SMOKY && (!story || story.parts.length === STAGES.length)
  // Until it is here, the tab keeps the title that the server wrote.
  useTitle(story?.title ?? (status === 'not-found' ? t(...HEADS.noStory) : undefined))

  const from = story?.sources.length ?? 0
  const drawn = (
    <p className="nx-story-by">
      {smoky ? (
        t(
          'The room and the sky outside are AI-made pictures. The sky goes with the text, not with a reading.',
          '방과 창밖 하늘은 AI로 만든 그림입니다. 하늘은 측정값이 아니라 글을 따라 바뀝니다.',
        )
      ) : (
        <WindowNote here={here} />
      )}
    </p>
  )

  const wall = (
    <>
      <article ref={text} className="nx-story">
        {story ? (
          <>
            <h1 lang={langOf(story.title)}>{unbroken(story.title)}</h1>
            {story.about && (
              <p className="nx-lead" lang={story.lang}>
                {story.about}
              </p>
            )}
            <p className="nx-story-by">
              {!Number.isNaN(story.publishedMs) &&
                t(
                  `Published ${writeDay(story.publishedMs)}. `,
                  `${writeDay(story.publishedMs)}에 올렸습니다. `,
                )}
              {story.byAi &&
                (from === 0
                  ? t('Written by AI. ', 'AI가 썼습니다. ')
                  : t(
                      `Written by AI from the ${from > 1 ? 'sources' : 'source'} below. `,
                      '아래 출처를 바탕으로 AI가 썼습니다. ',
                    ))}
              {story.lang !== asked && t(...NO_VERSION)}
            </p>
            {drawn}
            {story.parts.map(({ heading, text }, at) => (
              <section key={at} lang={story.lang}>
                {heading && <h2>{heading}</h2>}
                <Marked text={text} Link={Lead} />
              </section>
            ))}
            {from > 0 && (
              <section className="nx-story-sources">
                <h2>{from > 1 ? t('Sources', '출처') : t('Source', '출처')}</h2>
                <ul>
                  {story.sources.map((source) => (
                    <li key={source.to} lang={langOf(source.name)}>
                      <Lead {...source} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        ) : status === 'loading' ? (
          <p className="nx-wait" role="status">
            {t('Loading…', '불러오는 중입니다…')}
          </p>
        ) : status === 'not-found' ? (
          <>
            <h1>{t(...HEADS.noStory)}</h1>
            {drawn}
          </>
        ) : (
          <>
            <h1>{t('The story could not be loaded', '글을 불러오지 못했습니다')}</h1>
            <button type="button" className="nx-button" onClick={() => window.location.reload()}>
              {t('Try again', '다시 불러오기')}
            </button>
            {drawn}
          </>
        )}
      </article>
      {story && here && <Outside here={here} />}
      {others.length > 0 && (
        <section className="nx-story-next">
          <h2>{t('Read next', '이어서 읽을 글')}</h2>
          <ul className="nx-rows">
            {others.slice(0, 2).map(({ slug, heading, publishedMs }) => (
              <li key={slug}>
                <a href={href(`/blog/${slug}`)}>{heading}</a>
                <span>{!Number.isNaN(publishedMs) && writeDay(publishedMs)}</span>
              </li>
            ))}
          </ul>
          <a className="nx-button" href={href('/blog')}>
            {t('All stories', '모든 글')}
          </a>
        </section>
      )}
    </>
  )

  return smoky ? (
    <SmokyRoom text={text} begun={status !== 'loading'}>
      {wall}
    </SmokyRoom>
  ) : (
    <Room outside={<SkyOver here={here} text={text} />} sill={<Sill here={here} />}>
      {wall}
    </Room>
  )
}

function AtItsPlace({ slug }: { slug: string }) {
  return <Reading slug={slug} here={useHere()(slug)} />
}

function AtOurOwn({ slug }: { slug: string }) {
  return <Reading slug={slug} here={useOwn()} />
}

/** One of our stories. The window looks out on the place that it is about, or else on where
    the reader is. */
export default function Story({ params: { slug } }: ScreenProps) {
  return PLACES[slug] ? <AtItsPlace slug={slug} /> : <AtOurOwn slug={slug} />
}
