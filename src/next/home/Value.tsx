import { ADVICE_RADIUS_KM } from '../../lib/reading/readingCopy'
import {
  adviseOn,
  compare,
  known,
  LEVEL_NAMES,
  MODEL_NAMES,
  writeAge,
  writeDoubt,
  writeValue,
  type Estimate,
  type Estimates,
  type Model,
  type Silence,
} from '../lib/air'
import { useLang, useT, type Both } from '../lib/lang'
import { cityName } from '../lib/place'

const WHY_SILENT: Record<Silence, Both> = {
  loading: ['Loading…', '불러오는 중…'],
  failed: ['Could not be loaded', '불러오지 못함'],
  'beyond-scale': ['Off our scale, so not used', '눈금을 벗어나 쓰지 않음'],
  'too-far': [`None within ${ADVICE_RADIUS_KM} km`, `${ADVICE_RADIUS_KM}km 안에 없음`],
}

/** Which model this is, and how old its value is or why it has none. */
function useSource(model: Model, said: Estimate | Silence, city: Both | null): [string, string] {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const name = t(...MODEL_NAMES[model])
  if (typeof said === 'string') return [name, t(...WHY_SILENT[said])]

  const age = said.ageMs === null ? null : writeAge(said.ageMs, lang)
  const unknown = t('age unknown', '시각 모름')
  if (!said.city) return [name, age ?? unknown]
  // A forecast is for now: the age is that of its calculation.
  const made = age ? t(`made ${age}`, `${age}에 계산`) : unknown
  if (said.city === city?.[0]) return [name, made]
  const [en, ko] = cityName(said.city)
  const km = Math.round(said.km ?? 0)
  return [t(`Forecast for ${en}`, `${ko} 예보`), t(`${km} km away, ${made}`, `${km}km 거리, ${made}`)]
}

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

  if (!shown && !waiting) {
    return (
      <div className="nx-lost" role="alert">
        <h2>
          {said.analysis === 'beyond-scale'
            ? t(
                'The value here is off our scale, so we do not show it.',
                '이곳의 값이 눈금을 벗어나 보여 드리지 않습니다.',
              )
            : city
              ? t(`We could not load the air in ${city[0]}.`, `${city[1]}의 공기를 불러오지 못했습니다.`)
              : t('We could not load the air here.', '이곳의 공기를 불러오지 못했습니다.')}
        </h2>
        <p>
          {t(
            'When there is no value we leave the sky covered instead of guessing a number.',
            '값이 없을 때는 숫자를 지어내지 않고 하늘을 덮어 둡니다.',
          )}
        </p>
        <button type="button" className="nx-button" onClick={() => window.location.reload()}>
          {t('Try again', '다시 불러오기')}
        </button>
      </div>
    )
  }

  const difference = shown && compare(shown, other, otherModel)
  return (
    <>
      <fieldset className="nx-reads">
        <legend>
          <h2>
            {city
              ? t(`PM2.5 in ${city[0]}`, `${city[1]} 초미세먼지(PM2.5)`)
              : t('PM2.5 where you are', '지금 있는 곳의 초미세먼지(PM2.5)')}
          </h2>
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
              {difference && `${t(...difference)} `}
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
