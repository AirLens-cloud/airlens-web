/** Which PM2.5 value the redesigned screens show, and how they write it. */
import { ADVICE_RADIUS_KM } from '../../lib/reading/readingCopy'
import type { PrimaryReading, PrimaryReadingReady } from '../../lib/reading/resolvePrimaryReading'
import { tierFromPm25 } from '../../lib/reading/tier'
import type { Both, Lang } from './lang'

/**
 * The reading, unless it is for somewhere else: without an analysis, all there
 * is may be the forecast of a faraway city. Drawn as if it were the air here, it
 * could clear the sky over a town in smoke.
 */
export function readingHere(reading: PrimaryReading): PrimaryReading {
  const elsewhere =
    reading.status === 'ready' && (reading.place.distanceKm ?? 0) > ADVICE_RADIUS_KM
  return elsewhere ? { status: 'unavailable' } : reading
}

export const LEVEL_NAMES: Record<PrimaryReadingReady['tier'], Both> = {
  good: ['Good', '좋음'],
  moderate: ['Moderate', '보통'],
  usg: ['Unhealthy for sensitive groups', '민감군 주의'],
  unhealthy: ['Unhealthy', '나쁨'],
  'very-unhealthy': ['Very unhealthy', '매우 나쁨'],
  hazardous: ['Hazardous', '위험'],
  unknown: ['Unknown', '알 수 없음'],
}

/** Whole numbers, with one decimal below ten, where it still says something. */
export function writeValue(pm25: number): string {
  if (pm25 < 10) return String(Math.round(pm25 * 10) / 10)
  const whole = Math.round(pm25)
  // 15 is the last good value: 15.2 written as "15, moderate" would look wrong.
  if (tierFromPm25(whole) !== tierFromPm25(pm25)) return String(Math.ceil(pm25 * 10) / 10)
  return String(whole)
}

/** "5 hours ago", "5시간 전". */
export function writeAge(ms: number, lang: Lang): string {
  const hours = Math.max(1, Math.round(ms / 3_600_000))
  const ago = new Intl.RelativeTimeFormat(lang)
  return hours < 48 ? ago.format(-hours, 'hour') : ago.format(-Math.round(hours / 24), 'day')
}
