import { useNow } from '../../hooks/useNow'
import { writeValue } from '../lib/air'
import { useAnalysis } from '../lib/analysis'
import { useForecast } from '../lib/forecast'
import { useT, type Both } from '../lib/lang'
import { cityName, particle } from '../lib/place'
import { href } from '../routes'
import { pairsOf } from '../trust/pairs'

/** What another number for the same air can come from, with the city where our two models are
    furthest apart now, if there is one. */
const writeOthers = (city?: Both, one = '', other = ''): Both => [
  `It may read a station nearby, use another model or another hour, or show an index instead of µg/m³. Even the two models that we show can be far apart${
    city ? `: right now one puts ${city[0]} at ${one} µg/m³ and the other at ${other}` : ''
  }. We show both and never average them.`,
  `다른 앱은 가까운 관측소의 값을 보이거나, 다른 모델이나 다른 시각의 값을 쓰거나, µg/m³ 대신 지수로 적기도 합니다. 저희가 보여 드리는 두 모델도 크게 다를 때가 있습니다. ${
    city
      ? `지금 ${city[1]}${particle(city[1], '을', '를')} 한 모델은 ${one} µg/m³, 다른 모델은 ${other} µg/m³라고 봅니다. `
      : ''
  }평균을 내지 않고 둘 다 보여 드립니다.`,
]

/** With the names and numbers of now. */
function Others() {
  const t = useT()
  const now = useNow()
  const frame = useAnalysis()
  const forecast = useForecast()
  const pair =
    typeof frame === 'string' || typeof forecast === 'string'
      ? undefined
      : pairsOf(frame, forecast, now).at(-1)
  if (!pair) return t(...writeOthers())
  const [one, other] = [pair.analysis, pair.forecast].map(({ pm25 }) => writeValue(pm25))
  return t(...writeOthers(cityName(pair.city.name), one, other))
}

interface Question {
  ask: Both
  answer: Both
  ways: [to: string, name: Both][]
  /** It has an example of now, once there is one. */
  live?: true
}

const MAIL = 'joy@airlens.cloud'

const QUESTIONS: Question[] = [
  {
    ask: ['Why is there no number right now?', '왜 지금 숫자가 없나요?'],
    answer: [
      'The data did not arrive, or we would not trust it. We then cover the view and say why. A value that is only late stays up, marked as an old one.',
      '자료가 오지 않았거나, 믿고 보여 드리기 어려운 때입니다. 그럴 때는 풍경을 덮고 까닭을 적습니다. 늦게 온 값은 오래된 값이라고 적고 그대로 둡니다.',
    ],
    ways: [
      ['/glossary#withheld', ['Withheld', '비워 둔 값']],
      ['/glossary#stale', ['Stale', '오래된 값']],
    ],
  },
  {
    ask: ['Why does another app show a different number?', '다른 앱과 숫자가 왜 다른가요?'],
    answer: writeOthers(),
    ways: [['/trust', ['How far apart they are, city by city', '도시마다 얼마나 다른지']]],
    live: true,
  },
  {
    ask: ['How is the forecast made?', '예보는 어떻게 만드나요?'],
    answer: [
      'The hourly forecast for cities is from Copernicus CAMS, and we get it through Open-Meteo. For some of them we add a range of our own, for 1, 6 and 24 hours ahead. The forecast on the map is by another model, from NOAA.',
      '도시의 시간별 예보는 코페르니쿠스 CAMS의 값을 Open-Meteo를 거쳐 받습니다. 그 가운데 일부 도시에는 1시간, 6시간, 24시간 뒤의 예측 범위를 직접 계산해 덧붙입니다. 지도의 예보는 NOAA의 다른 모델이 낸 것입니다.',
    ],
    ways: [
      ['/glossary#forecast', ['What a forecast is', '예보란']],
      ['/legal/model-card', ['Model card', '모델 카드']],
    ],
  },
  {
    ask: ['Where does the data come from?', '자료는 어디서 오나요?'],
    answer: [
      'PM2.5 and wind on the map are from NOAA, the city forecast is from Copernicus, and the weather from Open-Meteo. AirKorea measures at the ground stations, and we get that through OpenAQ. Yearly averages are from Washington University in St. Louis, and fires from NASA. All of it is public.',
      '지도의 PM2.5와 바람은 NOAA, 도시 예보는 코페르니쿠스, 날씨는 Open-Meteo에서 옵니다. 지상 관측값은 에어코리아가 잰 것을 OpenAQ를 거쳐 받습니다. 나라별 연평균은 세인트루이스 워싱턴 대학교, 불은 NASA의 자료입니다. 모두 공개된 자료입니다.',
    ],
    ways: [
      [
        '/trust#sources',
        ['Every source, how old it is and its license', '자료마다 나이와 이용 조건'],
      ],
    ],
  },
  {
    ask: ['Are your levels an official index?', '등급은 공식 지수인가요?'],
    answer: [
      'No. Our six levels change at 15, 35, 55, 75 and 150 µg/m³. Three of these, 15, 35 and 75, are from the daily levels of South Korea. The others are ours. The index of your country may name the same air differently.',
      '아닙니다. 여섯 등급은 15, 35, 55, 75, 150 µg/m³에서 바뀝니다. 그중 15, 35, 75는 한국의 하루 평균 등급에서 가져왔고 나머지는 저희가 정했습니다. 나라의 공식 지수는 같은 공기를 다르게 부를 수 있습니다.',
    ],
    ways: [['/glossary#grade-cut', ['Where a level ends', '등급 경계']]],
  },
  {
    ask: ['Can I use the values in my own work?', '값을 내 작업에 써도 되나요?'],
    answer: [
      'Yes. The API needs no key, and one address can call it 120 times a minute. Name the source next to the values, and keep to its terms.',
      '됩니다. API는 열쇠 없이 쓰고, 주소 하나에서 1분에 120번까지 부를 수 있습니다. 값 옆에 출처를 적고 그 자료의 이용 조건을 지켜 주세요.',
    ],
    ways: [
      ['/trust#api', ['Open API', '공개 API']],
      ['/legal/aup', ['Acceptable use', '이용 규칙']],
    ],
  },
  {
    ask: ['I found a wrong number. Who do I tell?', '틀린 숫자를 찾았어요. 어디에 알리나요?'],
    answer: ['Write to us with the city and the hour.', '도시와 시각을 적어 메일로 알려 주세요.'],
    ways: [[`mailto:${MAIL}`, [MAIL, MAIL]]],
  },
]

/** The longest name of a city and the widest numbers: nothing below moves when they come. */
const LONGEST = writeOthers(['Ho Chi Minh City', '부에노스아이레스'], '888', '888')

export default function Questions({ settled }: { settled: boolean }) {
  const t = useT()
  return (
    <section id="faq" className="nx-wrap nx-section">
      <h2>{t('Questions people ask', '자주 묻는 질문')}</h2>
      <div className="nx-asked">
        {QUESTIONS.map(({ ask, answer, ways, live }) => (
          <article key={ask[0]}>
            <h3>{t(...ask)}</h3>
            <div>
              {live ? (
                <p className="nx-steady" data-longest={t(...LONGEST)}>
                  <span>{settled ? <Others /> : t(...answer)}</span>
                </p>
              ) : (
                <p>{t(...answer)}</p>
              )}
              <p>
                {ways.map(([to, name]) => (
                  <a key={to} href={to.startsWith('/') ? href(to) : to}>
                    {t(...name)}
                  </a>
                ))}
              </p>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
