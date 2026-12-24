import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useLocationChoiceStore } from '../store/locationChoiceStore'
import { start } from './start'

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

it('shows the city that the address names', async () => {
  const tokyo = { name: 'Tokyo', country_code: 'JP', lat: 35.68, lon: 139.65, hourly: [] }
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ cities: [tokyo] })))
  window.history.replaceState(null, '', '/next/nowhere?city=tokyo')
  await act(async () => start({ kind: 'missing' }))
  await vi.waitFor(() => expect(useLocationChoiceStore.getState().choice?.label).toBe('Tokyo, JP'))
})
