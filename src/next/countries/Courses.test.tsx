import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useLang } from '../lib/lang'
import Courses, { type Course } from './Courses'
import { placeNames } from './placeNames'

const COURSES: Course[] = [
  { id: 'KR', name: ['South Korea', '한국'], years: [22.5, 26.94, 27.7, 24.1], as: 'own' },
  { id: 'measured', name: ['Measured', '관측값'], years: [undefined, 26, 25, 19], as: 'measured' },
  { id: 'CN', name: ['China', '중국'], years: [50, 47, 40, 33.62], to: '/country/CN' },
  { id: 'JP', name: ['Japan', '일본'], years: [15, 14, 13.2, 9], to: '/country/JP' },
  { id: 'WHO', name: ['WHO', 'WHO'], years: [5, 5, 5, 5], as: 'limit' },
]
/** Where the picture ends (µg/m³). */
const TOP = 1.06 * 50

const open = (courses = COURSES) =>
  render(<Courses courses={courses} from={2020} label="Four years of three countries." />)

const plot = () => document.querySelector<HTMLElement>('.nx-courses-plot')!
const slider = () => screen.getByRole<HTMLInputElement>('slider')
const picture = () => screen.getByRole('img', { name: 'Four years of three countries.' })
const paths = (group: string) =>
  [...picture().querySelectorAll(`.nx-courses-${group} path`)].map((path) => path.getAttribute('d'))
const LINES = ['WHO', 'JP', 'CN', 'KR']
const drawn = (id: string) =>
  picture().querySelectorAll('.nx-courses-lines path')[LINES.indexOf(id)]
const rows = () => screen.getAllByRole('listitem').map((row) => row.textContent)
const year = () => document.querySelector('.nx-courses-names p')!.textContent
const marks = () =>
  [...plot().querySelectorAll('b')].filter((mark) => !mark.hidden).map((mark) => mark.textContent)
const at = (part: number, more = {}) => ({ clientX: 100 + 200 * part, ...more })

beforeEach(() => {
  // Each of the four years is 200 wide.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 800 } as DOMRect)
  Element.prototype.setPointerCapture = vi.fn()
  useLang.setState({ lang: 'en' })
})

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(Element.prototype, 'setPointerCapture')
  vi.restoreAllMocks()
})

it('has a line for each, those that matter most over the others', () => {
  open()
  expect(paths('lines')).toEqual([
    'M0.5 5L1.5 5L2.5 5L3.5 5',
    'M0.5 15L1.5 14L2.5 13.2L3.5 9',
    'M0.5 50L1.5 47L2.5 40L3.5 33.62',
    'M0.5 22.5L1.5 26.94L2.5 27.7L3.5 24.1',
  ])
  // What was measured is dots, from the year it began.
  expect(new Set(paths('measured'))).toEqual(new Set(['M1.5 26h.001M2.5 25h.001M3.5 19h.001']))
  expect(drawn('KR').getAttribute('data-as')).toBe('own')
  expect(picture().getAttribute('viewBox')).toBe(`0 0 4 ${TOP}`)
  // The higher a value, the higher it is drawn.
  expect(picture().querySelector('g')!.getAttribute('transform')).toBe(`matrix(1 0 0 -1 0 ${TOP})`)
})

it('says what the last year was, next to where each line ends', () => {
  open()
  expect(year()).toBe('2023 µg/m³')
  expect(rows()).toEqual(['South Korea 24', 'Measured 19', 'China 34', 'Japan 9.0', 'WHO 5'])
  const ends = [24.1, 19, 33.62, 9, 5].map((pm25) => 1 - pm25 / TOP)
  const places = placeNames(ends)
  const names = screen.getAllByRole('listitem').map((row) => row.style.getPropertyValue('--at'))
  expect(names).toEqual(places.map(String))
  // Where the two are not at the same height, a line leads from one to the other.
  const leads = [...document.querySelectorAll('.nx-courses-leads path')]
  expect(leads.map((lead) => lead.getAttribute('d'))).toEqual(
    ends.map((end, i) => `M0 ${end}C.5 ${end} .5 ${places[i]} 1 ${places[i]}`),
  )
})

it('goes on from the last year that one has, where that is not the last of them', () => {
  const upTo = () => picture().querySelector('g > path:nth-child(2)')!.getAttribute('d')
  open()
  expect(upTo()).toBe('')
  cleanup()
  open([COURSES[0], { ...COURSES[1], years: [undefined, 26, 25, undefined] }])
  // From the dot of the third year to where the name of it leads from.
  expect(upTo()).toBe('M2.5 25H3.5')
  const lead = document.querySelectorAll('.nx-courses-leads path')[1].getAttribute('d')
  expect(lead).toMatch(`M0 ${1 - 25 / (1.06 * 27.7)}C`)
})

it('leads to the others by their names', () => {
  open()
  const links = screen.getAllByRole('link')
  expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
    ['China', '/country/CN'],
    ['Japan', '/country/JP'],
  ])
})

it('says what another year was while the mouse passes it', () => {
  open()
  expect(document.querySelector('.nx-courses-year')).toBeNull()
  fireEvent.pointerMove(plot(), at(0, { pointerType: 'mouse' }))
  expect(year()).toBe('2020 µg/m³')
  // Nothing was measured then.
  expect(rows()).toEqual(['South Korea 23', 'Measured ', 'China 50', 'Japan 15', 'WHO 5'])
  expect(document.querySelector('.nx-courses-year')!.getAttribute('d')).toBe(`M0.5 0V${TOP}`)
  expect(paths('dots')).toEqual(['', 'M0.5 15h.001', 'M0.5 50h.001', '', 'M0.5 22.5h.001'])
  fireEvent.pointerLeave(plot())
  expect(year()).toBe('2023 µg/m³')
})

