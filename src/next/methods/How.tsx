import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useNow } from '../../hooks/useNow'
import { useTodayCams } from '../../hooks/useTodayCams'
import { SEOUL_DEFAULT as SEOUL } from '../../lib/location/resolveLocation'
import { tierFromPm25 } from '../../lib/reading/tier'
import {
  analysisAt,
  forecastHere,
  HOUR_MS,
  known,
  LEVEL_NAMES,
  MODEL_NAMES,
  OLD,
  writeAge,
  writeFromTo,
  writeValue,
} from '../lib/air'
import { useAnalysis } from '../lib/analysis'
import { clocksIn, dayAhead } from '../lib/dayAhead'
import { useLang, useT, type Both } from '../lib/lang'
import { onMove } from '../lib/onMove'
import { rangesAhead, useRanges } from '../lib/ranges'
import { REACH_KM, stationsNear, useReadings } from '../lib/readings'
import { sunHeight } from '../lib/sun'
import { WHY_SILENT } from '../lib/useSource'
import { Missing } from '../place/Lost'
import { href } from '../routes'
import Credit from '../scene/Credit'
import { usePicture } from '../scene/pictures'
import Sky from '../scene/Sky'
import type { Cut, Moment } from '../scene/skyState'
import Marks from './Marks'
import { goneBy, shares, slicesAt, squareAt, toNumber, toPlace, type Given } from './steps'
import '../scene/stage.css'
import './how.css'

/** All of it is about Seoul: every source has something on it, and the picture is from there. */
const CITY = 'Seoul'
const ZONE = 'Asia/Seoul'

/** It never came, or what came is too old. */
const NOTHING: Both = [
  'We have no current value for this, so this part of the view stays covered.',
  '지금 쓸 수 있는 값이 없어 풍경의 이 부분을 덮어 둡니다.',
]

/** Stands for a number that is on its way: its text is then as high as it will be. */
const DASH = '–'

interface StepProps {
  title: Both
  children: ReactNode
  /** Whose value it is, and how old. */
  source?: string | false | null
  /** A card of its own below the text. */
  more?: ReactNode
}

function Step({ title, children, source, more }: StepProps) {
  const t = useT()
  return (
    <section className="nx-how-step">
      <div className="nx-how-card">
        <h2>{t(...title)}</h2>
        <p>{children}</p>
        {source && <p className="nx-how-source">{source}</p>}
      </div>
      {more}
    </section>
  )
}

/**
 * How a number becomes a view, step by step: one view of Seoul stays put while the texts go by
 * over it, and shows only as much as each source knows.
 */
