import { useNow } from '../../hooks/useNow'
import { analysisAt, known, MODEL_NAMES } from '../lib/air'
import { useAnalysis } from '../lib/analysis'
import { dayOf } from '../lib/askedCity'
import { forecastFor, useForecast } from '../lib/forecast'
import { useT } from '../lib/lang'
import type { Story } from '../lib/stories'
import { writeTimes } from '../lib/times'
import Told from '../place/Told'
import { href } from '../routes'
import Pane, { type Here } from './Pane'
import { PLACES } from './places'
import { useRead } from './useRead'

interface TalesProps {
  stories: Story[]
  writeDay: (ms: number) => string
}

/** Stories in a list, and next to it the air at the place that the open one is about. */
export default function Tales({ stories, writeDay }: TalesProps) {
  const t = useT()
  const now = useNow()
  const frame = useAnalysis()
  const forecast = useForecast()
  const { list, view, open } = useRead()

  const rows = stories.map((story): { story: Story; here?: Here } => {
    const place = PLACES[story.slug]
    if (!place) return { story }
    const city =
      typeof forecast !== 'string' && forecast.cities.find(({ name }) => name === place.name[0])
    return {
      story,
      here: {
        place,
        said: {
          analysis: analysisAt(frame, place, now),
          forecast:
            typeof forecast === 'string' ? forecast : city ? forecastFor(forecast, city, now) : 'failed',
        },
        models: place.followed ? ['analysis', 'forecast'] : ['analysis'],
      },
    }
  })
  const air = rows.flatMap(({ here }) => here ?? [])
  const hours = air.map(({ said }) => known(said.forecast))
  const isOld = air.some(({ said, models }) => models.some((model) => known(said[model])?.stale))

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
        {/* Another language may have fewer of them. */}
        <Pane ref={view} here={rows[Math.min(open, rows.length - 1)].here} />
        <ul ref={list} className="nx-tales-list">
          {rows.map(({ story: { slug, heading, about, publishedMs }, here }, i) => (
            <li key={slug} data-open={i === open || undefined}>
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
                    {here.place.followed ? (
                      <a href={dayOf({ name: here.place.name[0] })}>{t(...here.place.name)}</a>
                    ) : (
                      t(...here.place.name)
                    )}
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
              {here && <p className="nx-tales-foot">{t(...here.place.note)}</p>}
            </li>
          ))}
        </ul>
      </div>
      {air.length > 0 && (frame === 'loading' || forecast === 'loading') && <div className="nx-wait" />}
      {air.length > 0 && frame !== 'loading' && forecast !== 'loading' && (
        <p>
          {t('Values are in µg/m³. ', '단위는 µg/m³입니다. ')}
          {t(...writeTimes(frame, hours.find((hour) => hour), now))}{' '}
          {isOld &&
            t(
              'Some of these values are old. The air may be different now. ',
              '오래된 값이 있습니다. 지금 공기와 다를 수 있습니다. ',
            )}
          {t(
            'Neither model gives a range or a quality score. Each value of the analysis covers a cell of 1°, roughly 100 km across.',
            '두 모델 모두 값의 범위나 품질 점수를 주지 않습니다. 모델 분석은 값 하나가 가로세로 1도, 약 100km 칸을 대표합니다.',
          )}
        </p>
      )}
    </section>
  )
}
