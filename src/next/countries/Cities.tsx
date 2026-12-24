import { useId, type CSSProperties } from 'react'
import { useNow } from '../../hooks/useNow'
import {
  analysisAt,
  known,
  LEVEL_NAMES,
  MODEL_NAMES,
  OFF,
  writeAge,
  writeValue,
  type Estimates,
  type Model,
} from '../lib/air'
import { useAnalysis } from '../lib/analysis'
import { dayOf } from '../lib/askedCity'
import { forecastFor, useForecast } from '../lib/forecast'
import { useLang, useT, type Both } from '../lib/lang'
import { cityName } from '../lib/place'
import { scaleFor } from '../lib/scale'
import { href } from '../routes'
import './table.css'
import './cities.css'

/** The one that leads (DESIGN.md §9-1-8) comes first. */
const MODELS: Model[] = ['analysis', 'forecast']

/** How far along the scale the highest value stands: its ring needs the rest. */
const HIGHEST = 0.96

const NO_CITY: Both = [
  'We do not follow a city here yet, but the model has a value for any place.',
  '이 나라에는 아직 살피는 도시가 없지만, 모델 값은 어느 곳에나 있습니다.',
]
const LOST: Both = [
  'We could not load the values of the cities in this country.',
  '이 나라 도시들의 값을 불러오지 못했습니다.',
]

/** Off the scale is above all that is on it. */
const valueOf = (said: Estimates[Model]) =>
  said === 'beyond-scale' ? Infinity : known(said)?.pm25

const rank = ({ analysis, forecast }: Estimates) => valueOf(analysis) ?? valueOf(forecast) ?? Infinity

interface CitiesProps {
  code: string
  /** We have its years: this is not all there is to say. */
  known: boolean
}

