import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLang } from '../lib/lang'
import { useMotion } from '../lib/motion'
import { resolve } from '../routes'
import Shell from './Shell'

const assistant = vi.hoisted(() => ({ base: '' }))
vi.mock(import('../../lib/config/dataSources'), async (load) => ({
  ...(await load()),
  get ASSISTANT_API_BASE() {
    return assistant.base
  },
}))

/** Sets the window width; returns a way to change it while the page is open. */
function viewport(phone: boolean, lessMotion = false): (phone: boolean) => void {
  let matches = phone
  const listeners = new Set<() => void>()
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      if (query === '(prefers-reduced-motion: reduce)') return lessMotion
      return matches && query === '(max-width: 768px)'
    },
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  }))
  return (next) =>
    act(() => {
      matches = next
      listeners.forEach((listener) => listener())
    })
}

function scrollTo(y: number) {
  act(() => {
    vi.stubGlobal('scrollY', y)
    window.dispatchEvent(new Event('scroll'))
  })
}

const menuButton = () => screen.getByRole('button', { name: 'Menu' })
const isOpen = () => menuButton().getAttribute('aria-expanded') === 'true'

beforeEach(() => {
  assistant.base = 'https://assistant.example'
  window.history.replaceState(null, '', '/next/today')
  useLang.setState({ lang: 'en' })
  viewport(false)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Shell', () => {
  it('marks the open screen, or the entry it sits under', () => {
    const current = () =>
      within(screen.getByRole('navigation'))
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('aria-current')])
        .filter(([, value]) => value)

    const { rerender } = render(<Shell screen="today">x</Shell>)
    expect(current()).toEqual([['Today', 'page']])
    rerender(<Shell screen="country">x</Shell>)
    expect(current()).toEqual([['Countries', 'true']])
    rerender(<Shell screen="article">x</Shell>)
    expect(current()).toEqual([['Stories', 'true']])
    rerender(<Shell screen={null}>x</Shell>)
    expect(current()).toEqual([])
  })

  it('links only to screens that exist, inside the preview', () => {
    const { container } = render(<Shell screen="today">x</Shell>)
    const links = [...container.querySelectorAll<HTMLAnchorElement>('a[href^="/"]')]
    expect(links.length).toBeGreaterThan(12)
    for (const link of links) {
      expect(link.pathname, link.textContent ?? '').toMatch(/^\/next(\/|$)/)
      expect(resolve(link).kind, link.pathname).toBe('screen')
    }
  })

  it('leads to where a question can be asked, if there is an assistant', () => {
    const { rerender } = render(<Shell screen="today">x</Shell>)
    const link = () => screen.queryByRole<HTMLAnchorElement>('link', { name: 'Ask a question' })
    expect([link()!.pathname, link()!.hash]).toEqual(['/next/methodology', '#ask'])
    assistant.base = ''
    rerender(<Shell screen="map">x</Shell>)
    expect(link()).toBeNull()
  })

  it.each(['en', 'ko'] as const)('has the sentence the forecast’s licence asks for (%s)', (lang) => {
    useLang.setState({ lang })
    render(<Shell screen="today">x</Shell>)
    expect(screen.getByRole('contentinfo').textContent).toContain(
      `Generated using Copernicus Atmosphere Monitoring Service information ${new Date().getFullYear()}.`,
    )
  })

  it('switches every label, the page language and the address', () => {
    render(<Shell screen="today">x</Shell>)
    fireEvent.click(screen.getByRole('button', { name: '한국어' }))
    expect(screen.getByRole('navigation', { name: '주 메뉴' }).textContent).toBe('오늘지도나라별글신뢰')
    expect(screen.getByRole('button', { name: '한국어' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'EN' }).getAttribute('aria-pressed')).toBe('false')
    expect(document.documentElement.lang).toBe('ko')
    expect(window.location.search).toBe('?lang=ko')
  })

  it('steps aside going down and returns as soon as the reader scrolls up', () => {
    render(<Shell screen="today">x</Shell>)
    const bar = () => screen.getByRole('banner').dataset.bar
    scrollTo(100)
    expect(bar()).toBe('top')
    scrollTo(400)
    expect(bar()).toBe('away')
    scrollTo(397) // a resting finger
    expect(bar()).toBe('away')
    scrollTo(300)
    expect(bar()).toBe('shown')
    scrollTo(500)
    expect(bar()).toBe('hidden')
    scrollTo(0)
    expect(bar()).toBe('top')
  })
})

describe('Pause button', () => {
  const button = () => screen.queryByRole('button', { name: /background motion/ })
  afterEach(() => useMotion.setState({ moving: [], paused: false }))

  it('is there only while a landscape can move', () => {
    render(<Shell screen="home">x</Shell>)
    expect(button()).toBeNull()
    const { setMoving } = useMotion.getState()
    act(() => {
      setMoving('smoke', true)
      setMoving('sky', true)
    })
    expect(button()).not.toBeNull()
    act(() => setMoving('smoke', false))
    expect(button()).not.toBeNull()
    act(() => setMoving('sky', false))
    expect(button()).toBeNull()
  })

  it('has nothing to do where the system asks for less motion', () => {
    viewport(false, true)
    useMotion.setState({ moving: ['sky'] })
    render(<Shell screen="home">x</Shell>)
    expect(button()).toBeNull()
  })

  it('pauses, and then offers to play', () => {
    useMotion.setState({ moving: ['sky'] })
    render(<Shell screen="home">x</Shell>)
    fireEvent.click(screen.getByRole('button', { name: 'Pause background motion' }))
    expect(useMotion.getState().paused).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Play background motion' }))
    expect(useMotion.getState().paused).toBe(false)
  })
})

describe('Phone menu', () => {
  it('covers the page, closes with Escape and gives the page back', () => {
    viewport(true)
    render(<Shell screen="today">x</Shell>)
    const page = [screen.getByRole('main'), screen.getByRole('contentinfo')]

    fireEvent.click(menuButton())
    expect(isOpen()).toBe(true)
    expect(page.map((part) => part.hasAttribute('inert'))).toEqual([true, true])
    expect(document.documentElement.style.overflow).toBe('hidden')

    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(isOpen()).toBe(false)
    expect(document.activeElement).toBe(menuButton())
    expect(page.map((part) => part.hasAttribute('inert'))).toEqual([false, false])
    expect(document.documentElement.style.overflow).toBe('')
  })

  it.each(['Map', 'AirLens'])('is closed on the page the %s link leaves behind, for Back', (name) => {
    viewport(true)
    render(<Shell screen="today">x</Shell>)
    fireEvent.click(menuButton())
    const link = within(screen.getByRole('banner')).getByRole('link', { name })
    link.addEventListener('click', (event) => event.preventDefault())
    fireEvent.click(link)
    expect(isOpen()).toBe(false)
  })

  it('lets go of the page when the phone is turned sideways', () => {
    const setPhone = viewport(true)
    render(<Shell screen="today">x</Shell>)
    fireEvent.click(menuButton())
    setPhone(false)
    expect(isOpen()).toBe(false)
    expect(screen.getByRole('main').hasAttribute('inert')).toBe(false)
    expect(document.documentElement.style.overflow).toBe('')
    // Nobody asked for the menu since: turned back, the phone shows the page.
    setPhone(true)
    expect(isOpen()).toBe(false)
  })
})
