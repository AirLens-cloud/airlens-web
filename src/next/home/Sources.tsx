import type { CSSProperties } from 'react'
import { useCachedResource } from '../../hooks/useCachedResource'
import { FEED_CACHE_TTL_MS } from '../../lib/config/feeds'
import type { ResolvedLocation } from '../../lib/location/resolveLocation'
import { MODEL_NAMES, writeAge, writeValue, type Estimate } from '../lib/air'
import { useLang, useT, type Both } from '../lib/lang'
import { pictureFor, PICTURES, type PictureName } from '../scene/pictures'
import hillsCells from './pictures/hills-cells.webp'
import hillsFar from './pictures/hills-far.webp'
import plainCells from './pictures/plain-cells.webp'
import plainFar from './pictures/plain-far.webp'
import { fetchReadings, REACH_KM, stationsNear, type Nearby, type Readings } from './readings'

/** The part of each landscape that is seen here, as 24 by 9 squares of one colour. */
const CELLS: Record<PictureName, string> = { hills: hillsCells, plain: plainCells }

/** The middle of each landscape, more and more blurred from left to right. */
const FAR: Record<PictureName, string> = { hills: hillsFar, plain: plainFar }

/** What the stations near the place read, or why there is nothing to say. */
function aboutStations(near: Nearby[] | 'loading' | 'failed', city: Both | null): Both {
  if (near === 'loading') return ['Loading their readings…', '잰 값을 불러오는 중…']
  if (near === 'failed') {
    return ['Their readings could not be loaded.', '잰 값을 불러오지 못했습니다.']
  }
  const count = near.length
  if (count === 0) {
    const [name, nameKo] = city ?? ['this place', '이곳']
    return [
      `We have no reading from any near ${name}, so this part stays empty.`,
      `${nameKo} 가까이에서 들어온 값이 없어 이 칸을 비워 둡니다.`,
    ]
  }
  const values = near.map(({ pm25 }) => pm25)
  const low = writeValue(Math.min(...values))
  const high = writeValue(Math.max(...values))
  const here: Both = [
    `${city ? `${city[0]} has` : 'There are'} ${count} of them within ${REACH_KM}\u00a0km`,
    `${city ? `${city[1]}에는` : '여기서는'} ${REACH_KM}km 안에 ${count}곳이 있고`,
  ]
  const apart = ['We do not mix them into the two values at the top.', '맨 위의 두 값에는 섞지 않습니다.']
  return low === high
    ? [
        `${here[0]}, which read ${low}\u00a0µg/m³. ${apart[0]}`,
        `${here[1]}, 잰 값은 ${low}\u00a0µg/m³입니다. ${apart[1]}`,
      ]
    : [
        `${here[0]}, which read ${low} to ${high}\u00a0µg/m³ in the same hour. Between them there is no measurement. ${apart[0]}`,
        `${here[1]}, 같은 시각에 ${low}부터 ${high}\u00a0µg/m³까지 나왔습니다. 그 사이에는 잰 값이 없습니다. ${apart[1]}`,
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
  const readings = useCachedResource<Readings | 'loading' | 'failed'>(
    'station-readings',
    fetchReadings,
    FEED_CACHE_TTL_MS,
    'loading',
  )
  const near = typeof readings === 'string' ? readings : stationsNear(readings, location)
  const stations = typeof near === 'string' ? [] : near

  const picture = pictureFor(city?.[0])
  const { src, ridge } = PICTURES[picture]

  return (
    <section className="nx-wrap nx-section">
      <h2>{t('Where the number comes from', '이 숫자는 어디서 오나')}</h2>
      <p className="nx-lead">
        {t(
          'One view, drawn only as well as each source knows it. The view is AI-made, not a real place.',
          '한 풍경을 세 가지 자료가 아는 만큼만 그렸습니다. 풍경은 AI로 만든 장면이며 실제 장소가 아닙니다.',
        )}
      </p>
      <ol className="nx-cut" style={{ '--ridge': ridge } as CSSProperties}>
        <li>
          <div className="nx-cut-view" aria-hidden="true">
            <img className="nx-cells" src={CELLS[picture]} alt="" />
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
            <img src={FAR[picture]} alt="" />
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
            <img src={src} alt="" />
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
            OpenAQ
            {typeof readings !== 'string' &&
              stations.length > 0 &&
              `, ${writeAge(now - readings.hourMs, lang)}`}
          </p>
        </li>
      </ol>
    </section>
  )
}
