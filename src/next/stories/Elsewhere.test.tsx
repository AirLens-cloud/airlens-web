import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Headline } from '../lib/feeds'
import { useLang } from '../lib/lang'
import { useNews } from '../lib/news'
import Elsewhere from './Elsewhere'

vi.mock(import('../lib/news'), async (load) => ({ ...(await load()), useNews: vi.fn() }))

const HOUR = 3_600_000

/** The newest of them is of the evening of December 24, in UTC. */
const headline = (at: number): Headline => ({
  slug: `story-${at}`,
  title: `Story ${at}`,
  url: `https://news.example/${at}`,
  newsroom: 'Mongabay',
  kind: (['policy', 'research', 'environment'] as const)[at % 3],
  aboutAir: at % 2 === 0,
  publishedMs: Date.UTC(2026, 11, 24, 23) - at * 10 * HOUR,
})
const FORTY = Array.from({ length: 40 }, (_, at) => headline(at))

let near: () => void

function open(headlines: Headline[] = FORTY, status: ReturnType<typeof useNews>['status'] = 'ready') {
  vi.mocked(useNews).mockReturnValue({ status, headlines })
  render(<Elsewhere />)
  act(() => near())
}

const rows = () => [...document.querySelectorAll('.nx-rows li')]
const links = () => [...document.querySelectorAll<HTMLAnchorElement>('.nx-rows a')]
const titles = () => links().map((link) => link.textContent)
const said = () => screen.getByRole('status').textContent
const kinds = () => screen.getByRole('group', { name: 'Headlines' }).querySelectorAll('button')
const pressed = () => [...document.querySelectorAll('[aria-pressed="true"]')].map((one) => one.textContent)
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

const at = (search: string) => {
  window.history.replaceState(null, '', `/next/dispatch${search}`)
  vi.stubGlobal('location', { href: document.location.href, search, reload: vi.fn() })
}

beforeEach(() => {
  useLang.setState({ lang: 'en' })
  at('')
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(tell: (entries: object[]) => void) {
        near = () => tell([{ isIntersecting: true }])
      }
      observe() {}
      disconnect() {}
    },
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('asks for them only when the reader is near', () => {
  vi.mocked(useNews).mockClear().mockReturnValue({ status: 'loading', headlines: [] })
  render(<Elsewhere />)
  expect(document.getElementById('elsewhere')!.querySelector('h2')!.textContent).toBe('News from elsewhere')
  expect(useNews).not.toHaveBeenCalled()
  act(() => near())
  expect(useNews).toHaveBeenCalled()
})

it('shows those about air first, and says how they were picked', () => {
  open()
  expect(pressed()).toEqual(['About air 20'])
  expect(said()).toBe('20 of the 40 headlines since December 8, grouped by words in their titles and summaries.')
  expect(titles()).toEqual(Array.from({ length: 12 }, (_, i) => `Story ${2 * i}`))
  expect(links()[1].href).toBe('https://news.example/2')
  expect(links()[1].lang).toBe('en')
  const newsroom = rows()[1].lastElementChild as HTMLElement
  expect([newsroom.textContent, newsroom.lang]).toEqual(['Mongabay', 'en'])
})

it('is said to be in Korean where it is', () => {
  open([{ ...headline(0), title: '산을 덮은 연기' }])
  expect(links()[0].lang).toBe('ko')
})

it('has the others by what the feed takes them for', () => {
  open()
  expect([...kinds()].map((one) => one.textContent)).toEqual([
    'About air 20',
    'Policy 14',
    'Research 13',
    'Other 13',
    'All 40',
  ])
  press('Research 13')
  expect(pressed()).toEqual(['Research 13'])
  expect(titles().slice(0, 3)).toEqual(['Story 1', 'Story 4', 'Story 7'])
  expect(said()).toMatch(/^13 of the 40 headlines since December 8, /)
  press('Other 13')
  expect(titles()[0]).toBe('Story 2')
  press('All 40')
  expect(titles().slice(0, 3)).toEqual(['Story 0', 'Story 1', 'Story 2'])
  expect(said()).toBe('40 headlines since December 8.')
})

it('shows the rest on request, and goes on with the first of these', () => {
  open()
  press('Show all 20')
  expect(rows()).toHaveLength(20)
  expect(document.activeElement).toBe(links()[12])
  expect(screen.queryByRole('button', { name: /^Show all/ })).toBeNull()
})

it('offers no rest where there is none', () => {
  open(FORTY.slice(0, 24))
  expect(rows()).toHaveLength(12)
  expect(screen.queryByRole('button', { name: /^Show all/ })).toBeNull()
})

it('writes the day once, but has it in every row for the ear', () => {
  open()
  press('All 40')
  const days = rows().map((one) => one.querySelector('time')!)
  expect(days.slice(0, 5).map((one) => [one.textContent, one.className])).toEqual([
    ['Dec 24', ''],
    ['Dec 24', 'nx-spoken'],
    ['Dec 24', 'nx-spoken'],
    ['Dec 23', ''],
    ['Dec 23', 'nx-spoken'],
  ])
  expect(days[0].dateTime).toBe('2026-12-24T23:00:00.000Z')
})

it('opens with the kind that the address of the former page asks for', () => {
  at('?category=policy&lang=en')
  open()
  expect(pressed()).toEqual(['Policy 14'])
  cleanup()
  at('?category=toString')
  open()
  expect(pressed()).toEqual(['About air 20'])
})

it('keeps the kind in the address, with whatever else that says', () => {
  at('?lang=en')
  open()
  press('Research 13')
  expect(document.location.href).toMatch(/\/next\/dispatch\?lang=en&category=research$/)
  press('All 40')
  expect(document.location.href).toMatch(/\?lang=en&category=all$/)
})

it('counts those of a kind that the feed did not have before among the others', () => {
  open([{ ...headline(0), kind: null }, { ...headline(1), kind: 'opinion' }, headline(3)])
  expect(kinds()[3].textContent).toBe('Other 2')
})

it('says so in Korean, with the headlines as they are', () => {
  useLang.setState({ lang: 'ko' })
  open()
  expect(said()).toBe('12월 8일부터 나온 기사 40건 가운데 20건입니다. 제목과 요약에 든 낱말로 나눴습니다.')
  expect(pressed()).toEqual(['공기 20'])
  expect(rows()[0].querySelector('time')!.textContent).toBe('12월 24일')
  expect(titles()[0]).toBe('Story 0')
  press('전체 40')
  expect(said()).toBe('12월 8일부터 나온 기사 40건입니다.')
})

it('keeps the footer out of sight while they are on their way', () => {
  open([], 'loading')
  expect(document.querySelector('.nx-wait')).not.toBeNull()
  expect(screen.queryByRole('status')).toBeNull()
})

it('offers to try again where they could not be loaded', () => {
  open([], 'unavailable')
  expect(said()).toBe('The headlines could not be loaded. That does not mean there were none.')
  press('Try again')
  expect(window.location.reload).toHaveBeenCalledOnce()
  // It may also have come without any that can be opened.
  for (const status of ['empty', 'ready'] as const) {
    cleanup()
    open([], status)
    expect(said()).toBe('There are none right now.')
    expect(screen.queryByRole('button')).toBeNull()
  }
})
