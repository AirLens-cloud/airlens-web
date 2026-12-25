import { LEVEL_NAMES, MODEL_NAMES, otherCity, writeValue } from '../lib/air'
import { useT } from '../lib/lang'
import { WHY_SILENT } from '../lib/useSource'
import type { Here } from './useHere'
import './values.css'

/** What the models say of the air at a place, side by side. */
export default function Values({ here }: { here: Here }) {
  const t = useT()
  const name = t(...here.name)
  return (
    <div className="nx-told">
      <p>
        <b>{t(`Latest PM2.5 for ${name}`, `${name}의 최근 PM2.5`)}</b> µg/m³
      </p>
      <div>
        {here.models.map((model) => {
          const value = here.said[model]
          const other = typeof value === 'string' ? null : otherCity(value, here.name)
          return (
            <div key={model}>
              <p>{t(...MODEL_NAMES[model])}</p>
              <p className="nx-value-number">
                <b>{typeof value === 'string' ? '–' : writeValue(value.pm25)}</b>
              </p>
              {typeof value === 'string' ? (
                <p>{t(...WHY_SILENT[value])}</p>
              ) : (
                <p className="nx-level" data-level={value.tier}>
                  {t(...LEVEL_NAMES[value.tier])}
                </p>
              )}
              {other && (
                <p className="nx-told-for">
                  {t(`For ${other.name[0]}, ${other.km}\u00a0km away`, `${other.km}km 떨어진 ${other.name[1]}의 값`)}
                </p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
