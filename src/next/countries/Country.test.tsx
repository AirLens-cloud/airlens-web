import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchAllCountrySeries } from '../../api/countrySeries'
import { annualPm25Standard } from '../../content/annualPm25Standards'
import { clearResourceCache } from '../../lib/resourceCache'
import { useLang } from '../lib/lang'
import type Sky from '../scene/Sky'
import Country from './Country'

/** What the picture was last told. */
let sky: ComponentProps<typeof Sky>

vi.mock('../../api/countrySeries')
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

const series = (countryCode: string, averages: number[], calibrated = false) => ({
  countryCode,
  points: averages.map((pm25, i) => ({ year: 2021 + i, pm25, p10: pm25 - 2, p90: pm25 + 6 })),
  calibrated,
})
const ALL = [
  series('KR', [24.1, 23.2, 25.94], true),
  series('JP', [15.3, 12.4, 13.2]),
  series('DE', [9.8, 9.9, 8.82], true),
  series('FI', [5.04, 4.9, 4.57], true),
  series('US', [8.1, 7.9, 9.04]),
]
const STANDARD = { pm25: 15, law: 'A law', url: 'https://law.example/', checkedOn: '2026-12-24' }

async function open(code: string) {
  const view = render(<Country params={{ code }} />)
  await act(async () => {})
  return view
}

const find = <E extends HTMLElement>(css: string) => document.querySelector<E>(css)
const shown = (css: string) => find(`${css} > span:not([aria-hidden='true'])`)?.textContent
const linesOf = (block: Element | null) => [...block!.children].map((line) => line.textContent)
const says = () => linesOf(find('.nx-country .nx-slices-text'))
const notes = () => linesOf(find('.nx-countries-notes'))
const bars = () => [...document.querySelectorAll<HTMLElement>('.nx-slices-bars > *')]
const lines = () => [...document.querySelectorAll<HTMLElement>('.nx-slices-line')]
const slider = () => screen.getByRole<HTMLInputElement>('slider')
const goTo = (at: number) => fireEvent.change(slider(), { target: { value: at } })
const korean = () => act(() => useLang.setState({ lang: 'ko' }))

beforeEach(() => {
  clearResourceCache()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.mocked(fetchAllCountrySeries).mockResolvedValue(ALL)
  vi.mocked(annualPm25Standard).mockReturnValue(STANDARD)
  Element.prototype.scrollIntoView = vi.fn()
  useLang.setState({ lang: 'en' })
})

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.mocked(fetchAllCountrySeries).mockReset()
})

it('says how the air of the country went', async () => {
  await open('jp')
  expect(document.title).toBe('Japan · AirLens')
  expect(shown('h1')).toBe('Japan since 2021')
  expect(shown('.nx-countries-head p')).toBe(
    'In 2023 the yearly average was 13 µg/m³, down from 15.3 in 2021. The highest was 15.3, in 2021.',
  )
  korean()
  expect(document.title).toBe('일본 · AirLens')
  expect(shown('h1')).toBe('일본의 3년')
  expect(shown('.nx-countries-head p')).toBe(
    '연평균은 2021년 15.3에서 2023년 13 µg/m³까지 내렸습니다. 가장 높은 값은 2021년의 15.3입니다.',
  )
})

it('has a slice and a bar for each year, and begins with the last one', async () => {
  await open('JP')
  expect(sky).toMatchObject({ word: 'Japan', picture: 'tokyo', pm25: 13.2 })
  expect(sky.cut).toMatchObject({ of: 'JP', even: true })
  expect(sky.cut!.slices.map(({ pm25 }) => pm25)).toEqual([15.3, 12.4, 13.2])
  expect(bars().map((bar) => linesOf(bar))).toEqual([
    ['15.3', '', '2021'],
    ['12', '', '2022'],
    ['13', '', '2023'],
  ])
  expect(says()).toEqual(['2023', '13 µg/m³', 'likely 11 to 19'])
  korean()
  expect(says()).toEqual(['2023년', '13 µg/m³', '11~19 사이로 추정'])
})

