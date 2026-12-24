import { useNow } from '../../hooks/useNow'
import { useResolvedLocation } from '../../hooks/useResolvedLocation'
import { toWeatherCity } from '../../lib/cityCatalog'
import { ADVICE_RADIUS_KM } from '../../lib/reading/readingCopy'
import { pickNearestCity } from '../../lib/today/nearestCity'
import { MODEL_NAMES, writeValue } from '../lib/air'
import { useAnalysis } from '../lib/analysis'
import { dayOf } from '../lib/askedCity'
import { useForecast } from '../lib/forecast'
import { useT, type Both } from '../lib/lang'
import { cityName } from '../lib/place'
import { writeTimes } from '../lib/times'
import FindCity from '../place/FindCity'
import { Missing } from '../place/Lost'
import { href } from '../routes'
import Credit from '../scene/Credit'
import Head from '../scene/Head'
import { usePicture } from '../scene/pictures'
import Slices from '../scene/Slices'
import { useOpen } from '../scene/useOpen'
import Service from '../shell/Service'
import Dots from './Dots'
import { LONGEST_LEVELS, pairsOf, writeGap, writeLevels } from './pairs'
import Sources from './Sources'
import '../scene/compare.css'
import './trust.css'

/** Whose view it is that all of them share. */
const VIEW = 'Seoul'

const writeTitle = (agreed: number | string, all: number | string): Both => [
  `Two models agree in ${agreed} of ${all} cities`,
  `두 모델이 맞아떨어지는 도시는 ${all}곳 중 ${agreed}곳입니다`,
]

/** What the API has, by the end of its address. */
const PATHS: [path: string, about: Both][] = [
  [
    '/v1/grid/latest',
    [
      'The whole world: PM2.5 and PM10 in cells of 1°, and ozone, nitrogen dioxide and carbon monoxide in cells of 5°',
      '전 세계의 값: PM2.5와 PM10은 1도 칸, 오존·이산화질소·일산화탄소는 5도 칸',
    ],
  ],
  [
    '/v1/predictions/cities',
    // Its name is older than what it has.
    [
      'PM2.5 that we estimate ourselves at each ground station, with its range (South Korea only)',
      '관측 지점마다 저희가 직접 추정한 PM2.5와 그 범위(아직 한국만)',
    ],
  ],
  [
    '/v1/stations',
    ['A score for the data quality of each ground station', '관측 지점마다 매긴 자료 품질 점수'],
  ],
  [
    '/mcp',
    ['The same data as tools for AI assistants (POST only)', '같은 자료를 AI 도우미가 쓰는 도구로(POST만 받음)'],
  ],
]

/** Where the same questions are taken further. */
const WAYS: [to: string, name: Both, about: Both][] = [
  [
    '/methodology',
    ['How a number becomes a view', '숫자가 풍경이 되기까지'],
    [
      'The grid, the forecast and the range, one after the other.',
      '격자와 예보와 예측 범위를 차례로 겹쳐 봅니다.',
    ],
  ],
  [
    '/legal/model-card',
    ['The models we run', '실제로 돌리는 모델'],
    ['What they learned from, and where they go wrong.', '무엇으로 배웠고 어디서 틀리는지 적었습니다.'],
  ],
  [
    '/legal/privacy',
    ['Privacy', '개인정보'],
    ['What we collect, and what we do not.', '무엇을 모으고 무엇을 모으지 않는지 적었습니다.'],
  ],
]

/** One view for all cities, each with the haze of both models side by side, and what there is to
    know about every source. */
