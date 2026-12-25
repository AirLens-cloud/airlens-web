import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { annualPm25Standard } from '../../content/annualPm25Standards'
import { useLang } from '../lib/lang'
import { fullCountryName } from '../lib/place'
import type Sky from '../scene/Sky'
import Country from './Country'
import { RECORD, SOURCE } from './record'

/** What the picture was last told. */
let sky: ComponentProps<typeof Sky>

vi.mock('../../content/annualPm25Standards', () => ({ annualPm25Standard: vi.fn() }))
vi.mock('../scene/Sky', async (original) => {
  const real = await original<{ default: typeof Sky }>()
  return {
    ...real,
    default: (told: ComponentProps<typeof Sky>) => {
      sky = told
      return <real.default {...told} />
    },
  }
})

vi.mock(import('./Cities'), () => ({
  default: ({ code, known }) => <p className="the-cities">{`${code} ${known}`}</p>,
}))

const REAL = { ...RECORD }
/** Has these in the record instead, each with its averages from 2021 on. */
const have = (averages: Record<string, number[]>) =>
  Object.assign(RECORD, {
    from: 2021,
    to: 2023,
    countries: Object.entries(averages).map(([code, years]) => ({
      code,
      name: fullCountryName(code),
      years,
    })),
  })
const FIVE = {
  FI: [5.04, 4.9, 4.57],
  DE: [9.8, 9.9, 8.82],
  US: [8.1, 7.9, 9.04],
  JP: [15.3, 12.4, 13.2],
  KR: [24.1, 23.2, 25.94],
}
const STANDARD = { pm25: 15, law: 'A law', url: 'https://law.example/', checkedOn: '2026-12-24' }

const open = (code: string) => render(<Country params={{ code }} />)

const find = <E extends HTMLElement>(css: string) => document.querySelector<E>(css)
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const intro = () => find('.nx-compare-head p')!.textContent
const linesOf = (block: Element | null) => [...block!.children].map((line) => line.textContent)
const says = () => linesOf(find('.nx-country .nx-slices-text'))
const notes = () => linesOf(find('.nx-compare-notes'))
const bars = () => [...document.querySelectorAll<HTMLElement>('.nx-slices-bars > *')]
const lines = () => [...document.querySelectorAll<HTMLElement>('.nx-slices-line')]
const slider = () => screen.getByRole<HTMLInputElement>('slider')
const goTo = (at: number) => fireEvent.change(slider(), { target: { value: at } })
const korean = () => act(() => useLang.setState({ lang: 'ko' }))

beforeEach(() => {
  have(FIVE)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.mocked(annualPm25Standard).mockReturnValue(STANDARD)
  Element.prototype.scrollIntoView = vi.fn()
  // Everything is near.
  vi.stubGlobal('IntersectionObserver', class {
    observe: () => void
    constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
      this.observe = () => tell([{ isIntersecting: true }])
    }
    disconnect() {}
  })
  useLang.setState({ lang: 'en' })
})

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Object.assign(RECORD, REAL)
})

it('says how the air of the country went', () => {
  open('jp')
  expect(document.title).toBe('PM2.5 in Japan, year by year since 2021 · AirLens')
  expect(title()).toBe('Japan since 2021')
  expect(intro()).toBe(
    'In 2023 the estimated yearly average was 13 µg/m³, down from 15.3 in 2021. The highest was 15.3, in 2021.',
  )
  korean()
  expect(document.title).toBe('일본 초미세먼지 연평균, 2021년부터 · AirLens')
  expect(title()).toBe('일본의 3년')
  expect(intro()).toBe(
    '추정한 연평균은 2021년 15.3에서 2023년 13 µg/m³까지 내렸습니다. 가장 높은 값은 2021년의 15.3입니다.',
  )
})

