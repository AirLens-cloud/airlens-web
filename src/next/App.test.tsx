import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { useLang } from './lib/lang'
import { moreLetters } from './lib/letters'
import type { Screen } from './routes'
import { SCREENS, type ScreenProps } from './screens'

let broken = false

vi.mock('./lib/letters', () => ({ moreLetters: vi.fn() }))
vi.mock('./home/Home', () => ({ default: () => <h1>First screen</h1> }))
vi.mock('./today/Today', () => ({
  default: () => {
    if (broken) throw new Error('its code is broken')
    return <h1>Seoul today</h1>
  },
}))
vi.mock('./map/WorldMap', () => ({ default: () => <h1>The world</h1> }))
vi.mock('./stories/Stories', () => ({ default: () => <h1>All we wrote</h1> }))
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

async function open(name: Screen, params = {}) {
  const { default: page } = await SCREENS[name]()
  return render(<App place={{ kind: 'screen', screen: name, params }} page={page} />)
}

beforeEach(() => {
  broken = false
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  useLang.setState({ lang: 'en' })
  document.title = 'before'
})

afterEach(() => {
  cleanup()
  vi.mocked(moreLetters).mockClear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('App', () => {
  it('says in the tab which screen it is, in the language of the page', async () => {
    await open('home')
    expect(document.title).toBe('AirLens: PM2.5 where you are')
    cleanup()
    await open('map')
    expect(document.title).toBe('PM2.5 map of the world · AirLens')
  })

  it('says so where there is none', async () => {
    useLang.setState({ lang: 'ko' })
    const { default: page } = await SCREENS.missing()
    render(<App place={{ kind: 'missing' }} page={page} />)
    expect(document.title).toBe('이 주소에는 페이지가 없습니다 · AirLens')
    expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeDefined()
  })

  it.each([
    ['home', 'First screen'],
    ['map', 'The world'],
    ['countries', 'All of them'],
    ['stories', 'All we wrote'],
    ['trust', 'Two models'],
    ['methods', 'Step by step'],
  ] as const)('shows the %s', async (name, title) => {
    await open(name)
    expect(screen.getByRole('heading', { name: title })).toBeDefined()
  })

  it('says that it waits for the screen, and has the other letters come with it', async () => {
    const place = { kind: 'screen', screen: 'map', params: {} } as const
    const { rerender } = render(<App place={place} />)
    expect(screen.getByText('Loading…')).toBeDefined()
    expect(screen.getByRole('navigation')).toBeDefined()
    expect(moreLetters).not.toHaveBeenCalled()
    rerender(<App place={place} page={(await SCREENS.map()).default} />)
    expect(screen.queryByText('Loading…')).toBeNull()
    expect(moreLetters).toHaveBeenCalledOnce()
  })

  it.each([
    ['today', {}, 'Seoul today'],
    ['country', { code: 'KR' }, 'One of them: KR'],
    ['story', { slug: 'smoke' }, 'Our story: smoke'],
    ['article', { slug: 'smoke' }, 'Their article: smoke'],
    ['about', { doc: 'terms' }, 'Our document: terms'],
  ] as const)('shows the %s of the address, and leaves the tab to it', async (name, params, title) => {
    await open(name, params)
    expect(screen.getByRole('heading', { name: title })).toBeDefined()
    expect(document.title).toBe('before')
  })

  it('keeps the menu when that screen breaks', async () => {
    broken = true
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await open('today')
    expect(screen.getByRole('alert').textContent).toContain('could not be loaded')
    expect(screen.getByRole('navigation')).toBeDefined()
  })
})