export default function Trust() {
  const t = useT()
  const now = useNow()
  const frame = useAnalysis()
  const forecast = useForecast()
  const { location } = useResolvedLocation()
  const { picked, passed, pick, pass } = useOpen<string>()
  const picture = usePicture(VIEW)

  const failed = frame === 'failed' || forecast === 'failed'
  const loading = !failed && (frame === 'loading' || forecast === 'loading')
  const pairs =
    typeof frame === 'string' || typeof forecast === 'string' ? [] : pairsOf(frame, forecast, now)
  const cities = pairs.map(({ city }) => city)
  const leftOut = typeof forecast === 'string' ? 0 : forecast.cities.length - pairs.length

  const near = location && pickNearestCity(cities, location.lat, location.lon)
  const own = near && near.distanceKm <= ADVICE_RADIUS_KM ? near.city.name : undefined
  /** The place of the first of these that both models have. */
  const find = (...names: (string | undefined)[]) =>
    names
      .map((name) => cities.findIndex((city) => city.name === name))
      .find((place) => place >= 0)
  const opened = find(passed, picked)
  // Another one, opened while their own city may still come, would soon give way to it.
  const waiting = loading || (pairs.length > 0 && opened === undefined && !location)
  const at = opened ?? find(own, VIEW) ?? 0
  const open = waiting ? undefined : pairs[at]
  const name = open && t(...cityName(open.city.name))
  const [gap, levels] = open ? [t(...writeGap(open)), t(...writeLevels(open))] : []
  const halves = [t(...MODEL_NAMES.analysis), t(...MODEL_NAMES.forecast)] as [string, string]

  return (
    <>
      <section className="nx-compare nx-pairs">
        <Head
          title={
            pairs.length > 0
              ? t(...writeTitle(pairs.filter(({ agree }) => agree).length, pairs.length))
              : t('How far do two models agree?', '두 모델은 얼마나 맞아떨어질까요?')
          }
          longest={t(...writeTitle(88, 88))}
          intro={t(
            'Each city is one view cut in two, with the haze of the model analysis on the left and of the city forecast on the right. A gap of 5 µg/m³ or less counts as agreement. We never average the two.',
            '도시마다 한 풍경을 둘로 갈라 왼쪽은 모델 분석, 오른쪽은 도시 예보만큼 가렸습니다. 차이가 5 µg/m³ 이하면 맞는 것으로 셌습니다. 둘을 평균 내지는 않습니다.',
          )}
        >
          <FindCity
            label={['Find a city', '도시 찾기']}
            among={loading ? 'loading' : cities.map(toWeatherCity)}
            onPick={(city) => pick(city.name)}
          />
        </Head>
        <Slices
          slices={(open ? pairs : []).map(({ city, analysis, forecast }) => ({
            id: city.name,
            pm25: analysis.pm25,
            right: forecast.pm25,
            name: t(...cityName(city.name)),
          }))}
          at={at}
          onOpen={(i) => pick(cities[i].name)}
          onPass={(i) => pass(i === null ? undefined : cities[i].name)}
          picture={picture}
          word={t('Same air', '같은 공기')}
          of="cities"
          even
          halves={halves}
          chart={<Dots pairs={pairs} open={at} />}
          label={
            open
              ? t(
                  `One view cut into ${pairs.length} cities, each split between two models. Toward the right the two halves differ more.`,
                  `한 풍경을 ${pairs.length}개 도시로 나누고 도시마다 두 모델로 가른 그림. 오른쪽으로 갈수록 두 쪽이 다릅니다.`,
                )
              : t('A covered sky: there is no value to draw yet.', '덮인 하늘. 아직 그릴 값이 없습니다.')
          }
          step={t('City, smallest gap first', '차이가 작은 순서로 본 도시')}
          said={
            open &&
            `${name}, ${halves[0]} ${writeValue(open.analysis.pm25)}, ${halves[1]} ${writeValue(open.forecast.pm25)}, ${gap}, ${levels}`
          }
        >
          {waiting ? (
            <p role="status">
              {loading
                ? t('Loading the values…', '값을 불러오는 중입니다…')
                : t('Finding out where you are…', '지금 계신 곳을 알아보는 중입니다…')}
            </p>
          ) : (
            <Missing>
              {failed
                ? t('We could not load the two models.', '두 모델의 값을 불러오지 못했습니다.')
                : t(
                    'Right now there is no city that both models have a fresh value for.',
                    '지금은 두 모델의 새 값이 모두 있는 도시가 없습니다.',
                  )}
            </Missing>
          )}
        </Slices>
        {open && (
          <div className="nx-compare-notes">
            <p>
              <b>{gap}</b>{' '}
              <span className="nx-steady" data-longest={t(...LONGEST_LEVELS)}>
                <span>{levels}</span>
              </span>
            </p>
            <a className="nx-button" href={dayOf(open.city)}>
              {t(`Today in ${name}`, `${name}의 오늘`)}
            </a>
            <ul className="nx-dots-key" aria-hidden="true">
              <li>
                <i data-model="analysis" />
                {halves[0]}
              </li>
              <li>
                <i data-model="forecast" />
                {halves[1]}
              </li>
              <li>
                <i />
                {t('5 or less apart', '차이 5 이하')}
              </li>
            </ul>
            <p>
              {t(
                `Each line joins the two values of a city. The faint ones across are where one level of air quality ends and the next begins. All ${pairs.length} cities share one view: `,
                `선 하나가 한 도시의 두 값을 잇습니다. 가로로 그은 옅은 선은 대기질 등급이 바뀌는 값입니다. ${pairs.length}개 도시에 같은 풍경을 썼습니다: `,
              )}
              <Credit picture={picture} />{' '}
              {leftOut > 0 &&
                t(
                  `Cities left out because one of the two has no value to draw: ${leftOut}. `,
                  `한쪽에 그릴 값이 없어 뺀 도시: ${leftOut}곳. `,
                )}
              {t(...writeTimes(frame, open.forecast, now))}{' '}
              {t(
                'They part because they are different models, because the analysis has one value for roughly 100 km, and because it is from an earlier hour. Neither gives a range or a quality score.',
                '둘이 다른 까닭은 모델이 서로 다르고, 모델 분석은 약 100km를 값 하나로 나타내며, 더 이른 시각의 값이기 때문입니다. 두 모델 모두 값의 범위나 품질 점수를 주지 않습니다.',
              )}
            </p>
          </div>
        )}
      </section>
      {waiting ? (
        <div className="nx-wait" />
      ) : (
        <>
          <Sources />
          <Service
            id="api"
            title={t('A public API, no key needed', '열쇠 없이 쓰는 공개 API')}
            lead={t(
              'It is read-only and does not have the city forecast. Every response names its source and says what the value cannot tell you. One address can ask 120 times a minute.',
              '읽기만 할 수 있고, 도시 예보는 들어 있지 않습니다. 응답마다 자료의 출처와 이 값이 알려 주지 못하는 것이 함께 옵니다. 주소 하나에서 1분에 120번까지 부를 수 있습니다.',
            )}
          >
            <dl className="nx-paths">
              {PATHS.map(([path, about]) => (
                <div key={path}>
                  <dt>
                    <code>{path}</code>
                  </dt>
                  <dd>{t(...about)}</dd>
                </div>
              ))}
            </dl>
            <a className="nx-button" href="https://api.airlens.cloud/v1/openapi.json">
              {t('Open the API spec', 'API 규격 열기')}
            </a>
          </Service>
          <ul className="nx-wrap nx-section nx-ways">
            {WAYS.map(([to, name, about]) => (
              <li key={to}>
                <h2>
                  <a href={href(to)}>{t(...name)}</a>
                </h2>
                <p>{t(...about)}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