it('has a slice and a bar for each year, and begins with the last one', () => {
  open('JP')
  expect(sky).toMatchObject({ word: 'Japan', picture: 'tokyo', pm25: 13.2 })
  expect(sky.cut).toMatchObject({ of: 'JP', even: true })
  expect(sky.cut!.slices.map(({ pm25 }) => pm25)).toEqual([15.3, 12.4, 13.2])
  expect(bars().map((bar) => linesOf(bar))).toEqual([
    ['15.3', '', '2021'],
    ['12', '', '2022'],
    ['13', '', '2023'],
  ])
  expect(says()).toEqual(['2023', '13 µg/m³', 'likely 11 to 21'])
  korean()
  expect(says()).toEqual(['2023년', '13 µg/m³', '11~21 사이로 추정'])
})

it('sets the bars against the WHO guideline and the standard, and says which line is which', () => {
  open('JP')
  expect(lines().map((line) => line.style.getPropertyValue('--share'))).toEqual([
    String(5 / 15.3),
    String(15 / 15.3),
  ])
  expect(lines().map((line) => line.dataset.solid)).toEqual([undefined, 'true'])
  const marks = screen.getAllByRole('listitem')
  expect(marks.map((mark) => mark.textContent)).toEqual(['WHO guideline 5', 'National standard 15'])
  expect(marks.map((mark) => mark.dataset.solid)).toEqual([undefined, 'true'])
})

it('does not let clean air fill the height of the bars, and has room for a line above them', () => {
  open('FI')
  const shares = () => bars().map((bar) => bar.querySelector('i')!.style.getPropertyValue('--share'))
  expect(shares()[2]).toBe(String(4.57 / 15))
  expect(bars().map((bar) => bar.dataset.level)).toEqual(['over', 'met', 'met'])
  cleanup()
  vi.mocked(annualPm25Standard).mockReturnValue(null)
  open('FI')
  expect(shares()[2]).toBe(String(4.57 / 15))
  cleanup()
  vi.mocked(annualPm25Standard).mockReturnValue({ ...STANDARD, pm25: 25 })
  open('FI')
  expect(shares()[2]).toBe(String(4.57 / 25))
  expect(lines()[1].style.getPropertyValue('--share')).toBe('1')
})

it('says of the open year how it compares', () => {
  open('JP')
  expect(notes()[0]).toBe('2.6 times the WHO guideline Within today’s national standard of 15')
  expect(slider().getAttribute('aria-valuetext')).toBe(
    '2023, 13 µg/m³, likely 11 to 21, 2.6 times the WHO guideline, Within today’s national standard of 15',
  )
  goTo(0)
  expect(says()).toEqual(['2021', '15.3 µg/m³', 'likely 13 to 24'])
  expect(notes()[0]).toBe('3.1 times the WHO guideline Over today’s national standard of 15')
  korean()
  expect(notes()[0]).toBe('WHO 권고의 3.1배 지금의 자국 기준(15)을 넘음')
  goTo(1)
  expect(notes()[0]).toBe('WHO 권고의 2.5배 지금의 자국 기준(15) 안')
})

it('opens a year while the mouse passes it, and keeps one that was pressed', () => {
  open('JP')
  const view = find('.nx-country .nx-slices')!
  // Side by side, a hundred pixels each.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const place = this.parentElement?.matches('.nx-slices-row') ? [...this.parentElement.children].indexOf(this) : 0
    return { left: place * 100, width: 300 } as DOMRect
  })
  const over = (year: number, more = {}) => ({ clientX: (year - 2021) * 100 + 50, pointerType: 'mouse', ...more })
  fireEvent.pointerMove(view, over(2021))
  expect(says()[0]).toBe('2021')
  expect(notes()[0]).toContain('Over today’s national standard')
  fireEvent.pointerLeave(view)
  expect(says()[0]).toBe('2023')
  expect(notes()[0]).toContain('Within today’s national standard')
  fireEvent.click(view, over(2022))
  fireEvent.pointerMove(view, over(2023))
  expect(says()[0]).toBe('2022')
  fireEvent.pointerLeave(view)
  expect(says()[0]).toBe('2022')
  // Another time it may look at the others.
  fireEvent.pointerMove(view, over(2021))
  expect(says()[0]).toBe('2021')
})

