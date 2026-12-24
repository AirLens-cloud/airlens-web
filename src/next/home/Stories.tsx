import { useT } from '../lib/lang'
import { useStories } from '../lib/stories'
import { href } from '../routes'
import desk from './pictures/desk.webp'

const SHOWN = 3

/** The last stories, the newest one large. */
export default function Stories() {
  const t = useT()
  const { stories, why, writeDay } = useStories()

  return (
    <section className="nx-wrap nx-section">
      <h2>{t('Latest stories', '최근 글')}</h2>
      {stories.length > 0 ? (
        <ul className="nx-stories">
          {stories.slice(0, SHOWN).map(({ slug, heading, about, publishedMs }, i) => (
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
                  <time dateTime={new Date(publishedMs).toISOString()}>{writeDay(publishedMs)}</time>
                )}
                {i === 0 && <span>{t('AI-made picture', 'AI로 만든 그림')}</span>}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="nx-lead">{t(...why)}</p>
      )}
    </section>
  )
}
