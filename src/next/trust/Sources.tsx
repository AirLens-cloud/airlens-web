import type { CSSProperties, ReactNode } from 'react'
import { officialAnnualPm25 } from '../../content/officialAnnualPm25'
import { useNow } from '../../hooks/useNow'
import { RECORD, SOURCE } from '../countries/record'
import { HOUR_MS, MODEL_NAMES, writeAge } from '../lib/air'
import { useAnalysis } from '../lib/analysis'
import { useForecast } from '../lib/forecast'
import { useLang, useT, type Both } from '../lib/lang'
import { useRanges } from '../lib/ranges'
import { useReadings } from '../lib/readings'
import { AGE_UNKNOWN, WHY_SILENT } from '../lib/useSource'
import { FIRES_FILE } from '../map/fires'
import { WIND_FILE } from '../map/wind'
import WhenNear from '../shell/WhenNear'
import { useTime } from './time'

/** How far back the lines go (hours). */
const BACK = 24

type Time = number | 'loading' | 'none' | 'failed'

/** How long ago something was, in words and as a line that ends now. */
function Age({ ms, write }: { ms: Time; write: (ago: string) => Both }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const now = useNow()
  if (typeof ms === 'string') return <p>{t(...WHY_SILENT[ms])}</p>
  if (Number.isNaN(ms)) return <p>{t(...AGE_UNKNOWN)}</p>
  const age = now - ms
  return (
    <>
      <p>{t(...write(writeAge(age, lang)))}</p>
      <i style={{ '--share': Math.min(1, age / HOUR_MS / BACK) } as CSSProperties} />
    </>
  )
}

const writeSince = (ago: string): Both => [`from ${ago}`, `${ago} 값`]
const writeFetched = (ago: string): Both => [`fetched ${ago}`, `${ago}에 받음`]

function RangesAge() {
  const band = useRanges()
  const [ms, count] =
    typeof band === 'string' ? [band, 0] : [Date.parse(band.generated_at), band.cities.length]
  return (
    <Age
      ms={ms}
      write={(ago) => [`made ${ago} for ${count} cities`, `${count}개 도시를 ${ago}에 계산`]}
    />
  )
}

function StationsAge() {
  const readings = useReadings()
  const [ms, count] =
    typeof readings === 'string' ? [readings, 0] : [readings.hourMs, readings.stations.length]
  return (
    <Age
      ms={ms}
      write={(ago) => [`measured ${ago} at ${count} stations`, `${count}곳에서 ${ago}에 측정`]}
    />
  )
}

function FileAge({ file, write }: { file: string; write: (ago: string) => Both }) {
  return <Age ms={useTime(file)} write={write} />
}

/** A page of somebody else, by its name. */
const page = (name: string, href: string) => <a href={href}>{name}</a>

const NOAA = 'https://www.emc.ncep.noaa.gov/emc/pages/numerical_forecast_systems'
const GEFS = page('NOAA GEFS-Aerosols', `${NOAA}/gefs.php`)
const OPEN_METEO = page('Open-Meteo', 'https://open-meteo.com/')
const CC_BY = page('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/')
/** The only country whose page has them. */
const KOREA = officialAnnualPm25('KR')!

interface Source {
  name: Both
  who: ReactNode
  /** What it cannot tell. */
  blind: Both
  age: ReactNode
  license: ReactNode
}

