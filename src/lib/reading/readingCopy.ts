/**
 * readingCopy — the source-disclosure lines every headline surface (Home
 * hero, the floating capsule's panel) prints under a `PrimaryReadingReady`.
 * One place so the two surfaces can never word the same reading differently.
 */
import { DEFAULT_MAX_AGE_HOURS } from '../../api/gridSnapshot'
import { TIER_LABEL } from '../config/homeBriefing'
import { formatUtcTime } from '../home/whyNow'
import { TIER_RANK } from './tier'
import type { AqiTier } from '../../components/wireframe/AqiDot'
import type { PrimaryReadingReady, PrimaryReadingSecondary } from './resolvePrimaryReading'

/** The sources an `'unavailable'` reading tried — the `source` line of the
 * `WfDataState` every headline surface shows in place of a number. */
export const PRIMARY_READING_SOURCES = 'GEFS-Aerosols grid analysis or Open-Meteo CAMS forecast (via HF live-data)'

function distanceSuffix(distanceKm: number | null): string {
  return distanceKm != null ? ` · ${Math.round(distanceKm)} km` : ''
}

/** Where the headline number comes from. An analysis is never worded as a
 * measurement (DESIGN.md §8). */
export function readingSourceLine(reading: PrimaryReadingReady): string {
  if (reading.source === 'analysis') {
    return `Model analysis, nearest grid cell${distanceSuffix(reading.place.distanceKm)}`
  }
  const cc = reading.place.countryCode ? `, ${reading.place.countryCode}` : ''
  return `CAMS forecast for ${reading.place.label}${cc}${distanceSuffix(reading.place.distanceKm)}`
}

/** The CAMS city-forecast line under an analysis headline — its own value and
 * hour, which city it is for, how far that city is, and whether it is stale,
 * so it is never read as the analysis number's own uncertainty (Glass-box). */
export function secondaryForecastLine(secondary: PrimaryReadingSecondary): string {
  const at = secondary.validTimeIso ? ` at ${formatUtcTime(secondary.validTimeIso)}` : ''
  const stale = secondary.stale === true ? ' · stale' : ''
  return `City forecast (CAMS) · ${secondary.cityName}, ${secondary.countryCode}${distanceSuffix(
    secondary.distanceKm,
  )} · ${Math.round(secondary.pm25)} µg/m³${at}${stale}`
}

/** One grid cell. A city forecast farther away than this is about another
 * place: it neither changes the advice for this one nor gives any. */
export const ADVICE_RADIUS_KM = 100

export interface AdviceLevel {
  /** `'unknown'` when no advice is given; `note` then says why. */
  tier: AqiTier
  /** Set when the advice is not simply the headline's own level. */
  note: string | null
}

/**
 * The level health advice follows. The headline stays the grid analysis, but
 * the two models can land levels apart (2026-12-23, Riyadh: 7 and 255), and
 * "a good day to be outside" under the lower one would be unsafe if the other
 * is right. So advice follows the higher level and says why. It never follows
 * the lower one: a second model cannot talk the headline's warning down.
 *
 * A stale headline, or one that is only a faraway city's forecast, gets no
 * advice at all: "a good day to be outside" would be about another time or
 * another place.
 */
export function adviceLevel(reading: PrimaryReadingReady): AdviceLevel {
  if (reading.stale) return { tier: 'unknown', note: staleReadingNote(reading) }
  const { label, distanceKm } = reading.place
  if (reading.source === 'forecast' && distanceKm !== null && distanceKm > ADVICE_RADIUS_KM) {
    return {
      tier: 'unknown',
      note: `The nearest city with a forecast is ${label}, ${Math.round(distanceKm)} km away, so there is no advice for this place.`,
    }
  }
  const other = reading.secondary
  if (
    !other ||
    // `null` is an unknown age, and an unknown age may be an old one.
    other.stale !== false ||
    other.distanceKm > ADVICE_RADIUS_KM ||
    TIER_RANK[other.tier] <= TIER_RANK[reading.tier]
  ) {
    return { tier: reading.tier, note: null }
  }
  return {
    tier: other.tier,
    note: `This follows the city forecast (${Math.round(other.pm25)} µg/m³, ${TIER_LABEL[
      other.tier
    ].toLowerCase()}): the two models disagree, and it is the higher one.`,
  }
}

/** What a stale headline says in place of tier-based health advice — advice
 * on a days-old number would read as current guidance. */
export function staleReadingNote(reading: PrimaryReadingReady): string {
  return reading.ageMs === null
    ? 'Stale — its publish time is unknown, so it may not reflect the air now.'
    : `Stale — published more than ${DEFAULT_MAX_AGE_HOURS}h ago, so it may not reflect the air now.`
}
