import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useLang } from '../lib/lang'
import { fullCountryName } from '../lib/place'
import type { CountryRecord } from './record'
import { countriesOf } from './regions'
import Table from './Table'
import { measuredOf } from './years'

vi.mock('./years', async (original) => {
  const real = await original<{ measuredOf: typeof measuredOf }>()
  return { ...real, measuredOf: vi.fn(real.measuredOf) }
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

const open = (record = FEW) => render(<Table record={record} />)

const rows = () => screen.getAllByRole('row').slice(1)
const names = () => screen.getAllByRole('rowheader').map((name) => name.textContent)
/** What the cells of a row show on a wide screen. */
const cells = (row: HTMLElement) =>
  [...row.querySelectorAll('[role=cell]')].map((cell) =>
    [...cell.childNodes]
      .filter((part) => !(part instanceof HTMLElement && part.matches('.nx-spoken')))
      .map((part) => part.textContent)
      .join(''),
  )
const column = (at: number) => rows().map((row) => cells(row)[at])
const lead = () => document.querySelector('.nx-lead')!.textContent!.trim()
const heads = () => screen.getAllByRole('columnheader').map((head) => head.textContent)
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const sort = (name: string) => {
  const order = screen.getByRole<HTMLSelectElement>('combobox', { name: /Order|순서/ })
  const { index } = [...order.options].find((option) => option.textContent === name)!
  fireEvent.change(order, { target: { value: index } })
}

beforeEach(() => {
  useLang.setState({ lang: 'en' })
})

afterEach(cleanup)

it('stays as it is while the picture above it changes', () => {
  const { rerender } = open()
  vi.mocked(measuredOf).mockClear()
  rerender(<Table record={FEW} />)
  expect(measuredOf).not.toHaveBeenCalled()
})

it('counts those that are clearer than they were, and does not call the same air clearer', () => {
  open()
  const said = () => screen.getByRole('heading').textContent
  expect(said()).toBe('4 countries are clearer than in 1998, 2 are not')
  expect(screen.getByRole('table', { name: said()! })).toBeDefined()
  act(() => useLang.setState({ lang: 'ko' }))
  expect(said()).toBe('1998년보다 맑아진 나라 4곳, 그렇지 않은 나라 2곳')
})

it('has a row for each, with its last average and how it changed, and leads to its page', () => {
  open()
  expect(names()).toEqual(['Poland', 'Austria', 'Finland', 'Australia', 'Niger', 'Pakistan'])
  // 9.0 stands above 8.8, and 5.04 is not within the guideline.
  expect(column(0)).toEqual(['15', '9.0', '4.6', '5.1', '40', '80'])
  expect(column(1)).toEqual(['−14', '−6.7', '−4.4', '−0.6', '0', '+31'])
  expect(screen.getByRole('link', { name: 'Austria' }).getAttribute('href')).toBe('/country/AT')
})

it('counts one whose change is too small to be written with those that did not change', () => {
  open(recordOf(...FEW.countries.slice(0, 4), country('NE', 40.04, 60, 40)))
  expect(column(1).at(-1)).toBe('0')
  expect(screen.getByRole('heading').textContent).toBe(
    '4 countries are clearer than in 1998, 1 are not',
  )
})

it('tells those who do not see the dots where it was', () => {
  open()
  const told = () => rows()[0].querySelectorAll('[role=cell]')[1].textContent
  expect(told()).toBe('−14, from 29 in 1998')
  act(() => useLang.setState({ lang: 'ko' }))
  expect(told()).toBe('−14, 1998년에는 29')
})

it('says what is in the columns, to those who only hear them too', () => {
  open()
  expect(heads()).toEqual(['CountryYearly average, µg/m³', '2000, µg/m³', 'since 1998'])
  act(() => useLang.setState({ lang: 'ko' }))
  expect(heads()).toEqual(['나라연평균, µg/m³', '2000, µg/m³', '1998년보다'])
})

it('draws the way from the first year to the last on one scale, with the guideline across', () => {
  const { container, rerender } = open()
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
])('has them in the order that is asked for: %s', (name, order) => {
  open()
  sort(name)
  expect(names()).toEqual(order)
})

it('orders the names as they are written in the language of the page', () => {
  useLang.setState({ lang: 'ko' })
  open()
  sort('이름 순서')
  expect(names()).toEqual(['니제르', '오스트레일리아', '오스트리아', '파키스탄', '폴란드', '핀란드'])
})

it('narrows the list to a region, and says how many are in it', () => {
  open()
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

it('begins with twenty of them, and goes on from there when the others are asked for', () => {
  open(MANY)
  expect(rows()).toHaveLength(20)
  sort('Clearest first')
  expect(rows()).toHaveLength(20)
  press('Show all 40')
  expect(rows()).toHaveLength(40)
  expect(document.activeElement).toBe(rows()[20].querySelector('a'))
  expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull()
})

it('has all of a region at once', () => {
  open(MANY)
  press('Europe')
  expect(rows()).toHaveLength(40)
  expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull()
  press('All 40')
  expect(rows()).toHaveLength(20)
})

it('says how to read the scale', () => {
  open()
  expect(lead()).toBe(
    'The open dot is 1998, the filled dot is 2000, and the upright line is the WHO guideline.',
  )
})

/** From 1998 on. What stations measured went from 26 in 2015 to 19 in 2023. */
const openSouthKorea = (...years: number[]) =>
  open({
    ...recordOf(country('FI', ...Array(17 + years.length).fill(5)), country('KR', ...Array(17).fill(24), ...years)),
    to: 2014 + years.length,
  })

it('says that estimates can miss a change, by the country where we know what was measured', () => {
  openSouthKorea(26.94, 27.7, 24.1, 23.7, 24.3, 22.7, 23.1, 24.2, 25.9)
  expect(lead()).toMatch(
    /guideline\. Estimates can miss a change: stations in South Korea measured 26 in 2015 and 19 in 2023, where these have 27 and 26\.$/,
  )
  act(() => useLang.setState({ lang: 'ko' }))
  expect(lead()).toMatch(
    /권고입니다\. 추정이라 놓치는 변화도 있습니다\. 대한민국의 관측값은 2015년 26, 2023년 19인데 이 추정은 27, 26입니다\.$/,
  )
})

it('says so all the more where they go the other way', () => {
  openSouthKorea(26.94, 27.7, 24.1, 23.7, 24.3, 22.7, 23.1, 24.2, 31)
  expect(lead()).toMatch(/where these have 27 and 31\.$/)
})

it.each([
  ['follow it, if only half of the way', [27, 27.7, 24.1, 23.7, 24.3, 22.7, 23.1, 24.2, 23.5]],
  ['have one year of it', [26.94]],
])('says nothing of that where they %s', (_, years) => {
  openSouthKorea(...years)
  expect(lead()).toMatch(/guideline\.$/)
})