it('stays with the year that a mouse was dragged to, while the years still make room', () => {
  open('JP')
  const view = find('.nx-country .nx-slices')!
  // The first one is not as narrow yet as it will be.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const place = this.parentElement?.matches('.nx-slices-row') ? [...this.parentElement.children].indexOf(this) : 0
    return { left: place * 140, width: 300 } as DOMRect
  })
  Element.prototype.setPointerCapture = vi.fn()
  const mouse = (clientX: number) => ({ clientX, pointerType: 'mouse', buttons: 1 })
  fireEvent.pointerDown(view, mouse(10))
  fireEvent.pointerMove(view, mouse(120))
  expect(says()[0]).toBe('2022')
  // The browser sends this one for the end of the drag.
  fireEvent.pointerUp(view, mouse(120))
  fireEvent.click(view, mouse(120))
  expect(says()[0]).toBe('2022')
  // This one is a press.
  fireEvent.pointerDown(view, mouse(120))
  fireEvent.pointerUp(view, mouse(120))
  fireEvent.click(view, mouse(120))
  expect(says()[0]).toBe('2021')
})

it('has a year that is just as high as the standard within it', () => {
  vi.mocked(annualPm25Standard).mockReturnValue({ ...STANDARD, pm25: 13.2 })
  open('JP')
  expect(notes()[0]).toContain('Within today’s national standard of 13.2')
})

it('compares the last year with them below, whichever is open', () => {
  open('JP')
  const below = () =>
    [...document.querySelectorAll('.nx-standards .nx-slices-text')].map((view) => linesOf(view)[0])
  expect(find('.nx-standards h2')!.textContent).toBe('The national standard is 15. The WHO says 5.')
  expect(below()).toEqual(['WHO guideline', '2023 estimate', 'National standard'])
  goTo(0)
  expect(below()).toEqual(['WHO guideline', '2023 estimate', 'National standard'])
})

it('calls the standard of the EU by its name', () => {
  vi.mocked(annualPm25Standard).mockReturnValue({ ...STANDARD, pm25: 25, eu: true })
  open('DE')
  expect(notes()[0]).toBe('1.8 times the WHO guideline Within today’s EU standard of 25')
  expect(screen.getAllByRole('listitem')[1].textContent).toBe('EU standard 25')
  korean()
  expect(notes()[0]).toBe('WHO 권고의 1.8배 지금의 유럽연합 기준(25) 안')
})

it('has no standard where we have not read one', () => {
  vi.mocked(annualPm25Standard).mockReturnValue(null)
  open('JP')
  expect(notes()[0]).toBe('2.6 times the WHO guideline ')
  expect(lines()).toHaveLength(1)
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  expect(slider().getAttribute('aria-valuetext')).toBe(
    '2023, 13 µg/m³, likely 11 to 21, 2.6 times the WHO guideline',
  )
})

it('never writes a year that is over the standard as if it was within', () => {
  vi.mocked(annualPm25Standard).mockReturnValue({ ...STANDARD, pm25: 9 })
  open('US')
  // 9.04, which is 9.0 where only the guideline counts.
  expect(says()[1]).toBe('9.1 µg/m³')
  expect(intro()).toContain('was 9.1 µg/m³')
  expect(bars()[2].textContent).toBe('9.12023')
  expect(notes()[0]).toContain('Over today’s national standard of 9')
})

it('says that these are estimates, and how far they can be trusted', () => {
  open('JP')
  expect(notes()[2]).toBe(
    'Yearly averages are weighted by where people live. They are estimates from satellites and models, not measurements (WashU SatPM V5.GL.07.02). Checked against ground stations, ranges like the one under the value held the measured average about seven times in ten. The skyline of Tokyo. Video from Pexels.',
  )
  korean()
  expect(notes()[2]).toBe(
    '연평균은 사람이 많이 사는 곳에 무게를 둔 값입니다. 위성과 모델로 추정한 것이며, 측정값이 아닙니다(WashU SatPM V5.GL.07.02). 지상 관측과 견주면 열 번 중 일곱 번쯤은 관측한 연평균이 이 정도 범위 안에 있었습니다. 도쿄 도심. Pexels 영상.',
  )
  expect(screen.getByRole('link', { name: SOURCE.name }).getAttribute('href')).toBe(SOURCE.url)
})

