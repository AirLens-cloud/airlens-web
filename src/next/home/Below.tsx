import type { ComponentProps } from 'react'
import { useT } from '../lib/lang'
import { href } from '../routes'
import Sources from './Sources'
import Stories from './Stories'
import './below.css'

/** What the address answered on 2026-12-24, shortened. */
const ANSWER = `{
  "variable": "pm25",
  "unit": "µg/m³",
  "provenance": "model-forecast",
  "source": "NOAA GEFS-Aerosols",
  "disclaimer": "Numerical model forecast (not AirLens ML). No per-cell uncertainty or DQSS grade.",
  "as_of": "2026-12-23T06:00:00.000Z",
  "grid": { "resolution_deg": 1, … },
  "points": [ …, { "lat": 38, "lon": 127, "value": 27.66 }, … ]
}`

/** What comes after the day ahead: the sources, the API and the stories. */
export default function Below(props: ComponentProps<typeof Sources>) {
  const t = useT()
  return (
    <>
      <Sources {...props} />
      <section className="nx-service">
        <div className="nx-wrap nx-section">
          <div>
            <h2>
              {t(
                'Use the same values in your organization’s service',
                '같은 값을 기관의 서비스에서도 쓸 수 있습니다',
              )}
            </h2>
            <p className="nx-lead">
              {t(
                'The public grid API needs no key. Every response names its source and says what the value cannot tell you.',
                '공개 격자 API는 열쇠 없이 부를 수 있습니다. 응답마다 자료의 출처와 이 값이 알려 주지 못하는 것이 함께 옵니다.',
              )}
            </p>
            <a className="nx-button" href={href('/trust#api')}>
              {t('Read the API guide', 'API 안내 보기')}
            </a>
          </div>
          <figure>
            <pre>
              <code>
                <b>GET https://api.airlens.cloud/v1/grid/latest?variable=pm25</b>
                {'\n\n'}
                {ANSWER}
              </code>
            </pre>
            <figcaption>
              {t(
                'An example: the answer of December 24, 2026, shortened.',
                '예시입니다. 2026년 12월 24일에 받은 응답을 줄였습니다.',
              )}
            </figcaption>
          </figure>
        </div>
      </section>
      <Stories />
    </>
  )
}
