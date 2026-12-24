import { act, cleanup, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AnnualPm25Standard } from '../../content/annualPm25Standards'
import { useLang } from '../lib/lang'
import { HILLS_KM, lightLeft } from '../scene/haze'
import { writeAverage } from './record'
import Standards from './Standards'
import { marksOf, type Year } from './years'

const read = { law: 'The law', url: 'https://law.example/air', checkedOn: '2026-12-04' }
const last = (pm25: number, more: Partial<Year> = { range: [pm25 - 2, pm25 + 6] }): Year => ({
  year: 2023,
  pm25,
  ...more,
})

function open(standard: AnnualPm25Standard | null, year: Year, more = {}) {
  const marks = marksOf(standard)
  const props: ComponentProps<typeof Standards> = {
    name: ['Japan', '일본'],
    last: year,
    standard,
    marks,
    picture: 'plain',
    write: (pm25) => writeAverage(pm25, marks.map((mark) => mark.pm25)),
    ...more,
  }
  return render(<Standards {...props} />)
}

const title = () => screen.getByRole('heading').textContent
const lead = () => document.querySelector('.nx-lead')!.textContent
const source = () => document.querySelector('.nx-country-source')?.textContent
const views = () =>
  [...document.querySelectorAll('.nx-slices-text')].map((view) =>
    [...view.children].map((line) => line.textContent),
  )
const korean = () => act(() => useLang.setState({ lang: 'ko' }))

beforeEach(() => {
  useLang.setState({ lang: 'en' })
})

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

it('has the same view under each value, from the clearest to the haziest', () => {
  open({ ...read, pm25: 15 }, last(13.2))
  expect(views()).toEqual([
    ['WHO guideline', '5 µg/m³'],
    ['2023 estimate', '13 µg/m³', 'likely 11 to 19'],
    ['National standard', '15 µg/m³'],
  ])
  const stills = [...document.querySelectorAll('img')]
  expect(new Set(stills.map((still) => still.src)).size).toBe(1)
  // They are far down the page.
  expect(stills.map((still) => still.getAttribute('loading'))).toEqual(['lazy', 'lazy', 'lazy'])
  const veils = [...document.querySelectorAll<HTMLElement>('.nx-sky-veil')]
  expect(veils.map((veil) => Number(veil.style.opacity))).toEqual(
    [5, 13.2, 15].map((pm25) => 1 - lightLeft(pm25, HILLS_KM)),
  )
  korean()
  expect(views()).toEqual([
    ['WHO 권고', '5 µg/m³'],
    ['2023년 추정값', '13 µg/m³', '11~19 사이로 추정'],
    ['자국 기준', '15 µg/m³'],
  ])
})

it('says what the law and the WHO say, and which of them the air met', () => {
  open({ ...read, pm25: 15 }, last(13.2))
  expect(title()).toBe('The national standard is 15. The WHO says 5.')
  expect(lead()).toBe(
    'The same view, as hazy as each of these values. The 2023 estimate is within the standard, but over the guideline.',
  )
  korean()
  expect(title()).toBe('일본의 기준은 15, WHO 권고는 5입니다')
  expect(lead()).toBe(
    '같은 풍경을 각각의 값만큼 가렸습니다. 2023년 추정값은 기준은 넘지 않았지만 권고는 넘었습니다.',
  )
})

it.each([
  [4.6, 'The 2023 estimate is within both.', '2023년 추정값은 둘 다 넘지 않았습니다.'],
  // One that is just as high as they are does not exceed them.
  [5, 'The 2023 estimate is within both.', '2023년 추정값은 둘 다 넘지 않았습니다.'],
  [15, 'within the standard, but over the guideline.', '기준은 넘지 않았지만 권고는 넘었습니다.'],
  [5.04, 'within the standard, but over the guideline.', '기준은 넘지 않았지만 권고는 넘었습니다.'],
  [15.04, 'The 2023 estimate is over both.', '2023년 추정값은 둘 다 넘었습니다.'],
])('says of %d how it compares', (pm25, en, ko) => {
  open({ ...read, pm25: 15 }, last(pm25))
  expect(lead()).toContain(en)
  korean()
  expect(lead()).toContain(ko)
})

it('does not call one that was measured an estimate', () => {
  open({ ...read, pm25: 15 }, last(16, { estimate: 15.4 }))
  expect(views()[2]).toEqual(['2023 average', '16 µg/m³', 'satellite estimate 15.4'])
  expect(lead()).toContain('The 2023 average is over both.')
  korean()
  expect(views()[2][0]).toBe('2023년 평균')
  expect(lead()).toContain('2023년 평균은 둘 다 넘었습니다.')
})

it('writes an average that is just over the standard above it, and after it', () => {
  open({ ...read, pm25: 15 }, last(15.04, {}))
  expect(views().map(([of, value]) => [of, value])).toEqual([
    ['WHO guideline', '5 µg/m³'],
    ['National standard', '15 µg/m³'],
    ['2023 average', '15.1 µg/m³'],
  ])
})

it('says that the standard is that of the EU, and what comes after it', () => {
  open({ ...read, pm25: 25, eu: true, next: { pm25: 10, from: 2030 } }, last(8.82))
  expect(title()).toBe('The EU standard is 25. The WHO says 5.')
  expect(lead()).toMatch(/ From 2030 the standard is 10\.$/)
  expect(views()[2]).toEqual(['EU standard', '25 µg/m³'])
  korean()
  expect(title()).toBe('유럽연합의 기준은 25, WHO 권고는 5입니다')
  expect(lead()).toMatch(/ 2030년부터는 기준이 10입니다\.$/)
})

it('says where the standard was read, and when', () => {
  // Where that day has not begun when it does in Greenwich.
  vi.stubEnv('TZ', 'America/Los_Angeles')
  open({ ...read, pm25: 15 }, last(13.2))
  expect(source()).toBe('Standard: The law, read on December 4, 2026.')
  const link = screen.getByRole<HTMLAnchorElement>('link')
  expect(link.getAttribute('href')).toBe('https://law.example/air')
  // Some are written from right to left.
  expect(link.dir).toBe('auto')
  korean()
  expect(source()).toBe('기준: The law, 2026년 12월 4일 확인')
})

it('says so where the law has none', () => {
  open({ ...read, pm25: null }, last(13.2))
  expect(title()).toBe('The WHO says 5. The 2023 estimate is 13.')
  expect(lead()).toBe(
    'The same view, as hazy as each of these values. The national law that we read has no yearly standard for PM2.5.',
  )
  expect(views().map(([of]) => of)).toEqual(['WHO guideline', '2023 estimate'])
  expect(source()).toBe('Law: The law, read on December 4, 2026.')
  korean()
  expect(title()).toBe('WHO 권고는 5, 2023년 추정값은 13입니다')
  expect(lead()).toContain('저희가 읽은 이 나라의 법령에는 PM2.5의 연평균 기준이 없습니다.')
  expect(source()).toBe('법령: The law, 2026년 12월 4일 확인')
})

it('says so where we have not read it', () => {
  open(null, last(13.2))
  expect(title()).toBe('The WHO says 5. The 2023 estimate is 13.')
  expect(lead()).toContain(
    'We could not yet confirm a standard for the whole country in its law, so there is none here.',
  )
  expect(source()).toBeUndefined()
  korean()
  expect(lead()).toContain('나라 전체의 기준은 아직 법령 원문에서 확인하지 못해 넣지 않았습니다.')
})
