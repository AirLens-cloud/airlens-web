import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fetchPolicySummary } from '../../api/policy'
import { clearResourceCache } from '../../lib/resourceCache'
import type { PolicySummary } from '../../types/policy'
import { useLang } from '../lib/lang'
import { fullCountryName } from '../lib/place'
import { judge } from './policy'
import type { CountryRecord } from './record'
import { countriesOf } from './regions'
import Table from './Table'

vi.mock('../../api/policy', async (original) => ({
  ...(await original<object>()),
  fetchPolicySummary: vi.fn(),
}))

vi.mock('./policy', async (original) => {
  const real = await original<{ judge: typeof judge }>()
  return { ...real, judge: vi.fn(real.judge) }
})

const country = (code: string, ...years: number[]) => ({
  code,
  name: fullCountryName(code),
  years,
  ranges: [],
  adjusted: false,
})
const recordOf = (...countries: CountryRecord['countries']): CountryRecord => ({
  from: 1998,
  to: 2000,
  countries,
})
const FEW = recordOf(
  country('FI', 9, 8, 4.57),
  country('AU', 5.6, 5, 5.04),
  country('AT', 15.68, 12, 8.98),
  country('PL', 28.93, 25, 14.97),
  country('NE', 40, 60, 40),
  country('PK', 49.4, 60, 80.42),
)
const MANY = recordOf(...countriesOf('europe').map((code, i) => country(code, 50, 50 - i)))

const estimate = (countryCode: string, att: number | null, significant = true) => ({
  countryCode,
  att,
  ci_low: att && att - 0.1,
  ci_high: att && att + 0.1,
  p_value: null,
  significant,
  status: 'ok',
  treatmentYear: 2010,
  panelSource: 'acag_v6_ground_cal',
  fitScore: null,
  hasCrossCheck: false,
})
const ESTIMATES: PolicySummary = {
  generatedAt: '2026-08-26T12:47:24.859234+00:00',
  count: 4,
  countries: [
    estimate('PL', -5.98),
    estimate('AT', -3.21),
    estimate('PK', 2.2, false),
    estimate('FI', null),
  ],
}

async function open(record = FEW) {
  const view = render(<Table record={record} />)
  await act(async () => {})
  return view
}

const rows = () => screen.getAllByRole('row').slice(1)
const names = () => screen.getAllByRole('rowheader').map((name) => name.textContent)
/** What the cells of a row show on a wide screen. */
const cells = (row: HTMLElement) =>
  [...row.querySelectorAll('[role=cell]')].map((cell) =>
    [...cell.childNodes]
      .filter((part) => !(part instanceof HTMLElement && part.matches('small, .nx-spoken')))
      .map((part) => part.textContent)
      .join(''),
  )
const column = (at: number) => rows().map((row) => cells(row)[at])
const lead = () => document.querySelector('.nx-lead')!.textContent
const heads = () => screen.getAllByRole('columnheader').map((head) => head.textContent)
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const sort = (name: string) => {
  const order = screen.getByRole<HTMLSelectElement>('combobox', { name: /Order|순서/ })
  const { index } = [...order.options].find((option) => option.textContent === name)!
  fireEvent.change(order, { target: { value: index } })
}

beforeEach(() => {
  clearResourceCache()
  vi.mocked(fetchPolicySummary).mockResolvedValue(ESTIMATES)
  useLang.setState({ lang: 'en' })
})

afterEach(() => {
  cleanup()
  vi.mocked(fetchPolicySummary).mockReset()
})

it('stays as it is while the picture above it changes', async () => {
  const { rerender } = await open()
  vi.mocked(judge).mockClear()
  rerender(<Table record={FEW} />)
  expect(judge).not.toHaveBeenCalled()
})

