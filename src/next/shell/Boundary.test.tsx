import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useLocationChoiceStore } from '../../store/locationChoiceStore'
import Home from '../home/Home'
import Boundary from './Boundary'

vi.mock('../../hooks/useTodayCams', () => ({ useTodayCams: () => ({ status: 'missing' }) }))
vi.mock('../lib/analysis', async (load) => ({
  ...(await load<typeof import('../lib/analysis')>()),
  useAnalysis: () => 'failed',
}))
// As after a new version of the site is out: the file this page asks for is gone.
vi.mock('../home/Below', () => {
  throw new TypeError('Failed to fetch dynamically imported module')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('says that a part did not load, and loads the page again when asked', async () => {
  let come = () => {}
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(tell: (entries: object[]) => void) {
        come = () => tell([{ isIntersecting: true }])
      }
      observe() {}
      disconnect() {}
    },
  )
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  useLocationChoiceStore.setState({
    choice: { lat: 37.57, lon: 126.98, label: 'Seoul, KR', source: 'search' },
    approxRequested: true,
  })
  render(<Home />)
  await act(async () => come())

  const words = await screen.findByText('This part of the page could not be loaded.')
  const notice = words.closest('[role=alert]')!
  expect(log).toHaveBeenCalled()
  const reload = vi.fn()
  vi.stubGlobal('location', { reload })
  fireEvent.click(notice.querySelector('button')!)
  expect(reload).toHaveBeenCalledOnce()
})

it('stands in for a part that breaks while it is drawn, and for that part only', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const Broken = () => {
    throw new RangeError('Invalid time value')
  }
  render(
    <>
      <h1>28 µg/m³</h1>
      <Boundary>
        <Broken />
      </Boundary>
    </>,
  )
  expect(screen.getByRole('alert')).toBeDefined()
  expect(screen.getByRole('heading')).toBeDefined()
})
