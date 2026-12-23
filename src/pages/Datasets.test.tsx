/**
 * Datasets — "not published" honesty for unknown manifest fields, and the
 * withheld-product gate (AAA).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import Datasets from './Datasets'
import { resetCountryPanelCache } from '../api/countrySeries'

function gridBody() {
  return {
    updated_at: '2026-08-26T00:00:00Z',
    points: Array.from({ length: 5 }, (_, i) => ({ lat: i, lon: i, pm25: 10 + i })),
  }
}

function panelBody() {
  return {
    rows: [
      { country_code: 'KR', year: 2022, pm25: 24.2, pm25_p10: 20, pm25_p90: 35, calibrated: false },
      { country_code: 'KR', year: 2023, pm25: 25.9, pm25_p10: 21.4, pm25_p90: 37.5, calibrated: false },
      { country_code: 'IN', year: 2023, pm25: 59.8, pm25_p10: 50.8, pm25_p90: 80.8, calibrated: true },
    ],
    generatedAt: '2026-08-26T00:00:00Z',
  }
}

function installFetch(opts: { panelFails?: boolean } = {}) {
  const spy = vi.fn(async (url: string) => {
    if (url.includes('current-pm25-grid.json')) return { ok: true, status: 200, json: async () => gridBody() } as unknown as Response
    if (url.includes('panel_acag.json')) {
      if (opts.panelFails) return { ok: false, status: 500 } as Response
      return { ok: true, status: 200, json: async () => panelBody() } as unknown as Response
    }
    return { ok: false, status: 404 } as Response
  })
  vi.stubGlobal('fetch', spy)
  return spy
}

beforeEach(() => {
  vi.unstubAllGlobals()
  resetCountryPanelCache()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Datasets', () => {
  it('renders both live products and marks unknown manifest fields "Not published", never a fabricated value', async () => {
    // Arrange
    installFetch()
    // Act
    render(<Datasets />)
    await waitFor(() => expect(screen.getByTestId('dataset-grid')).toBeTruthy())
    const cards = screen.getAllByTestId('dataset-card')
    // Assert — license is on the front face for both cards.
    expect(cards).toHaveLength(2)
    expect(screen.getAllByText('Not published').length).toBeGreaterThanOrEqual(2)
    // Expand the first card to reach the hash field too.
    fireEvent.click(screen.getAllByRole('button', { expanded: false })[0])
    expect(screen.getAllByText('Not published').length).toBeGreaterThanOrEqual(3)
    // The grid file carries no quality score, so its field list names none.
    expect(document.body.textContent).toContain('pm25')
    expect(document.body.textContent).not.toMatch(/dqss/i)
  })

  it('describes the country panel as an estimate and counts what it covers', async () => {
    // Arrange
    installFetch()
    // Act
    render(<Datasets />)
    await waitFor(() => expect(screen.getByTestId('dataset-grid')).toBeTruthy())
    // Assert
    const text = screen.getByTestId('dataset-grid').textContent ?? ''
    expect(text).toContain('2 countries, 2022–2023; level adjusted to ground stations in 1 of them')
    expect(text).toMatch(/satellite-based estimate.*not a measurement/i)
    expect(text).not.toMatch(/observed|stations total/i)
  })

  it('withholds a product whose live fetch fails, and counts it instead of rendering a broken card', async () => {
    // Arrange — the country panel is unreadable.
    installFetch({ panelFails: true })
    // Act
    render(<Datasets />)
    // Assert
    await waitFor(() => expect(screen.getByTestId('dataset-grid')).toBeTruthy())
    expect(screen.getAllByTestId('dataset-card')).toHaveLength(1)
    expect(screen.getByTestId('datasets-totals').textContent).toContain('1 withheld')
  })
})
