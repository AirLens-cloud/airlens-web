import {
  adviseOn,
  compare,
  known,
  LEVEL_NAMES,
  writeDoubt,
  writeValue,
  type Estimate,
  type Estimates,
  type Model,
  type Silence,
} from '../lib/air'
import { useT, type Both } from '../lib/lang'
import { valueIn } from '../lib/place'
import { useSource } from '../lib/useSource'
import Lost from '../place/Lost'

interface ReadProps {
  model: Model
  said: Estimate | Silence
  city: Both | null
  picked: boolean
  onPick: (model: Model) => void
}

/** One model's value. Picking it draws the haze from it. */
function Read({ model, said, city, picked, onPick }: ReadProps) {
  const value = known(said)
  const [name, detail] = useSource(model, said, city)
  return (
    <label className="nx-read">
      <span className="nx-value-number">
        <b>{value ? writeValue(value.pm25) : '–'}</b> µg/m³
      </span>
      <input
        type="radio"
        name="nx-model"
        checked={picked}
        disabled={!value}
        onChange={() => onPick(model)}
      />
      <span className="nx-read-source">
        <b>{name}</b> <span>{detail}</span>
      </span>
    </label>
  )
}

interface ValueProps {
  said: Estimates
  /** The model with the large number. */
  lead: Model
  /** The model the haze and the advice follow. */
  model: Model
  onPick: (model: Model) => void
  city: Both | null
}

/** Both models' values, and what the picked one means for someone going out. */
export default function Value({ said, lead, model, onPick, city }: ValueProps) {
  const t = useT()
  const second: Model = lead === 'analysis' ? 'forecast' : 'analysis'
  const otherModel: Model = model === 'analysis' ? 'forecast' : 'analysis'
  const shown = known(said[model])
  const other = known(said[otherModel])
  const waiting = said.analysis === 'loading' || said.forecast === 'loading'

  if (!shown && !waiting) return <Lost said={said} city={city} />

  const difference = shown && compare(shown, other, otherModel)
  // What it mostly says. Its line is kept for as long as the other value is on its way.
  const usual = waiting && shown && compare(shown, shown, otherModel)
  return (
    <>
      <fieldset className="nx-reads">
        <legend>
          <h2>{t(...valueIn(city))}</h2>
        </legend>
        {[lead, second].map((each) => (
          <Read
            key={each}
            model={each}
            said={said[each]}
            city={city}
            picked={each === model}
            onPick={onPick}
          />
        ))}
      </fieldset>
      <div className="nx-meaning" aria-live="polite">
        {shown ? (
          <>
            <p className="nx-level" data-level={shown.tier}>
              {t(...LEVEL_NAMES[shown.tier])}
            </p>
            <p className="nx-answer">{t(...adviseOn(shown, said[otherModel]))}</p>
            <p>
              <span className="nx-steady" data-longest={usual ? t(...usual) : undefined}>
                {difference && <span>{`${t(...difference)} `}</span>}
              </span>
              {t(...writeDoubt(shown))}
            </p>
          </>
        ) : (
          <p>{t('Loading the value…', '값을 불러오는 중입니다…')}</p>
        )}
      </div>
    </>
  )
}
