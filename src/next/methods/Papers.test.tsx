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
// By selectors: a search by role takes seconds with all the papers there.
const all = <One extends Element>(what: string) => [...document.querySelectorAll<One>(what)]
const press = (name: string) =>
  fireEvent.click(screen.getByText(name, { selector: 'button' }))
const pressed = () => all('[aria-pressed="true"]').map((button) => button.textContent)
const rows = () => all('li')
const links = () => all<HTMLAnchorElement>('li a')
const titles = () => links().map((link) => link.textContent!)
const row = (title: string) => {
  const found = rows().find((one) => one.querySelector('a')!.textContent === title)!
  return [...found.children].map((part) => part.textContent)
}
const said = () => screen.getByRole('status').textContent

it('counts them, and starts with the newest', () => {
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(`${ALL} papers we looked at`)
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
  expect(document.activeElement).toBe(links()[12])
  expect(screen.queryByText(/Show all/)).toBeNull()
})

it('has the year, the title, the authors and the field of each, and leads to it', () => {
  type('xgboost scalable')
  expect(row('XGBoost: A Scalable Tree Boosting System')).toEqual([
    '2016',
    'XGBoost: A Scalable Tree Boosting SystemTianqi Chen, Carlos Guestrin',
    'Satellite to ground',
  ])
  expect(links().map(({ href }) => href)).toEqual(['https://doi.org/10.1145/2939672.2939785'])
  type('conformalized quantile regression romano')
  expect(row('Conformalized Quantile Regression')[1]).toContain('Yaniv Romano et al.')
  expect(links()[0].closest('[lang]')!.getAttribute('lang')).toBe('en')
  act(() => useLang.setState({ lang: 'ko' }))
  expect(row('Conformalized Quantile Regression')[2]).toBe('위성에서 땅으로, 예보, 불확실성 재기')
})

it('leads to arXiv where there is no DOI', () => {
  const { title, arxivId } = LITERATURE_REFS.find(({ doi }) => !doi)!
  type(title)
  expect(links()[0].href).toBe(`https://arxiv.org/abs/${arxivId}`)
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

it('has a button for every field that a paper can be in, in the order of the source', () => {
  press(`Show all ${ALL}`)
  const names = all('[aria-pressed="false"]').map((button) => button.textContent!)
  expect(names).toHaveLength(LITERATURE_DOMAINS.length)
  LITERATURE_DOMAINS.forEach(({ id }, i) => {
    press(names[i])
    const there = LITERATURE_REFS.filter(({ domains }) => domains.includes(id))
    expect(there.length, names[i]).toBeGreaterThan(0)
    expect(new Set(titles()), names[i]).toEqual(new Set(there.map(({ title }) => title)))
  })
})

it('has no title or name with leftovers of the page that it was taken from', () => {
  for (const { title, authors } of LITERATURE_REFS) {
    for (const text of [title, ...authors]) {
      expect(text).not.toMatch(/\s\s|[\n<>$\u2010\u2011]|PM 2/)
      expect(text).toBe(text.trim())
    }
  }
})
