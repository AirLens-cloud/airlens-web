import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useLang } from '../lib/lang'
import { WORDS } from './glossary'
import Words from './Words'

beforeEach(() => {
  useLang.setState({ lang: 'en' })
  render(<Words />)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const type = (query: string) =>
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: query } })
const words = () => screen.queryAllByRole('term').map((word) => word.textContent)
const groups = () => screen.queryAllByRole('heading', { level: 3 }).map((name) => name.textContent)
const said = () => screen.getByRole('status').textContent

it('has every word with what it means, in groups', () => {
  expect(groups()).toEqual(WORDS.map(([[name]]) => name))
  expect(words()).toEqual(WORDS.flatMap(([, list]) => list.map(({ name }) => name[0])))
  expect(document.querySelector('#co dd')!.textContent).toBe(
    'A gas from fuel that does not burn completely. Only in our API.',
  )
  expect(said()).toBe('')
  act(() => useLang.setState({ lang: 'ko' }))
  expect(groups()[0]).toBe('공기 속 물질')
  expect(document.querySelector('#co')!.textContent).toBe(
    '일산화탄소(CO)연료가 덜 탈 때 나오는 기체. API에만 있습니다.',
  )
})

it('finds a word by its name or by what it means, and leaves out the groups without one', () => {
  type('ozone')
  expect(words()).toEqual(['Ozone (O3)'])
  expect(groups()).toEqual(['In the air'])
  expect(said()).toBe('1 word')
  type('orbit light')
  expect(words()).toEqual(['Satellite estimate'])
  type('station')
  expect(groups().length).toBeGreaterThan(1)
  expect(said()).toBe(`${words().length} words`)
})

it('finds it in the language that the page is not in', () => {
  type('오존')
  expect(words()).toEqual(['Ozone (O3)'])
  act(() => useLang.setState({ lang: 'ko' }))
  expect(screen.getByRole('searchbox', { name: '말 찾기' })).toBeDefined()
  type('ozone')
  expect(words()).toEqual(['오존(O3)'])
  expect(said()).toBe('1개')
})

it('puts the keyboard of a phone away on Enter, and only that', () => {
  const field = () => screen.getByRole('searchbox')
  const press = (key: string, more = {}) => fireEvent.keyDown(field(), { key, ...more })
  field().focus()
  press('Enter')
  // With real keys there is nothing in the way, and the reader may go on typing.
  expect(document.activeElement).toBe(field())
  cleanup()

  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(pointer: coarse)',
    addEventListener() {},
    removeEventListener() {},
  }))
  render(<Words />)
  field().focus()
  type('오존')
  press('n')
  // These two end a Korean syllable.
  press('Enter', { isComposing: true })
  press('Enter', { keyCode: 229 })
  expect(document.activeElement).toBe(field())
  press('Enter')
  expect(document.activeElement).toBe(document.body)
  expect(words()).toEqual(['Ozone (O3)'])
})

it('says that there is none, and what to try', () => {
  type('zebra')
  expect(groups()).toEqual([])
  expect(said()).toBe('No word matches. Try PM2.5, forecast or range.')
  act(() => useLang.setState({ lang: 'ko' }))
  expect(said()).toBe('맞는 말이 없습니다. PM2.5, 예보, 범위로 찾아보세요.')
  for (const hint of ['PM2.5', 'forecast', 'range', '예보', '범위']) {
    type(hint)
    expect(words(), hint).not.toEqual([])
  }
  type('  ')
  expect(words()).toHaveLength(WORDS.flatMap(([, list]) => list).length)
  expect(said()).toBe('')
})
