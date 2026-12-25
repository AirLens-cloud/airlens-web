import { useNow } from '../../hooks/useNow'
import {
  analysisAt,
  HOUR_MS,
  known,
  MODEL_NAMES,
  type Estimate,
  type Silence,
} from '../lib/air'
import { useAnalysis } from '../lib/analysis'
import { dayOf } from '../lib/askedCity'
import { forecastFor, useForecast } from '../lib/forecast'
import { useT } from '../lib/lang'
import type { Story } from '../lib/stories'
import { writeTimes } from '../lib/times'
import Told from '../place/Told'
import { href } from '../routes'
import Pane, { type Here } from './Pane'
import { PLACES, type Place } from './places'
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

  function forecastAt({ name, followed }: Place): Estimate | Silence {
    if (!followed) return 'failed'
    if (typeof forecast === 'string') return forecast
    const city = forecast.cities.find((one) => one.name === name[0])
    return city ? forecastFor(forecast, city, now) : 'no-hour'
  }
  const rows = stories.map((story): { story: Story; here?: Here } => {
    const place = PLACES[story.slug]
    if (!place) return { story }
    return {
      story,
      here: {
        place,
        said: { analysis: analysisAt(frame, place, now), forecast: forecastAt(place) },
        models: place.followed ? ['analysis', 'forecast'] : ['analysis'],
      },
    }
  })
  // Another language may have fewer of them.
  const at = Math.min(open, rows.length - 1)

  const air = rows.flatMap(({ here }) => here ?? [])
  const told = air.flatMap(({ said, models }) => models.map((model) => said[model]))
  const waits = told.includes('loading')
  const isOld = told.some((said) => known(said)?.stale)
  const hours = air.filter(({ place }) => place.followed).map(({ said }) => known(said.forecast))
  const hour =
    hours.length === 0
      ? undefined
      : forecast === 'failed'
        ? forecast
        : (hours.find((one) => one !== null) ?? null)
  // Until the values are in, this only takes up the room of what it says on most days. Else it
  // would push down what is below it.
  const times = waits
    ? writeTimes({ ms: now - 12 * HOUR_MS }, hours.length === 0 ? undefined : { ageMs: 3 * HOUR_MS }, now)
    : writeTimes(frame, hour, now)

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
              <p className="nx-tales-foot">
                {here
                  ? t(...here.place.note)
                  : t(
                      'We have no place for this story, so its sky stays covered.',
                      '이어 줄 곳이 없는 글이라 하늘을 덮어 두었습니다.',
                    )}
              </p>
            </li>
          ))}
        </ul>
      </div>
      {air.length > 0 && (
        <p data-covered={waits || undefined}>
          {t('Values are in µg/m³. ', '단위는 µg/m³입니다. ')}
          {t(...times)}{' '}
          {isOld &&
            t(
              'Some of these values are old. The air may be different now. ',
              '오래된 값이 있습니다. 지금 공기와 다를 수 있습니다. ',
            )}
          {t(
            'The values come without a range or a quality score. Each value of the analysis covers a cell of 1°, roughly 100 km across.',
            '값의 범위나 품질 점수는 없습니다. 모델 분석은 값 하나가 가로세로 1도, 약 100km 칸을 대표합니다.',
          )}
        </p>
      )}
      {!waits && air.length > 0 && (frame === 'failed' || hour === 'failed') && (
        <button type="button" className="nx-button" onClick={() => window.location.reload()}>
          {t('Try again', '다시 불러오기')}
        </button>
      )}
    </section>
  )
}
