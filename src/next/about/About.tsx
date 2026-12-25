import { useRef } from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useNow } from '../../hooks/useNow'
import { BP, maxWidthQuery } from '../../lib/breakpoints'
import { known, leading, MODEL_NAMES, OLD, writeValue } from '../lib/air'
import { useAnalysis } from '../lib/analysis'
import { useForecast } from '../lib/forecast'
import { useLang, useT, type Both } from '../lib/lang'
import { rangesAhead, useRanges } from '../lib/ranges'
import { daysIn } from '../lib/stories'
import { href, type DocumentId } from '../routes'
import Credit from '../scene/Credit'
import { usePicture } from '../scene/pictures'
import Sky from '../scene/Sky'
import type { ScreenProps } from '../screens'
import { shownOf, useOwn } from '../stories/useHere'
import Documents from './Documents'
import Questions from './Questions'
import { useSplit } from './split'
import './about.css'

/** What no value here can say. */
const CANNOT: [what: Both, why: Both][] = [
  [
    ['The air on your street', '우리 동네 골목의 공기'],
    ['One cell of our map is about 100 km across.', '지도의 한 칸이 약 100km입니다.'],
  ],
  [
    ['The air in your room', '방 안의 공기'],
    ['Every value on this site is for outdoors.', '이 사이트의 값은 모두 바깥 공기입니다.'],
  ],
  [
    ['Tomorrow for certain', '내일의 확실한 공기'],
    [
      'A forecast can miss, so we show its range where we have one.',
      '예보는 빗나갈 수 있어, 범위가 있는 곳은 함께 보여 드립니다.',
    ],
  ],
]

/** The tests compare the numbers with what the screens have. */
const WORKS: [to: string, name: Both, about: Both][] = [
  [
    '/today',
    ['Today', '오늘'],
    [
      'The air of a city hour by hour, up to a day ahead.',
      '한 도시의 공기를 한 시간 단위로, 하루 앞까지.',
    ],
  ],
  [
    '/globe',
    ['Map', '지도'],
    [
      'PM2.5 over the whole globe, from about a day ago to a day ahead.',
      '전 지구의 PM2.5를 약 하루 전부터 하루 뒤까지.',
    ],
  ],
  [
    '/insights',
    ['Countries', '나라별'],
    [
      'Yearly averages of 170 countries since 1998, next to those of their neighbors.',
      '170개국의 1998년 이후 연평균을 이웃 나라와 나란히.',
    ],
  ],
  [
    '/blog',
    ['Stories', '글'],
    [
      'What the numbers leave out, written by AI from the sources that it names, and air news from other newsrooms.',
      '숫자가 빠뜨린 이야기와 다른 매체의 공기 소식. 이야기는 AI가 출처를 읽고 썼습니다.',
    ],
  ],
  [
    '/trust',
    ['Trust', '신뢰'],
    [
      'Where two models disagree, and how old each source is.',
      '두 모델이 어디서 갈리는지, 자료가 얼마나 묵었는지.',
    ],
  ],
  [
    '/methodology',
    ['Methods', '방법'],
    [
      'What the numbers and the words mean, and 114 papers that we looked at.',
      '숫자와 낱말의 뜻, 그리고 살펴본 논문 114편.',
    ],
  ],
  [
    '/trust#api',
    ['Open API', '공개 API'],
    [
      'The values of the map and a score for each station, no key needed.',
      '지도의 값과 관측 지점마다 매긴 점수를 열쇠 없이.',
    ],
  ],
]

const NOT_STARTED: Both = ['Not started.', '시작 전입니다.']

/** Below the first, which counts. */
const MISSING: [what: Both, about: Both][] = [
  [
    ['Ground readings from outside South Korea', '한국 밖의 지상 관측값'],
    ['We have none yet.', '아직 없습니다.'],
  ],
  [['An evidence file with every value', '값마다 내려받는 근거 파일'], NOT_STARTED],
  [['A place to publish research', '연구를 함께 싣는 곳'], NOT_STARTED],
  [
    ['Documents that a lawyer has checked', '변호사가 검토한 문서'],
    [
      'The six below are drafts, five of them in English only.',
      '아래 여섯 편은 초안이고, 그 가운데 다섯 편은 영어로만 있습니다.',
    ],
  ],
]

/** The day when these lists were last compared with what the site does. */
const CHECKED = '2026-12-25'

const SOME: Both = ['Only some of them have one now.', '지금은 일부 도시에만 있습니다.']

/** Only once the first screen has its value: on a slow connection the file would hold that up. */
function RangeCount() {
  const t = useT()
  const ranges = useRanges()
  const forecast = useForecast()
  const now = useNow()
  if (typeof ranges === 'string' || typeof forecast === 'string') return t(...SOME)
  // Those of an old file are over, though its cities are still listed.
  const some = ranges.cities.filter(({ name }) => rangesAhead(ranges, name, now).length > 0).length
  const all = forecast.cities.length
  return t(`${some} of ${all} have one now.`, `지금은 ${all}곳 중 ${some}곳에 있습니다.`)
}

/**
 * Who we are, by what we can tell and what we cannot: a view as hazy as the air where the reader
 * is, with a cover that is drawn aside only so far. Under it the same line goes on between what
 * works and what does not yet. Then come questions, and the documents.
 */
