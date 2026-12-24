import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useAnalysis } from '../lib/analysis'
import Methods from './Methods'

vi.mock(import('../lib/analysis'), async (load) => ({ ...(await load()), useAnalysis: vi.fn() }))
vi.mock('./How', () => ({ default: () => <h1>The view</h1> }))
vi.mock('./Below', () => ({ default: () => <h2>The words</h2> }))

afterEach(cleanup)

it('gets the texts below once the value is in, or is not to come', async () => {
  vi.mocked(useAnalysis).mockReturnValue('loading')
  const { rerender } = render(<Methods />)
  await import('./Below')
  expect(screen.getByRole('heading').textContent).toBe('The view')
  expect(document.querySelector('.nx-wait')).not.toBeNull()

  vi.mocked(useAnalysis).mockReturnValue('failed')
  rerender(<Methods />)
  expect(await screen.findByRole('heading', { name: 'The words' })).toBeDefined()
  expect(document.querySelector('.nx-wait')).toBeNull()
})
