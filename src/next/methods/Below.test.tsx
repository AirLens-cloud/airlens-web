import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { GLOSSARY_TERMS } from '../../content/glossaryTerms'
import { METHODOLOGY_SECTIONS } from '../../content/methodologySections'
import { WHO_PM25_ANNUAL_GUIDELINE } from '../../lib/config/countryCenters'
import { LEVEL_ENDS } from '../lib/air'
import { useLang } from '../lib/lang'
import { resolve } from '../routes'
import Below from './Below'

const assistant = vi.hoisted(() => ({ base: '' }))
vi.mock(import('../../lib/config/dataSources'), async (load) => ({
  ...(await load()),
  get ASSISTANT_API_BASE() {
    return assistant.base
  },
}))

let near: () => void

beforeEach(() => {
  assistant.base = 'https://assistant.example'
  useLang.setState({ lang: 'en' })
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(seen: (entries: { isIntersecting: boolean }[]) => void) {
        near = () => act(() => seen([{ isIntersecting: true }]))
      }
      observe() {}
      disconnect() {}
    },
  )
  render(<Below />)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const at = (id: string) => document.getElementById(id)!
/** The name of an entry, and each of its texts. */
const read = (id: string) => [...at(id).children].map((part) => part.textContent)

it('has all that links to the former pages lead to, each once', () => {
  const ids = [...document.querySelectorAll('[id]')].map(({ id }) => id)
  expect(new Set(ids).size).toBe(ids.length)
  const former = [
    ...METHODOLOGY_SECTIONS.map(({ sectionId }) => sectionId),
    ...GLOSSARY_TERMS.map(({ termId }) => termId),
    // Where the pages for learning, research and the glossary went, and what the trust page led to.
    'reading',
    'papers',
    'terms',
    'scholarly-evidence',
    // The footer leads there.
    'ask',
  ]
  expect(former.filter((id) => !ids.includes(id))).toEqual([])
})

it('says of every kind of value where it falls short, and where to see one', () => {
  expect(read('nature-forecast')).toEqual([
    'Forecast',
    'A model’s value for an hour that has not come yet.',
    'Where it falls short: The further ahead it looks, the more often it misses. Not every city has a range that says by how much.',
    'See it: The next 24 hours',
  ])
  expect(read('nature-interpolated')[3]).toBe('Not used')
  const links = [...document.querySelectorAll('.nx-kinds a')].map((link) => link.getAttribute('href')!)
  expect(links).toEqual([
    '/today?city=seoul',
    '/globe',
    '/today',
    '/insights',
    '/country/KR',
  ])
  for (const link of links) {
    expect(resolve(new URL(link, 'https://airlens.cloud')).kind, link).toBe('screen')
  }
  act(() => useLang.setState({ lang: 'ko' }))
  expect(read('nature-interpolated')).toEqual([
    '사이 값',
    '관측 지점 사이의 빈자리를 가까운 지점의 값으로 채운 것입니다.',
    '모자란 점: 지점에서 멀수록 어림이 약해집니다. 이 사이트의 화면에는 이렇게 만든 숫자가 없습니다.',
    '쓰지 않음',
  ])
})

it('names the levels and guidelines that the screens draw by', () => {
  const cuts = LEVEL_ENDS.slice(0, -1)
    .map(([, end]) => end)
    .join(', ')
  const cutsEn = cuts.replace(/, (\d+)$/, ' and $1')
  expect(read('aqi-conversion')[1]).toContain(`cut at ${cutsEn} µg/m³`)
  expect(read('grade-cut')[1]).toContain(`Ours are ${cutsEn} µg/m³`)
  expect(read('averaging-windows')[1]).toContain(`and ${WHO_PM25_ANNUAL_GUIDELINE} for a year`)
  act(() => useLang.setState({ lang: 'ko' }))
  expect(read('aqi-conversion')[1]).toContain(`${cuts} µg/m³에서 잘라`)
  expect(read('grade-cut')[1]).toContain(`여기서는 ${cuts} µg/m³`)
  expect(read('averaging-windows')[1]).toContain(`한 해 ${WHO_PM25_ANNUAL_GUIDELINE} µg/m³`)
})

it('gets the papers when the reader comes near them', async () => {
  await import('./Papers')
  expect(at('papers').textContent).toBe('')
  near()
  expect(await screen.findByText(/papers we looked at/)).toBeDefined()
  expect(at('papers').textContent).toContain('Show all')
})

it('takes questions only where there is an assistant', () => {
  expect(screen.getByRole('textbox', { name: 'Your question' })).toBeDefined()
  cleanup()
  assistant.base = ''
  render(<Below />)
  expect(at('ask')).toBeNull()
})
