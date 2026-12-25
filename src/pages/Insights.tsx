/**
 * Insights — /insights. The SDID policy-impact hub.
 *
 * Six bands, in the order the approved I0 layout gate fixed:
 *   1. headline ATT for the selected country
 *   2. cross-check lanes + national standards (one band, two panels)
 *   3. the regional map of yearly estimates, full width
 *   4. the synthetic-control curve
 *   5. the yearly trend with the range of its estimate
 *   6. the model prediction and the sentiment lane, side by side
 *
 * Space division: hybrid — the page is a capped fluid shell, and band 3 is the
 * one surface that goes wide inside it.
 *
 * Country selection lives in the URL (`?country=KR`) so a finding can be linked
 * to. There is no router in this repo, so it is read and written with
 * `URLSearchParams` + `history.replaceState` directly.
 */
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import AttHeadline from '../components/insights/AttHeadline'
import { POLICY_COMPARISON_NOTICE } from '../content/policyComparison'
import CountryCombobox from '../components/insights/CountryCombobox'
import LaneCrossCheck from '../components/insights/LaneCrossCheck'
import PolicyLimitBars from '../components/insights/PolicyLimitBars'
import PolicyMap from '../components/insights/PolicyMap'
import SdidChart from '../components/insights/SdidChart'
import PolicyTrendLines from '../components/insights/PolicyTrendLines'
import CityPredictionCard from '../components/insights/CityPredictionCard'
import NewsSentimentCard from '../components/insights/NewsSentimentCard'
import ForecastBandCard from '../components/insights/ForecastBandCard'
import WfPlaceholder from '../components/wireframe/WfPlaceholder'
import PublicPageContainer from '../components/wireframe/PublicPageContainer'
import { COUNTRY_CENTERS } from '../lib/config/countryCenters'
import { formatEstimatedTimestamp } from '../lib/insights/format'
import {
  useInsightsCatalogue,
  useInsightsDetail,
  type AnalysedCountry,
} from '../hooks/useInsightsData'
import '../styles/obs.css'
import '../styles/insights.css'

const COUNTRY_PARAM = 'country'

function readCountryParam(): string | null {
  if (typeof window === 'undefined') return null
  const raw = new URLSearchParams(window.location.search).get(COUNTRY_PARAM)
  return raw && /^[A-Za-z]{2,3}$/.test(raw) ? raw.toUpperCase() : null
}

/**
 * Opening country when the URL names none: the first estimate that survived
 * every honesty gate, so the page opens on something it can actually explain.
 * Falls back to the first analysed country when nothing did.
 */
function defaultCountry(countries: AnalysedCountry[]): AnalysedCountry | null {
  if (countries.length === 0) return null
  return (
    countries.find(
      (c) => c.summary.att !== null && c.summary.significant === true && COUNTRY_CENTERS[c.countryCode],
    ) ??
    countries.find((c) => c.summary.att !== null) ??
    countries[0]
  )
}

