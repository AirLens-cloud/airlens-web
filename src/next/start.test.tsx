import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useLocationChoiceStore } from '../store/locationChoiceStore'
import { useLang, useT } from './lib/lang'
import { start } from './start'

/** Any of the screens. */
const Page = () => <p>{useT()('Nothing here', '없습니다')}</p>
vi.mock('./screens', () => {
  const page = async () => ({ default: Page })
  return { LATER: { today: page, map: page, methods: page, missing: page } }
})

let chosen: string | null = null

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('localStorage', { getItem: () => chosen, setItem() {} })
  document.body.innerHTML = '<div id="root"></div>'
})

afterEach(() => vi.unstubAllGlobals())

it('takes the place of the words from the server', async () => {
  document.getElementById('root')!.innerHTML = '<div class="nx-plain"><h1>Nothing here</h1></div>'
  await act(async () => start({ kind: 'missing' }))
  expect(document.querySelector('.nx-plain')).toBeNull()
  expect(screen.getAllByText('Nothing here')).toHaveLength(1)
})

it('opens in the language of the address, and in the last one chosen when it comes back', async () => {
  window.history.replaceState(null, '', '/next/nowhere?lang=ko')
  await act(async () => start({ kind: 'missing' }))
  expect(screen.getByText('없습니다')).toBeDefined()

  // Another page of the site was left in English; Back brings this one out of memory.
  chosen = 'en'
  const back = Object.assign(new Event('pageshow'), { persisted: true })
  await act(async () => window.dispatchEvent(back))
  expect(screen.getByText('Nothing here')).toBeDefined()
})

it('keeps the language when Back only leads to another place on the page', async () => {
  chosen = null
  window.history.replaceState(null, '', '/next/nowhere?lang=ko')
  await act(async () => start({ kind: 'missing' }))
  // The reader has changed to English since. The address of that place is still the Korean one.
  act(() => useLang.getState().choose('en'))
  window.history.replaceState(null, '', '/next/nowhere?lang=ko')
  const back = () => act(async () => window.dispatchEvent(new PopStateEvent('popstate')))
  await back()
  expect(screen.getByText('Nothing here')).toBeDefined()
  expect(window.location.href).toBe('http://localhost:3000/next/nowhere')
  // What is chosen in another tab is not for this one: a link to a place on it does the same.
  chosen = 'ko'
  await back()
  expect(screen.getByText('Nothing here')).toBeDefined()
  // And the other way round.
  act(() => useLang.getState().choose('ko'))
  window.history.replaceState(null, '', '/next/nowhere')
  await back()
  expect(window.location.search).toBe('?lang=ko')
})

it('goes to the part of the screen that the address stands for', async () => {
  let grown = () => {}
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(run: () => void) {
        grown = run
      }
      observe() {}
      disconnect() {}
    },
  )
  const terms = document.body.appendChild(document.createElement('section'))
  terms.id = 'terms'
  terms.scrollIntoView = vi.fn()
  window.history.replaceState(null, '', '/next/glossary')
  await act(async () => start({ kind: 'screen', screen: 'methods', params: {}, part: 'terms' }))
  grown()
  expect(terms.scrollIntoView).toHaveBeenCalledOnce()
})

it('shows the day of the city that the address names, and leaves the other screens alone', async () => {
  const tokyo = { name: 'Tokyo', country_code: 'JP', lat: 35.68, lon: 139.65, hourly: [] }
  const fetch = vi.fn(async () => new Response(JSON.stringify({ cities: [tokyo] })))
  vi.stubGlobal('fetch', fetch)
  const open = (screen: 'map' | 'today', address: string) => {
    document.body.innerHTML = '<div id="root"></div>'
    window.history.replaceState(null, '', address)
    return act(async () => start({ kind: 'screen', screen, params: {} }))
  }
  await open('map', '/next/globe?city=tokyo')
  expect(fetch).not.toHaveBeenCalled()
  await open('today', '/next/today?city=tokyo')
  await vi.waitFor(() => expect(useLocationChoiceStore.getState().choice?.label).toBe('Tokyo, JP'))
})
