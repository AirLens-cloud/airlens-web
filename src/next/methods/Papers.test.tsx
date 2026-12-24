import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { LITERATURE_DOMAINS, LITERATURE_REFS } from '../../content/literature'
import { useLang } from '../lib/lang'
import Papers from './Papers'

const ALL = LITERATURE_REFS.length

beforeEach(() => {
  useLang.setState({ lang: 'en' })
  render(<Papers />)
})

afterEach(cleanup)

const type = (query: string) =>
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: query } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const pressed = () =>
  screen.getAllByRole('button', { pressed: true }).map((button) => button.textContent)
const rows = () => screen.queryAllByRole('listitem')
const titles = () => screen.queryAllByRole('link').map((link) => link.textContent!)
const row = (title: string) => {
  const found = rows().find((one) => one.querySelector('a')!.textContent === title)!
  return [...found.children].map((part) => part.textContent)
}
const said = () => screen.getByRole('status').textContent

it('counts them, and starts with the newest', () => {
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(`${ALL} papers we lean on`)
  expect(rows()).toHaveLength(12)
  expect(said()).toBe('')
  press(`Show all ${ALL}`)
  const years = rows().map((one) => Number(one.firstChild!.textContent))
  expect(years).toHaveLength(ALL)
  expect(years).toEqual([...years].sort((a, b) => b - a))
  const newest = titles().filter((_, i) => years[i] === years[0])
  expect(newest.length).toBeGreaterThan(1)
  expect(newest).toEqual([...newest].sort((a, b) => a.localeCompare(b, 'en')))
})

it('goes on with the first of those that the button has brought', () => {
  const [last] = titles().slice(-1)
  press(`Show all ${ALL}`)
  expect(titles()[11]).toBe(last)
  expect(document.activeElement).toBe(screen.getAllByRole('link')[12])
  expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull()
})

it('has the year, the title, the authors and the field of each, and leads to it', () => {
  type('xgboost scalable')
  expect(row('XGBoost: A Scalable Tree Boosting System')).toEqual([
    '2016',
    'XGBoost: A Scalable Tree Boosting SystemTianqi Chen, Carlos Guestrin',
    'Satellite to ground',
  ])
  expect(screen.getByRole('link').getAttribute('href')).toBe(
    'https://doi.org/10.1145/2939672.2939785',
  )
  type('conformalized quantile regression romano')
  expect(row('Conformalized Quantile Regression')[1]).toContain('Yaniv Romano et al.')
  expect(screen.getAllByRole('link')[0].closest('[lang]')!.getAttribute('lang')).toBe('en')
  act(() => useLang.setState({ lang: 'ko' }))
  expect(row('Conformalized Quantile Regression')[2]).toBe('위성에서 땅으로, 예보, 불확실성 재기')
})

it('leads to arXiv where there is no DOI', () => {
  const { title, arxivId } = LITERATURE_REFS.find(({ doi }) => !doi)!
  type(title)
  expect(screen.getAllByRole('link')[0].getAttribute('href')).toBe(
    `https://arxiv.org/abs/${arxivId}`,
  )
})

it('shows one field at a time, and of that what is searched for', () => {
  expect(pressed()).toEqual(['All'])
  press('Forecasting')
  const there = LITERATURE_REFS.filter(({ domains }) => domains.includes(3))
  expect(pressed()).toEqual(['Forecasting'])
  expect(said()).toBe(`${there.length} papers`)
  press(`Show all ${there.length}`)
  expect(new Set(titles())).toEqual(new Set(there.map(({ title }) => title)))
  type('chronos-2')
  expect(titles()).toEqual(['Chronos-2: From Univariate to Universal Forecasting'])
  expect(said()).toBe('1 paper')
  press('Telling people')
  expect(titles()).toEqual([])
  expect(said()).toBe('No paper matches. Try a shorter word.')
  press('All')
  expect(titles()).toHaveLength(1)
})

it('finds an author whose name is typed without its accents, and a year', () => {
  type('2023 candes')
  expect(rows().length).toBeGreaterThan(0)
  for (const one of rows()) expect(one.firstChild!.textContent).toBe('2023')
  const authors = titles().map(
    (title) => LITERATURE_REFS.find((paper) => paper.title === title)!.authors,
  )
  for (const names of authors) expect(names.join()).toContain('Candès')
})

it('has a name for every field that a paper can be in', () => {
  const names = screen.getAllByRole('button', { pressed: false }).map((one) => one.textContent)
  expect(names).toHaveLength(LITERATURE_DOMAINS.length)
  for (const name of names) {
    press(name!)
    expect(rows().length, name!).toBeGreaterThan(0)
  }
})

it('has no title with leftovers of the page that it was taken from', () => {
  for (const { title } of LITERATURE_REFS) {
    expect(title).not.toMatch(/\s\s|[\n<>$\u2010\u2011]|PM 2/)
    expect(title).toBe(title.trim())
  }
})
