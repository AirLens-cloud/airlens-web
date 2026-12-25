/**
 * CountryProfile — /country/:code. Regional Evidence Portrait (Wave D-3).
 *
 * No router in this repo (`App.tsx` — plain pathname branching); this
 * component takes the ISO country code as a prop rather than reading the URL
 * itself, so whichever branch wires up the `/country/:code` path only needs
 * to extract the segment and pass it down.
 *
 * Order (§2/§4 of `country-profile-regional-evidence-portrait.md`): summary
 * → city distribution → source coverage / policy evidence → dataset link.
 * Reversing this — leading with a policy verdict before the air-quality summary
 * — is the one thing the spec calls a design violation, so it is preserved
 * here even though this page has no shell to enforce it structurally yet.
 *
 * The headline is a government's own station average where we have one
 * (`content/officialAnnualPm25.ts`), with the satellite-based estimate beneath
 * it for comparison; everywhere else the estimate leads and says it is one.
 *
 * `fetchCountrySeries` already distinguishes "the panel does not cover this
 * country" (null) from "the panel could not be read" (throw) — this page
 * renders those as different states rather than collapsing both into one empty
 * screen, per the spec's non-negotiable principle.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import { fetchCountrySeries } from '../api/countrySeries'
import {
  fetchCountryPolicyImpact,
  fetchPolicyIndex,
  attGateReason,
  attReliability,
} from '../api/policy'
import { officialAnnualPm25 } from '../content/officialAnnualPm25'
import { POLICY_COMPARISON_NOTICE } from '../content/policyComparison'
import { loadCityCatalog, type WeatherCity } from '../lib/cityCatalog'
import { WHO_PM25_ANNUAL_GUIDELINE } from '../lib/config/countryCenters'
import type { CountryPanel } from '../types/policy'
import type { PolicyIndexEntry, PolicyImpact } from '../types/policy'
import WfPlaceholder from '../components/wireframe/WfPlaceholder'
import PublicPageContainer from '../components/wireframe/PublicPageContainer'
import TrustLine from '../components/wireframe/TrustLine'
import '../styles/catalog.css'

export interface CountryProfileProps {
  code: string
}

type PageStatus = 'loading' | 'ready' | 'no-coverage'

/** `ready` with a null panel means the panel was read and has no such country. */
interface PanelSection {
  status: 'ready' | 'error'
  panel: CountryPanel | null
}

interface PolicySection {
  status: 'ready' | 'no-estimate' | 'error'
  impact: PolicyImpact | null
}

/**
 * `ready` with zero cities ("this country has no catalogued cities") and
 * `error` ("the city catalogue could not be read") are different facts and
 * must render differently — collapsing a `loadCityCatalog()` rejection into
 * an empty array would present a network failure as an honest "no cities"
 * verdict, which is the one thing this page exists to avoid (see the
 * `policy` section's identical rejected/no-estimate split just below).
 */
interface CitiesSection {
  status: 'ready' | 'error'
  cities: WeatherCity[]
}

interface ProfileState {
  status: PageStatus
  panelSection: PanelSection
  /** False when the country list (names, flags, national standards) could not be read. */
  indexRead: boolean
  indexEntry: PolicyIndexEntry | null
  citiesSection: CitiesSection
  policy: PolicySection
}

const INITIAL: ProfileState = {
  status: 'loading',
  panelSection: { status: 'ready', panel: null },
  indexRead: true,
  indexEntry: null,
  citiesSection: { status: 'ready', cities: [] },
  policy: { status: 'ready', impact: null },
}

function normalizeCode(code: string): string {
  return code.trim().toUpperCase()
}

const RELIABILITY_COPY: Record<string, string> = {
  reliable: 'Distinguishable from zero — read alongside its confidence interval.',
  insignificant: 'A difference was not confirmed — the interval includes zero.',
  unstable: 'The synthetic control diverged before treatment; this estimate is not trustworthy.',
  no_data: 'No estimate was produced.',
}