export default function About({ params }: ScreenProps) {
  const t = useT()
  const writeDay = daysIn(useLang((s) => s.lang))
  const phone = useMediaQuery(maxWidthQuery(BP.LG))
  const halves = useRef<HTMLDivElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const aside = useSplit(halves)
  const settled = useAnalysis() !== 'loading'

  const own = useOwn()
  const picture = usePicture(own?.name[0])
  const shown = shownOf(own)
  const model = own && leading(own.said)
  const [name, value] = shown ? [t(...shown.name), writeValue(shown.pm25)] : []

  return (
    <>
      <div ref={halves} className="nx-about">
        <section className="nx-about-view">
          <Sky
            picture={picture}
            word="AirLens"
            pm25={shown?.pm25 ?? null}
            aside={phone ? undefined : aside}
            text={text}
            label={
              !shown
                ? t('A covered sky.', '덮인 하늘.')
                : t(
                    `A view with haze drawn from the PM2.5 value of ${name}, ${value}.`,
                    `${name}의 PM2.5 값 ${value}만큼 뿌옇게 그린 풍경.`,
                  ) + (phone ? '' : t(' To its right, a covered sky.', ' 그 오른쪽은 덮인 하늘.'))
            }
          />
          <div className="nx-halves">
            <div ref={text} className="nx-about-can">
              <h1>
                {t(
                  'We show you the air, and say when we can’t',
                  '공기를 보여 드리고, 모르면 모른다고 합니다',
                )}
              </h1>
              {shown && model ? (
                <>
                  <p>
                    {t(
                      `The haze is drawn from the air over ${name}: ${value} µg/m³ of PM2.5, by the latest ${MODEL_NAMES[model][0].toLowerCase()}. `,
                      `${name}의 공기만큼 뿌옇게 그렸습니다. 최근 ${MODEL_NAMES[model][1]}의 초미세먼지는 ${value} µg/m³입니다. `,
                    )}
                    {known(own.said[model])?.stale && t(...OLD)}
                  </p>
                  <p>
                    <Credit picture={picture} />
                  </p>
                </>
              ) : (
                <p>
                  {!own || !model || own.said[model] === 'loading'
                    ? t(
                        'Getting the air where you are. Until then the whole view is covered.',
                        '지금 있는 곳의 공기를 불러오는 중입니다. 그때까지 풍경 전체를 덮어 둡니다.',
                      )
                    : t(
                        `We have no value for ${own.name[0]} right now, so the whole view is covered.`,
                        `지금은 ${own.name[1]}의 값이 없어 풍경 전체를 덮었습니다.`,
                      )}
                </p>
              )}
            </div>
            <div className="nx-about-cannot">
              <h2>{t('What we can’t tell you', '알려 드리지 못하는 것')}</h2>
              <ul>
                {CANNOT.map(([what, why]) => (
                  <li key={what[0]}>
                    <h3>{t(...what)}</h3>
                    <p>{t(...why)}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
        <section className="nx-halves nx-about-state">
          <div className="nx-about-can">
            <h2>{t('What works today', '지금 되는 것')}</h2>
            <ul>
              {WORKS.map(([to, name, about]) => (
                <li key={to}>
                  <h3>
                    <a href={href(to)}>{t(...name)}</a>
                  </h3>
                  <p>{t(...about)}</p>
                </li>
              ))}
            </ul>
          </div>
          <div className="nx-about-cannot">
            <h2>{t('Not finished yet', '아직 안 된 것')}</h2>
            <ul>
              <li>
                <h3>{t('A range for every city', '모든 도시의 예측 범위')}</h3>
                <p>{settled ? <RangeCount /> : t(...SOME)}</p>
              </li>
              {MISSING.map(([what, about]) => (
                <li key={what[0]}>
                  <h3>{t(...what)}</h3>
                  <p>{t(...about)}</p>
                </li>
              ))}
            </ul>
            <p>
              {t(
                `We keep this list by hand. It was last checked against the code on ${writeDay(Date.parse(CHECKED))}.`,
                `이 목록은 손으로 고칩니다. 마지막으로 코드와 맞춰 본 날은 ${writeDay(Date.parse(CHECKED))}입니다.`,
              )}
            </p>
          </div>
        </section>
      </div>
      <section className="nx-wrap nx-section">
        <div className="nx-section-head">
          <h2>{t('No account, no bill, no ads', '가입도, 결제도, 광고도 없습니다')}</h2>
          <p className="nx-lead">
            {t(
              'There is no account to make, so we hold no email address of yours. Every page and the API are free. We count visits without cookies and follow nobody. The city you pick is kept in your browser. ',
              '만들 계정이 없으니 보관하는 이메일 주소도 없습니다. 모든 화면과 API가 무료입니다. 방문은 쿠키 없이 세기만 하고 누구인지 따라가지 않습니다. 고른 도시는 내 브라우저에 저장됩니다. ',
            )}
            <a href={href('/legal/privacy')}>
              {t('All of it is in Privacy', '자세한 것은 개인정보에')}
            </a>
          </p>
        </div>
      </section>
      <Questions settled={settled} />
      <Documents asked={params.doc as DocumentId | undefined} />
    </>
  )
}
