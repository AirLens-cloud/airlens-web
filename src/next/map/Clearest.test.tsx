import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { useLocationChoiceStore } from '../../store/locationChoiceStore'
import type { Frame } from '../lib/analysis'
import { useLang } from '../lib/lang'
import Clearest from './Clearest'

const HOUR = 3_600_000

/** One city in each of these cells on the equator, 10 degrees apart: the last one is empty. */
const CITIES = ['Seoul', 'Tokyo', 'Delhi', 'London', 'Paris', 'Lagos'].map((name, i) => ({
  name,
  countryCode: 'XX',
  lat: 0,
  lon: i * 10,
}))
const analysis = (values: number[], hours = 5): Frame => ({
  ms: Date.now() - hours * HOUR,
  lead: 0,
  south: 0,
  west: 0,
  size: 10,
  columns: 36,
  tenths: Int16Array.from({ length: 36 }, (_, i) => (values[i] ?? 0) * 10),
})
const VALUES = [38, 5.4, 151, 15, 3.2, -0.1]

/** Each level with what is said of it, and its cities. */
const list = () =>
  [...document.querySelectorAll('.nx-clear > div')].map((level) => [
    level.querySelector('h3')!.textContent,
    level.querySelector('p')!.textContent,
    ...[...level.querySelectorAll('li')].map((city) => city.textContent),
  ])

beforeEach(() => {
  useLang.setState({ lang: 'en' })
  useLocationChoiceStore.setState({ choice: null, approxRequested: true })
})
afterEach(cleanup)

it('goes from the clearest to the worst, level by level', () => {
  render(<Clearest frame={analysis(VALUES)} cities={CITIES} drifts={false} />)
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(
    'The model rates 3 of 6 cities good',
  )
  expect(list()).toEqual([
    ['Good', '3 cities, 15 or less', 'Paris 3.2', 'Tokyo 5.4', 'London 15'],
    ['Unhealthy for sensitive groups', '1 city, up to 55', 'Seoul 38'],
    // What is off the scale is above all that is on it.
    ['Hazardous', '2 cities, above 150', 'Delhi 151', 'Lagos off the scale'],
  ])
  expect(document.querySelector('.nx-clear-about')!.textContent).toMatch(
    /^Model analysis, 5 hours ago\. Each value covers a cell of 1°/,
  )
})

it('does the same in Korean', () => {
  useLang.setState({ lang: 'ko' })
  render(<Clearest frame={analysis(VALUES)} cities={CITIES} drifts />)
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(
    '모델은 6개 도시 가운데 3곳을 ‘좋음’으로 봅니다',
  )
  expect(list()).toEqual([
    ['좋음', '3곳, 15 이하', '파리 3.2', '도쿄 5.4', '런던 15'],
    ['민감군 주의', '1곳, 55까지', '서울 38'],
    ['위험', '2곳, 150 초과', '델리 151', '라고스 눈금 밖'],
  ])
  const about = document.querySelector('.nx-clear-about')!.textContent
  expect(about).toMatch(/^모델 분석, 5시간 전\. 값 하나가/)
  expect(about).toContain('바람(NOAA GFS)을 따라가고, 실제보다 훨씬 빠릅니다.')
})

it('shows the ground under the last value of each level', () => {
  render(<Clearest frame={analysis([15, 35, 151])} cities={CITIES.slice(0, 3)} drifts={false} />)
  const covered = [...document.querySelectorAll<HTMLElement>('.nx-map-piece')].map((piece) =>
    Number(/\/ (.+)\)/.exec(piece.style.getPropertyValue('--haze'))![1]),
  )
  expect(covered[0]).toBeCloseTo(0.34, 2)
  expect(covered[1]).toBeCloseTo(0.62, 2)
  expect(covered[2]).toBeGreaterThan(0.99)
})

it('holds its place while the cities load, and is not there without them', () => {
  const wait = () => document.querySelector('.nx-clear-wait')
  const { rerender } = render(<Clearest frame={analysis(VALUES)} cities={null} drifts={false} />)
  expect(wait()!.childElementCount).toBe(0)
  rerender(<Clearest frame={analysis(VALUES)} cities={[]} drifts={false} />)
  expect(wait()).toBeNull()
  expect(document.querySelector('.nx-clear')).toBeNull()
  // What there is to say of the map is said all the same.
  expect(document.querySelector('.nx-clear-about')!.textContent).toMatch(
    /A fire is heat that a satellite saw: burning fields, volcanoes and gas flares count too\.$/,
  )
})

it('leads to the day of a city', () => {
  render(<Clearest frame={analysis(VALUES)} cities={CITIES} drifts={false} />)
  const link = screen.getByRole('link', { name: 'Tokyo 5.4' })
  expect(link.getAttribute('href')).toBe('/today')
  fireEvent.click(link)
  expect(useLocationChoiceStore.getState().choice).toMatchObject({ label: 'Tokyo, XX', lon: 10 })
})

it('leaves out a city that the model does not reach', () => {
  render(<Clearest frame={analysis(VALUES)} cities={[...CITIES, { ...CITIES[0], lat: 80 }]} drifts={false} />)
  expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('of 6 cities')
})

it('says so when the values are too old to act on', () => {
  render(<Clearest frame={analysis(VALUES, 60)} cities={CITIES} drifts={false} />)
  expect(document.querySelector('.nx-clear-about')!.textContent).toMatch(
    /^Model analysis, 3 days ago\. This value is old\./,
  )
})
