import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLocationChoiceStore } from '../store/locationChoiceStore'
import { useLang, useT } from './lib/lang'
import { keptLetters } from './lib/letters'
import type { ScreenCode } from './screens'
import { start } from './start'

vi.mock(import('./lib/letters'), { spy: true })

/** Any of the screens. */
const Page = () => <p>{useT()('Nothing here', '없습니다')}</p>
const page = async (): Promise<ScreenCode> => ({ default: Page })

let chosen: string | null = null

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('localStorage', { getItem: () => chosen, setItem() {} })
  document.body.innerHTML = '<div id="root"></div>'
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('takes the place of the words from the server', async () => {
  document.getElementById('root')!.innerHTML = '<div class="nx-plain"><h1>Nothing here</h1></div>'
  await act(async () => start({ kind: 'missing' }, page()))
  expect(document.querySelector('.nx-plain')).toBeNull()
  expect(screen.getAllByText('Nothing here')).toHaveLength(1)
})

it.each([
  ['looks for letters that the browser kept, before the code of the screen is there', 'ko', 1],
  ['looks for none after a page in another language, whose letters are not these', 'en', 0],
])('%s', async (_, last, times) => {
  vi.mocked(keptLetters).mockClear()
  chosen = last
  window.history.replaceState(null, '', '/next/nowhere?lang=ko')
  await act(async () => start({ kind: 'missing' }, new Promise(() => {})))
  expect(keptLetters).toHaveBeenCalledTimes(times)
})

it('opens in the language of the address, and in the last one chosen when it comes back', async () => {
  window.history.replaceState(null, '', '/next/nowhere?lang=ko')
  await act(async () => start({ kind: 'missing' }, page()))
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
  await act(async () => start({ kind: 'missing' }, page()))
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
  await act(async () => start({ kind: 'screen', screen: 'methods', params: {}, part: 'terms' }, page()))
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
    return act(async () => start({ kind: 'screen', screen, params: {} }, page()))
  }
  await open('map', '/next/globe?city=tokyo')
  expect(fetch).not.toHaveBeenCalled()
  await open('today', '/next/today?city=tokyo')
  await vi.waitFor(() => expect(useLocationChoiceStore.getState().choice?.label).toBe('Tokyo, JP'))
})

describe('the code of the screen', () => {
  const root = () => document.getElementById('root')!.textContent
  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
  beforeEach(() => {
    chosen = null
    window.history.replaceState(null, '', '/next/nowhere')
    vi.useFakeTimers()
  })

  it('is waited for in silence, if it does not take long', async () => {
    let come = (_: ScreenCode) => {}
    await act(async () => start({ kind: 'missing' }, new Promise((goOn) => (come = goOn))))
    await pass(99)
    expect(root()).toBe('')
    await act(async () => come({ default: Page }))
    expect(screen.getByText('Nothing here')).toBeDefined()
    await pass(1000)
    expect(screen.queryByText('Loading…')).toBeNull()
  })

  it.each([
    ['says that it is waited for where the words from the server do not show', 'hidden', 'Loading…'],
    ['leaves the words from the server until then, if they show', 'visible', 'What it is about'],
  ])('%s', async (_, visibility, words) => {
    document.getElementById('root')!.innerHTML =
      `<div class="nx-plain" style="visibility: ${visibility}">What it is about</div>`
    let come = (_: ScreenCode) => {}
    await act(async () => start({ kind: 'missing' }, new Promise((goOn) => (come = goOn))))
    await pass(1000)
    expect(root()).toContain(words)
    await act(async () => come({ default: Page }))
    expect(root()).toContain('Nothing here')
    expect(root()).not.toContain(words)
  })

  it('takes the place of the words that it is waited for as soon as it is there', async () => {
    let come = (_: ScreenCode) => {}
    await act(async () => start({ kind: 'missing' }, new Promise((goOn) => (come = goOn))))
    await pass(100)
    expect(screen.getByText('Loading…')).toBeDefined()
    // React would keep words from <Suspense> for 0.3 s.
    await act(async () => come({ default: Page }))
    expect(screen.queryByText('Loading…')).toBeNull()
    expect(screen.getByText('Nothing here')).toBeDefined()
  })

  it('is offered again when it did not come', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await act(async () => start({ kind: 'missing' }, Promise.reject(new Error('offline'))))
    expect(screen.getByRole('alert').textContent).toContain('could not be loaded')
    expect(screen.getByRole('navigation')).toBeDefined()
    await pass(1000)
    expect(screen.getByRole('alert')).toBeDefined()
    vi.restoreAllMocks()
  })
})