export default function How() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const now = useNow()
  const view = useRef<HTMLDivElement>(null)
  const question = useRef<HTMLDivElement>(null)
  const steps = useRef<HTMLDivElement>(null)
  const square = useRef<HTMLElement>(null)
  const picture = usePicture(CITY)

  const said = analysisAt(useAnalysis(), SEOUL, now)
  const here = known(said)
  const pm25 = here?.pm25 ?? 0
  const value = here ? writeValue(pm25) : DASH

  const cams = useTodayCams(SEOUL.lat, SEOUL.lon)
  const forecast = known(forecastHere(cams, now))
  // Where Seoul is missing from the file, this is the forecast for the nearest other city.
  const ahead =
    cams.status === 'ready' && forecast?.city === CITY && !forecast.stale
      ? dayAhead(cams, now)
      : null
  const hours = (ahead?.hours ?? []).map((hour) => ({
    ...hour,
    sun: sunHeight(hour.ms, SEOUL.lat, SEOUL.lon),
  }))
  const readings = useReadings()
  const stations = typeof readings === 'string' ? [] : stationsNear(readings, SEOUL)
  const band = useRanges()
  // The furthest of them, which is the widest.
  const last = typeof band === 'string' ? undefined : rangesAhead(band, CITY, now).at(-1)
  const range: Given['range'] = last ? [last.low, last.high] : null

  const [picked, pick] = useState<number | null>(null)
  const tried = picked ?? here?.pm25 ?? null
  const level = tried === null ? null : tierFromPm25(tried)
  // It opens with the analysis: until that is in, or known to be missing, nothing is drawn.
  const drawn =
    said !== 'loading' &&
    (tried !== null || hours.length > 0 || stations.length > 0 || range !== null)

  const at = () => goneBy(steps.current!.children)
  const moment = (): Moment => {
    const share = shares(at())
    return {
      light: share.hours,
      sun: 0,
      pm25: 0,
      // The number goes down behind the hills, and comes up as the one that is tried.
      clock: at() > 3 && tried !== null ? writeValue(tried) : null,
      sunk: at() < 1 ? 0 : 1 - share.tried,
      square: squareAt(share.squares, square.current?.getBoundingClientRect().width ?? 0),
    }
  }
  const cut: Cut = {
    of: 'steps',
    get slices() {
      return slicesAt(at(), { pm25, tried: tried ?? 0, hours, range })
    },
    edges: () => cut.slices.map((_, i, all) => (i * view.current!.clientWidth) / all.length),
  }

  // What stands on the view comes and goes with it. Before the paint: a part whose value has just
  // run out would be seen without its cover.
  useLayoutEffect(() => {
    const tell = () => {
      const share = shares(at())
      // A source without a value has its part of the view covered.
      const has = { whole: here, squares: here, hours: hours[0], stations: stations[0], range }
      for (const step of ['whole', 'squares', 'hours', 'stations', 'range'] as const) {
        if (!has[step]) share.nothing += share[step]
      }
      if (tried === null) share.nothing += share.tried
      for (const [step, part] of Object.entries(share)) {
        view.current!.style.setProperty(`--${step}`, String(part))
      }
    }
    tell()
    return onMove(tell)
  })

  const ago = (ms: number) => writeAge(ms, lang)
  /** "22 to 48" */
  const fromTo = (values: number[]) =>
    values.length > 0 ? t(...writeFromTo(values)) : t(`${DASH} to ${DASH}`, `${DASH}~${DASH}`)
  const loading = t(...WHY_SILENT.loading)

  const day = fromTo(hours.map((hour) => hour.pm25))
  const span = ahead ? Math.round((hours[hours.length - 1].ms - hours[0].ms) / HOUR_MS) : DASH
  const read = fromTo(stations.map((station) => station.pm25))
  const ends = fromTo(range ?? [])
  const { clock, tomorrow } = last
    ? clocksIn(ZONE, now)(last.ms)
    : { clock: `${DASH}:${DASH}`, tomorrow: true }
  const tested: Both =
    last?.hits === null
      ? [
          'It has not been tested enough to say how often it is right.',
          '얼마나 자주 맞는지 말할 만큼 시험하지는 못했습니다.',
        ]
      : [
          `On past days, in all the cities we forecast, that reading was inside the range about ${last?.hits ?? DASH} times in 10.`,
          `우리가 예측하는 모든 도시에서 지난 날짜로 시험했을 때, 실제 가운뎃값은 10번 중 ${last?.hits ?? DASH}번쯤 범위 안에 들었습니다.`,
        ]

  return (
    <section className="nx-stage nx-how">
      <div className="nx-track">
        <div ref={view} className="nx-view">
          <Sky
            picture={picture}
            word={here ? value : ''}
            pm25={drawn ? pm25 : null}
            moment={moment}
            cut={cut}
            text={question}
            label={
              drawn
                ? t(
                    'A view of Seoul that changes with each step: covered, cut into large squares, split into the hours ahead, seen through holes at the stations, and split between a low and a high value.',
                    '단계마다 바뀌는 서울 풍경. 덮인 하늘, 큰 네모 칸, 앞으로의 시각으로 나눈 풍경, 관측 지점마다 뚫린 구멍, 낮은 값과 높은 값으로 가른 풍경이 이어집니다.',
                  )
                : t('A covered sky: there is no value to draw yet.', '덮인 하늘. 아직 그릴 값이 없습니다.')
            }
          />
          {said !== 'loading' && (
            <Marks
              pm25={pm25}
              tried={tried ?? 0}
              hours={hours}
              stations={stations}
              range={range}
              square={square}
            />
          )}
        </div>
      </div>
      <div ref={steps} className="nx-how-steps">
        <div className="nx-how-open">
          <div ref={question} className="nx-wrap nx-ask">
            <h1>{t('How a number becomes a view', '숫자가 풍경이 되기까지')}</h1>
            <p className="nx-ask-side">
              {here && (
                <>
                  <span>
                    {t(
                      `This is Seoul, drawn from ${value} µg/m³ of PM2.5. Scroll to see where the ${value} comes from, and what it leaves out.`,
                      `PM2.5 ${value} µg/m³로 그린 서울입니다. 내려가면 이 숫자가 어디서 왔고 무엇을 빠뜨리는지 보입니다.`,
                    )}
                  </span>{' '}
                  {here.stale && <span>{t(...OLD)} </span>}
                  <span>{t('This is not a live camera.', '실시간 카메라가 아닙니다.')}</span>{' '}
                  <span>
                    <Credit picture={picture} />
                  </span>
                </>
              )}
            </p>
          </div>
          {said === 'loading' && (
            <p className="nx-how-wait" role="status">
              {loading}
            </p>
          )}
          {!here && said !== 'loading' && (
            <div className="nx-how-card">
              <Missing>
                {t('We have no value for Seoul, our example here.', '보기로 삼은 서울의 값이 없습니다.')}
              </Missing>
            </div>
          )}
        </div>
        <Step title={['No number, no sky', '값이 없으면 하늘을 덮어 둡니다']}>
          {t(
            'An empty picture looks like clean air. So until a value arrives, or whenever one goes missing, we keep the view covered.',
            '빈 풍경은 맑은 공기처럼 보입니다. 그래서 값이 오기 전이나 빠졌을 때는 풍경을 가려 둡니다.',
          )}
        </Step>
        <Step
          title={['One number for a wide square', '넓은 칸 하나에 숫자 하나']}
          source={
            here
              ? here.ageMs !== null &&
                t(
                  `Model analysis, from ${ago(here.ageMs)}`,
                  `${MODEL_NAMES.analysis[1]}, ${ago(here.ageMs)} 값`,
                )
              : said === 'loading' && loading
          }
        >
          {t(
            'We use the GEFS-Aerosols model of NOAA in cells of 1°, roughly 100 km across, each with a single value.',
            'NOAA의 GEFS-Aerosols 모델을 가로세로 1도, 약 100km 칸으로 씁니다. 칸마다 값은 하나입니다.',
          )}{' '}
          {here || said === 'loading'
            ? t(
                `All that you see here lies in one of them: the city and the hills share the ${value}.`,
                `여기 보이는 풍경은 모두 칸 하나 안에 있어, 도시와 산이 같은 ${value}입니다.`,
              )
            : t(...NOTHING)}
        </Step>
        <Step
          title={['A second model fills in the hours', '두 번째 모델이 시간을 채웁니다']}
          source={
            cams.status === 'loading'
              ? loading
              : ahead &&
                forecast?.ageMs != null &&
                t(
                  `City forecast, fetched ${ago(forecast.ageMs)}`,
                  `${MODEL_NAMES.forecast[1]}, ${ago(forecast.ageMs)}에 받음`,
                )
          }
        >
          {t(
            'Copernicus CAMS looks ahead for each city, one hour at a time.',
            '코페르니쿠스 CAMS는 도시마다 한 시간씩 앞을 내다봅니다.',
          )}{' '}
          {cams.status === 'loading' || ahead
            ? t(
                `Over the next ${span} hours it has Seoul at ${day} µg/m³. Each strip has the haze and the light of its hour.`,
                `앞으로 ${span}시간 동안 서울은 ${day} µg/m³입니다. 칸마다 그 시각의 안개와 빛으로 그렸습니다.`,
              )
            : t(...NOTHING)}{' '}
          <a href={href('/trust')}>
            {t('See how often the two models agree', '두 모델이 얼마나 맞아떨어지는지 보기')}
          </a>
        </Step>
        <Step
          title={['Stations measure only where they stand', '관측 지점은 서 있는 자리만 잽니다']}
          source={
            typeof readings === 'string'
              ? readings === 'loading' && loading
              : stations.length > 0 &&
                t(
                  `OpenAQ, measured ${ago(now - readings.hourMs)}`,
                  `OpenAQ, ${ago(now - readings.hourMs)}에 측정`,
                )
          }
        >
          {readings === 'loading' || stations.length > 0
            ? t(
                `Within ${REACH_KM} km of the middle of Seoul we have readings from ${stations.length || DASH}: ${read} µg/m³. Each has a hole here, placed as on a map. The rest stays covered, because we have no reading from there.`,
                `서울 한가운데서 ${REACH_KM}km 안에서는 ${stations.length || DASH}곳의 값을 받고 있고, 잰 값은 ${read} µg/m³입니다. 지점마다 지도에서처럼 제자리에 구멍을 뚫었습니다. 나머지는 받은 값이 없어 덮어 둡니다.`,
              )
            : t(...NOTHING)}
        </Step>
        <Step
          title={['A range admits how far off it could be', '범위는 빗나갈 수 있는 폭입니다']}
          source={
            typeof band === 'string'
              ? band === 'loading' && loading
              : last &&
                t(
                  `Made by AirLens with TimesFM ${ago(now - Date.parse(band.generated_at))}, for ${band.cities.length} cities`,
                  `AirLens가 TimesFM으로 ${ago(now - Date.parse(band.generated_at))}에 계산, ${band.cities.length}개 도시`,
                )
          }
        >
          {t(
            'We also forecast what the middle one of a city’s stations will read.',
            '저희는 도시 관측 지점들의 가운뎃값도 직접 예측합니다.',
          )}{' '}
          {band === 'loading' || last
            ? t(
                `For ${tomorrow ? 'tomorrow ' : ''}${clock} in Seoul we say ${ends} µg/m³. The left half is drawn at the low end, the right half at the high end. ${tested[0]}`,
                `서울의 ${tomorrow ? '내일 ' : ''}${clock} 값은 ${ends} µg/m³로 봅니다. 왼쪽은 낮은 쪽, 오른쪽은 높은 쪽 값으로 그렸습니다. ${tested[1]}`,
              )
            : t(...NOTHING)}
        </Step>
        <Step
          title={['Haze takes the far things first', '안개는 먼 것부터 가립니다']}
          more={
            <div className="nx-how-card nx-how-try">
              <label htmlFor="nx-how-try">
                {t('Try a number of your own', '숫자를 직접 골라 보세요')}
              </label>
              <input
                id="nx-how-try"
                type="range"
                min={0}
                max={100}
                value={toPlace(tried ?? 0)}
                aria-valuetext={
                  level
                    ? `${writeValue(tried!)} µg/m³, ${t(...LEVEL_NAMES[level])}`
                    : t('No value', '값 없음')
                }
                onChange={(event) => pick(toNumber(Number(event.target.value)))}
              />
              <p aria-hidden="true">
                <span className="nx-value-number">
                  <b>{tried === null ? DASH : writeValue(tried)}</b> µg/m³
                </span>
                {level && (
                  <span className="nx-level" data-level={level}>
                    {t(...LEVEL_NAMES[level])}
                  </span>
                )}
              </p>
            </div>
          }
        >
          {t(
            'We have estimated how far away each part of the view is. The higher the number, the more of the light from far away is lost. It is a way to draw a value, not a measurement of how far you can see.',
            '풍경의 부분마다 얼마나 먼지 어림해 두었습니다. 숫자가 클수록 먼 곳에서 오는 빛부터 가려집니다. 값을 그리는 방법일 뿐, 실제로 어디까지 보이는지 잰 것은 아닙니다.',
          )}
        </Step>
      </div>
    </section>
  )
}
