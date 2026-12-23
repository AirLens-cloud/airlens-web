import type { CSSProperties, ReactNode } from 'react'
import { useForecastBand } from '../../hooks/useForecastBand'
import type { ResolvedLocation } from '../../lib/location/resolveLocation'
import { tierFromPm25 } from '../../lib/reading/tier'
import {
  gap,
  known,
  LEVEL_ENDS,
  LEVEL_NAMES,
  writeAge,
  writeFromTo,
  type Estimates,
  type Model,
} from '../lib/air'
import { clocksIn, type DayAhead } from '../lib/dayAhead'
import { useLang, useT, type Both } from '../lib/lang'
import { cityName, whereIs } from '../lib/place'
import { REACH_KM, stationsNear, useReadings } from '../lib/readings'
import { useSource, WHY_SILENT } from '../lib/useSource'
import { rangesAhead } from './ranges'
import './scale.css'

/** The scale goes up to here at least (µg/m³), or a small difference would look big. */
const LEAST = 60

/** How far along the scale the highest value stands. Its number needs the rest. */
const HIGHEST = 0.7

/** A level that begins further along than this has no room for its line and number. */
const LAST = 0.94

const at = (value: number) => ({ '--at': value }) as CSSProperties

/** How far the two models agree, where both have a value for now. */
function aboutModels({ analysis, forecast }: Estimates, city: Both | null): Both {
  const [where, whereKo] = whereIs(city)
  const [first, second] = [known(analysis), known(forecast)].filter((said) => said && !said.stale)
  if (!first) {
    return [
      `Neither model has a fresh value for the air ${where}, so we give no advice.`,
      `두 모델 모두 ${whereKo}의 새 값이 없어 조언을 드리지 않습니다.`,
    ]
  }
  if (!second) {
    return [
      `Only one of the two models has a fresh value for the air ${where}, so they cannot be compared.`,
      `두 모델 중 하나에만 ${whereKo}의 새 값이 있어 서로 견줄 수 없습니다.`,
    ]
  }
  const { diff, agree } = gap(first.pm25, second.pm25)
  if (agree) {
    return [
      `Two models describe the air ${where}, and they are within 5 of each other. That is agreement, not proof.`,
      `${whereKo}의 공기를 두 모델이 설명하고, 둘의 차이는 5 이하입니다. 비슷하다는 뜻이지 맞다는 증명은 아닙니다.`,
    ]
  }
  const apart = Math.round(diff)
  return [
    `Two models describe the air ${where}, and they are ${apart} apart. We show both instead of averaging them.`,
    `${whereKo}의 공기를 두 모델이 설명하고, 둘은 ${apart}만큼 다릅니다. 평균 내지 않고 둘 다 보여 줍니다.`,
  ]
}

interface RowProps {
  name: string
  about: string
  children: ReactNode
}

/** Where values come from, and the values where they belong on the scale. */
function Row({ name, about, children }: RowProps) {
  return (
    <div>
      <dt>
        {name} <small>{about}</small>
      </dt>
      <dd>{children}</dd>
    </div>
  )
}

/** The values in numbers, to the right of what is drawn for them. */
function Numbers({ values }: { values: number[] }) {
  const t = useT()
  const high = Math.max(...values)
  const levels = [Math.min(...values), high].map((value) => t(...LEVEL_NAMES[tierFromPm25(value)]))
  return (
    <b style={at(high)}>
      {t(...writeFromTo(values))}
      {/* The lines of the levels say this to the eye. */}
      <span>, {[...new Set(levels)].join(t(' to ', '~'))}</span>
    </b>
  )
}

function ModelRow({ model, said, city }: { model: Model; said: Estimates[Model]; city: Both | null }) {
  const [name, about] = useSource(model, said, city)
  const estimate = known(said)
  return (
    <Row name={name} about={about}>
      {estimate && (
        <>
          <i className="nx-scale-mark" data-model={model} style={at(estimate.pm25)} />
          <Numbers values={[estimate.pm25]} />
        </>
      )}
    </Row>
  )
}

interface ScaleProps {
  location: ResolvedLocation
  city: Both | null
  said: Estimates
  ahead: Pick<DayAhead, 'timeZone'> | null
  now: number
}