it('opens no year for a page that moves under the mouse', () => {
  open()
  fireEvent.pointerEnter(plot(), at(0, { pointerType: 'mouse' }))
  fireEvent.pointerMove(plot(), at(0, { pointerType: 'mouse' }))
  expect(year()).toBe('2023 µg/m³')
  fireEvent.pointerMove(plot(), at(1, { pointerType: 'mouse' }))
  expect(year()).toBe('2021 µg/m³')
})

it('stays with a year that was pressed', () => {
  open()
  fireEvent.pointerDown(plot(), at(1, { pointerType: 'mouse', buttons: 1 }))
  fireEvent.pointerUp(plot(), at(1, { pointerType: 'mouse' }))
  fireEvent.click(plot(), at(1))
  fireEvent.pointerMove(plot(), at(2, { pointerType: 'mouse' }))
  fireEvent.pointerLeave(plot())
  expect(year()).toBe('2021 µg/m³')
  // Until the mouse is back.
  fireEvent.pointerMove(plot(), at(0, { pointerType: 'mouse' }))
  expect(year()).toBe('2020 µg/m³')
  fireEvent.pointerLeave(plot())
  expect(year()).toBe('2021 µg/m³')
})

it('goes along with a mouse that is held down, right after a press as well', () => {
  open()
  fireEvent.click(plot(), at(0))
  fireEvent.pointerDown(plot(), at(1, { pointerType: 'mouse', buttons: 1 }))
  fireEvent.pointerMove(plot(), at(3, { pointerType: 'mouse', buttons: 1 }))
  expect(year()).toBe('2023 µg/m³')
  fireEvent.pointerMove(plot(), at(2, { pointerType: 'mouse', buttons: 1 }))
  expect(year()).toBe('2022 µg/m³')
})

it('goes along with a finger, and not with one that only touches it', () => {
  open()
  fireEvent.pointerMove(plot(), at(1, { pointerType: 'touch' }))
  expect(year()).toBe('2023 µg/m³')
  fireEvent.pointerDown(plot(), at(3, { pointerType: 'touch', buttons: 1 }))
  fireEvent.pointerMove(plot(), at(1, { pointerType: 'touch', buttons: 1 }))
  expect(year()).toBe('2021 µg/m³')
  fireEvent.pointerUp(plot(), at(1, { pointerType: 'touch' }))
  fireEvent.pointerLeave(plot())
  expect(year()).toBe('2021 µg/m³')
})

it('goes along with the keys, and says what each year was', () => {
  open()
  expect([slider().min, slider().max, slider().value]).toEqual(['0', '3', '3'])
  expect(slider().getAttribute('aria-valuetext')).toBe(
    '2023 (µg/m³), South Korea 24, Measured 19, China 34, Japan 9.0',
  )
  fireEvent.change(slider(), { target: { value: 0 } })
  expect(slider().getAttribute('aria-valuetext')).toBe(
    '2020 (µg/m³), South Korea 23, China 50, Japan 15',
  )
  act(() => useLang.setState({ lang: 'ko' }))
  expect(slider().getAttribute('aria-valuetext')).toBe('2020 (µg/m³), 한국 23, 중국 50, 일본 15')
  expect(slider().getAttribute('aria-label')).toBe('연도')
})

it('shows which line a name is of', () => {
  open()
  const [, , china] = screen.getAllByRole('listitem')
  const isNamed = () => drawn('CN').hasAttribute('data-named')
  fireEvent.pointerEnter(china)
  expect(isNamed()).toBe(true)
  expect(drawn('JP').hasAttribute('data-named')).toBe(false)
  fireEvent.pointerLeave(china)
  expect(isNamed()).toBe(false)
  act(() => screen.getByRole('link', { name: 'China' }).focus())
  expect(isNamed()).toBe(true)
  act(() => screen.getByRole('link', { name: 'China' }).blur())
  expect(isNamed()).toBe(false)
})

it.each([
  [16, ['2020', '2025', '2030', '2035']],
  // 2035 would stand in the way of the last.
  [17, ['2020', '2025', '2030', '2036']],
])('has every fifth of %i years under it, the last, and the one that is open', (count, at) => {
  const years = Array.from({ length: count }, () => 10)
  open([{ id: 'KR', name: ['South Korea', '한국'], years, as: 'own' }])
  expect(marks()).toEqual(at)
  fireEvent.change(slider(), { target: { value: 6 } })
  expect(marks()).toEqual([...at.slice(0, 2), '2026', ...at.slice(2)])
  expect(plot().querySelector('[data-open]')!.textContent).toBe('2026')
})

it.each([
  [14, ['10']],
  [22, ['10', '15', '20']],
  [50, ['10', '20', '30', '40', '50']],
  [90, ['20', '40', '60', '80']],
])('has a few heights to read it against, up to %i, but not the one of the guideline', (top, heights) => {
  open([
    { id: 'KR', name: ['South Korea', '한국'], years: [top, 9], as: 'own' },
    { id: 'WHO', name: ['WHO', 'WHO'], years: [5, 5], as: 'limit' },
  ])
  expect([...plot().querySelectorAll('small')].map((height) => height.textContent)).toEqual(heights)
})
