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
  expect(sources.compareDocumentPosition(api)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  expect([...api.querySelectorAll('dt')].map((path) => path.textContent)).toEqual([
    '/v1/grid/latest',
    '/v1/predictions/cities',
    '/v1/stations',
    '/mcp',
  ])
  const to = (name: string) => screen.getByRole('link', { name }).getAttribute('href')
  expect(to('Open the API spec')).toBe('https://api.airlens.cloud/v1/openapi.json')
  expect(to('How a number becomes a view')).toBe('/methodology')
  expect(to('The models we run')).toBe('/legal/model-card')
  expect(to('Privacy')).toBe('/legal/privacy')
})
