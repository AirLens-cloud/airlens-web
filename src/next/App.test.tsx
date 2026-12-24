import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { useLang } from './lib/lang'
import type { Screen } from './routes'

let broken = false

vi.mock('./home/Home', () => ({ default: () => <h1>First screen</h1> }))
vi.mock('./today/Today', () => ({
  default: () => {
    if (broken) throw new Error('its code is broken')
    return <h1>Seoul today</h1>
  },
}))
vi.mock('./map/WorldMap', () => ({ default: () => <h1>The world</h1> }))

const open = (name: Screen) => render(<App place={{ kind: 'screen', screen: name, params: {} }} />)

// On a busy computer this takes longer than the second that the tests wait for the screen.
beforeAll(async () => {
  await Promise.all([import('./today/Today'), import('./map/WorldMap')])
})

beforeEach(() => {
  broken = false
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  useLang.setState({ lang: 'en' })
  document.title = 'before'
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('App', () => {
  it('says in the tab which screen it is, in the language of the page', () => {
    open('home')
    expect(document.title).toBe('AirLens')
    cleanup()
    open('map')
    expect(document.title).toBe('Map · AirLens')
    cleanup()
    useLang.setState({ lang: 'ko' })
    render(<App place={{ kind: 'missing' }} />)
    expect(document.title).toBe('없는 페이지 · AirLens')
  })

  it('brings the map when it is asked for', async () => {
    open('map')
    expect(await screen.findByRole('heading', { name: 'The world' })).toBeDefined()
  })

  it('brings the hours ahead when they are asked for, and leaves the tab to them', async () => {
    open('today')
    expect(screen.getByText('Loading…')).toBeDefined()
    expect(await screen.findByRole('heading', { name: 'Seoul today' })).toBeDefined()
    expect(document.title).toBe('before')
  })

  it('keeps the menu when that screen breaks', async () => {
    broken = true
    vi.spyOn(console, 'error').mockImplementation(() => {})
    open('today')
    expect((await screen.findByRole('alert')).textContent).toContain('could not be loaded')
    expect(screen.getByRole('navigation')).toBeDefined()
  })
})
