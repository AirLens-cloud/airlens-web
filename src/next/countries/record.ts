/** The yearly averages of every country, for the screens that compare them. */
import { fetchAllCountrySeries } from '../../api/countrySeries'
import { useCachedResource } from '../../hooks/useCachedResource'
import { WHO_PM25_ANNUAL_GUIDELINE as GUIDELINE } from '../../lib/config/countryCenters'
import { logger } from '../../lib/logger'
import type { Both } from '../lib/lang'
import { fullCountryName } from '../lib/place'

export interface Country {
  code: string
  name: Both
  /** Its yearly averages (µg/m³), from the first year of the record to the last. */
  years: number[]
}

export interface CountryRecord {
  from: number
  to: number
  /** From the clearest to the haziest in the last year. */
  countries: Country[]
  /** How many of them were brought in line with stations on the ground. */
  adjusted: number
}

/** The average of the last year. */
export const latest = ({ years }: Country): number => years[years.length - 1]

/** How much higher the last average is than the first one. */
export const changeOf = (country: Country): number => latest(country) - country.years[0]

/** Always with one decimal below ten: "9.0" stands above "8.8" in a column. */
const write = (size: number) => (size < 9.95 ? size.toFixed(1) : String(Math.round(size)))

/** One that is above the guideline never looks as if it met it: 5.04 is written as 5.1. */
export const writeAverage = (pm25: number): string =>
  write(pm25 > GUIDELINE ? Math.max(pm25, GUIDELINE + 0.1) : pm25)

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
    const countries = whole.map(({ countryCode, points }) => ({
      code: countryCode,
      name: fullCountryName(countryCode),
      years: points.map(({ pm25 }) => pm25),
    }))
    countries.sort((a, b) => latest(a) - latest(b) || a.name[0].localeCompare(b.name[0]))
    return { from, to, countries, adjusted: whole.filter(({ calibrated }) => calibrated).length }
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
