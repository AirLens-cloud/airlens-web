import { MODEL_NAMES } from '../lib/air'
import { useT } from '../lib/lang'
import type { Story } from '../lib/stories'
import Told from '../place/Told'
import { href } from '../routes'
import AirNote from './AirNote'
import Pane from './Pane'
import { useHere } from './useHere'
import { useRead } from './useRead'

interface TalesProps {
  stories: Story[]
  writeDay: (ms: number) => string
}

/** Stories in a list, and next to it the air at the place that the open one is about. */
export default function Tales({ stories, writeDay }: TalesProps) {
  const t = useT()
  const hereOf = useHere()
  const { list, view, open } = useRead()
  const rows = stories.map((story) => ({ story, here: hereOf(story.slug) }))
  // Another language may have fewer of them.
  const at = Math.min(open, rows.length - 1)

  const air = rows.flatMap(({ here }) => here ?? [])

  return (
    <section id="ours" className="nx-wrap nx-section nx-tales">
      <div className="nx-section-head">
        <h2>{t('The rest, each under its own sky', '나머지 글, 저마다 다른 하늘 아래')}</h2>
        <p className="nx-lead">
          {t(
            'The view that goes with a story is drawn from the latest PM2.5 at its place, not from the day it was written.',
            '글에 딸린 풍경은 그곳의 가장 최근 PM2.5로 그립니다. 글을 쓴 날의 값이 아닙니다.',
          )}
        </p>
      </div>
      <div className="nx-tales-both">
        <Pane ref={view} here={rows[at].here} />
        <ul ref={list} className="nx-tales-list">
          {rows.map(({ story: { slug, heading, about, publishedMs }, here }, i) => (
            <li key={slug} data-open={i === at || undefined}>
              <h3>
                <a href={href(`/blog/${slug}`)}>{heading}</a>
              </h3>
              {about && <p>{about}</p>}
              <p className="nx-tales-foot">
                {!Number.isNaN(publishedMs) && (
                  <time dateTime={new Date(publishedMs).toISOString()}>{writeDay(publishedMs)}</time>
                )}
                {here && (
                  <span>
                    {t('Latest PM2.5 for ', '')}
                    {here.day ? <a href={here.day}>{t(...here.name)}</a> : t(...here.name)}
                    {t('', '의 최근 PM2.5')}
                  </span>
                )}
                {here && (
                  <span className="nx-tales-values">
                    {here.models.map((model) => (
                      <span key={model}>
                        <b>
                          <Told said={here.said[model]} />
                        </b>{' '}
                        {t(...MODEL_NAMES[model])}
                      </span>
                    ))}
                  </span>
                )}
              </p>
              <p className="nx-tales-foot">
                {here
                  ? t(...here.note)
                  : t(
                      'We have no place for this story, so its sky stays covered.',
                      '이어 줄 곳이 없는 글이라 하늘을 덮어 두었습니다.',
                    )}
              </p>
            </li>
          ))}
        </ul>
      </div>
      {air.length > 0 && <AirNote air={air} />}
    </section>
  )
}
