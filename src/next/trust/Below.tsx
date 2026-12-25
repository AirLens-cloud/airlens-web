import { useT, type Both } from '../lib/lang'
import { href } from '../routes'
import Service from '../shell/Service'
import { API, API_ABOUT, API_SPEC, PATHS } from './api'
import Sources from './Sources'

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
        title={t(...API)}
        lead={`${t(...API_ABOUT)} ${t(
          'The table above has the terms of each source.',
          '출처마다의 이용 조건은 위의 표에 있습니다.',
        )}`}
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
        <a className="nx-button" href={API_SPEC}>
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
