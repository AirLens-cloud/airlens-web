// ArticleEvidenceBlock — withheld-reason rendering (never a vanished section)
// and independent success/failure of its two feeds (dispatch-article-signal-
// desk.md §5/§6-5).
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup, screen } from '@testing-library/react'

vi.mock('../../api/countrySeries', () => ({ fetchCountrySeries: vi.fn() }))
vi.mock('../../api/policy', () => ({
  fetchCountryPolicyImpact: vi.fn(),
  attReliability: vi.fn(() => 'reliable'),
  attGateReason: vi.fn(() => 'Not enough data to construct a counterfactual.'),
}))

import { fetchCountrySeries } from '../../api/countrySeries'
import { fetchCountryPolicyImpact } from '../../api/policy'
import ArticleEvidenceBlock from './ArticleEvidenceBlock'

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

describe('ArticleEvidenceBlock', () => {
  it('renders a withheld reason (not a vanished section) when the article has no country code', () => {
    render(<ArticleEvidenceBlock countryCode={null} />)
    expect(screen.getByText(/withheld/i)).toBeTruthy()
    expect(screen.getByLabelText('AirLens analysis')).toBeTruthy()
  })

  it('renders the yearly PM2.5 as an estimate even when the policy-effect fetch fails (independent-failure)', async () => {
    vi.mocked(fetchCountrySeries).mockResolvedValue({
      countryCode: 'JP', countryName: null, flag: null,
      points: [{ year: 2023, pm25: 13.4, p10: 11.1, p90: 19.4 }],
      calibrated: false, generatedAt: null,
    })
    vi.mocked(fetchCountryPolicyImpact).mockRejectedValue(new Error('policy feed down'))

    render(<ArticleEvidenceBlock countryCode="JP" />)

    const label = await screen.findByText(/satellite-based pm2\.5 — JP, 2023/i)
    expect(label.closest('[data-nature]')?.getAttribute('data-nature')).toBe('satellite-derived')
    expect(screen.getByText(/13\.4 µg\/m³ \(p10 11\.1 – p90 19\.4\)/)).toBeTruthy()
    expect(screen.getByText(/could not be read/i)).toBeTruthy()
    expect(screen.queryByText(/measured|observed/i)).toBeNull()
  })

  it('puts the government station average first, and still shows it when both feeds fail', async () => {
    vi.mocked(fetchCountrySeries).mockRejectedValue(new Error('panel down'))
    vi.mocked(fetchCountryPolicyImpact).mockRejectedValue(new Error('policy feed down'))

    render(<ArticleEvidenceBlock countryCode="KR" />)

    const label = await screen.findByText(/measured pm2\.5 — KR, 2024/i)
    expect(label.closest('[data-nature]')?.getAttribute('data-nature')).toBe('observation')
    expect(screen.getByText('16 µg/m³')).toBeTruthy()
    expect(screen.queryByText(/withheld/i)).toBeNull()
  })

  it('names the SDID number a difference and never an effect', async () => {
    vi.mocked(fetchCountrySeries).mockResolvedValue(null)
    vi.mocked(fetchCountryPolicyImpact).mockResolvedValue({
      att: -3.05, ci_low: -3.2, ci_high: -2.9, status: 'ok',
    } as Awaited<ReturnType<typeof fetchCountryPolicyImpact>>)

    render(<ArticleEvidenceBlock countryCode="CH" />)

    expect(await screen.findByText(/PM2\.5 difference vs comparison countries \(SDID\) — CH/)).toBeTruthy()
    expect(screen.getByText(/do not read it as a policy effect/i)).toBeTruthy()
    expect(screen.queryByText(/estimated effect|^policy effect/i)).toBeNull()
  })

  it('renders withheld when neither feed has anything for this country', async () => {
    vi.mocked(fetchCountrySeries).mockResolvedValue(null)
    vi.mocked(fetchCountryPolicyImpact).mockResolvedValue(null)

    render(<ArticleEvidenceBlock countryCode="ZZ" />)

    expect(await screen.findByText(/no yearly PM2\.5 or policy estimate is published for ZZ/i)).toBeTruthy()
    expect(screen.queryByText(/could not be read/i)).toBeNull()
  })

  it('never calls a failed read "not published"', async () => {
    vi.mocked(fetchCountrySeries).mockRejectedValue(new Error('panel down'))
    vi.mocked(fetchCountryPolicyImpact).mockResolvedValue(null)

    render(<ArticleEvidenceBlock countryCode="ZZ" />)

    expect(await screen.findByText(/data linked to ZZ could not be read/i)).toBeTruthy()
    expect(screen.queryByText(/is published for ZZ/i)).toBeNull()
  })
})
