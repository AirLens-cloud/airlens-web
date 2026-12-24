import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Estimate, Silence } from '../lib/air'
import type { Frame } from '../lib/analysis'
import { useLang } from '../lib/lang'
import Hours from './Hours'

const HOUR = 3_600_000
const NEWEST = Date.UTC(2026, 11, 24)

/** From 15 hours before the newest analysis to 15 after it. A run begins every six hours. */
const HOURS = Array.from({ length: 11 }, (_, i): Frame => {
  const after = (i - 5) * 3
  return {
    ms: NEWEST + after * HOUR,
    lead: after > 0 ? after : -after % 6,
    south: -90,
    west: -180,
    size: 90,
    columns: 4,
    tenths: new Int16Array(12),
  }
})
const good = (pm25: number): Estimate => ({ pm25, tier: 'good', ageMs: 0, stale: false })
const ALONG: (Estimate | Silence)[] = [
  ...[3, 6, 9, 12, 15].map(good),
  { pm25: 60, tier: 'unhealthy', ageMs: 0, stale: false },
  'beyond-scale',
  'too-far',
  ...[9, 6, 3].map(good),
]

const onPick = vi.fn()
const onToggle = vi.fn()
const PROPS: ComponentProps<typeof Hours> = {
  hours: HOURS,
  at: 5,
  along: ALONG,
  others: 'here',
  city: ['Seoul', '서울'],
  timeZone: 'Asia/Seoul',
  running: false,
  onPick,
  onToggle,
}
const open = (props: Partial<typeof PROPS> = {}) => render(<Hours {...PROPS} {...props} />)

const when = () => document.querySelector('.nx-hours-when')!.textContent
const bars = () => [...document.querySelectorAll<HTMLElement>('.nx-hours-bars > span')]
const opened = () => bars().flatMap((bar, i) => (bar.dataset.open ? [i] : []))
const slider = () => screen.getByRole('slider')
const spoken = () => slider().getAttribute('aria-valuetext')

beforeEach(() => useLang.setState({ lang: 'en' }))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

it('says which time is shown, by the clock of the city', () => {
  open()
  expect(when()).toBe('09:00 Thu 24 Dec in Seoul Forecast')
  // That is what the lines in a bar stand for: this one is an analysis.
  expect(screen.getByText('Forecast').getAttribute('aria-hidden')).toBe('true')
  expect(spoken()).toBe('09:00 Thu 24 Dec in Seoul, analysis, PM2.5 60, Unhealthy')
  cleanup()
  open({ at: 0, city: ['Los Angeles', '로스앤젤레스'], timeZone: 'America/Los_Angeles' })
  expect(when()).toContain('01:00 Wed 23 Dec in Los Angeles')
  expect(spoken()).toBe('01:00 Wed 23 Dec in Los Angeles, forecast, PM2.5 3, Good')
})

it('does the same in Korean', () => {
  useLang.setState({ lang: 'ko' })
  open()
  expect(when()).toBe('09:00 12월 24일 (목), 서울 시각 예보')
  expect(spoken()).toBe('09:00 12월 24일 (목), 서울 시각, 분석, PM2.5 60, 나쁨')
  expect(slider().getAttribute('aria-label')).toBe('지도의 시각')
})

it.each([
  ['of a place without a city', { city: undefined, timeZone: undefined }],
  ['of a city whose clock is not known', { timeZone: undefined }],
])("goes by the reader's own clock %s, and says so", (_, props) => {
  open(props)
  expect(when()).toMatch(/^\d\d:\d\d \w+ \d+ Dec, your time /)
})

it('has a bar for each time, as high as its value and in the colour of its level', () => {
  open()
  expect(bars().map((bar) => bar.querySelector('i')!.style.getPropertyValue('--share'))).toEqual(
    // Off the scale is as high as there is room for. Where there is no value, there is no bar.
    [0.05, 0.1, 0.15, 0.2, 0.25, 1, 1, 0, 0.15, 0.1, 0.05].map(String),
  )
  expect(bars().map((bar) => bar.dataset.level ?? '-').join(' ')).toBe(
    'good good good good good unhealthy hazardous - good good good',
  )
  // The runs of the last day, and what the newest one says of the next.
  expect(bars().flatMap((bar, i) => (bar.dataset.ahead ? [i] : []))).toEqual([0, 2, 4, 6, 7, 8, 9, 10])
  expect(opened()).toEqual([5])
  cleanup()
  open({ at: 8 })
  expect(opened()).toEqual([8])
})

