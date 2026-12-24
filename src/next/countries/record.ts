/** The yearly averages of every country, for the screens that compare them. */
import { fetchAllCountrySeries } from '../../api/countrySeries'
import { useCachedResource } from '../../hooks/useCachedResource'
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

export async function fetchRecord(): Promise<CountryRecord | 'failed'> {
  try {
    const all = await fetchAllCountrySeries()
    const [from, to] = [Math.min, Math.max].map((end) =>
      end(...all.flatMap(({ points }) => points.map(({ year }) => year))),
    )
    // One with a year missing cannot be set beside the others.
    const whole = all.filter(({ points }) => points.length === to - from + 1)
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

/** It is made anew once a year at most. */
const DAY_MS = 86_400_000

export const useRecord = () =>
  useCachedResource<CountryRecord | 'loading' | 'failed'>(
    'country-record',
    fetchRecord,
    DAY_MS,
    'loading',
  )