it('counts those that are clearer than they were, and does not call the same air clearer', async () => {
  await open()
  const said = () => screen.getByRole('heading').textContent
  expect(said()).toBe('4 countries are clearer than in 1998, 2 are not')
  expect(screen.getByRole('table', { name: said()! })).toBeDefined()
  act(() => useLang.setState({ lang: 'ko' }))
  expect(said()).toBe('1998년보다 맑아진 나라 4곳, 그렇지 않은 나라 2곳')
})

it('has a row for each, with its last average and how it changed, and leads to its page', async () => {
  await open()
  expect(names()).toEqual(['Poland', 'Austria', 'Finland', 'Australia', 'Niger', 'Pakistan'])
  // 9.0 stands above 8.8, and 5.04 is not within the guideline.
  expect(column(0)).toEqual(['15', '9.0', '4.6', '5.1', '40', '80'])
  expect(column(1)).toEqual(['−14', '−6.7', '−4.4', '−0.6', '0', '+31'])
  expect(screen.getByRole('link', { name: 'Austria' }).getAttribute('href')).toBe('/country/AT')
})

it('counts one whose change is too small to be written with those that did not change', async () => {
  await open(recordOf(...FEW.countries.slice(0, 4), country('NE', 40.04, 60, 40)))
  expect(column(1).at(-1)).toBe('0')
  expect(screen.getByRole('heading').textContent).toBe(
    '4 countries are clearer than in 1998, 1 are not',
  )
})

it('tells those who do not see the dots where it was', async () => {
  await open()
  const told = () => rows()[0].querySelectorAll('[role=cell]')[1].textContent
  expect(told()).toBe('−14, from 29 in 1998')
  act(() => useLang.setState({ lang: 'ko' }))
  expect(told()).toBe('−14, 1998년에는 29')
})

it('says what is in the columns, to those who only hear them too', async () => {
  await open()
  expect(heads()).toEqual(['CountryYearly average, µg/m³', '2000, µg/m³', 'since 1998', 'Policy effect'])
  // On a phone every row says it again, which only the eye needs.
  const again = [...document.querySelectorAll('.nx-table [role=cell] small')]
  expect(again.map((what) => what.textContent)).toEqual(Array(6).fill('Policy effect'))
  expect(again.every((what) => what.closest('[aria-hidden=true]'))).toBe(true)
  act(() => useLang.setState({ lang: 'ko' }))
  expect(heads()).toEqual(['나라연평균, µg/m³', '2000, µg/m³', '1998년보다', '정책 효과'])
})

it('draws the way from the first year to the last on one scale, with the guideline across', async () => {
  const { container, rerender } = await open()
  const way = (row: number) => rows()[row].querySelector<HTMLElement>('.nx-table-way')!.style
  expect(way(5).getPropertyValue('--from')).toBe(String(49.4 / 95))
  expect(way(5).getPropertyValue('--to')).toBe(String(80.42 / 95))
  const table = container.querySelector<HTMLElement>('.nx-table')!
  expect(table.style.getPropertyValue('--limit')).toBe(String(5 / 95))
  const marks = () =>
    [...table.querySelectorAll<HTMLElement>('.nx-table-way small')].map(
      (mark) => `${mark.textContent} at ${mark.style.getPropertyValue('--at')}`,
    )
  expect(marks()).toEqual([`WHO 5 at ${5 / 95}`, `25 at ${25 / 95}`, `50 at ${50 / 95}`, `75 at ${75 / 95}`])

  // One was above it at the start.
  rerender(<Table record={recordOf(...FEW.countries, country('QA', 120, 70, 64))} />)
  expect(marks()[1]).toBe(`25 at ${25 / 120}`)
  expect(way(0).getPropertyValue('--from')).toBe('1')
})

it.each([
  ['Biggest rise', ['Pakistan', 'Niger', 'Australia', 'Finland', 'Austria', 'Poland']],
  ['Clearest first', ['Finland', 'Australia', 'Austria', 'Poland', 'Niger', 'Pakistan']],
  ['Haziest first', ['Pakistan', 'Niger', 'Poland', 'Austria', 'Australia', 'Finland']],
  ['By name', ['Australia', 'Austria', 'Finland', 'Niger', 'Pakistan', 'Poland']],
])('has them in the order that is asked for: %s', async (name, order) => {
  await open()
  sort(name)
  expect(names()).toEqual(order)
})

