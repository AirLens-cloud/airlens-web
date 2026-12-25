import { useT, type Both } from '../lib/lang'
import { href } from '../routes'
import Service from '../shell/Service'
import Sources from './Sources'

/** What the API has, by the end of its address, and whose it is. */
const PATHS: [path: string, about: Both][] = [
  [
    '/v1/grid/latest',
    [
      'The whole world: PM2.5 and PM10 in cells of 1° from NOAA GEFS-Aerosols, and ozone, nitrogen dioxide and carbon monoxide in cells of 5° from CAMS, through Open-Meteo',
      '전 세계의 값: PM2.5와 PM10은 NOAA GEFS-Aerosols의 1도 칸, 오존·이산화질소·일산화탄소는 CAMS(Open-Meteo 경유)의 5도 칸',
    ],
  ],
  [
    '/v1/predictions/cities',
    // Its name is older than what it has.
    [
      'PM2.5 that we estimate ourselves at each station of AirKorea, with its range (South Korea only)',
      '에어코리아의 관측 지점마다 저희가 직접 추정한 PM2.5와 그 범위(아직 한국만)',
    ],
  ],
  [
    '/v1/stations',
    ['Our own score for the data quality of each of these stations', '그 관측 지점마다 저희가 매긴 자료 품질 점수'],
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

/** What there is to know about every source, and how to get at the values. */
export default function Below() {
  const t = useT()
  return (
    <>
      <Sources />
      <Service
        id="api"
        title={t('A public API, no key needed', '열쇠 없이 쓰는 공개 API')}
        lead={t(
          'It is read-only and does not have the city forecast. Each response says what its values cannot tell you. The table above has the terms of each source. One address can ask 120 times a minute.',
          '읽기만 할 수 있고, 도시 예보는 들어 있지 않습니다. 응답마다 그 값이 알려 주지 못하는 것이 함께 옵니다. 출처마다의 이용 조건은 위의 표에 있습니다. 주소 하나에서 1분에 120번까지 부를 수 있습니다.',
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
  )
}
