/** What the two models say about the air here, and how the screens write it. */
import type { TodayCamsState } from '../../hooks/useTodayCams'
import { classifyPm25, isReportable } from '../../lib/config/gridPlausibility'
import { ADVICE_RADIUS_KM } from '../../lib/reading/readingCopy'
import {
  ageAt,
  staleAt,
  type PrimaryReadingReady,
  type ReadingSource,
} from '../../lib/reading/resolvePrimaryReading'
import { TIER_RANK, tierFromPm25 } from '../../lib/reading/tier'
import { computeSourceAgreement } from '../../lib/today/sourceAgreement'
import { valueAt, type Frame, type Spot } from './analysis'
import type { Both, Lang } from './lang'
import { cityName, particle } from './place'

export const HOUR_MS = 3_600_000

export type Model = ReadingSource

/** One model's value for this place. */
export interface Estimate {
  pm25: number
  tier: PrimaryReadingReady['tier']
  /** `null` when the model does not say when it ran. */
  ageMs: number | null
  stale: boolean
  /** The forecast has run out, and this is what it said of an hour that is over. */
  over?: boolean
  /** The city a forecast was made for, and how far away it is. */
  city?: string
  km?: number
  /** Eight times out of ten the value is in here, where a model says so. */
  range?: [low: number, high: number]
}

/** Why the analysis says nothing about this place. */
type Gap = 'loading' | 'failed' | 'beyond-scale' | 'too-far'

/** Why a model does not. The forecast may have come, and still have nothing for this hour. */
export type Silence = Gap | 'no-hour'

export type Estimates = Record<Model, Estimate | Silence>

/** The range of a forecast hour, where it has both ends. */
export const rangeOf = ({ p10, p90 }: { p10: number | null; p90: number | null }): Estimate['range'] =>
  p10 !== null && p90 !== null ? [p10, p90] : undefined

/** The hours that are not over. The forecast is loaded once, and a tab can stay open for long. */
export const hoursLeft = ({ series24h }: Extract<TodayCamsState, { status: 'ready' }>, now: number) =>
  series24h
    .map((hour) => ({ ...hour, ms: Date.parse(hour.time) }))
    .filter(({ ms }) => ms + HOUR_MS > now)

export function analysisAt(
  frame: Frame | 'loading' | 'failed',
  spot: Spot,
  nowMs: number,
): Estimate | Gap {
  if (typeof frame === 'string') return frame
  const pm25 = valueAt(frame, spot)
  if (pm25 === undefined) return 'too-far'
  // The cells above 1,000 come empty, and next to no others. The value of a cleaner one
  // beside it would play down the smoke.
  if (pm25 === null || !isReportable(classifyPm25(pm25))) return 'beyond-scale'
  const ageMs = nowMs - frame.ms
  return { pm25, tier: tierFromPm25(pm25), ageMs, stale: staleAt(false, ageMs) }
}

export function forecastHere(cams: TodayCamsState, nowMs: number): Estimate | Silence {
  if (cams.status !== 'ready') return cams.status === 'loading' ? 'loading' : 'failed'
  // Drawn as if it were the air here, the value of a faraway city could clear
  // the sky over a town in smoke.
  if (cams.distanceKm > ADVICE_RADIUS_KM) return 'too-far'
  const [hour] = hoursLeft(cams, nowMs)
  const pm25 = hour?.p50 ?? cams.current
  const ageMs = ageAt(cams.updatedAt, nowMs)
  return {
    pm25,
    tier: tierFromPm25(pm25),
    ageMs,
    // An unknown age may be an old one, and a forecast can run out.
    stale: staleAt(cams.stale !== false, ageMs) || !hour,
    over: !hour,
    city: cams.cityName,
    km: cams.distanceKm,
    range: hour && rangeOf(hour),
  }
}

/** The estimate, if there is one. */
export const known = (said: Estimate | Silence): Estimate | null =>
  typeof said === 'string' ? null : said

/** The city that a forecast was made for, if it is not the one here, and how far away that is. */
export const otherCity = ({ city, km = 0 }: Estimate, here: Both | null) =>
  city && city !== here?.[0] ? { name: cityName(city), km: Math.round(km) } : null

/** The one whose value a scene shows: the analysis (DESIGN.md §9-1-8), unless it is clear that
    it has none here. */
export const leading = ({ analysis }: Pick<Estimates, 'analysis'>): Model =>
  analysis === 'loading' || known(analysis) ? 'analysis' : 'forecast'

export const MODEL_NAMES: Record<Model, Both> = {
  analysis: ['Model analysis', '모델 분석'],
  forecast: ['City forecast', '도시 예보'],
}

export const LEVEL_NAMES: Record<Estimate['tier'], Both> = {
  good: ['Good', '좋음'],
  moderate: ['Moderate', '보통'],
  usg: ['Unhealthy for sensitive groups', '민감군 주의'],
  unhealthy: ['Unhealthy', '나쁨'],
  'very-unhealthy': ['Very unhealthy', '매우 나쁨'],
  hazardous: ['Hazardous', '위험'],
  unknown: ['Unknown', '알 수 없음'],
}

/** Where a level ends (µg/m³), from the lowest to the highest. */
export const LEVEL_ENDS: [level: Estimate['tier'], end: number][] = [
  ['good', 15],
  ['moderate', 35],
  ['usg', 55],
  ['unhealthy', 75],
  ['very-unhealthy', 150],
  ['hazardous', Infinity],
]

