#!/usr/bin/env -S node --experimental-strip-types
/**
 * country-averages.mjs — writes src/next/countries/averages.json: the yearly
 * average of PM2.5 in every country of src/next/countries/regions.ts, weighted
 * by where people live, from the table that Washington University publishes
 * with its satellite-derived estimates (https://www.satpm.org, CC BY 4.0).
 *
 * The values are theirs, unchanged. Run it by hand when they publish a new
 * edition, about once a year, and read the difference before it is committed:
 *
 *   node --experimental-strip-types scripts/country-averages.mjs
 *
 * They keep two editions up to date. This one reaches a year further, and has
 * more of the changes that stations measured in recent years. The other one,
 * V6.GL.03, comes from their newest method.
 *
 * A new edition changes the years before as well, and not always for the
 * better: set it beside what stations measured first (South Korea, Japan and
 * China publish national averages), and work out LIKELY in record.ts again.
 */
import { writeFile } from 'node:fs/promises'
import { countriesOf, REGIONS } from '../src/next/countries/regions.ts'

const EDITION = 'V5.GL.07.02'
const PAGE = 'https://www.satpm.org/satpm-v5-gl-07-02'
const TABLE =
  'https://satpmdata.s3.amazonaws.com/V5GL0702/RegionSummaries/GlobalPM25-V5GL0702-Annual-1998-2025-wThresFrac.csv'
const [FROM, TO] = [1998, 2025]
const OUT = new URL('../src/next/countries/averages.json', import.meta.url)

/** What the table calls those that Node has another name for. */
const NAMES = {
  BA: 'Bosnia and Herzegovina',
  CD: 'Democratic Republic of the Congo',
  CG: 'Republic of Congo',
  CI: "Côte d'Ivoire",
  CZ: 'Czech Republic',
  MK: 'Macedonia',
  MM: 'Myanmar',
  PS: 'Palestina',
  SZ: 'Swaziland',
  TR: 'Turkey',
  TT: 'Trinidad and Tobago',
}

const answer = await fetch(TABLE)
if (!answer.ok) throw new Error(`HTTP ${answer.status}`)
const [head, ...rows] = (await answer.text()).trim().split(/\r?\n/).map((line) => line.split(','))
const [region, year, average] = ['Region', 'Year', 'Population-Weighted PM2.5 [ug/m3]'].map((name) => {
  const at = head.indexOf(name)
  if (at < 0) throw new Error(`the table has no column "${name}"`)
  return at
})

const table = new Map(rows.map((row) => [`${row[region]} ${row[year]}`, Number(row[average])]))
const english = new Intl.DisplayNames('en', { type: 'region' })
const years = Array.from({ length: TO - FROM + 1 }, (_, i) => FROM + i)

const lines = REGIONS.flatMap(([region]) => countriesOf(region))
  .sort()
  .map((code) => {
    const name = NAMES[code] ?? english.of(code)
    const averages = years.map((year) => table.get(`${name} ${year}`))
    if (!averages.every((value) => value > 0)) throw new Error(`${code}: not every year of "${name}" is there`)
    return `    "${code}": [${averages.join(', ')}]`
  })

await writeFile(
  OUT,
  `{\n  "edition": "${EDITION}",\n  "page": "${PAGE}",\n  "from": ${FROM},\n  "averages": {\n${lines.join(',\n')}\n  }\n}\n`,
)
console.log(`${lines.length} countries, ${FROM} to ${TO}`)
