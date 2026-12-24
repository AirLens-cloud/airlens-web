/**
 * api/countrySeries.ts — the satellite-based panel and its published range (AAA).
 *
 * Two properties run through these tests. p10/p90 are carried only when the feed
 * published them: the monorepo's trend chart derived a band by multiplying the
 * mean (× 0.8 / × 1.25), and nothing of that shape may come back. And "this
 * country is not in the file" (null) stays apart from "the file could not be
 * read" (throw).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  fetchAllCountrySeries,
  fetchCountrySeries,
  fetchPanelCoverage,
  resetCountryPanelCache,
} from './countrySeries'

type Row = Record<string, unknown>

const row = (country_code: string, year: unknown, pm25: unknown, over: Row = {}): Row => ({
  country_code, year, pm25, pm25_p10: 10, pm25_p90: 40, calibrated: false, ...over,
})

function mockPanel(rows: Row[], over: Row = {}) {
  const spy = vi.fn(async (url: string) =>
    url.includes('insights-data/policy/panel_acag.json')
      ? ({ ok: true, status: 200, json: async () => ({ rows, generatedAt: '2026-08-26T13:00:08Z', ...over }) } as unknown as Response)
      : ({ ok: false, status: 404 } as Response),
  )
  vi.stubGlobal('fetch', spy)
  return spy
}

beforeEach(() => {
  vi.unstubAllGlobals()
  resetCountryPanelCache()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('fetchCountrySeries', () => {
  it('maps one country out of the shared panel', async () => {
    // Arrange
    mockPanel([row('JP', 2016, 14), row('KR', 2016, 27.7, { calibrated: true }), row('KR', 2017, 24.1, { calibrated: true })])
    // Act
    const panel = await fetchCountrySeries('kr', { countryName: 'South Korea', flag: '🇰🇷' })
    // Assert
    expect(panel).toEqual({
      countryCode: 'KR',
      countryName: 'South Korea',
      flag: '🇰🇷',
      points: [
        { year: 2016, pm25: 27.7, p10: 10, p90: 40 },
        { year: 2017, pm25: 24.1, p10: 10, p90: 40 },
      ],
      calibrated: true,
      generatedAt: '2026-08-26T13:00:08Z',
    })
  })

  it('carries a published range verbatim and leaves an unpublished one null', async () => {
    // Arrange — 2016 has a range, 2017 does not.
    mockPanel([row('KR', 2016, 27.7, { pm25_p10: 22.86, pm25_p90: 40.08 }), row('KR', 2017, 24.1, { pm25_p10: null, pm25_p90: null })])
    // Act
    const panel = await fetchCountrySeries('KR')
    // Assert — no range is ever derived from the mean.
    expect(panel?.points[0]).toMatchObject({ p10: 22.86, p90: 40.08 })
    expect(panel?.points[1]).toMatchObject({ pm25: 24.1, p10: null, p90: null })
  })

  it('drops a row with no usable mean or year rather than zero-filling it', async () => {
    mockPanel([row('KR', 2016, 27.7), row('KR', 2017, null), row('KR', null, 20)])
    const panel = await fetchCountrySeries('KR')
    expect(panel?.points.map((p) => p.year)).toEqual([2016])
  })

  it('reads past a broken row and a code in another case', async () => {
    // Arrange — one bad entry must not cost every other country its series.
    mockPanel([null as unknown as Row, row(7 as unknown as string, 2016, 10), row('kr', 2016, 27.7)])
    // Act / Assert
    await expect(fetchCountrySeries('KR')).resolves.toMatchObject({ points: [{ year: 2016, pm25: 27.7 }] })
  })

  it('collapses a repeated year to one point, keeping the last', async () => {
    // Arrange — a publisher bug, but the series is read as a year-indexed
    // sequence, so the behaviour is defined here rather than in a chart loop.
    mockPanel([row('KR', 2016, 27.7), row('KR', 2016, 25), row('KR', 2017, 24.1)])
    const panel = await fetchCountrySeries('KR')
    expect(panel?.points.map((p) => [p.year, p.pm25])).toEqual([[2016, 25], [2017, 24.1]])
  })

  it('sorts years ascending regardless of published order', async () => {
    mockPanel([row('KR', 2019, 24.3), row('KR', 2016, 27.7)])
    const panel = await fetchCountrySeries('KR')
    expect(panel?.points.map((p) => p.year)).toEqual([2016, 2019])
  })

  it('returns null for a country the panel does not cover', async () => {
    mockPanel([row('KR', 2016, 27.7)])
    await expect(fetchCountrySeries('TW')).resolves.toBeNull()
  })

  it.each([502, 404])('THROWS on HTTP %i instead of reporting the country as absent', async (status) => {
    // Arrange — every country is in this one file, so even a 404 says nothing
    // about whether this country has a series.
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status }) as Response))
    // Act / Assert
    await expect(fetchCountrySeries('KR')).rejects.toThrow(String(status))
  })

  it('THROWS when the file parses but holds no usable row', async () => {
    mockPanel([])
    await expect(fetchCountrySeries('KR')).rejects.toThrow(/no usable rows/)
  })

  it('rejects a malformed country code without fetching', async () => {
    const spy = mockPanel([row('KR', 2016, 27.7)])
    await expect(fetchCountrySeries('../secrets')).resolves.toBeNull()
    expect(spy).not.toHaveBeenCalled()
  })

  it('shares one request between countries asked for at the same time', async () => {
    const spy = mockPanel([row('KR', 2016, 27.7), row('JP', 2016, 14)])
    const [kr, jp] = await Promise.all([fetchCountrySeries('KR'), fetchCountrySeries('JP')])
    expect([kr?.countryCode, jp?.countryCode]).toEqual(['KR', 'JP'])
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('tries again after a failed read instead of replaying the failure', async () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    await expect(fetchCountrySeries('KR')).rejects.toThrow(/offline/)
    // Act — the network is back.
    mockPanel([row('KR', 2016, 27.7)])
    // Assert
    await expect(fetchCountrySeries('KR')).resolves.toMatchObject({ countryCode: 'KR' })
  })
})

describe('fetchAllCountrySeries', () => {
  it('has the series of every country, each in the order of its years', async () => {
    const spy = mockPanel([
      row('KR', 2017, 24.1, { calibrated: true }),
      row('KR', 2016, 27.7, { calibrated: true }),
      row('JP', 2016, 14),
    ])
    const [all] = await Promise.all([fetchAllCountrySeries(), fetchCountrySeries('KR')])
    expect(all).toEqual([
      {
        countryCode: 'KR',
        points: [
          { year: 2016, pm25: 27.7, p10: 10, p90: 40 },
          { year: 2017, pm25: 24.1, p10: 10, p90: 40 },
        ],
        calibrated: true,
      },
      { countryCode: 'JP', points: [{ year: 2016, pm25: 14, p10: 10, p90: 40 }], calibrated: false },
    ])
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('THROWS when the file could not be read', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500 }) as Response))
    await expect(fetchAllCountrySeries()).rejects.toThrow(/500/)
  })
})

describe('fetchPanelCoverage', () => {
  it('counts countries, the adjusted ones among them, and the year span', async () => {
    mockPanel([row('KR', 1998, 30), row('KR', 2023, 25.9), row('IN', 2010, 60, { calibrated: true })])
    await expect(fetchPanelCoverage()).resolves.toEqual({
      countries: 2, calibratedCountries: 1, firstYear: 1998, lastYear: 2023,
    })
  })

  it('THROWS when the file could not be read', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500 }) as Response))
    await expect(fetchPanelCoverage()).rejects.toThrow(/500/)
  })
})