export default function Insights() {
  const catalogue = useInsightsCatalogue()
  const [requested, setRequested] = useState<string | null>(readCountryParam)

  const selected = useMemo<AnalysedCountry | null>(() => {
    if (catalogue.countries.length === 0) return null
    const hit = requested
      ? catalogue.countries.find((c) => c.countryCode === requested)
      : undefined
    return hit ?? defaultCountry(catalogue.countries)
  }, [catalogue.countries, requested])

  const detail = useInsightsDetail(selected, catalogue.countries)

  // The URL follows the selection rather than driving it, so an unknown or
  // unanalysed code in the link resolves to the default without a redirect
  // loop — and the address bar then names what is actually on screen.
  useEffect(() => {
    if (!selected || typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    if (params.get(COUNTRY_PARAM) === selected.countryCode) return
    params.set(COUNTRY_PARAM, selected.countryCode)
    window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`)
  }, [selected])

  const handleSelect = useCallback((code: string) => {
    setRequested(code.toUpperCase())
  }, [])

  const estimatedCount = useMemo(
    () => catalogue.countries.filter((c) => c.summary.att !== null).length,
    [catalogue.countries],
  )

  const peers = useMemo(
    () =>
      selected?.region
        ? catalogue.countries.filter((c) => c.region === selected.region)
        : catalogue.countries,
    [catalogue.countries, selected],
  )

  const mapAnchor = selected ? COUNTRY_CENTERS[selected.countryCode] : undefined

  const estimatedStamp = useMemo(
    () => (catalogue.generatedAt ? formatEstimatedTimestamp(catalogue.generatedAt) : null),
    [catalogue.generatedAt],
  )

  if (catalogue.status === 'loading') {
    return (
      <PublicPageContainer tier="hub" className="ins-page obs-surface">
        <div className="ins-shell">
          <WfPlaceholder height={220} label="Loading the analysed country set…" />
        </div>
      </PublicPageContainer>
    )
  }

  // A failed read and a successfully-read empty set are different facts, and
  // the copy has to say which one happened.
  if (catalogue.status === 'error' || !selected) {
    return (
      <PublicPageContainer tier="hub" className="ins-page obs-surface">
        <div className="ins-shell">
          <h1 className="ins-headline-title">Insights</h1>
          <p className="ins-empty">
            {catalogue.status === 'error'
              ? 'The policy-impact result set could not be read. This is a failure to load it, not a statement that no analysis exists — nothing is being substituted in its place.'
              : 'The policy-impact result set loaded, and it is empty: no country has a published SDID estimate right now.'}
          </p>
        </div>
      </PublicPageContainer>
    )
  }

  return (
    <PublicPageContainer tier="hub" className="ins-page obs-surface">
      <div className="ins-shell">
        <nav className="ins-picker" aria-label="Country">
          <div className="ins-picker-label">
            <span className="m">COUNTRY</span>
            <CountryCombobox
              countries={catalogue.countries}
              selectedCode={selected.countryCode}
              onSelect={handleSelect}
            />
          </div>
          {estimatedStamp ? (
            <span className="m ins-picker-stamp num" title={catalogue.generatedAt ?? undefined}>
              ESTIMATED {estimatedStamp}
            </span>
          ) : null}
        </nav>

        {/* 1 — headline */}
        <div className="fluid-enter" style={{ '--enter-i': 0 } as CSSProperties}>
          {selected.summary.att !== null ? (
            <p className="ins-caveat"><strong>{POLICY_COMPARISON_NOTICE}</strong></p>
          ) : null}
          <AttHeadline
            countryName={selected.name}
            summary={selected.summary}
            impact={detail.impact}
            estimatedCount={estimatedCount}
            totalCount={catalogue.countries.length}
          />
        </div>

        {detail.status === 'error' ? (
          <p className="ins-empty">
            This country's detail feeds could not be read. The verdict above
            comes from the summary and still stands; the charts below are
            missing because the request failed, not because the data is absent.
          </p>
        ) : null}

        {/* 2 — cross-check + national standards */}
        <div className="ins-duo fluid-enter" style={{ '--enter-i': 1 } as CSSProperties}>
          {detail.status === 'error' ? null : <LaneCrossCheck impact={detail.impact} />}
          <PolicyLimitBars countries={peers} selectedCode={selected.countryCode} />
        </div>

        {/* 3–5 are left out when their read failed, as the notice above says. An
            empty chart would claim that nothing was published. */}
        {detail.status === 'error' ? null : (<>
        {/* 3 — the map, full width. The enter wrapper sits OUTSIDE the loading
            branch on purpose: switching country flips detail back to 'loading'
            for a beat, and a wrapper inside the branch would replay the
            route-entry stagger on every reselection (review finding). */}
        <div className="fluid-enter" style={{ '--enter-i': 2 } as CSSProperties}>
        {detail.status === 'loading' ? (
          <WfPlaceholder height={360} label="Loading the regional panel…" />
        ) : mapAnchor ? (
            <PolicyMap
              // The map owns a `pickedYear`, and a year picked for the previous
              // country may not be a year this one has. Today the remount is
              // already guaranteed by the branch above: switching country changes
              // the detail key, which returns `status: 'loading'` for a frame and
              // swaps in the placeholder, unmounting the map. This `key` is the
              // second lock — it keeps the guarantee if that loading branch is
              // ever removed or made to hold the previous render.
              key={selected.countryCode}
              panels={detail.peerPanels}
              selectedCode={selected.countryCode}
              selectedName={selected.name}
              regionName={selected.region}
              focusYear={detail.impact?.status === 'ok' ? (selected.summary.treatmentYear ?? null) : null}
              peersWithoutAnchor={detail.peersWithoutAnchor}
              peersOmitted={detail.peersOmitted}
            />
        ) : (
          <section className="ins-map-band">
            <h2 className="ins-band-title">Satellite-based PM2.5</h2>
            <p className="ins-empty">
              {selected.name} has no map coordinate in this build, so it cannot
              be placed. The series below is unaffected.
            </p>
          </section>
        )}
        </div>

        {/* 4 — synthetic control */}
        <div className="fluid-enter" style={{ '--enter-i': 3 } as CSSProperties}>
        {detail.status === 'loading' ? (
          <WfPlaceholder height={320} label="Loading the synthetic-control curve…" />
        ) : (
            <SdidChart
              series={detail.impact?.sdid_series}
              treatmentYear={selected.summary.treatmentYear}
            />
        )}
        </div>

        {/* 5 — yearly trend with the range of its estimate */}
        <div className="fluid-enter" style={{ '--enter-i': 4 } as CSSProperties}>
        {detail.status === 'loading' ? (
          <WfPlaceholder height={320} label="Loading the yearly series…" />
        ) : (
            <PolicyTrendLines
              panels={detail.panel ? [detail.panel, ...detail.peerPanels.filter((p) => p.countryCode !== selected.countryCode)] : detail.peerPanels}
              selectedCode={selected.countryCode}
            />
        )}
        </div>
        </>)}

        {/* 6 — model prediction | sentiment lane */}
        <div className="ins-duo fluid-enter" style={{ '--enter-i': 5 } as CSSProperties}>
          <CityPredictionCard lat={mapAnchor?.[0]} lon={mapAnchor?.[1]} />
          <NewsSentimentCard countryName={selected.name} />
        </div>

        {/* 7 — TimesFM forecast band (experimental). City-scoped, not
            country-scoped like the rest of this page — see ForecastBandCard's
            header for why it carries its own picker instead of following
            `selected`. */}
        <div className="fluid-enter" style={{ '--enter-i': 6 } as CSSProperties}>
          <ForecastBandCard />
        </div>

        <footer className="ins-foot">
          <p className="m">
            SDID ESTIMATES · {estimatedCount} OF {catalogue.countries.length} COUNTRIES
            {catalogue.unnamedCount > 0 ? ` · ${catalogue.unnamedCount} UNNAMED IN THE CATALOGUE` : ''}
          </p>
          <p className="ins-note">
            Every number on this page comes from the published artifacts on the
            live dataset. Countries with no estimate are shown as gated, with the
            reason — the batch ran on all of them and declined on some.
          </p>
        </footer>
      </div>
    </PublicPageContainer>
  )
}
