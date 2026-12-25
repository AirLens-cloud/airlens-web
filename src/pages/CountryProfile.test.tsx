/**
 * CountryProfile — code prop wiring, measured vs estimated headline, honest
 * zero-city rendering, and the not-covered vs unreadable distinction (AAA).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import CountryProfile from './CountryProfile'
import { resetCountryPanelCache } from '../api/countrySeries'
import { resetPolicyIndexCache } from '../api/policy'
import { POLICY_COMPARISON_NOTICE } from '../content/policyComparison'
import { clearResourceCache } from '../lib/resourceCache'

// Taiwan is in the policy list below but not here — the one country the
// satellite-based panel does not cover that the site has other data for.
const PANEL = {
  rows: [
    { country_code: 'KR', year: 2022, pm25: 24.2, pm25_p10: 20.0, pm25_p90: 35.0, calibrated: false },
    { country_code: 'KR', year: 2023, pm25: 25.9, pm25_p10: 21.4, pm25_p90: 37.5, calibrated: false },
    { country_code: 'MN', year: 2023, pm25: 22.4, pm25_p10: 10.1, pm25_p90: 38.2, calibrated: true },
  ],
  generatedAt: '2026-08-26T00:00:00Z',
}

const POLICY_INDEX = [
  { country: 'South Korea', countryCode: 'KR', region: 'East Asia', flag: '🇰🇷', policyCount: 1, lastUpdated: '2026-08-01', pm25AnnualStandard: 15 },
  { country: 'Mongolia', countryCode: 'MN', region: 'East Asia', flag: '🇲🇳', policyCount: 0, lastUpdated: '2026-08-01' },
  { country: 'Taiwan', countryCode: 'TW', region: 'East Asia', flag: '🇹🇼', policyCount: 4, lastUpdated: '2026-08-01', pm25AnnualStandard: 15 },
]

function gatedPolicyBody(code: string) {
  return {
    country: code,
    method: 'sdid',
    att: null,
    se: null,
    ci_95: null,
    p_value: null,
    significant: false,
    treatment_year: 2018,
    synthetic_control: [],
    status: 'insufficient_controls',
  }
}

const FORECAST_BODY = {
  generated_at: '2026-08-26T00:00:00Z',
  model_version: 'v1',
  // Only KR has a catalogued city — MN has none, which is the point of the
  // zero-city test below.
  cities: [{ name: 'Seoul', lat: 37.5, lon: 127.0, country_code: 'KR', hourly: [] }],
}

function installFetch(opts: { panelStatus?: number; indexStatus?: number; att?: number } = {}) {
  const spy = vi.fn(async (url: string) => {
    if (url.includes('panel_acag.json')) {
      if (opts.panelStatus) return { ok: false, status: opts.panelStatus } as Response
      return { ok: true, status: 200, json: async () => PANEL } as unknown as Response
    }
    if (url.includes('policy-impact/index.json')) {
      if (opts.indexStatus) return { ok: false, status: opts.indexStatus } as Response
      return { ok: true, status: 200, json: async () => POLICY_INDEX } as unknown as Response
    }
    if (url.includes('policy-impact/KR.json')) return { ok: true, status: 200, json: async () => ({
      ...gatedPolicyBody('KR'),
      ...(opts.att !== undefined ? { att: opts.att, ci_95: [opts.att - 1, opts.att + 1], status: 'ok' } : {}),
    }) } as unknown as Response
    if (url.includes('policy-impact/MN.json')) return { ok: true, status: 200, json: async () => gatedPolicyBody('MN') } as unknown as Response
    if (url.includes('policy-impact/TW.json')) return { ok: true, status: 200, json: async () => gatedPolicyBody('TW') } as unknown as Response
    if (url.includes('aq-data/forecast.json')) return { ok: true, status: 200, json: async () => FORECAST_BODY } as unknown as Response
    return { ok: false, status: 404 } as Response
  })
  vi.stubGlobal('fetch', spy)
  return spy
}

beforeEach(() => {
  vi.unstubAllGlobals()
  resetPolicyIndexCache()
  resetCountryPanelCache()
  clearResourceCache()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('CountryProfile', () => {
  it.each([-3.05, 0])('shows the re-check notice before a policy number (%s)', async (att) => {
    installFetch({ att })
    const { container } = render(<CountryProfile code="KR" />)
    const notice = await screen.findByText(POLICY_COMPARISON_NOTICE)
    const number = container.querySelector('.cat-policy-evidence .cat-value')!
    expect(number.textContent).toContain(`ATT ${att.toFixed(1)} µg/m³`)
    expect(notice.compareDocumentPosition(number) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('omits the re-check notice when the policy number is withheld', async () => {
    installFetch()
    const { container } = render(<CountryProfile code="KR" />)
    await screen.findByText(/No clean control countries/i)
    expect(container.querySelector('.cat-policy-evidence .cat-value')).toBeNull()
    expect(screen.queryByText(POLICY_COMPARISON_NOTICE)).toBeNull()
  })

  it('renders the country named by the code prop, not a hardcoded default', async () => {
    // Arrange
    installFetch()
    // Act
    render(<CountryProfile code="kr" />)
    // Assert — lowercase input is normalized, and the catalogued city renders.
    await waitFor(() => expect(screen.getByText('South Korea')).toBeTruthy())
    expect(screen.getByTestId('country-city-list').textContent).toContain('Seoul')
  })

  it('leads with the government station average and sets the estimate beneath it', async () => {
    // Arrange
    installFetch()
    // Act
    const { container } = render(<CountryProfile code="KR" />)
    await waitFor(() => expect(screen.getByTestId('country-official')).toBeTruthy())
    // Assert — the published whole number, not "16.0", and labelled as measured.
    expect(container.querySelector('.cat-value')?.textContent).toBe('16 µg/m³')
    expect(container.querySelector('.cat-subtitle')?.textContent).toContain('2024 · measured at stations')
    expect(screen.getByTestId('country-official').textContent).toContain('It was 26 in 2015')
    // The comparison names the SAME year on both sides.
    expect(screen.getByTestId('country-estimate-comparison').textContent).toContain(
      'a satellite-based estimate puts 2023 at 25.9 µg/m³ (p10–p90 21.4–37.5); the stations averaged 19 that year.',
    )
    // The estimate's range is never offered as the station average's.
    const trust = screen.getByTestId('trust-line').textContent ?? ''
    expect(trust).toMatch(/data age.*as of 2024/)
    expect(trust).not.toContain('37.5')
  })

  it('labels a satellite-only country as an estimate, with its published range', async () => {
    // Arrange
    installFetch()
    // Act
    const { container } = render(<CountryProfile code="MN" />)
    await waitFor(() => expect(screen.getByTestId('trust-line')).toBeTruthy())
    // Assert
    expect(container.querySelector('.cat-value')?.textContent).toBe('22.4 µg/m³')
    expect(container.querySelector('.cat-subtitle')?.textContent).toContain('2023 · satellite-based estimate')
    const trust = screen.getByTestId('trust-line').textContent ?? ''
    expect(trust).toMatch(/data age.*as of 2023/)
    expect(trust).toMatch(/10\.1–38\.2/)
    // No DQSS exists for this series — always withheld, honestly.
    expect(trust).toMatch(/DQSS.*withheld/)
    expect(container.textContent).toContain('Its level is adjusted to ground stations in Mongolia.')
    expect(container.textContent).not.toMatch(/observation|measured/i)
  })

  it('still shows the name and policy of a country the panel does not cover', async () => {
    // Arrange
    installFetch()
    // Act
    const { container } = render(<CountryProfile code="TW" />)
    // Assert — a missing number must not blank the whole page.
    await waitFor(() => expect(screen.getByTestId('country-no-estimate')).toBeTruthy())
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Taiwan')
    expect(screen.getByRole('heading', { name: 'Policy evidence' })).toBeTruthy()
    expect(container.querySelector('.cat-value')).toBeNull()
    expect(screen.queryByTestId('trust-line')).toBeNull()
  })

  it('does not say Taiwan has no record when only the country list could not be read', async () => {
    // Arrange — the panel has no Taiwan, and its name sits in the unreadable list.
    installFetch({ indexStatus: 503 })
    // Act
    render(<CountryProfile code="TW" />)
    // Assert — the page stays, names the failure, and keeps the policy record it did read.
    await waitFor(() => expect(screen.getByTestId('country-index-error')).toBeTruthy())
    expect(screen.queryByTestId('country-no-coverage')).toBeNull()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('TW')
    expect(screen.getByText(/No clean control|Not enough data|counterfactual/)).toBeTruthy()
  })

  it('does not say a national standard is unpublished when the list that holds it could not be read', async () => {
    // Arrange
    installFetch({ indexStatus: 503 })
    // Act
    const { container } = render(<CountryProfile code="KR" />)
    // Assert
    await waitFor(() => expect(screen.getByTestId('country-index-error')).toBeTruthy())
    expect(container.querySelector('.cat-value')?.textContent).toBe('16 µg/m³')
    expect(container.textContent).not.toContain('No national annual PM2.5 standard')
  })

  it('says the estimate could not be read, rather than that there is none', async () => {
    // Arrange
    installFetch({ panelStatus: 503 })
    // Act
    render(<CountryProfile code="MN" />)
    // Assert
    await waitFor(() => expect(screen.getByTestId('country-estimate-error')).toBeTruthy())
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Mongolia')
    expect(screen.queryByTestId('country-no-estimate')).toBeNull()
    // The source list further down the page must not contradict it.
    const sources = screen.getByRole('region', { name: 'Source coverage' }).textContent
    expect(sources).toContain('could not be read')
    expect(sources).not.toContain('not published')
  })

  it('keeps the government average when the estimate cannot be read', async () => {
    // Arrange
    installFetch({ panelStatus: 503 })
    // Act
    const { container } = render(<CountryProfile code="KR" />)
    // Assert
    await waitFor(() => expect(screen.getByTestId('country-estimate-error')).toBeTruthy())
    expect(container.querySelector('.cat-value')?.textContent).toBe('16 µg/m³')
    expect(screen.queryByTestId('country-estimate-comparison')).toBeNull()
  })

  it('renders an honest zero-city message rather than an empty grid when the country has no catalogued cities', async () => {
    // Arrange
    installFetch()
    // Act
    render(<CountryProfile code="MN" />)
    // Assert
    await waitFor(() => expect(screen.getByTestId('country-no-cities')).toBeTruthy())
    expect(screen.queryByTestId('country-city-list')).toBeNull()
  })

  it('says there is no record for a code neither list knows', async () => {
    // Arrange — ZZ is in neither the panel nor the policy list; both were read.
    installFetch()
    // Act
    render(<CountryProfile code="ZZ" />)
    // Assert
    await waitFor(() => expect(screen.getByTestId('country-no-coverage')).toBeTruthy())
    expect(screen.getByTestId('country-no-coverage').textContent).toContain('no yearly PM2.5 or policy record')
  })
})
