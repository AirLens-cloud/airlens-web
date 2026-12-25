import type { CSSProperties } from 'react'
import type { ResolvedLocation } from '../../lib/location/resolveLocation'
import { MODEL_NAMES, writeAge, writeFromTo, writeValue, type Estimate } from '../lib/air'
import { useLang, useT, type Both } from '../lib/lang'
import { REACH_KM, stationsNear, useReadings, type Nearby } from '../lib/readings'
import Credit from '../scene/Credit'
import { loseFootage, media, PICTURES, usePicture, type PictureName } from '../scene/pictures'
import hillsCells from './pictures/hills-cells.webp'
import hillsFar from './pictures/hills-far.webp'
import plainCells from './pictures/plain-cells.webp'
import plainFar from './pictures/plain-far.webp'

/** The part of each landscape that is seen here, as 24 by 9 squares of one colour. */
const CELLS: Record<PictureName, string> = {
  seoul: media('seoul-cells-4885b76c.webp'),
  tokyo: media('tokyo-cells-99a06462.webp'),
  hills: hillsCells,
  plain: plainCells,
}

/** The middle of each landscape, more and more blurred from left to right. */
const FAR: Record<PictureName, string> = {
  seoul: media('seoul-far-958189c8.webp'),
  tokyo: media('tokyo-far-d6b21884.webp'),
  hills: hillsFar,
  plain: plainFar,
}

/** What the stations near the place read, or why there is nothing to say. */
function aboutStations(near: Nearby[] | 'loading' | 'none' | 'failed', city: Both | null): Both {
  if (near === 'loading') return ['Loading their readings…', '잰 값을 불러오는 중…']
  if (near === 'failed') {
    return ['Their readings could not be loaded.', '잰 값을 불러오지 못했습니다.']
  }
  if (near === 'none') {
    return [
      'For now we have no reading from any of them, so this part stays empty.',
      '지금은 들어오는 관측값이 없어 이 칸을 비워 둡니다.',
    ]
  }
  const [name, nameKo] = city ?? ['this place', '이곳']
  const count = near.length
  if (count === 0) {
    return [
      `We have no reading from any near ${name}, so this part stays empty. For now our readings come from South Korea only.`,
      `${nameKo} 가까이에서 들어온 값이 없어 이 칸을 비워 둡니다. 지금은 한국의 지점 값만 받고 있습니다.`,
    ]
  }
  const [read, readKo] = writeFromTo(near.map(({ pm25 }) => pm25))
  const [from, sameHour, sameHourKo] =
    count === 1
      ? ['a reading from one', '', '']
      : [`readings from ${count}`, ' in the same hour', '같은 시각에 ']
  return [
    `We have ${from} of them within ${REACH_KM}\u00a0km of ${name}: ${read}\u00a0µg/m³${sameHour}. Where there is no station nothing is measured. We do not mix this into the two values at the top.`,
    `${nameKo} ${REACH_KM}km 안에서는 ${count}곳의 값을 받고 있고, ${sameHourKo}잰 값은 ${readKo}\u00a0µg/m³입니다. 지점이 없는 자리에는 잰 값이 없습니다. 맨 위의 두 값에는 섞지 않습니다.`,
  ]
}

interface SourcesProps {
  location: ResolvedLocation
  city: Both | null
  /** The model analysis here, once there is one. */
  analysis: Estimate | null
  now: number
}

/** One landscape three times, each drawn only as well as its source knows it. */
export default function Sources({ location, city, analysis, now }: SourcesProps) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const readings = useReadings()
  const near = typeof readings === 'string' ? readings : stationsNear(readings, location)
  const stations = typeof near === 'string' ? [] : near

  const picture = usePicture(city?.[0])
  const { src, ridge } = PICTURES[picture]
  const loading = {
    // As the first screen asks for it, or it would be loaded twice.
    crossOrigin: 'anonymous',
    onError: () => void loseFootage(picture),
  } as const

  return (
    <section className="nx-wrap nx-section">
      <h2>{t('Where the number comes from', '이 숫자는 어디서 오나')}</h2>
      <p className="nx-lead">
        {t(
          'One view, drawn only as well as each source knows it.',
          '한 풍경을 세 가지 자료가 아는 만큼만 그렸습니다.',
        )}{' '}
        <Credit picture={picture} />
      </p>
      <ol className="nx-cut" style={{ '--ridge': ridge } as CSSProperties}>
        <li>
          <div className="nx-cut-view" aria-hidden="true">
            <img className="nx-cells" src={CELLS[picture]} alt="" {...loading} />
            {analysis && <b>{writeValue(analysis.pm25)}</b>}
          </div>
          <h3>{t(...MODEL_NAMES.analysis)}</h3>
          <p>
            {t(
              'One value for each 1° cell, roughly 100\u00a0km across. It covers the whole world, but a city and the hills beside it share one number.',
              '가로세로 1도, 약 100km 칸마다 값이 하나입니다. 전 세계를 덮는 대신 도시와 그 옆의 산이 같은 숫자를 씁니다.',
            )}
          </p>
          <p className="nx-cut-source">NOAA GEFS-Aerosols</p>
        </li>
        <li>
          <div className="nx-cut-view nx-cut-far" aria-hidden="true">
            <img src={FAR[picture]} alt="" {...loading} />
            <p>
              <span>{t('now', '지금')}</span>
              <span>{t('tomorrow', '내일')}</span>
            </p>
          </div>
          <h3>{t(...MODEL_NAMES.forecast)}</h3>
          <p>
            {t(
              'Every hour of today and tomorrow, for each city. The further out it looks, the harder it is to get right.',
              '도시마다 오늘과 내일을 한 시간 간격으로 내다봅니다. 먼 시각일수록 맞히기 어렵습니다.',
            )}
          </p>
          <p className="nx-cut-source">{t('CAMS, through Open-Meteo', 'CAMS(Open-Meteo 경유)')}</p>
        </li>
        <li>
          <div className="nx-cut-view" aria-hidden="true">
            <img src={src} alt="" {...loading} />
            <svg>
              <mask id="nx-stations">
                <rect width="100%" height="100%" fill="#fff" />
                {stations.map(({ east, north }, i) => (
                  <circle key={i} cx={`${50 + east * 45}%`} cy={`${50 - north * 45}%`} r="10" />
                ))}
              </mask>
              <rect width="100%" height="100%" mask="url(#nx-stations)" />
            </svg>
          </div>
          <h3>{t('Stations on the ground', '땅 위의 관측 지점')}</h3>
          <p>
            {t(
              'Instruments that measure the air where they stand.',
              '서 있는 자리의 공기를 직접 잽니다.',
            )}{' '}
            {t(...aboutStations(near, city))}
          </p>
          <p className="nx-cut-source">
            {t('AirKorea, through OpenAQ', '에어코리아(OpenAQ 경유)')}
            {typeof readings !== 'string' &&
              stations.length > 0 &&
              `, ${writeAge(now - readings.hourMs, lang)}`}
          </p>
        </li>
      </ol>
    </section>
  )
}