it('orders the names as they are written in the language of the page', async () => {
  useLang.setState({ lang: 'ko' })
  await open()
  sort('이름 순서')
  expect(names()).toEqual(['니제르', '오스트레일리아', '오스트리아', '파키스탄', '폴란드', '핀란드'])
})

it('narrows the list to a region, and says how many are in it', async () => {
  await open()
  const pressed = () =>
    screen.getAllByRole('button', { pressed: true }).map((button) => button.textContent)
  expect(pressed()).toEqual(['All 6'])
  expect(screen.getByRole('status').textContent).toBe('6 countries')
  press('Europe')
  expect(pressed()).toEqual(['Europe'])
  expect(names()).toEqual(['Poland', 'Austria', 'Finland'])
  expect(screen.getByRole('status').textContent).toBe('3 countries')
  // The heading is about all of them.
  expect(screen.getByRole('heading').textContent).toContain('4 countries')
  press('All 6')
  expect(names()).toHaveLength(6)
})

it('begins with twenty of them, and goes on from there when the others are asked for', async () => {
  await open(MANY)
  expect(rows()).toHaveLength(20)
  sort('Clearest first')
  expect(rows()).toHaveLength(20)
  press('Show all 40')
  expect(rows()).toHaveLength(40)
  expect(document.activeElement).toBe(rows()[20].querySelector('a'))
  expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull()
})

it('has all of a region at once', async () => {
  await open(MANY)
  press('Europe')
  expect(rows()).toHaveLength(40)
  expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull()
  press('All 40')
  expect(rows()).toHaveLength(20)
})

it('says how far the estimate of its policies has come, before how large it is', async () => {
  await open()
  expect(column(2)).toEqual([
    'Unproven (−6.0)',
    '−3.2 passed every check',
    'Not estimated',
    'Not estimated',
    'Not estimated',
    'No clear effect',
  ])
  expect(rows()[1].querySelector('b')!.textContent).toBe('−3.2 passed every check')
  expect(document.querySelectorAll('.nx-table b')).toHaveLength(1)
  act(() => useLang.setState({ lang: 'ko' }))
  expect(column(2).slice(0, 3)).toEqual(['입증 안 됨 (−6.0)', '−3.2 점검 모두 통과', '추정 안 함'])
})

it('does not say whether new estimates passed, or what a word means that is not there', async () => {
  vi.mocked(fetchPolicySummary).mockResolvedValue({ ...ESTIMATES, generatedAt: '2027-08-26' })
  await open()
  expect(column(2).slice(0, 2)).toEqual(['Checks on its page (−6.0)', 'Checks on its page (−3.2)'])
  expect(document.querySelectorAll('.nx-table b')).toHaveLength(0)
  expect(lead()).toMatch(/similar countries that had none\.$/)
})

it('keeps the place of the estimates while they load, and when they do not come', async () => {
  let answer = (_: null) => {}
  vi.mocked(fetchPolicySummary).mockReturnValue(new Promise((resolve) => (answer = resolve)))
  await open()
  expect(column(2)).toEqual(['', '', '', '', '', ''])
  expect(lead()).toBe(
    'The open dot is 1998, the filled dot is 2000, and the upright line is the WHO guideline. “Policy effect” compares the years since a policy began with similar countries that had none. “Unproven” means the estimate did not pass every check.',
  )
  await act(async () => answer(null))
  expect(column(2)).toEqual(['—', '—', '—', '—', '—', '—'])
  expect(lead()).toBe(
    'The open dot is 1998, the filled dot is 2000, and the upright line is the WHO guideline. We could not load what their policies did.',
  )
})
