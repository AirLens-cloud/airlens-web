/**
 * Country PM2.5 panel reader — `insights-data/policy/panel_acag.json` on the HF
 * live dataset, mapped onto the `CountryPanel` contract the Insights surface
 * consumes.
 *
 * ONE source for every country and year: Washington University's satellite-based
 * annual PM2.5 (ACAG V6), weighted by where people live. The per-country files
 * this module used to read averaged whatever sources a year happened to have —
 * the satellite estimate alone up to 2014, then a mix — so 119 of 164 countries
 * fell by over 40% or rose by over two thirds in the very year their mix
 * changed (Korea "fell" from 29.2 to 14.8 between 2014 and 2015). It is also the
 * panel behind 117 of the 119 SDID policy estimates.
 *
 * It is an ESTIMATE, not a station reading, and every caller has to say so.
 */
import { HF_LIVE_BASE } from '../lib/config/dataSources'
import type { CountryPanel, CountryPanelPoint } from '../types/policy'

const PANEL_URL = `${HF_LIVE_BASE}/insights-data/policy/panel_acag.json`

interface RawPanelRow {
  country_code?: string
  year?: number
  pm25?: number | null
  pm25_p10?: number | null
  pm25_p90?: number | null
  calibrated?: boolean
}

interface RawPanel {
  rows?: RawPanelRow[]
  generatedAt?: string | null
}

interface CountryRows {
  points: Map<number, CountryPanelPoint>
  calibrated: boolean
}

interface LoadedPanel {
  byCountry: Map<string, CountryRows>
  generatedAt: string | null
}

/** What the published panel covers, across all countries. */
export interface PanelCoverage {
  countries: number
  /** Countries whose level was adjusted to their own ground stations. */
  calibratedCountries: number
  firstYear: number
  lastYear: number
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/**
 * A row with no usable mean is dropped, not zero-filled. p10/p90 stay null
 * independently — a published mean without a published range is a real state,
 * and inventing one from the mean is exactly what this reader exists to avoid.
 *
 * ONE POINT PER YEAR is part of the contract, enforced here rather than assumed:
 * consumers read the series as a year-indexed sequence, and the trend chart's
 * band walks adjacent years. Two rows for one year is a publisher bug; the last
 * one wins, which is arbitrary but defined.
 */
function groupRows(rows: RawPanelRow[]): Map<string, CountryRows> {
  const byCountry = new Map<string, CountryRows>()
  for (const r of rows) {
    const code = typeof r?.country_code === 'string' ? r.country_code.toUpperCase() : ''
    if (!code || !finite(r.year) || !finite(r.pm25)) continue
    const country = byCountry.get(code) ?? { points: new Map(), calibrated: false }
    country.points.set(r.year, {
      year: r.year,
      pm25: r.pm25,
      p10: finite(r.pm25_p10) ? r.pm25_p10 : null,
      p90: finite(r.pm25_p90) ? r.pm25_p90 : null,
    })
    country.calibrated = r.calibrated === true
    byCountry.set(code, country)
  }
  return byCountry
}

const byYear = ({ points }: CountryRows) => [...points.values()].sort((a, b) => a.year - b.year)

async function loadPanel(): Promise<LoadedPanel> {
  const res = await fetch(PANEL_URL)
  if (!res.ok) throw new Error(`panel_acag.json: HTTP ${res.status}`)
  const raw = (await res.json()) as RawPanel
  const byCountry = groupRows(Array.isArray(raw?.rows) ? raw.rows : [])
  if (byCountry.size === 0) throw new Error('panel_acag.json: no usable rows')
  return { byCountry, generatedAt: raw.generatedAt ?? null }
}

/**
 * Every country sits in one file (47 KB compressed), so all callers on a page
 * share one request. A failed read is forgotten, so the next caller tries again
 * instead of replaying the failure.
 */
let panelRequest: Promise<LoadedPanel> | null = null

function readPanel(): Promise<LoadedPanel> {
  panelRequest ??= loadPanel().catch((err: unknown) => {
    panelRequest = null
    throw err
  })
  return panelRequest
}

/** Test seam — drops the shared file so the next read fetches again. */
export function resetCountryPanelCache(): void {
  panelRequest = null
}

/**
 * One country's satellite-based series.
 *
 * `null` means ABSENT: the file was read and this country is not in it. A failed
 * read — any HTTP error, a network error, unparseable JSON — THROWS, so the
 * caller can say "could not be read" instead of "there is no data", which are
 * different facts about the world.
 */
export async function fetchCountrySeries(
  countryCode: string,
  meta?: { countryName?: string | null; flag?: string | null },
): Promise<CountryPanel | null> {
  const cc = (countryCode ?? '').toUpperCase()
  if (!/^[A-Z]{2,3}$/.test(cc)) return null
  const { byCountry, generatedAt } = await readPanel()
  const country = byCountry.get(cc)
  if (!country) return null
  return {
    countryCode: cc,
    countryName: meta?.countryName ?? null,
    flag: meta?.flag ?? null,
    points: byYear(country),
    calibrated: country.calibrated,
    generatedAt,
  }
}

/** The series of every country there is. Throws when the file could not be read. */
export async function fetchAllCountrySeries(): Promise<
  Pick<CountryPanel, 'countryCode' | 'points' | 'calibrated'>[]
> {
  const { byCountry } = await readPanel()
  return [...byCountry].map(([countryCode, country]) => ({
    countryCode,
    points: byYear(country),
    calibrated: country.calibrated,
  }))
}

/** What the panel covers. Throws when the file could not be read. */
export async function fetchPanelCoverage(): Promise<PanelCoverage> {
  const { byCountry } = await readPanel()
  const countries = [...byCountry.values()]
  const years = countries.flatMap((c) => [...c.points.keys()])
  return {
    countries: countries.length,
    calibratedCountries: countries.filter((c) => c.calibrated).length,
    firstYear: Math.min(...years),
    lastYear: Math.max(...years),
  }
}