/** All that the screens draw from: how old each is, and what it cannot tell. */
export default function Sources() {
  const t = useT()
  const frame = useAnalysis()
  const forecast = useForecast()
  const analysisMs = typeof frame === 'string' ? frame : frame.ms
  const forecastMs = typeof forecast === 'string' ? forecast : Date.parse(forecast.generated_at)
  const american = t('U.S. government work, public domain', '미국 정부의 공개 자료')

  const sources: Source[] = [
    {
      name: MODEL_NAMES.analysis,
      who: (
        <>
          {GEFS}
          {t(', the whole world in cells of 1°', ', 전 세계를 1도 칸으로 나눈 값')}
        </>
      ),
      blind: [
        'A cell is roughly 100 km across, so it cannot tell your street from the next town.',
        '한 칸이 약 100km라서 우리 동네와 옆 도시를 구별하지 못합니다.',
      ],
      age: <Age ms={analysisMs} write={writeSince} />,
      license: american,
    },
    {
      name: MODEL_NAMES.forecast,
      who: (
        <>
          {page('Copernicus CAMS', 'https://atmosphere.copernicus.eu/')}
          {t(', through ', ', ')}
          {OPEN_METEO}
          {t(': every hour, for cities', '를 거쳐 받는 도시의 시간별 값')}
        </>
      ),
      blind: [
        'The run behind it began ten hours or more before we fetched it, and it does not say how sure it is.',
        '받기 열 시간 넘게 전에 시작한 계산이고, 얼마나 확실한지는 알려 주지 않습니다.',
      ],
      age: <Age ms={forecastMs} write={writeFetched} />,
      license: CC_BY,
    },
    {
      name: ['Hours on the map', '지도의 시각'],
      who: (
        <>
          {GEFS}
          {t(
            ', every 3 hours from 18 hours before the newest analysis to 30 hours after it',
            ', 가장 새 분석의 18시간 전부터 30시간 뒤까지 3시간 간격',
          )}
        </>
      ),
      blind: [
        'Those after the analysis are a forecast, and none of them comes with a range.',
        '분석보다 뒤의 시각은 예보이고, 어느 시각에도 범위가 붙어 있지 않습니다.',
      ],
      age: <Age ms={analysisMs} write={writeSince} />,
      license: american,
    },
    {
      name: ['Forecast range', '예측 범위'],
      who: t(
        'Our own forecast, made with TimesFM, of what the stations of a city will read',
        '도시 관측 지점들의 값을 저희가 TimesFM으로 직접 예측한 것',
      ),
      blind: [
        'It is meant to hold 8 readings out of 10, so about 2 out of 10 fall outside.',
        '열 번 중 여덟 번을 담도록 만든 범위라서, 두 번쯤은 벗어납니다.',
      ],
      age: <WhenNear><RangesAge /></WhenNear>,
      license: t('Made by AirLens', 'AirLens가 만듦'),
    },
    {
      name: ['Ground stations', '관측 지점'],
      who: (
        <>
          {page(
            t('AirKorea', '에어코리아'),
            t('https://www.airkorea.or.kr/eng/', 'https://www.airkorea.or.kr/web/'),
          )}
          {t(', through ', ', ')}
          {page('OpenAQ', 'https://openaq.org/')}
          {t(': live readings, before they are final', '를 거쳐 받는 실시간 측정값(확정 전)')}
        </>
      ),
      blind: [
        'A reading is about the air around its station only, and so far we have none from outside South Korea.',
        '지점 둘레의 공기만 알려 주고, 아직 한국 밖의 값은 없습니다.',
      ],
      age: <WhenNear><StationsAge /></WhenNear>,
      license: (
        <>
          {page(t('KOGL Type 3', '공공누리 제3유형'), 'https://www.data.go.kr/data/15073861/openapi.do')}
          {t(' (name the source, change nothing)', '(출처 표시, 변경 금지)')}
        </>
      ),
    },
    {
      name: ['Weather', '날씨'],
      who: (
        <>
          {OPEN_METEO}
          {t(', every hour, for the city that Today is about', ', ‘오늘’ 화면에 나온 도시의 시간별 값')}
        </>
      ),
      blind: [
        'It is a forecast as well, and never changes a PM2.5 value.',
        '날씨도 예보이며, PM2.5 값을 바꾸지 않습니다.',
      ],
      age: <p>{t('fetched when you open Today', '‘오늘’ 화면을 열 때 받음')}</p>,
      license: CC_BY,
    },
    {
      name: ['Wind on the map', '지도의 바람'],
      who: (
        <>
          {page('NOAA GFS', `${NOAA}/gfs.php`)}
          {t(', 10 m above the ground', ', 땅 위 10m의 바람')}
        </>
      ),
      blind: [
        'It only moves the haze, and never changes a PM2.5 value.',
        '안개를 흐르게 할 뿐, PM2.5 값을 바꾸지 않습니다.',
      ],
      age: <WhenNear><FileAge file={WIND_FILE} write={writeSince} /></WhenNear>,
      license: american,
    },
    {
      name: ['Fires on the map', '지도의 불'],
      who: (
        <>
          {page('NASA FIRMS', 'https://firms.modaps.eosdis.nasa.gov/')}
          {t(
            ', the strongest hot spots that the satellite NOAA-20 saw in two days',
            ', 위성 NOAA-20이 이틀 동안 본 열점 가운데 센 것들',
          )}
        </>
      ),
      blind: [
        'It is heat seen from space: a wildfire, but also a burning field, a volcano or a gas flare.',
        '우주에서 본 열입니다. 산불뿐 아니라 논밭 태우기와 화산, 가스 불꽃도 들어 있습니다.',
      ],
      age: <WhenNear><FileAge file={FIRES_FILE} write={writeFetched} /></WhenNear>,
      license: american,
    },
    {
      name: ['Yearly averages', '나라별 연평균'],
      who: (
        <>
          {page(SOURCE.name, SOURCE.url)}
          {t(
            `, ${RECORD.countries.length} countries from ${RECORD.from} on, and for South Korea `,
            `, ${RECORD.from}년부터의 ${RECORD.countries.length}개국 값. 한국은 `,
          )}
          {page(
            t('the averages its government measured', '정부가 관측 지점에서 잰 연평균'),
            KOREA.sourceUrl,
          )}
          {t('', '도 함께 씁니다')}
        </>
      ),
      blind: [
        'Those from satellites and models are estimates, and stations measured other averages in many countries.',
        '위성과 모델로 낸 값은 추정이라, 땅에서 잰 연평균과 다른 나라가 많습니다.',
      ],
      age: (
        <p>
          {t(
            `end in ${RECORD.to}, for South Korea in ${KOREA.points.at(-1)!.year}`,
            `${RECORD.to}년까지, 한국은 ${KOREA.points.at(-1)!.year}년까지`,
          )}
        </p>
      ),
      license: (
        <>
          {CC_BY} (WashU){' '}
          {page(
            t('van Donkelaar et al. (2021)', 'van Donkelaar 등(2021)'),
            'https://doi.org/10.1021/acs.est.1c05309',
          )}
        </>
      ),
    },
  ]

  return (
    <section id="sources" className="nx-wrap nx-section nx-sources">
      <div className="nx-section-head">
        <h2>{t('Every value has an age and a blind spot', '값마다 나이와 빈틈이 있습니다')}</h2>
        <p className="nx-lead">
          {t(
            'The line goes back to when each was measured, made or fetched, or to the hour it is for. Below its name is what it cannot tell you.',
            '선은 재거나 계산하거나 받은 때, 또는 그 값의 시각까지 거슬러 올라갑니다. 이름 아래에는 그 자료가 알려 주지 못하는 것을 적었습니다.',
          )}
        </p>
      </div>
      <div className="nx-ages">
        <div aria-hidden="true">
          <p>
            <span>{t(`${BACK} hours ago`, `${BACK}시간 전`)}</span>
            <span>{BACK / 2}</span>
            <span>{t('now', '지금')}</span>
          </p>
          <p>{t('License', '이용 조건')}</p>
        </div>
        <ul>
          {sources.map(({ name, who, blind, age, license }) => (
            <li key={name[0]}>
              <h3>{t(...name)}</h3>
              <div>{age}</div>
              <p>{who}</p>
              <p>{t(...blind)}</p>
              <p>
                <span className="nx-spoken">{t('License: ', '이용 조건: ')}</span>
                {license}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
