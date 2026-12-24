import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { useLang } from '../lib/lang'
import { fullCountryName } from '../lib/place'
import Neighbors from './Neighbors'
import type { CountryRecord } from './record'

/** Each with its averages from 2014 on. */
const recordOf = (all: Record<string, number[]>, to = 2016): CountryRecord => ({
  from: 2014,
  to,
  countries: Object.entries(all).map(([code, years]) => ({
    code,
    name: fullCountryName(code),
    years,
  })),
})
const ALPS = { FR: [11, 10, 8.2], DE: [13, 12, 8.82], CH: [10, 9, 8.24], AT: [12, 11, 9.03], IT: [14, 13, 11.8] }
const EAST = { JP: [14, 15, 13.4], KR: [29.2, 26.9, 27.7], CN: [55, 52, 47.8] }

function open(code: string, all: Record<string, number[]>, to?: number) {
  const record = recordOf(all, to)
  return render(<Neighbors country={record.countries.find((one) => one.code === code)!} record={record} />)
}

const title = () => screen.getByRole('heading').textContent
const lead = () => document.querySelector('.nx-lead')!.textContent!.trim()
const notes = () => [...document.querySelectorAll('.nx-country-source')].map((note) => note.textContent)
const rows = () => screen.getAllByRole('listitem').map((row) => row.textContent)
const korean = () => act(() => useLang.setState({ lang: 'ko' }))

beforeEach(() => {
  useLang.setState({ lang: 'en' })
})

afterEach(cleanup)

it('has the country and those around it in one picture, down to the guideline', () => {
  open('CH', ALPS)
  expect(rows()).toEqual([
    'Switzerland 8.2',
    'Germany 8.8',
    'France 8.2',
    'Italy 12',
    'Austria 9.0',
    'WHO 5',
  ])
  expect(within(screen.getByRole('list')).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(
    ['/country/DE', '/country/FR', '/country/IT', '/country/AT'],
  )
  expect(screen.getByRole('img', { name: 'Lines of the yearly averages from 2014 to 2016.' })).toBeDefined()
  expect(screen.getByRole<HTMLInputElement>('slider').value).toBe('2')
  const kinds = [...document.querySelectorAll('.nx-courses-lines path')].map((path) => path.getAttribute('data-as'))
  expect(kinds).toEqual(['limit', null, null, null, null, 'own'])
  korean()
  expect(rows()[0]).toBe('스위스 8.2')
  expect(screen.getByRole('img', { name: '2014년부터 2016년까지의 연평균을 이은 선.' })).toBeDefined()
})

it.each([
  [
    // France has 8.2 as well, as it is written.
    'none of them',
    'CH',
    ALPS,
    'In 2016, none of these 4 neighbors had clearer air',
    '2016년에 아래 이웃 나라 4곳 가운데 공기가 더 맑은 곳은 없었습니다',
  ],
  [
    'some of them',
    'KR',
    EAST,
    'In 2016, 1 of these 2 neighbors had clearer air',
    '2016년에는 아래 이웃 나라 2곳 중 1곳의 공기가 더 맑았습니다',
  ],
  [
    'neither of them',
    'KR',
    { ...EAST, JP: [14, 15, 29] },
    'In 2016, neither of these 2 neighbors had clearer air',
    '2016년에 아래 이웃 나라 2곳 가운데 공기가 더 맑은 곳은 없었습니다',
  ],
  [
    'both of them',
    'KR',
    { ...EAST, CN: [55, 52, 20] },
    'In 2016, both of these neighbors had clearer air',
    '2016년에는 아래 이웃 나라 2곳 모두 공기가 더 맑았습니다',
  ],
  [
    'all of them',
    'CH',
    { ...ALPS, CH: [10, 9, 30] },
    'In 2016, all 4 of these neighbors had clearer air',
    '2016년에는 아래 이웃 나라 4곳 모두 공기가 더 맑았습니다',
  ],
])('says that %s had clearer air', (_, code, all, en, ko) => {
  open(code, all)
  expect(title()).toBe(en)
  korean()
  expect(title()).toBe(ko)
})

it('says that these are estimates, and how to read lines that go together', () => {
  open('CH', ALPS)
  expect(lead()).toBe(
    'These are yearly averages estimated from satellites and models. Countries near each other share winds and weather: where these lines rise or fall together, the reason may lie beyond the country itself.',
  )
  korean()
  expect(lead()).toBe(
    '위성과 모델에서 추정한 연평균입니다. 가까운 나라끼리는 바람과 날씨를 함께 겪습니다. 선이 함께 오르내린 때는 까닭이 이 나라 밖에 있을 수도 있습니다.',
  )
})

it('has five of them at most, and says which', () => {
  const ALL = { DE: [13, 12, 8.8], FR: [11, 10, 8.2], PL: [21, 20, 15], NL: [9, 9, 8], BE: [9, 9, 7.7], CZ: [16, 15, 12], DK: [8, 8, 7] }
  open('DE', ALL)
  const links = within(screen.getByRole('list')).getAllByRole('link')
  expect(links.map((link) => link.textContent)).toEqual([
    'France',
    'Poland',
    'Netherlands',
    'Belgium',
    'Czechia',
  ])
  expect(title()).toBe('In 2016, 3 of these 5 neighbors had clearer air')
  // Austria, Switzerland and Luxembourg are not in this record.
  expect(notes()[0]).toBe('Of its 6 neighbors in this record, these are the 5 with the most people.')
  korean()
  expect(notes()[0]).toBe('이 자료에 있는 이웃 나라 6곳 가운데 사람이 많은 5곳입니다.')
  cleanup()
  const { DK: _, ...FIVE } = ALL
  open('DE', FIVE)
  expect(notes().join()).not.toMatch(/사람이 많은/)
})

it('has what stations measured beside the estimates of the country', () => {
  open('KR', EAST)
  // The first of them is of 2015.
  expect(rows()).toEqual(['South Korea 28', 'Measured 26', 'Japan 13', 'China 48', 'WHO 5'])
  expect(document.querySelector('.nx-courses-measured path')!.getAttribute('d')).toBe(
    'M1.5 26h.001M2.5 26h.001',
  )
  expect(lead()).toMatch(/country itself\. The dots are what stations in the country measured: 26 in 2015, 26 in 2016\.$/)
  korean()
  expect(lead()).toMatch(/점은 이 나라의 관측 지점에서 잰 값으로, 2015년 26, 2016년 26입니다\.$/)
})

it('says until when they measured, where the estimates go on from there', () => {
  // Those of the government end in 2024.
  const years = [40, ...Array.from({ length: 11 }, (_, i) => 24.3 - i)]
  open('KR', { KR: years, JP: years.map(() => 9), CN: years.map(() => 30) }, 2025)
  expect(rows().slice(0, 2)).toEqual(['South Korea 14', 'Measured (to 2024) '])
  expect(lead()).toMatch(/measured: 26 in 2015, 16 in 2024\.$/)
  fireEvent.change(screen.getByRole('slider'), { target: { value: 10 } })
  expect(rows()[1]).toBe('Measured (to 2024) 16')
  korean()
  expect(rows()[1]).toBe('관측값(2024년까지) 16')
})

it('is not there where fewer than two of its neighbors are in the record', () => {
  const { container } = open('CH', { CH: ALPS.CH, DE: ALPS.DE, PL: [20, 20, 20] })
  expect(container.innerHTML).toBe('')
})
