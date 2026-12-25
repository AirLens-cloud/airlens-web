import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { useLang } from './lib/lang'
import type { Screen } from './routes'
import type { ScreenProps } from './screens'

let broken = false

vi.mock('./home/Home', () => ({ default: () => <h1>First screen</h1> }))
vi.mock('./today/Today', () => ({
  default: () => {
    if (broken) throw new Error('its code is broken')
    return <h1>Seoul today</h1>
  },
}))
vi.mock('./map/WorldMap', () => ({ default: () => <h1>The world</h1> }))
vi.mock('./countries/Countries', () => ({ default: () => <h1>All of them</h1> }))
vi.mock('./trust/Trust', () => ({ default: () => <h1>Two models</h1> }))
vi.mock('./methods/Methods', () => ({ default: () => <h1>Step by step</h1> }))
vi.mock('./countries/Country', () => ({
  default: ({ params }: ScreenProps) => <h1>One of them: {params.code}</h1>,
}))
vi.mock('./story/Story', () => ({
  default: ({ params }: ScreenProps) => <h1>Our story: {params.slug}</h1>,
}))
vi.mock('./story/Article', () => ({
  default: ({ params }: ScreenProps) => <h1>Their article: {params.slug}</h1>,
}))
vi.mock('./missing/NoPage', () => ({ default: () => <h1>Nothing here</h1> }))
vi.mock('./about/About', () => ({
  default: ({ params }: ScreenProps) => <h1>Our document: {params.doc}</h1>,
}))

const open = (name: Screen, params = {}) =>
  render(<App place={{ kind: 'screen', screen: name, params }} />)

// On a busy computer this takes longer than the second that the tests wait for the screen.
beforeAll(async () => {
  await Promise.all([
    import('./today/Today'),
    import('./map/WorldMap'),
    import('./countries/Countries'),
    import('./countries/Country'),
    import('./trust/Trust'),
    import('./methods/Methods'),
    import('./story/Story'),
    import('./story/Article'),
    import('./about/About'),
    import('./missing/NoPage'),
  ])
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
    expect(document.title).toBe('AirLens: PM2.5 where you are')
    cleanup()
    open('map')
    expect(document.title).toBe('PM2.5 map of the world · AirLens')
  })

  it('says so where there is none', async () => {
    useLang.setState({ lang: 'ko' })
    render(<App place={{ kind: 'missing' }} />)
    expect(document.title).toBe('이 주소에는 페이지가 없습니다 · AirLens')
    expect(await screen.findByRole('heading', { name: 'Nothing here' })).toBeDefined()
  })

  it.each([
    ['map', 'The world'],
    ['countries', 'All of them'],
    ['trust', 'Two models'],
    ['methods', 'Step by step'],
  ] as const)('brings the %s when it is asked for', async (name, title) => {
    open(name)
    expect(await screen.findByRole('heading', { name: title })).toBeDefined()
  })

  it('brings the hours ahead when they are asked for, and leaves the tab to them', async () => {
    open('today')
    expect(screen.getByText('Loading…')).toBeDefined()
    expect(await screen.findByRole('heading', { name: 'Seoul today' })).toBeDefined()
    expect(document.title).toBe('before')
  })

  it.each([
    ['country', { code: 'KR' }, 'One of them: KR'],
    ['story', { slug: 'smoke' }, 'Our story: smoke'],
    ['article', { slug: 'smoke' }, 'Their article: smoke'],
    ['about', { doc: 'terms' }, 'Our document: terms'],
  ] as const)('brings the %s of the address, and leaves the tab to it', async (name, params, title) => {
    open(name, params)
    expect(await screen.findByRole('heading', { name: title })).toBeDefined()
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
