/** The yearly averages of every country, for the screens that compare them. */
import { fetchAllCountrySeries } from '../../api/countrySeries'
import { useCachedResource } from '../../hooks/useCachedResource'
import { WHO_PM25_ANNUAL_GUIDELINE as GUIDELINE } from '../../lib/config/countryCenters'
import { logger } from '../../lib/logger'
import { rangeOf, type Estimate } from '../lib/air'
import type { Both } from '../lib/lang'
import { fullCountryName } from '../lib/place'

export interface Country {
  code: string
  name: Both
  /** Its yearly averages (µg/m³), from the first year of the record to the last. */
  years: number[]
  /** Where each of them may lie: eight in ten of the gaps between such estimates and
      stations on the ground were no wider. */
  ranges: Estimate['range'][]
  /** They were brought in line with stations in the country. */
  adjusted: boolean
}

export interface CountryRecord {
  from: number
  to: number
  /** From the clearest to the haziest in the last year. */
  countries: Country[]
}

/** The average of the last year. */
export const latest = ({ years }: Country): number => years[years.length - 1]

/** How much higher the last average is than the first one. */
export const changeOf = (country: Country): number => latest(country) - country.years[0]

/** Always with one decimal below ten: "9.0" stands above "8.8" in a column. */
const write = (size: number) => (size < 9.95 ? size.toFixed(1) : String(Math.round(size)))

/** One that is above a limit never looks as if it met it: 5.04 is written as 5.1. */
export function writeAverage(pm25: number, limits = [GUIDELINE]): string {
  const hidden = limits.find((limit) => pm25 > limit && Number(write(pm25)) <= limit)
  return hidden === undefined ? write(pm25) : Math.max(pm25, hidden + 0.1).toFixed(1)
}

/** "5.2 times the WHO guideline". */
export function writeAgainst(pm25: number): Both {
  if (pm25 <= GUIDELINE) return ['Within the WHO guideline', 'WHO 권고 안']
  const times = Math.round((pm25 / GUIDELINE) * 10) / 10
  return times > 1
    ? [`${times} times the WHO guideline`, `WHO 권고의 ${times}배`]
    : ['Just above the WHO guideline', 'WHO 권고를 조금 넘음']
}

/** "−14", "+0.4". */
export function writeChange(by: number): string {
  const size = write(Math.abs(by))
  return size === '0.0' ? '0' : (by < 0 ? '−' : '+') + size
}

/** The one in the middle: a few that are far out do not move it. */
const middle = (years: number[]) => years.sort((a, b) => a - b)[years.length >> 1]

/** That it failed is kept as long as the page: the button under the message loads it again. */
export async function fetchRecord(): Promise<CountryRecord | 'failed'> {
  try {
    const all = await fetchAllCountrySeries()
    const from = middle(all.map(({ points }) => points[0].year))
    const to = middle(all.map(({ points }) => points[points.length - 1].year))
    const cut = all.map(({ points, ...rest }) => ({
      ...rest,
      points: points.filter(({ year }) => year >= from && year <= to),
    }))
    // One with a year missing cannot be set beside the others.
    const whole = cut.filter(({ points }) => points.length === to - from + 1)
    if (whole.length === 0) throw new Error('no country has all of the years')
    const countries = whole.map(({ countryCode, points, calibrated }) => ({
      code: countryCode,
      name: fullCountryName(countryCode),
      years: points.map(({ pm25 }) => pm25),
      ranges: points.map(rangeOf),
      adjusted: calibrated,
    }))
    countries.sort((a, b) => latest(a) - latest(b) || a.name[0].localeCompare(b.name[0]))
    return { from, to, countries }
  } catch (error) {
    logger.warn('yearly averages unavailable:', error)
    return 'failed'
  }
}

/** What is known of whole years is made anew once a year at most. */
export const DAY_MS = 86_400_000

export const useRecord = () =>
  useCachedResource<CountryRecord | 'loading' | 'failed'>(
    'country-record',
    fetchRecord,
    DAY_MS,
    'loading',
  )
