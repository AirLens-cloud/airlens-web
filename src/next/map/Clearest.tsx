import { memo } from 'react'
import { useNow } from '../../hooks/useNow'
import { useResolvedLocation } from '../../hooks/useResolvedLocation'
import type { WeatherCity } from '../../lib/cityCatalog'
import { staleAt } from '../../lib/reading/resolvePrimaryReading'
import {
  analysisAt,
  known,
  LEVEL_ENDS,
  LEVEL_NAMES,
  MODEL_NAMES,
  OFF,
  OLD,
  writeAge,
  writeValue,
} from '../lib/air'
import type { Frame } from '../lib/analysis'
import { dayOf } from '../lib/askedCity'
import { useLang, useT, type Both } from '../lib/lang'
import { cityName } from '../lib/place'
import { href } from '../routes'
import { ownOf } from './cities'
import { Piece } from './Legend'
import './clearest.css'

interface ClearestProps {
  frame: Frame
  /** `null` while they load. */
  cities: WeatherCity[] | null
  /** The haze on the map drifts with the wind. */
  drifts: boolean
}

/** The cities by how clear their air is, and the same ground under each level of it. While
    the hours go by above it, it stays as it is. */
export default memo(function Clearest({ frame, cities, drifts }: ClearestProps) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const now = useNow()
  const { location } = useResolvedLocation()

  if (!cities) return <section className="nx-section nx-wait" />

  const own = ownOf(cities, location)
  /** Where they said that they are is nearer to them than the middle of the city. */
  const placed = location?.source !== 'default'

  const read = cities
    .map((city) => ({ city, said: analysisAt(frame, city === own ? location! : city, now) }))
    // The model does not reach the poles.
    .filter(({ said }) => said !== 'too-far')
    // Off the scale is above all that is on it.
    .map(({ city, said }) => ({ city, pm25: known(said)?.pm25 ?? Infinity }))
    .sort((a, b) => a.pm25 - b.pm25)
  const levels = LEVEL_ENDS.map(([level, end], i) => {
    const above = i ? LEVEL_ENDS[i - 1][1] : -1
    return { level, end, above, all: read.filter(({ pm25 }) => pm25 > above && pm25 <= end) }
  }).filter(({ all }) => all.length > 0)
  const good = levels.find(({ level }) => level === 'good')?.all.length ?? 0
  const age = now - frame.ms

  const range = (above: number, end: number): Both =>
    above < 0
      ? [`${end} or less`, `${end} 이하`]
      : end === Infinity
        ? [`above ${above}`, `${above} 초과`]
        : [`up to ${end}`, `${end}까지`]

  return (
    <section className="nx-section nx-wrap">
      {read.length > 0 && (
        <>
          <div className="nx-section-head">
            <h2>
              {t(
                `The model rates ${good} of ${read.length} cities good`,
                `모델은 ${read.length}개 도시 가운데 ${good}곳을 ‘좋음’으로 봅니다`,
              )}
            </h2>
            <p className="nx-lead">
              {t(
                'The newest model analysis in µg/m³, clearest first. Each picture shows the same ground at the top of its level. Pick a city to open its day.',
                '가장 새 모델 분석(µg/m³)을 맑은 순서로 늘어놓았습니다. 왼쪽 그림은 같은 땅을 그 등급의 끝 값으로 덮은 모습입니다. 도시를 누르면 그곳의 오늘이 열립니다.',
              )}
            </p>
          </div>
          <div className="nx-clear">
            {levels.map(({ level, end, above, all }) => (
              <div key={level}>
                <Piece pm25={end} />
                <div>
                  <h3 className="nx-level" data-level={level}>
                    {t(...LEVEL_NAMES[level])}
                  </h3>
                  <p>
                    {t(all.length === 1 ? '1 city' : `${all.length} cities`, `${all.length}곳`)},{' '}
                    {t(...range(above, end))}
                  </p>
                </div>
                <ul>
                  {all.map(({ city, pm25 }) => (
                    <li key={`${city.name} ${city.countryCode}`}>
                      <a href={city === own && placed ? href('/today') : dayOf(city)}>
                        {t(...cityName(city.name))}{' '}
                        <b>{pm25 === Infinity ? t(...OFF) : writeValue(pm25)}</b>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}
      <p className="nx-clear-about">
        {t(...MODEL_NAMES.analysis)}, {writeAge(age, lang)}. {staleAt(false, age) && `${t(...OLD)} `}
        {t(
          'Each value covers a cell of 1°, roughly 100 km across, so it cannot tell one street from another. The model counts sea salt and desert dust too, which is why windy oceans look hazy.',
          '값 하나가 가로세로 1도, 약 100km 칸을 대표해서 동네마다 다른 공기는 구별하지 못합니다. 모델은 바다 소금과 사막 먼지도 함께 셉니다. 바람이 센 바다가 뿌연 까닭입니다.',
        )}
        {drifts &&
          t(
            ' The streaks in the haze go with the wind near the ground (NOAA GFS), but much faster. Hours too far from the time of that wind have none.',
            ' 뿌연 공기의 결은 땅 가까이 부는 바람(NOAA GFS)을 따라가고, 실제보다 훨씬 빠릅니다. 그 바람과 시각이 많이 다른 때에는 결을 넣지 않습니다.',
          )}
        {t(
          ' A fire is heat that a satellite saw: burning fields, volcanoes and gas flares count too.',
          ' 불은 위성이 잡은 열입니다. 논밭 태우기와 화산, 가스 불꽃도 들어 있습니다.',
        )}
      </p>
    </section>
  )
})