/** The newest values of the cities that we follow in a country, from both models. */
export default function Cities({ code, known: isKnown }: CitiesProps) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const id = useId()
  const now = useNow()
  const frame = useAnalysis()
  const forecast = useForecast()

  const rows =
    typeof forecast === 'string'
      ? []
      : forecast.cities
          .filter(({ country_code }) => country_code === code)
          .map((city) => ({
            city,
            said: {
              analysis: analysisAt(frame, city, now),
              forecast: forecastFor(forecast, city, now),
            },
          }))
          .sort((a, b) => rank(a.said) - rank(b.said))

  // With one of the two alone the order would change when the other comes.
  if (forecast === 'loading' || (frame === 'loading' && rows.length > 0)) {
    return <section className="nx-section nx-wait" />
  }

  if (rows.every(({ said }) => MODELS.every((model) => valueOf(said[model]) === undefined))) {
    if (!isKnown) return null
    return (
      <section className="nx-wrap nx-section nx-cities">
        <div className="nx-section-head">
          <h2>{t('The air now is on the map', '지금 공기는 지도에 있습니다')}</h2>
          <p className="nx-lead">
            {t(...(forecast === 'failed' || rows.length > 0 ? LOST : NO_CITY))}
          </p>
        </div>
        <a className="nx-button" href={href('/globe')}>
          {t('Open the map', '지도 열기')}
        </a>
      </section>
    )
  }

  const [only, ...others] = rows.map(({ city }) => cityName(city.name))
  const estimates = rows.map(({ said }) => MODELS.map((model) => known(said[model])))
  const shown = estimates.flat().filter((one) => one !== null)
  const { top, levels } = scaleFor(Math.max(0, ...shown.map(({ pm25 }) => pm25)), HIGHEST)
  /** A forecast covers two days, and can run out. */
  const hour = rows.map(({ said }) => known(said.forecast)).find((one) => one !== null)

  return (
    <section className="nx-wrap nx-section nx-cities">
      <div className="nx-section-head">
        <h2 id={id}>
          {others.length > 0
            ? t('The air in this country’s cities now', '지금 이 나라 도시들의 공기')
            : t(`The air in ${only[0]} now`, `지금 ${only[1]}의 공기`)}
        </h2>
        <p className="nx-lead">
          {estimates.some((both) => both.every((one) => one !== null))
            ? t(
                'These are the newest values of two models, not yearly averages. The longer the line between them, the less the two agree.',
                '연평균이 아니라 두 모델의 가장 새 값입니다. 둘을 잇는 선이 길수록 두 값의 차이가 큽니다.',
              )
            : t(
                'These are the newest values, not yearly averages.',
                '연평균이 아니라 가장 새 값입니다.',
              )}{' '}
          {t('Pick a city to open its day.', '도시를 누르면 그곳의 오늘이 열립니다.')}
        </p>
      </div>
      <div
        className="nx-table"
        role="table"
        aria-labelledby={id}
        style={
          {
            // A line where each level begins.
            '--lines': levels
              .slice(1)
              .map(({ from }) => `${(from / top) * 100}%`)
              .map(
                (at) =>
                  `linear-gradient(90deg, #0000 ${at}, var(--nx-paper-line) ${at} calc(${at} + 1px), #0000 0)`,
              )
              .join(),
          } as CSSProperties
        }
      >
        <div role="row">
          <span role="columnheader">
            <span className="nx-spoken">{t('City', '도시')}</span>
            <span aria-hidden="true">PM2.5, µg/m³</span>
          </span>
          <span className="nx-table-way" aria-hidden="true">
            {levels.map(({ level, name, from, to }) => (
              <span
                key={level}
                className="nx-cities-level"
                style={{ '--at': from / top, '--wide': (to - from) / top } as CSSProperties}
              >
                <span>{t(...name)}</span>
              </span>
            ))}
          </span>
          {MODELS.map((model) => (
            <span key={model} role="columnheader">
              <i data-model={model} />
              {t(...MODEL_NAMES[model])}
              <span className="nx-spoken">, µg/m³</span>
            </span>
          ))}
        </div>
        {rows.map(({ city, said }) => {
          const drawn = MODELS.map((model) => ({ model, at: known(said[model])?.pm25 }))
          const [to = 0, from = to] = drawn.flatMap(({ at }) => (at === undefined ? [] : at / top))
          return (
            <div key={city.name} role="row">
              <span role="rowheader">
                <a href={dayOf(city)}>{t(...cityName(city.name))}</a>
              </span>
              <span
                className="nx-table-way"
                aria-hidden="true"
                style={{ '--from': from, '--to': to } as CSSProperties}
              >
                {drawn.map(
                  ({ model, at }) =>
                    at !== undefined && (
                      <i
                        key={model}
                        data-model={model}
                        style={{ '--at': at / top } as CSSProperties}
                      />
                    ),
                )}
              </span>
              {MODELS.map((model) => {
                const value = known(said[model])
                return (
                  <span key={model} role="cell">
                    {value ? (
                      <>
                        {writeValue(value.pm25)}
                        {/* To the eye, the lines say this. */}
                        <span className="nx-spoken">, {t(...LEVEL_NAMES[value.tier])}</span>
                      </>
                    ) : said[model] === 'beyond-scale' ? (
                      t(...OFF)
                    ) : (
                      <>
                        <span aria-hidden="true">–</span>
                        <span className="nx-spoken">{t('no value', '값 없음')}</span>
                      </>
                    )}
                  </span>
                )
              })}
            </div>
          )
        })}
      </div>
      <p className="nx-country-source">
        {typeof frame === 'string'
          ? t('The model analysis could not be loaded.', '모델 분석은 불러오지 못했습니다.')
          : t(
              `The model analysis is from ${writeAge(now - frame.ms, lang)}.`,
              `모델 분석은 ${writeAge(now - frame.ms, lang)} 값입니다.`,
            )}{' '}
        {!hour
          ? t(
              'The city forecast has no value for this hour.',
              '도시 예보에는 지금 시각의 값이 없습니다.',
            )
          : hour.ageMs === null
            ? t(
                'The city forecast is for this hour, but does not say when it was made.',
                '도시 예보는 지금 시각의 값이지만 언제 계산했는지 나와 있지 않습니다.',
              )
            : t(
                `The city forecast is for this hour, and was made ${writeAge(hour.ageMs, lang)}.`,
                `도시 예보는 ${writeAge(hour.ageMs, lang)}에 계산한 지금 시각의 값입니다.`,
              )}{' '}
        {shown.some(({ stale }) => stale) &&
          t(
            'Some of these values are old. The air may be different now. ',
            '오래된 값이 있습니다. 지금 공기와 다를 수 있습니다. ',
          )}
        {t(
          'Neither model gives a range or a quality score. Each value of the analysis covers a cell of 1°, roughly 100 km across, so cities near each other can have the same one.',
          '두 모델 모두 값의 범위나 품질 점수를 주지 않습니다. 모델 분석은 값 하나가 가로세로 1도, 약 100km 칸을 대표해서 가까운 도시끼리는 값이 같을 수 있습니다.',
        )}
      </p>
    </section>
  )
}
