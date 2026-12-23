/** How the redesigned screens write a PM2.5 value, its level and its age. */
import type { PrimaryReadingReady } from '../../lib/reading/resolvePrimaryReading'
import type { Lang } from './lang'
import type { Both } from './place'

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
  return String(pm25 < 10 ? Math.round(pm25 * 10) / 10 : Math.round(pm25))
}

/** "5 hours ago", "5시간 전". */
export function writeAge(ms: number, lang: Lang): string {
  const hours = Math.max(1, Math.round(ms / 3_600_000))
  const ago = new Intl.RelativeTimeFormat(lang)
  return hours < 48 ? ago.format(-hours, 'hour') : ago.format(-Math.round(hours / 24), 'day')
}
