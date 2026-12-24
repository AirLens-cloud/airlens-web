import type { ReactNode } from 'react'
import { useT } from '../lib/lang'
import './service.css'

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

interface ServiceProps {
  id?: string
  title: string
  lead: string
  /** What else there is to say, and where to go from here. */
  children: ReactNode
}

/** The public API, next to an example of what it answers. */
export default function Service({ id, title, lead, children }: ServiceProps) {
  const t = useT()
  return (
    <section id={id} className="nx-service">
      <div className="nx-wrap nx-section">
        <div>
          <h2>{title}</h2>
          <p className="nx-lead">{lead}</p>
          {children}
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
  )
}
