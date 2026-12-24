import { useRef } from 'react'
import { BLOG_TOPICS, type BlogTopic } from '../../types/blog'
import { useT, type Both } from '../lib/lang'
import { useStories } from '../lib/stories'
import { href } from '../routes'
import Elsewhere from './Elsewhere'
import Smoke from './Smoke'
import Tales from './Tales'
import '../scene/stage.css'
import './stories.css'

/** The story that the smoke is about. */
const SMOKY = 'wildfire-smoke-and-heat-are-testing-the-limits-of-air-quality-progress'

const TOPIC_NAMES: Record<BlogTopic, Both> = {
  pm25: ['PM2.5', '초미세먼지'],
  policy: ['Policy', '정책'],
  'news-review': ['In the news', '뉴스 읽기'],
  health: ['Health', '건강'],
  community: ['Community', '지역'],
  technology: ['Technology', '기술'],
}

/** /blog?topic=policy, from the filter of the former site. */
function askedTopic(): BlogTopic | undefined {
  const asked = new URLSearchParams(window.location.search).get('topic')
  return BLOG_TOPICS.find((topic) => topic === asked)
}

/** All our stories: one in its smoke, the others each under the sky of their place. */
export default function Stories() {
  const t = useT()
  const text = useRef<HTMLDivElement>(null)
  const { status, stories: all, why, writeDay } = useStories()
  const topic = askedTopic()
  const stories = topic ? all.filter((story) => story.topic === topic) : all
  const lead = stories.find(({ slug }) => slug === SMOKY) ?? stories[0]
  const others = stories.filter((story) => story !== lead)
  const under = topic && t(...TOPIC_NAMES[topic])
  const count = stories.length
  const byAi = stories.filter((story) => story.byAi).length

  return (
    <>
      <section className="nx-smoke">
        <Smoke word={lead?.slug === SMOKY ? t('Smoke', '연기') : ''} text={text} begun={status !== 'loading'} />
        <div ref={text} className="nx-wrap nx-ask">
          <h1>{t('What the numbers leave out', '숫자가 빠뜨린 이야기')}</h1>
          <div className="nx-ask-side">
            <p role="status">
              {lead ? (
                <>
                  {t(
                    `${count} AirLens ${count === 1 ? 'story' : 'stories'}${under ? ` under “${under}”` : ''}${byAi === count ? ', written by AI' : ''}.`,
                    `${byAi === count ? 'AI가 쓴 ' : ''}AirLens의 ${under ? `‘${under}’ ` : ''}글 ${count}편입니다.`,
                  )}{' '}
                  {byAi > 0 &&
                    byAi < count &&
                    t(`AI wrote ${byAi} of them. `, `그중 ${byAi}편은 AI가 썼습니다. `)}
                  {!topic && others.length > 0 && <a href="#ours">{t('See the list', '목록 보기')}</a>}
                </>
              ) : all.length > 0 ? (
                t(`There are none in English under “${under}” yet.`, `‘${under}’ 글은 아직 없습니다.`)
              ) : (
                t(...why)
              )}{' '}
              {topic && <a href={href('/blog')}>{t('Show all stories', '모든 글 보기')}</a>}{' '}
              {status !== 'loading' && (
                <a href="#elsewhere">{t('News from elsewhere', '다른 매체 소식')}</a>
              )}
            </p>
            <p>
              {t(
                'The smoke scene was made with AI and is not a reading.',
                '연기 장면은 AI로 만들었고 측정값이 아닙니다.',
              )}
            </p>
          </div>
        </div>
        {(lead || status === 'unavailable') && (
          <div className="nx-shade nx-smoke-foot">
            {lead ? (
              <a className="nx-wrap" href={href(`/blog/${lead.slug}`)}>
                <h2>{lead.heading}</h2>
                {lead.about && <p>{lead.about}</p>}
                <span className="nx-button">{t('Read the story', '글 읽기')}</span>
              </a>
            ) : (
              <div className="nx-wrap">
                <button type="button" className="nx-button" onClick={() => window.location.reload()}>
                  {t('Try again', '다시 불러오기')}
                </button>
              </div>
            )}
          </div>
        )}
      </section>
      {status === 'loading' ? (
        <div className="nx-wait" />
      ) : (
        <>
          {others.length > 0 && <Tales stories={others} writeDay={writeDay} />}
          <Elsewhere />
        </>
      )}
    </>
  )
}