/** General guidance, worded as an offer and never as medical advice. */
const ADVICE: Record<Estimate['tier'], Both> = {
  good: ['A fine time to be outside.', '밖에서 시간을 보내기 좋습니다.'],
  moderate: ['Most people can go about their day outside.', '대부분은 평소처럼 지내도 됩니다.'],
  usg: [
    'Most people can still go outside. Take it easier if dust affects you.',
    '대부분은 외출해도 됩니다. 먼지에 민감하다면 무리하지 마세요.',
  ],
  unhealthy: ['Consider limiting time outside.', '밖에 있는 시간을 줄이는 편이 좋습니다.'],
  'very-unhealthy': [
    'Consider staying indoors where possible.',
    '되도록 실내에 머무는 편이 좋습니다.',
  ],
  hazardous: ['Consider avoiding outdoor exposure.', '바깥 활동을 피하는 편이 좋습니다.'],
  unknown: ['', ''],
}

/** Not a value we can use, but no reason to call it a fine day either. The city forecast is
    never up there. */
export const OFF_SCALE: Both = [
  'The model analysis is off the top of our scale. Check a local source before you go out.',
  '모델 분석 값이 눈금 맨 위를 넘었습니다. 나가기 전에 가까운 곳의 측정값을 확인하세요.',
]

/** The same where there is only room for a number. */
export const OFF: Both = ['off the scale', '눈금 밖']

/** Said of a value that is too old to act on. */
export const OLD: Both = [
  'This value is old. The air may be different now.',
  '오래된 값입니다. 지금 공기와 다를 수 있습니다.',
]

/**
 * What to do about the value shown. A second model can raise the advice but never
 * talk a warning down. An old value gets none of its own: it would be about
 * another day.
 */
export function adviseOn(shown: Estimate, other: Estimate | Silence): Both {
  if (other === 'beyond-scale') return OFF_SCALE
  if (shown.stale) return OLD
  const second = known(other)
  const higher = second && !second.stale && TIER_RANK[second.tier] > TIER_RANK[shown.tier]
  return ADVICE[higher ? second.tier : shown.tier]
}

/** How far apart two values are, by the numbers that the screens show for them. */
export function gap(a: number, b: number) {
  const apart = Math.abs(Number(writeValue(a)) - Number(writeValue(b)))
  // They have one decimal at most, but 8.3 - 3.3 comes out as 5.000000000000001.
  return computeSourceAgreement(Math.round(apart * 10) / 10, 0)!
}

/** How far the other model is from the value shown. */
export function compare(shown: Estimate, other: Estimate | null, otherModel: Model): Both | null {
  if (!other || other.stale) return null
  if (other.tier !== shown.tier) {
    const [en, ko] = MODEL_NAMES[otherModel]
    const [level, levelKo] = LEVEL_NAMES[other.tier]
    const value = writeValue(other.pm25)
    // An old value comes without advice.
    const [advice, adviceKo] = shown.stale
      ? ['', '']
      : [' The advice follows the higher of the two.', ' 조언은 둘 중 높은 쪽을 따릅니다.']
    return [
      `The ${en.toLowerCase()} says ${value}, ${level.toLowerCase()}.${advice}`,
      `${ko}${particle(ko, '은', '는')} ${value}, ‘${levelKo}’입니다.${adviceKo}`,
    ]
  }
  if (shown.stale) return null
  const { diff, agree } = gap(shown.pm25, other.pm25)
  if (agree) {
    return ['The two models are within 5 of each other.', '두 모델의 차이가 5 이하입니다.']
  }
  return [
    `The two models are ${diff} apart but on the same level.`,
    `두 모델이 ${diff}만큼 다르지만 등급은 같습니다.`,
  ]
}

/** How wrong the value may be, or that its model does not say (DESIGN.md §4). */
export function writeDoubt({ range }: Pick<Estimate, 'range'>): Both {
  if (range) {
    const [low, high] = range.map(writeValue)
    return [
      `Eight times out of ten it is between ${low} and ${high}.`,
      `열 번 중 여덟 번은 ${low}에서 ${high} 사이입니다.`,
    ]
  }
  return [
    'This model gives no range or quality score.',
    '이 모델은 값의 범위나 품질 점수를 주지 않습니다.',
  ]
}

/** Whole numbers, with one decimal below ten, where it still says something. */
export function writeValue(pm25: number): string {
  if (pm25 < 10) return String(Math.round(pm25 * 10) / 10)
  const whole = Math.round(pm25)
  // 15 is the last good value: 15.2 written as "15, moderate" would look wrong.
  if (tierFromPm25(whole) !== tierFromPm25(pm25)) return String(Math.ceil(pm25 * 10) / 10)
  return String(whole)
}

/** "22 to 48", "22~48": from the lowest to the highest. */
export function writeFromTo(values: number[]): Both {
  const [low, high] = [Math.min(...values), Math.max(...values)].map(writeValue)
  return low === high ? [low, low] : [`${low} to ${high}`, `${low}~${high}`]
}

/** "5 hours ago", "5시간 전". */
export function writeAge(ms: number, lang: Lang): string {
  const hours = Math.max(1, Math.round(ms / 3_600_000))
  const ago = new Intl.RelativeTimeFormat(lang)
  return hours < 48 ? ago.format(-hours, 'hour') : ago.format(-Math.round(hours / 24), 'day')
}
