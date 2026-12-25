/** The yearly averages of every country, for the screens that compare them. */
import { WHO_PM25_ANNUAL_GUIDELINE as GUIDELINE } from '../../lib/config/countryCenters'
import type { Both } from '../lib/lang'
import { fullCountryName } from '../lib/place'
import { averages, edition, from, page, to } from './averages.json'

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

/** The estimates as they were published. `scripts/country-averages.mjs` writes the file. */
export const RECORD: CountryRecord = {
  from,
  to,
  countries: Object.entries(averages)
    .map(([code, years]) => ({ code, name: fullCountryName(code), years }))
    .sort((a, b) => latest(a) - latest(b) || a.name[0].localeCompare(b.name[0])),
}

/** "In 2025, 5 of 170 countries met the WHO guideline". */
export function writeMet({ to, countries }: CountryRecord): Both {
  const met = countries.filter((country) => latest(country) <= GUIDELINE).length
  return [
    `In ${to}, ${met} of ${countries.length} countries met the WHO guideline`,
    `${to}년에 WHO 권고를 지킨 나라는 ${countries.length}곳 중 ${met}곳입니다`,
  ]
}

export function writeIntro({ countries }: CountryRecord): Both {
  const [first, last] = [countries[0], countries[countries.length - 1]]
  const [low, high] = [first, last].map((country) => writeAverage(latest(country)))
  return [
    `The guideline is a yearly average of ${GUIDELINE} µg/m³ or less. Here one view is hidden by each country’s estimated average, from ${first.name[0]} at ${low} to ${last.name[0]} at ${high}.`,
    `권고는 연평균 ${GUIDELINE} µg/m³ 이하입니다. 한 풍경을 나라마다 추정한 연평균만큼 가렸습니다. ${first.name[1]} ${low}에서 ${last.name[1]} ${high}까지입니다.`,
  ]
}

/** Whose they are, and where they say how they made them. */
export const SOURCE = { name: `WashU SatPM ${edition}`, url: page }

/** An average that stations measured was mostly within this many times the estimate: 82 in 100
    of the 449 that OpenAQ and the EEA have for 77 of these countries, and 75 in 100 of the 829
    that IQAir has for 129 of them. Where each country counts the same it is 73 and 68: many have
    stations in their largest cities only. */
export const LIKELY = [0.85, 1.6] as const