it('does not make clean air look like a peak', () => {
  open({ along: HOURS.map(() => good(6)) })
  expect(bars()[0].querySelector('i')!.style.getPropertyValue('--share')).toBe('0.2')
})

it('writes the time every half a day from the newest analysis on', () => {
  open()
  expect(bars().map((bar) => bar.querySelector('small')?.textContent ?? '')).toEqual(
    ['', 'Wed 21:00', '', '', '', 'latest', '', '', '', 'Thu 21:00', ''],
  )
})

it('says what there is where there is no number', () => {
  open({ at: 6 })
  expect(spoken()).toContain(', forecast, PM2.5 off the scale')
  cleanup()
  open({ at: 7 })
  expect(spoken()).toContain(', forecast, PM2.5 –')
})

it('goes along with the keyboard, and with a hand', () => {
  open()
  expect(slider()).toMatchObject({ min: '0', max: '10', value: '5' })
  fireEvent.change(slider(), { target: { value: '6' } })
  expect(onPick).toHaveBeenLastCalledWith(6)
  const row = document.querySelector('.nx-hours-bars')!
  vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 0, 220, 64))
  fireEvent.click(row, { clientX: 100 + 20 * 3.5 })
  expect(onPick).toHaveBeenLastCalledWith(3)
  // Past the ends it stays with them.
  fireEvent.click(row, { clientX: 20 })
  expect(onPick).toHaveBeenLastCalledWith(0)
  fireEvent.click(row, { clientX: 400 })
  expect(onPick).toHaveBeenLastCalledWith(10)
})

it('lets the hours go by, and stops them', () => {
  const { rerender } = open()
  fireEvent.click(screen.getByRole('button', { name: 'Play the hours' }))
  expect(onToggle).toHaveBeenCalledOnce()
  rerender(<Hours {...PROPS} running />)
  fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
  expect(onToggle).toHaveBeenCalledTimes(2)
})

it('says where they have stopped to a reader who cannot see it', () => {
  const { rerender } = open({ running: true })
  const told = () => screen.getByRole('status').textContent
  rerender(<Hours {...PROPS} running at={8} />)
  expect(told()).toBe('')
  fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
  rerender(<Hours {...PROPS} at={8} />)
  expect(told()).toBe('18:00 Thu 24 Dec in Seoul, forecast, PM2.5 9, Good')
  // From then on the slider tells of its times itself.
  rerender(<Hours {...PROPS} at={9} />)
  expect(told()).toBe('')
})

it.each<[string, Partial<typeof PROPS>]>([
  ['at another place', { city: ['Tokyo', '도쿄'], timeZone: 'Asia/Tokyo' }],
  ['once they go by again', { running: true, at: 9 }],
])('does not go on saying where they had stopped %s', (_, props) => {
  const { rerender } = open({ running: true })
  fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
  rerender(<Hours {...PROPS} />)
  expect(screen.getByRole('status').textContent).not.toBe('')
  rerender(<Hours {...PROPS} {...props} />)
  expect(screen.getByRole('status').textContent).toBe('')
})

it.each([
  ['loading', 'Loading the other hours…'],
  ['failed', 'The other hours did not load.'],
] as const)('has the newest one alone while the others are %s', (others, words) => {
  open({ others, hours: [HOURS[5]], along: [ALONG[5]], at: 0 })
  expect(when()).toContain('09:00 Thu 24 Dec in Seoul')
  expect(document.querySelector('.nx-hours-bars [role="status"]')!.textContent).toBe(words)
  expect(screen.queryByRole('slider')).toBeNull()
  const play = screen.getByRole('button', { name: 'Play the hours' })
  expect(play.getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(play)
  fireEvent.click(document.querySelector('.nx-hours-bars')!)
  expect(onToggle).not.toHaveBeenCalled()
  expect(onPick).not.toHaveBeenCalled()
})

it('keeps the line of the time while there is none', () => {
  open({ others: 'loading', hours: [], along: [], at: -1 })
  expect(when()).toBe('– \u00a0 Forecast')
})
