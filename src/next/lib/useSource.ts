import { ADVICE_RADIUS_KM } from '../../lib/reading/readingCopy'
import { MODEL_NAMES, otherCity, writeAge, type Estimate, type Model, type Silence } from './air'
import { useLang, useT, type Both } from './lang'

export const WHY_SILENT: Record<Silence | 'none', Both> = {
  loading: ['Loading…', '불러오는 중…'],
  failed: ['Could not be loaded', '불러오지 못함'],
  none: ['None for now', '지금은 없음'],
  'beyond-scale': ['Off our scale, so not used', '눈금을 벗어나 쓰지 않음'],
  'too-far': [`None within ${ADVICE_RADIUS_KM} km`, `${ADVICE_RADIUS_KM}km 안에 없음`],
  'no-hour': ['No value for this hour', '지금 시각의 값 없음'],
}

export const AGE_UNKNOWN: Both = ['age unknown', '시각 모름']

/** Which model this is, and how old its value is or why it has none. */
export function useSource(model: Model, said: Estimate | Silence, city: Both | null): [string, string] {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const name = t(...MODEL_NAMES[model])
  if (typeof said === 'string') return [name, t(...WHY_SILENT[said])]

  const age = said.ageMs === null ? null : writeAge(said.ageMs, lang)
  const unknown = t(...AGE_UNKNOWN)
  if (!said.city) return [name, age ?? unknown]
  // A forecast is for now: the age is that of our copy. It does not tell when its run began.
  const got = age ? t(`fetched ${age}`, `${age}에 받음`) : unknown
  const other = otherCity(said, city)
  if (!other) return [name, got]
  const { name: [en, ko], km } = other
  return [t(`Forecast for ${en}`, `${ko} 예보`), t(`${km} km away, ${got}`, `${km}km 거리, ${got}`)]
}
