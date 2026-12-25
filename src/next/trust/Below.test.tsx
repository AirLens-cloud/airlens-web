import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import Below from './Below'

/** The table of what there is to know, which has tests of its own. */
vi.mock('./Sources', () => ({ default: () => <i id="sources" /> }))

afterEach(cleanup)

it('has the sources, then what the API has, and leads on', () => {
  render(<Below />)
  const sources = document.getElementById('sources')!
  const api = document.getElementById('api')!
  expect(api.querySelector('h2')!.textContent).toBe('A public API, no key needed')
  expect(sources.compareDocumentPosition(api)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  expect([...api.querySelectorAll('dt')].map((path) => path.textContent)).toEqual([
    '/v1/grid/latest',
    '/v1/predictions/cities',
    '/v1/stations',
    '/mcp',
  ])
  // Whoever uses the values has to name their source.
  const [grid, estimates, scores] = [...api.querySelectorAll('dd')].map((about) => about.textContent)
  expect(grid).toMatch(/PM10 .* NOAA GEFS-Aerosols, and ozone, .* CAMS, through Open-Meteo$/)
  expect(estimates).toContain('that we estimate ourselves at each station of AirKorea')
  expect(scores).toContain('Our own score')
  const to = (name: string) => screen.getByRole('link', { name }).getAttribute('href')
  expect(to('Open the API spec')).toBe('https://api.airlens.cloud/v1/openapi.json')
  expect(to('How a number becomes a view')).toBe('/methodology')
  expect(to('The models we run')).toBe('/legal/model-card')
  expect(to('Privacy')).toBe('/legal/privacy')
})