it('sets the bars against the WHO guideline and the standard, and says which line is which', async () => {
  await open('JP')
  expect(lines().map((line) => line.style.getPropertyValue('--share'))).toEqual([
    String(5 / 15.3),
    String(15 / 15.3),
  ])
  expect(lines().map((line) => line.dataset.solid)).toEqual([undefined, 'true'])
  const marks = screen.getAllByRole('listitem')
  expect(marks.map((mark) => mark.textContent)).toEqual(['WHO guideline 5', 'National standard 15'])
  expect(marks.map((mark) => mark.dataset.solid)).toEqual([undefined, 'true'])
})

it('does not let clean air fill the height of the bars, and has room for a line above them', async () => {
  await open('FI')
  const shares = () => bars().map((bar) => bar.querySelector('i')!.style.getPropertyValue('--share'))
  expect(shares()[2]).toBe(String(4.57 / 15))
  expect(bars().map((bar) => bar.dataset.level)).toEqual(['over', 'met', 'met'])
  cleanup()
  vi.mocked(annualPm25Standard).mockReturnValue(null)
  await open('FI')
  expect(shares()[2]).toBe(String(4.57 / 15))
  cleanup()
  vi.mocked(annualPm25Standard).mockReturnValue({ ...STANDARD, pm25: 25 })
  await open('FI')
  expect(shares()[2]).toBe(String(4.57 / 25))
  expect(lines()[1].style.getPropertyValue('--share')).toBe('1')
})

it('says of the open year how it compares', async () => {
  await open('JP')
  expect(notes()[0]).toBe('2.6 times the WHO guideline Within today’s national standard of 15')
  expect(slider().getAttribute('aria-valuetext')).toBe(
    '2023, 13 µg/m³, likely 11 to 19, 2.6 times the WHO guideline, Within today’s national standard of 15',
  )
  goTo(0)
  expect(says()).toEqual(['2021', '15.3 µg/m³', 'likely 13 to 21'])
  expect(notes()[0]).toBe('3.1 times the WHO guideline Over today’s national standard of 15')
  korean()
  expect(notes()[0]).toBe('WHO 권고의 3.1배 지금의 자국 기준(15)을 넘음')
  goTo(1)
  expect(notes()[0]).toBe('WHO 권고의 2.5배 지금의 자국 기준(15) 안')
})

