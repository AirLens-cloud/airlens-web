import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useLocationChoiceStore } from '../store/locationChoiceStore'
import { start } from './start'

// Their code is not needed here.
vi.mock('./screens', () => ({ LATER: {} }))

let chosen: string | null = null

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('localStorage', { getItem: () => chosen, setItem() {} })
  document.body.innerHTML = '<div id="root"></div>'
})

afterEach(() => vi.unstubAllGlobals())

it('opens in the language of the address, and in the last one chosen when it comes back', async () => {
  window.history.replaceState(null, '', '/next/nowhere?lang=ko')
  await act(async () => start({ kind: 'missing' }))
  expect(screen.getByText('이 주소에는 페이지가 없습니다.')).toBeDefined()

  // Another page of the site was left in English; Back brings this one out of memory.
  chosen = 'en'
  const back = Object.assign(new Event('pageshow'), { persisted: true })
  await act(async () => window.dispatchEvent(back))
  expect(screen.getByText('There is no page at this address.')).toBeDefined()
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