/** Everything we have on the air here on one scale, to see how far it goes together. */
export default function Scale({ location, city, said, ahead, now }: ScaleProps) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const readings = useReadings()
  const stations =
    typeof readings === 'string'
      ? []
      : stationsNear(readings, location).map(({ pm25 }) => pm25)
  const { status, response } = useForecastBand()
  const rangeCity = known(said.forecast)?.city
  const ranges = response && rangeCity ? rangesAhead(response, rangeCity, now) : []
  const hits = Math.min(...ranges.map((range) => range.hits ?? 0))
  const made = response && writeAge(now - Date.parse(response.generated_at), lang)

  const highest = Math.max(
    0,
    ...[said.analysis, said.forecast].map((model) => known(model)?.pm25 ?? 0),
    ...stations,
    ...ranges.map(({ high }) => high),
  )
  const top = Math.max(LEAST, highest / HIGHEST)
  const levels = LEVEL_ENDS.map(([level, end], i) => ({
    level,
    from: LEVEL_ENDS[i - 1]?.[1] ?? 0,
    end,
  })).filter(({ from }) => from < top * LAST)

  /** "Forecast range for Seoul, tomorrow 09:00", in the time of the place. */
  const aboutRange = (ms: number) => {
    const [en, ko] = cityName(rangeCity ?? '')
    const what =
      rangeCity === city?.[0]
        ? t('Forecast range', '예측 범위')
        : t(`Forecast range for ${en}`, `${ko} 예측 범위`)
    if (!ahead) return what
    const { clock, tomorrow } = clocksIn(ahead.timeZone, now)(ms)
    return `${what}, ${tomorrow ? t('tomorrow ', '내일 ') : ''}${clock}`
  }

  return (
    <section className="nx-wrap nx-section">
      <div className="nx-scale-head">
        <h2>{t('Every value on one scale', '모든 값을 한 눈금에')}</h2>
        <p className="nx-lead">{t(...aboutModels(said, city))}</p>
      </div>
      <div className="nx-scale" style={{ '--top': top } as CSSProperties}>
        <div className="nx-scale-levels" aria-hidden="true">
          {levels.map(({ level, from, end }, i) => (
            <div
              key={level}
              style={{ '--from': from, '--to': levels[i + 1]?.from ?? top } as CSSProperties}
            >
              <p>
                <span>
                  {level === 'usg' ? t('Sensitive', '민감군 주의') : t(...LEVEL_NAMES[level])}
                </span>
              </p>
              {i < levels.length - 1 && (
                <p>
                  <span>{end}</span>
                </p>
              )}
            </div>
          ))}
        </div>
        <dl>
          <ModelRow model="analysis" said={said.analysis} city={city} />
          <ModelRow model="forecast" said={said.forecast} city={city} />
          <Row
            name={t('Stations', '관측 지점')}
            about={
              typeof readings === 'string'
                ? t(...WHY_SILENT[readings])
                : stations.length > 0
                  ? t(
                      `${stations.length} within ${REACH_KM} km, ${writeAge(now - readings.hourMs, lang)}`,
                      `${REACH_KM}km 안 ${stations.length}곳, ${writeAge(now - readings.hourMs, lang)}`,
                    )
                  : t(`Within ${REACH_KM} km`, `${REACH_KM}km 안`)
            }
          >
            {stations.length > 0 ? (
              <>
                {stations.map((pm25, i) => (
                  // Up and down it says nothing: it only keeps them apart.
                  <i
                    key={i}
                    className="nx-scale-station"
                    style={{ '--at': pm25, '--aside': ((24 + i * 37) % 49) / 48 } as CSSProperties}
                  />
                ))}
                <Numbers values={stations} />
              </>
            ) : (
              typeof readings !== 'string' && (
                <p>{t('None that we can show yet', '아직 보여 드릴 수 있는 값이 없습니다')}</p>
              )
            )}
          </Row>
          {ranges.map(({ ms, hours, low, high, middle }) => (
            <Row
              key={ms}
              name={t(hours === 1 ? 'In 1 hour' : `In ${hours} hours`, `${hours}시간 뒤`)}
              about={aboutRange(ms)}
            >
              <i
                className="nx-scale-range"
                style={{ '--at': low, '--to': high } as CSSProperties}
              />
              {middle !== null && <i className="nx-scale-middle" style={at(middle)} />}
              <Numbers values={[low, high]} />
            </Row>
          ))}
          {ranges.length === 0 && (
            <Row
              name={t('Later', '앞으로')}
              about={
                status === 'loading'
                  ? t(...WHY_SILENT.loading)
                  : status === 'error'
                    ? t(...WHY_SILENT.failed)
                    : t('Forecast range', '예측 범위')
              }
            >
              {response && <p>{t('None for this place now', '지금은 이곳의 범위가 없습니다')}</p>}
            </Row>
          )}
        </dl>
      </div>
      <p className="nx-scale-notes">
        {t('PM2.5 in µg/m³.', 'PM2.5, 단위 µg/m³.')}
        {stations.length > 0 &&
          t(' The stations come through OpenAQ.', ' 관측 지점 값은 OpenAQ에서 받습니다.')}
        {ranges.length > 0 && (
          <>
            {t(
              ` The yellow ranges are our own forecast, made ${made}, of what the middle one of the city’s stations will read. The dark line is our best guess. `,
              ` 노란 범위는 도시 관측 지점들의 가운뎃값을 ${made}에 직접 예측한 것이고, 짙은 선이 가장 그럴듯한 값입니다. `,
            )}
            {hits > 0
              ? t(
                  `Tested on past days, that value was inside about ${hits} times in 10.`,
                  `지난 날짜로 시험했을 때 10번 중 ${hits}번쯤 이 범위 안에 들었습니다.`,
                )
              : t(
                  'How often it is right has not been tested enough yet.',
                  '얼마나 자주 맞는지는 아직 충분히 시험하지 못했습니다.',
                )}
          </>
        )}
      </p>
    </section>
  )
}