export default function CountryProfile({ code }: CountryProfileProps) {
  const cc = normalizeCode(code)
  // Keyed by the code it answers, the same pattern `useInsightsDetail` uses —
  // so a result settling for a previous code is never shown under a new
  // one's heading, and switching code returns to "loading" by derivation
  // (below) rather than by an extra synchronous setState at the top of the
  // effect (which retriggers a render on every code change for no reason).
  const [settled, setSettled] = useState<{ code: string; state: ProfileState } | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      const [panelResult, indexResult, citiesResult, impactResult] = await Promise.allSettled([
        fetchCountrySeries(cc),
        fetchPolicyIndex(),
        loadCityCatalog(),
        fetchCountryPolicyImpact(cc),
      ])
      if (cancelled) return

      const panelSection: PanelSection =
        panelResult.status === 'fulfilled'
          ? { status: 'ready', panel: panelResult.value }
          : { status: 'error', panel: null }

      const index = indexResult.status === 'fulfilled' ? indexResult.value : []
      // `fetchPolicyIndex` answers a failed read with an empty list, and the
      // published list never is empty.
      const indexRead = index.length > 0
      const indexEntry = index.find((e) => e.countryCode.toUpperCase() === cc) ?? null
      const noPolicy = impactResult.status === 'fulfilled' && impactResult.value === null

      // Everything was read and nothing knows this code: there is nothing to show.
      if (
        panelSection.status === 'ready' &&
        !panelSection.panel &&
        indexRead &&
        !indexEntry &&
        noPolicy &&
        !officialAnnualPm25(cc)
      ) {
        setSettled({ code: cc, state: { ...INITIAL, status: 'no-coverage' } })
        return
      }

      const citiesSection: CitiesSection =
        citiesResult.status === 'fulfilled'
          ? { status: 'ready', cities: citiesResult.value.filter((c) => c.countryCode.toUpperCase() === cc) }
          : { status: 'error', cities: [] }

      let policy: PolicySection
      if (impactResult.status === 'rejected') {
        policy = { status: 'error', impact: null }
      } else if (impactResult.value === null) {
        policy = { status: 'no-estimate', impact: null }
      } else {
        policy = { status: 'ready', impact: impactResult.value }
      }

      setSettled({ code: cc, state: { status: 'ready', panelSection, indexRead, indexEntry, citiesSection, policy } })
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [cc])

  const state = settled?.code === cc ? settled.state : INITIAL

  if (state.status === 'loading') {
    return (
      <PublicPageContainer tier="hub" className="cat-page">
        <div className="cat-shell">
          <WfPlaceholder height={220} label={`Loading ${cc}…`} />
        </div>
      </PublicPageContainer>
    )
  }

  if (state.status === 'no-coverage') {
    return (
      <PublicPageContainer tier="hub" className="cat-page">
        <div className="cat-shell">
          <h1 className="cat-title">{cc}</h1>
          <p className="cat-empty" data-testid="country-no-coverage">
            AirLens has no yearly PM2.5 or policy record for this country code.
          </p>
        </div>
      </PublicPageContainer>
    )
  }

  const { panelSection, indexRead, indexEntry, citiesSection, policy } = state
  const { panel } = panelSection
  const name = indexEntry?.country ?? panel?.countryName ?? cc
  const official = officialAnnualPm25(cc)
  const measured = official?.points.at(-1) ?? null
  const estimate = panel?.points.at(-1) ?? null
  const headline = measured ?? estimate
  // The government publishes whole numbers; "16.0" would claim a digit it does not.
  const headlineText = measured ? String(measured.pm25) : (estimate?.pm25.toFixed(1) ?? null)
  const measuredInEstimateYear = official?.points.find((p) => p.year === estimate?.year) ?? null
  const legalStandard = indexEntry?.pm25AnnualStandard ?? null
  const maxBar = Math.max(
    measured?.pm25 ?? 0,
    estimate?.pm25 ?? 0,
    legalStandard ?? 0,
    WHO_PM25_ANNUAL_GUIDELINE,
  )

  return (
    <PublicPageContainer tier="hub" className="cat-page">
      <div className="cat-shell">
        {/* ① country summary */}
        <header className="cat-header fluid-enter" style={{ '--enter-i': 0 } as CSSProperties}>
          <div>
            <h1 className="cat-title">
              {indexEntry?.flag ? <span aria-hidden="true">{indexEntry.flag} </span> : null}
              {name}
            </h1>
            {headline ? (
              <p className="cat-subtitle">
                PM2.5 annual mean, {headline.year} ·{' '}
                <span className="cat-nature-badge">{measured ? 'measured at stations' : 'satellite-based estimate'}</span>
              </p>
            ) : null}
          </div>
          {headline ? <span className="cat-value num">{headlineText} µg/m³</span> : null}
        </header>

        {!indexRead ? (
          <p className="cat-error" data-testid="country-index-error">
            The country list could not be read, so this country's name and national standard may be missing here.
          </p>
        ) : null}
        {official && measured ? (
          <p className="cat-note" data-testid="country-official">
            Averaged from {name}'s own government stations: the {official.basis}. It was{' '}
            {official.points[0].pm25} in {official.points[0].year}. Source:{' '}
            <a className="cat-link" href={official.sourceUrl} target="_blank" rel="noopener noreferrer">
              {official.sourceName}
            </a>{' '}
            (page updated {official.sourceUpdated}).
          </p>
        ) : null}
        {official && estimate ? (
          <p className="cat-note" data-testid="country-estimate-comparison">
            For comparison, a satellite-based estimate puts {estimate.year} at {estimate.pm25.toFixed(1)} µg/m³
            {estimate.p10 !== null && estimate.p90 !== null
              ? ` (p10–p90 ${estimate.p10.toFixed(1)}–${estimate.p90.toFixed(1)})`
              : ''}
            {measuredInEstimateYear ? `; the stations averaged ${measuredInEstimateYear.pm25} that year.` : '.'}
          </p>
        ) : null}
        {panelSection.status === 'error' ? (
          <p className="cat-error" data-testid="country-estimate-error">
            The satellite-based yearly estimate could not be read. This is a failure to read it, not a
            statement that {name} has none.
          </p>
        ) : !panel && !official ? (
          <p className="cat-note" data-testid="country-no-estimate">
            The satellite-based yearly panel does not cover {name}, so there is no yearly PM2.5 to show here.
          </p>
        ) : null}

        {headline ? (
          <>
            {/* UI Tier-1 P3-B: annual-aggregate data has no hourly timestamp, so
                `ageLabel` (not `ageMs`) states the real granularity ("as of
                {year}") rather than a misleading hour count. No DQSS field
                exists for either series — withheld, honestly, not guessed. */}
            <TrustLine
              ageLabel={`as of ${headline.year}`}
              dqss={{ available: false, reason: 'not computed for this data source' }}
              uncertainty={
                !measured && estimate && estimate.p10 !== null && estimate.p90 !== null
                  ? { available: true, p10: estimate.p10, p90: estimate.p90, unit: 'µg/m³' }
                  : { available: false, reason: measured ? 'not published with the station average' : 'not published for this country/year' }
              }
            />

            <div className="cat-bars" role="img" aria-label={`${cc} annual mean vs WHO guideline and national standard`}>
              {measured ? <BarRow label={`Measured ${measured.year}`} value={measured.pm25} max={maxBar} active /> : null}
              {estimate ? <BarRow label={`Estimated ${estimate.year}`} value={estimate.pm25} max={maxBar} active={!measured} /> : null}
              <BarRow label="WHO guideline" value={WHO_PM25_ANNUAL_GUIDELINE} max={maxBar} />
              {legalStandard !== null ? <BarRow label="National standard" value={legalStandard} max={maxBar} /> : null}
            </div>
            {indexRead && legalStandard === null ? (
              <p className="cat-note">No national annual PM2.5 standard is published for {cc} in the catalogue.</p>
            ) : null}
          </>
        ) : null}

        {/* ② city distribution */}
        <section aria-labelledby="cat-cities-title" className="fluid-enter" style={{ '--enter-i': 1 } as CSSProperties}>
          <h2 id="cat-cities-title" className="cat-band-title">City distribution</h2>
          {citiesSection.status === 'error' ? (
            <p className="cat-note" data-testid="country-cities-error">
              The city catalogue could not be read. This is a failure to read it, not a
              statement that {cc} has no catalogued cities.
            </p>
          ) : citiesSection.cities.length === 0 ? (
            <p className="cat-empty" data-testid="country-no-cities">
              The live city forecast covers no city in this country.
            </p>
          ) : (
            <>
              <ul className="cat-city-list" data-testid="country-city-list">
                {citiesSection.cities.map((c) => (
                  <li key={`${c.name}-${c.lat}-${c.lon}`} className="cat-city-item">
                    {c.name}
                  </li>
                ))}
              </ul>
              <p className="cat-note">
                {citiesSection.cities.length === 1
                  ? `The live city forecast covers one city in ${cc}`
                  : `The live city forecast covers ${citiesSection.cities.length} cities in ${cc}`}
                {' — not every city in this country.'}
              </p>
            </>
          )}
        </section>

        {/* ③ source coverage / ④ policy evidence */}
        <div className="cat-duo fluid-enter" style={{ '--enter-i': 2 } as CSSProperties}>
          <section aria-labelledby="cat-sources-title">
            <h2 id="cat-sources-title" className="cat-band-title">Source coverage</h2>
            <div className="cat-chip-row">
              {official ? <span className="cat-chip">government stations</span> : null}
              {panel ? <span className="cat-chip">WashU ACAG V6, satellite-based</span> : null}
              {panelSection.status === 'error' ? (
                <span className="cat-chip cat-chip--muted">satellite-based estimate could not be read</span>
              ) : !official && !panel ? (
                <span className="cat-chip cat-chip--muted">not published</span>
              ) : null}
            </div>
            {panel && estimate ? (
              <p className="cat-note">
                The satellite-based estimate runs {panel.points[0].year}–{estimate.year} and is weighted by where
                people live. Its level is {panel.calibrated ? '' : 'not '}adjusted to ground stations in {name}.
              </p>
            ) : null}
          </section>

          <section aria-labelledby="cat-policy-title">
            <h2 id="cat-policy-title" className="cat-band-title">Policy evidence</h2>
            {policy.status === 'error' ? (
              <p className="cat-note">This country's policy evidence could not be read.</p>
            ) : policy.status === 'no-estimate' ? (
              <p className="cat-note">No policy impact estimate has been run for {cc}.</p>
            ) : (
              <PolicyEvidence impact={policy.impact!} />
            )}
            <a className="cat-link" href={`/insights?country=${cc}`}>
              Full analysis → /insights
            </a>
          </section>
        </div>

        {/* ⑤ dataset snapshot */}
        <p className="cat-note">
          <a className="cat-link" href="/datasets">
            The source product for this country's data → /datasets
          </a>
        </p>
      </div>
    </PublicPageContainer>
  )
}

function BarRow({ label, value, max, active }: { label: string; value: number; max: number; active?: boolean }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className="cat-bar-row">
      <span className="cat-bar-label m">{label}</span>
      <div className="cat-bar-track">
        <div className={`cat-bar-fill${active ? ' cat-bar-fill--active' : ''}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="cat-bar-value num">{Number.isInteger(value) ? value : value.toFixed(1)}</span>
    </div>
  )
}

function PolicyEvidence({ impact }: { impact: PolicyImpact }) {
  const reliability = attReliability(impact)
  if (impact.att === null) {
    return <p className="cat-note">{attGateReason(impact.status)}</p>
  }
  return (
    <div className="cat-policy-evidence">
      <p className="cat-note"><strong>{POLICY_COMPARISON_NOTICE}</strong></p>
      <p className="cat-value num">
        ATT {impact.att.toFixed(1)} µg/m³{' '}
        {impact.ci_low !== null && impact.ci_high !== null
          ? `(95% CI ${impact.ci_low.toFixed(1)} to ${impact.ci_high.toFixed(1)})`
          : ''}
      </p>
      <p className="cat-note">{RELIABILITY_COPY[reliability]}</p>
    </div>
  )
}
