import { describe, expect, it } from 'vitest'
import type { ForecastBandHorizon, ForecastBandResponse } from '../../types/forecastBand'
import { rangesAhead } from './ranges'

const HOUR = 3_600_000
/** 20 minutes past an hour. */
const NOW = Date.parse('2026-12-23T23:20:00Z')

const horizon = (
  lead_hours: ForecastBandHorizon['lead_hours'],
  valid_time: string,
  more: Partial<ForecastBandHorizon> = {},
): ForecastBandHorizon => ({ lead_hours, valid_time, p10: 29.4, p50: 37, p90: 44.6, ...more })

const band = (
  horizons: ForecastBandHorizon[],
  tests: Record<string, [share: number | null, status: 'ok' | 'provisional']> = {},
): ForecastBandResponse => ({
  schema_version: 'w3-band-v1',
  generated_at: '2026-12-23T19:39:17Z',
  model: 'm',
  issue_time: '2026-12-23T18:55:00Z',
  cities: [
    { name: 'Tokyo', horizons: [horizon(1, '2026-12-24T01:00:00Z', { p10: 1 })] },
    { name: 'Seoul', horizons },
  ],
  uncertainty: {
    method: null,
    provisional_horizons: [],
    picp80_claim_by_horizon: Object.fromEntries(
      Object.entries(tests).map(([lead, [picp80_holdout, status]]) => [
        lead,
        { picp80_holdout, n_holdout: 1000, status },
      ]),
    ),
  },
  dqss: null,
})

describe('rangesAhead', () => {
  it('has the hours that are still to come, for this city only', () => {
    const ranges = rangesAhead(
      band([
        horizon(1, '2026-12-23T19:00:00+00:00'),
        horizon(6, '2026-12-24T01:00:00+00:00'),
        horizon(24, '2026-12-24T18:00:00+00:00', { p10: 22, p50: 33, p90: 44 }),
      ]),
      'Seoul',
      NOW,
    )
    const ms = Date.parse('2026-12-24T01:00:00Z')
    expect(ranges).toEqual([
      { ms, hours: 2, low: 29.4, high: 44.6, middle: 37, hits: null },
      { ms: ms + 17 * HOUR, hours: 19, low: 22, high: 44, middle: 33, hits: null },
    ])
  })

  it('leaves out an hour that is as good as now, or lacks its time or a value', () => {
    const none = [
      horizon(1, '2026-12-23T23:45:00Z'),
      horizon(1, 'soon'),
      horizon(6, '2026-12-24T01:00:00Z', { p10: null }),
      horizon(6, '2026-12-24T01:00:00Z', { p50: null }),
      horizon(24, '2026-12-24T18:00:00Z', { p90: null }),
    ]
    expect(rangesAhead(band(none), 'Seoul', NOW)).toEqual([])
    expect(rangesAhead(band([horizon(1, '2026-12-24T00:00:00Z')]), 'Seoul', NOW)[0].hours).toBe(1)
  })

  it('has none where nobody can tell how old they are', () => {
    const undated = { ...band([horizon(6, '2026-12-24T01:00:00Z')]), generated_at: '' }
    expect(rangesAhead(undated, 'Seoul', NOW)).toEqual([])
  })

  it('has none for a city that is not in it', () => {
    expect(rangesAhead(band([horizon(6, '2026-12-24T01:00:00Z')]), 'Busan', NOW)).toEqual([])
  })

  it('tells how often they were right, but no more than was tested', () => {
    const hits = (share: number | null, status: 'ok' | 'provisional') =>
      rangesAhead(
        band([horizon(6, '2026-12-24T01:00:00Z')], { 1: [0.99, 'ok'], 6: [share, status] }),
        'Seoul',
        NOW,
      )[0].hits
    expect(hits(0.8544, 'ok')).toBe(8)
    expect(hits(0.7999, 'ok')).toBe(7)
    expect(hits(0.85, 'provisional')).toBeNull()
    expect(hits(null, 'ok')).toBeNull()
    const untold = { ...band([horizon(6, '2026-12-24T01:00:00Z')]), uncertainty: null }
    expect(rangesAhead(untold, 'Seoul', NOW)[0].hits).toBeNull()
  })
})