it('opens a year while the mouse passes it, and keeps one that was pressed', async () => {
  await open('JP')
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

it('stays with the year that a mouse was dragged to, while the years still make room', async () => {
  await open('JP')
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

it('has a year that is just as high as the standard within it', async () => {
  vi.mocked(annualPm25Standard).mockReturnValue({ ...STANDARD, pm25: 13.2 })
  await open('JP')
  expect(notes()[0]).toContain('Within today’s national standard of 13.2')
})

it('compares the last year with them below, whichever is open', async () => {
  await open('JP')
  const below = () =>
    [...document.querySelectorAll('.nx-standards .nx-slices-text')].map((view) => linesOf(view)[0])
  expect(find('.nx-standards h2')!.textContent).toBe('The national standard is 15. The WHO says 5.')
  expect(below()).toEqual(['WHO guideline', '2023 average', 'National standard'])
  goTo(0)
  expect(below()).toEqual(['WHO guideline', '2023 average', 'National standard'])
})

it('calls the standard of the EU by its name', async () => {
  vi.mocked(annualPm25Standard).mockReturnValue({ ...STANDARD, pm25: 25, eu: true })
  await open('DE')
  expect(notes()[0]).toBe('1.8 times the WHO guideline Within today’s EU standard of 25')
  expect(screen.getAllByRole('listitem')[1].textContent).toBe('EU standard 25')
  korean()
  expect(notes()[0]).toBe('WHO 권고의 1.8배 지금의 유럽연합 기준(25) 안')
})

it('has no standard where we have not read one', async () => {
  vi.mocked(annualPm25Standard).mockReturnValue(null)
  await open('JP')
  expect(notes()[0]).toBe('2.6 times the WHO guideline ')
  expect(lines()).toHaveLength(1)
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  expect(slider().getAttribute('aria-valuetext')).toBe(
    '2023, 13 µg/m³, likely 11 to 19, 2.6 times the WHO guideline',
  )
})

it('never writes a year that is over the standard as if it was within', async () => {
  vi.mocked(annualPm25Standard).mockReturnValue({ ...STANDARD, pm25: 9 })
  await open('US')
  // 9.04, which is 9.0 where only the guideline counts.
  expect(says()[1]).toBe('9.1 µg/m³')
  expect(shown('.nx-countries-head p')).toContain('was 9.1 µg/m³')
  expect(bars()[2].textContent).toBe('9.12023')
  expect(notes()[0]).toContain('Over today’s national standard of 9')
})

it('says that these are estimates, and how far they can be trusted', async () => {
  await open('JP')
  expect(notes()[2]).toBe(
    'Yearly averages are weighted by where people live. They are estimates from satellites and models, not measurements (WashU ACAG). Checked against ground stations, ranges like the one under the value held the measured average about eight times in ten. The skyline of Tokyo. Video from Pexels.',
  )
  korean()
  expect(notes()[2]).toBe(
    '연평균은 사람이 많이 사는 곳에 무게를 둔 값입니다. 위성과 모델로 추정한 것이며, 측정값이 아닙니다(WashU ACAG). 지상 관측과 견주면 열 번 중 여덟 번쯤은 관측한 연평균이 이 정도 범위 안에 있었습니다. 도쿄 도심. Pexels 영상.',
  )
  cleanup()
  useLang.setState({ lang: 'en' })
  await open('DE')
  expect(notes()[2]).toContain('models, adjusted to ground stations in the country, not measurements')
  korean()
  expect(notes()[2]).toContain('위성과 모델로 추정하고 이 나라의 지상 관측에 맞춘 것이며, 측정값이 아닙니다')
})

it('says so where an estimate came without a range', async () => {
  const bare = series('JP', [15.3, 12.4, 13.2])
  bare.points = bare.points.map((point) => ({ ...point, p10: null, p90: null }) as never)
  vi.mocked(fetchAllCountrySeries).mockResolvedValue([bare])
  await open('JP')
  expect(says()).toEqual(['2023', '13 µg/m³', 'no range given'])
  expect(notes()[2]).not.toContain('ranges like the one')
  korean()
  expect(says()).toEqual(['2023년', '13 µg/m³', '범위 자료 없음'])
  expect(notes()[2]).not.toContain('이 정도 범위')
})

it('has what the government measured where there is that, and the estimate under it', async () => {
  await open('KR')
  expect(shown('h1')).toBe('South Korea since 2015')
  expect(shown('.nx-countries-head p')).toBe(
    'In 2024 the yearly average was 16 µg/m³, down from 26 in 2015. It was the lowest of the 10 years.',
  )
  expect(sky.cut!.slices).toHaveLength(10)
  // The estimates end a year earlier.
  expect(says()).toEqual(['2024', '16 µg/m³'])
  goTo(8)
  expect(says()).toEqual(['2023', '19 µg/m³', 'satellite estimate 26'])
  expect(slider().getAttribute('aria-valuetext')).toContain('2023, 19 µg/m³, satellite estimate 26, ')
  expect(notes()[2]).toBe(
    'Yearly averages measured by stations on the ground: the mean of 17 cities and provinces, weighted by population (National Institute of Environmental Research, Annual Report of Air Quality in Korea). The satellite estimate under each value, up to 2023, is the one we compare countries by. Jongmyo and Bukhansan, Seoul. Video from Pexels.',
  )
  korean()
  expect(says()).toEqual(['2023년', '19 µg/m³', '위성 추정 26'])
  expect(notes()[2]).toBe(
    '땅 위의 관측 지점에서 잰 연평균이며, 17개 시도의 값을 인구로 무게를 두어 평균한 것입니다(국립환경과학원, 대기환경연보). 값 아래의 위성 추정은 2023년까지 있으며, 나라끼리 견줄 때 쓰는 값입니다. 서울 종묘와 북한산. Pexels 영상.',
  )
  expect(screen.getByRole('link', { name: /국립환경과학원/ }).getAttribute('href')).toContain('index.go.kr')
})

it('leads to another country that is looked for', async () => {
  const assign = vi.fn()
  vi.stubGlobal('location', { assign })
  await open('JP')
  const field = screen.getByRole<HTMLInputElement>('combobox', { name: 'Find another country' })
  fireEvent.click(field)
  fireEvent.change(field, { target: { value: 'korea' } })
  const korea = screen.getByRole('option')
  // Its own page begins with another average, the one that was measured.
  expect(korea.textContent).toBe('South Korea')
  fireEvent.click(korea)
  expect(assign).toHaveBeenCalledExactlyOnceWith('/country/KR')
})

it('goes on with its standard, and with the countries around it', async () => {
  vi.mocked(fetchAllCountrySeries).mockResolvedValue([...ALL, series('CN', [33.1, 32.8, 33.6])])
  await open('KR')
  expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
    'The national standard is 15. The WHO says 5.',
    'In 2023, 1 of these 2 neighbors had clearer air',
  ])
  expect(within(find('.nx-neighbors')!).getByRole('link', { name: 'Japan' })).toBeDefined()
})

describe('without years to show', () => {
  it('says that we have none on the country, and where there are some', async () => {
    await open('MC')
    expect(shown('h1')).toBe('Monaco')
    expect(shown('.nx-countries-head p')).toBe('')
    const alert = within(screen.getByRole('alert'))
    expect(alert.getByRole('heading').textContent).toBe('We have no yearly averages for Monaco.')
    expect(alert.getByRole('link', { name: 'See the 5 countries we have' }).getAttribute('href')).toBe(
      '/insights',
    )
    // It would not help to try again.
    expect(alert.queryByRole('button')).toBeNull()
    expect(sky.pm25).toBeNull()
    expect(find('.nx-countries-notes')).toBeNull()
    expect(find('.nx-section')).toBeNull()
    korean()
    expect(alert.getByRole('heading').textContent).toBe('모나코의 연평균 자료가 없습니다.')
    expect(alert.getByRole('link').textContent).toBe('자료가 있는 5개국 보기')
  })

  it('waits under a covered sky, with the room for what it will say', async () => {
    vi.mocked(fetchAllCountrySeries).mockReturnValue(new Promise(() => {}))
    await open('JP')
    expect(shown('h1')).toBe('Japan')
    expect(find('.nx-countries-head h1 > [aria-hidden]')!.textContent).toBe('Japan since 1998')
    expect(find('.nx-countries-head p > [aria-hidden]')!.textContent).toMatch(/^In 2023 the yearly/)
    expect(screen.getByRole('status').textContent).toBe('Loading the yearly averages…')
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      'A covered sky: there is no value to draw yet.',
    )
    expect(find('.nx-countries-notes')).toBeNull()
    expect(find('.nx-section')).toBeNull()
  })

  it('says so when the record does not come', async () => {
    vi.mocked(fetchAllCountrySeries).mockRejectedValue(new Error('HTTP 503'))
    await open('JP')
    expect(shown('h1')).toBe('Japan')
    const alert = within(screen.getByRole('alert'))
    expect(alert.getByRole('heading').textContent).toBe('We could not load the country record.')
    expect(alert.getByRole('button', { name: 'Try again' })).toBeDefined()
    expect(alert.queryByRole('link')).toBeNull()
  })
})
