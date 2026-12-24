/// <reference types="node" />
/** What the pages may say of the policies of a country. */
import fs from 'node:fs'
import path from 'node:path'
import { act, cleanup, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { airPolicy } from '../../content/airPolicies'
import { useLang } from '../lib/lang'
import { fullCountryName } from '../lib/place'
import { neighborsOf } from './borders'
import Neighbors from './Neighbors'
import type { CountryRecord } from './record'
import { countriesOf, REGIONS } from './regions'
import Table from './Table'

vi.mock(import('../../content/airPolicies'), async (load) => ({
  airPolicy: vi.fn((await load()).airPolicy),
}))

const ALL = REGIONS.flatMap(([region]) => countriesOf(region))
const RECORD: CountryRecord = {
  from: 1998,
  to: 2023,
  countries: ALL.map((code) => ({
    code,
    name: fullCountryName(code),
    years: Array.from({ length: 26 }, (_, i) => 30 - i),
    ranges: [],
    adjusted: false,
  })),
}

const open = (code: string) =>
  render(
    createElement(Neighbors, {
      country: RECORD.countries.find((country) => country.code === code)!,
      record: RECORD,
    }),
  )
/** What stands below the picture and leads somewhere. */
const says = () =>
  [...document.querySelectorAll('.nx-country-source')].find((note) => note.querySelector('a'))
    ?.textContent

beforeEach(() => {
  useLang.setState({ lang: 'en' })
})

afterEach(cleanup)

it('is what one of them is called and when it began, and not what it did', () => {
  open('KR')
  expect(says()).toBe(
    'An air policy of this country: Special Act on the Reduction and Management of Fine Dust, from 2019. These lines cannot tell whether it changed the air.',
  )
  const link = screen.getByRole('link', { name: 'Special Act on the Reduction and Management of Fine Dust' })
  expect(link.getAttribute('href')).toBe(airPolicy('KR')!.url)
  act(() => useLang.setState({ lang: 'ko' }))
  expect(says()).toBe(
    '이 나라의 대기 정책 하나: 미세먼지 저감 및 관리에 관한 특별법, 2019년부터. 이 정책이 공기를 바꾸었는지는 이 선들로 알 수 없습니다.',
  )
})

it('leaves no mark in the picture, which would look like what it did', () => {
  const picture = () => document.querySelector('.nx-courses')!.innerHTML
  open('KR')
  const beside = picture()
  cleanup()
  vi.mocked(airPolicy).mockReturnValueOnce(null)
  open('KR')
  expect(says()).toBeUndefined()
  expect(picture()).toBe(beside)
})

it.each([
  ['no such policy could be found', ['AT', 'RO', 'SE', 'LK']],
  ['it was for some of the regions only', ['BE', 'RU', 'PL', 'BA', 'US']],
  ['it was not about the air', ['JP', 'AF', 'AZ']],
])('is nothing where %s', (_, codes) => {
  for (const code of codes) {
    expect(neighborsOf(code).length, code).toBeGreaterThan(1)
    open(code)
    expect(says(), code).toBeUndefined()
    cleanup()
  }
})

it('is nothing in what a search engine reads of the site', () => {
  const page = fs.readFileSync(path.resolve(__dirname, '../../../next.html'), 'utf8')
  expect(page).not.toMatch(/SDID|polic(y|ies)/i)
})

it('is nothing in the table of all countries, whose estimates cannot tell', () => {
  render(createElement(Table, { record: RECORD }))
  expect(document.body.textContent).not.toMatch(/policy|policies|unproven/i)
  act(() => useLang.setState({ lang: 'ko' }))
  expect(document.body.textContent).not.toMatch(/정책|입증/)
})