it('has what the government measured where there is that, and the estimate under it', () => {
  open('KR')
  expect(title()).toBe('South Korea since 2015')
  expect(intro()).toBe(
    'In 2024 the measured yearly average was 16 µg/m³, down from 26 in 2015. It was the lowest of the 10 years.',
  )
  expect(sky.cut!.slices).toHaveLength(10)
  // The estimates end a year earlier.
  expect(says()).toEqual(['2024', '16 µg/m³'])
  goTo(8)
  expect(says()).toEqual(['2023', '19 µg/m³', 'satellite estimate 26'])
  expect(slider().getAttribute('aria-valuetext')).toContain('2023, 19 µg/m³, satellite estimate 26, ')
  expect(notes()[2]).toBe(
    'Yearly averages measured by stations on the ground: the mean of 17 cities and provinces, weighted by population (National Institute of Environmental Research, Annual Report of Air Quality in Korea). The satellite estimate under a value is the one we compare countries by (WashU SatPM V5.GL.07.02). Jongmyo and Bukhansan, Seoul. Video from Pexels.',
  )
  korean()
  expect(says()).toEqual(['2023년', '19 µg/m³', '위성 추정 26'])
  expect(notes()[2]).toBe(
    '땅 위의 관측 지점에서 잰 연평균이며, 17개 시도의 값을 인구로 무게를 두어 평균한 것입니다(국립환경과학원, 대기환경연보). 값 아래의 위성 추정은 나라끼리 견줄 때 쓰는 값입니다(WashU SatPM V5.GL.07.02). 서울 종묘와 북한산. Pexels 영상.',
  )
  expect(screen.getByRole('link', { name: /국립환경과학원/ }).getAttribute('href')).toContain('index.go.kr')
})

it('leads to another country that is looked for', () => {
  const assign = vi.fn()
  vi.stubGlobal('location', { assign })
  open('JP')
  const field = screen.getByRole<HTMLInputElement>('combobox', { name: 'Find another country' })
  fireEvent.click(field)
  fireEvent.change(field, { target: { value: 'korea' } })
  const korea = screen.getByRole('option')
  // Its own page begins with another average, the one that was measured.
  expect(korea.textContent).toBe('South Korea')
  fireEvent.click(korea)
  expect(assign).toHaveBeenCalledExactlyOnceWith('/country/KR')
})

it('goes on with its standard, the countries around it, and its cities', () => {
  have({ ...FIVE, CN: [33.1, 32.8, 33.6] })
  open('KR')
  expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
    'The national standard is 15. The WHO says 5.',
    'In 2023, 1 of these 2 neighbors had clearer air',
  ])
  expect(within(find('.nx-neighbors')!).getByRole('link', { name: 'Japan' })).toBeDefined()
  expect(find('.nx-neighbors + .the-cities')!.textContent).toBe('KR true')
})

describe('without years to show', () => {
  it('says that we have none on the country, and where there are some', () => {
    open('MC')
    expect(title()).toBe('Monaco')
    expect(intro()).toBe('')
    const alert = within(screen.getByRole('alert'))
    expect(alert.getByRole('heading').textContent).toBe('We have no yearly averages for Monaco.')
    expect(alert.getByRole('link', { name: 'See the 5 countries we have' }).getAttribute('href')).toBe(
      '/insights',
    )
    // It would not help to try again.
    expect(alert.queryByRole('button')).toBeNull()
    expect(sky.pm25).toBeNull()
    expect(find('.nx-compare-notes')).toBeNull()
    expect(find('.nx-section')).toBeNull()
    // There can be cities all the same: we have one in Hong Kong.
    expect(find('.the-cities')!.textContent).toBe('MC false')
    korean()
    expect(alert.getByRole('heading').textContent).toBe('모나코의 연평균 자료가 없습니다.')
    expect(alert.getByRole('link').textContent).toBe('자료가 있는 5개국 보기')
  })
})
