import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApproxLocation } from '../../lib/geo/approxLocation'
import { useLocationChoiceStore, type LocationChoice } from '../../store/locationChoiceStore'
import { useLang } from '../lib/lang'
import { fullCountryName } from '../lib/place'
import type Sky from '../scene/Sky'
import Countries from './Countries'
import { RECORD, SOURCE } from './record'
import type Table from './Table'

/** What the picture was last told. */
let sky: ComponentProps<typeof Sky>

/** The table of them all, which has tests of its own. */
const table = vi.hoisted(() => vi.fn((_: ComponentProps<typeof Table>) => null))
vi.mock('./Table', () => ({ default: table }))

vi.mock('../scene/Sky', async (original) => {
  const { default: Real } = await original<{ default: typeof Sky }>()
  return {
    default: (told: ComponentProps<typeof Sky>) => {
      sky = told
      return <Real {...told} />
    },
  }
})

const REAL = { ...RECORD }
/** Has these in the record instead, each with its average of 2023. From the clearest to the haziest. */
const have = (last: Record<string, number>) =>
  Object.assign(RECORD, {
    from: 2022,
    to: 2023,
    countries: Object.entries(last).map(([code, pm25]) => ({
      code,
      name: fullCountryName(code),
      years: [99, pm25],
    })),
  })
const SIX = { FI: 4.57, AD: 4.9, AU: 5.18, JP: 13.2, KR: 25.94, PK: 80.42 }

const BUSAN: LocationChoice = { lat: 35.18, lon: 129.08, label: 'Busan, KR', source: 'search' }
const HONG_KONG: LocationChoice = { lat: 22.32, lon: 114.17, label: 'Hong Kong, HK', source: 'search' }
const HERE: LocationChoice = { lat: 1, lon: 2, label: 'My location', source: 'geolocation' }
const inJapan = (): ApproxLocation => ({ lat: 35.7, lon: 139.7, city: 'Tokyo', country: 'JP' })

interface Reader {
  choice?: LocationChoice
  near?: ApproxLocation
}

async function open({ choice, near }: Reader = { choice: BUSAN }) {
  useLocationChoiceStore.setState({
    choice: choice ?? null,
    approx: near ? { status: 'ready', location: near } : { status: 'failed' },
    approxRequested: true,
    requesting: false,
    denied: false,
  })
  const view = render(<Countries />)
  await act(async () => {})
  return view
}

const find = <E extends HTMLElement>(css: string) => document.querySelector<E>(css)
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const intro = () => find('.nx-compare-head p')!.textContent
/** The button to the page of the one that is open. */
const way = () => find<HTMLAnchorElement>('.nx-compare-notes .nx-button')!
const says = () => [...find('.nx-slices-text')!.children].map((line) => line.textContent)
const notes = () => [...find('.nx-compare-notes')!.children].map((part) => part.textContent)
const bars = () => [...document.querySelectorAll<HTMLElement>('.nx-slices-bars > *')]
const slider = () => screen.getByRole<HTMLInputElement>('slider')
const field = () => screen.getByRole<HTMLInputElement>('combobox')
const type = (value: string) => {
  fireEvent.click(field())
  fireEvent.change(field(), { target: { value } })
}
const options = () => screen.queryAllByRole('option').map((option) => option.textContent)

beforeEach(() => {
  have(SIX)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  table.mockClear()
  Element.prototype.scrollIntoView = vi.fn()
  Element.prototype.setPointerCapture = vi.fn()
  useLang.setState({ lang: 'en' })
})

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  Reflect.deleteProperty(Element.prototype, 'setPointerCapture')
  vi.restoreAllMocks()
  Object.assign(RECORD, REAL)
})

it('says how many countries met the guideline, and between which values they lie', async () => {
  await open()
  expect(title()).toBe('In 2023, 2 of 6 countries met the WHO guideline')
  expect(intro()).toBe(
    'The guideline is a yearly average of 5 µg/m³ or less. Here one view is hidden by each country’s estimated average, from Finland at 4.6 to Pakistan at 80.',
  )
  act(() => useLang.setState({ lang: 'ko' }))
  expect(title()).toBe('2023년에 WHO 권고를 지킨 나라는 6곳 중 2곳입니다')
  expect(intro()).toBe(
    '권고는 연평균 5 µg/m³ 이하입니다. 한 풍경을 나라마다 추정한 연평균만큼 가렸습니다. 핀란드 4.6에서 파키스탄 80까지입니다.',
  )
})

it('has a slice and a bar for each, from the clearest to the haziest', async () => {
  await open()
  expect(bars().map((bar) => bar.dataset.level)).toEqual(['met', 'met', 'over', 'over', 'over', 'over'])
  const heights = bars().map((bar) => bar.querySelector('i')!.style.getPropertyValue('--share'))
  expect(heights[0]).toBe(String(4.57 / 80.42))
  expect(heights[5]).toBe('1')
  // The value of each is written only where it is open.
  expect(find('.nx-slices-bars')!.textContent).toBe('')
  expect(find('.nx-slices-line')!.textContent).toBe('WHO 5')
  expect(find('.nx-slices-line')!.style.getPropertyValue('--share')).toBe(String(5 / 80.42))
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
    'One landscape cut into 6 strips, one per country, from clear to hidden.',
  )
})

it('has all of them in a table below', async () => {
  await open()
  const { record } = table.mock.lastCall![0]
  expect(record.countries).toHaveLength(6)
  expect(record).toMatchObject({ from: 2022, to: 2023 })
})

it('shows them all in the same light, and stays the same view when another one opens', async () => {
  await open()
  expect(sky.word).toBe('2023')
  expect(sky.cut!.even).toBe(true)
  expect(sky.cut!.slices.map(({ pm25 }) => pm25)).toEqual([4.57, 4.9, 5.18, 13.2, 25.94, 80.42])
  const { of } = sky.cut!
  // Each of them has one value, from where it begins.
  expect(sky.cut!.edges()).toHaveLength(6)
  fireEvent.change(slider(), { target: { value: 0 } })
  expect(sky.pm25).toBe(4.57)
  expect(sky.cut!.of).toBe(of)
})

describe('the mouse, with forty of them', () => {
  const codes = ['DE', 'FR', 'IT', 'ES', 'PT', 'NL', 'BE', 'DK', 'SE', 'NO', 'PL', 'CZ', 'AT', 'CH', 'HU', 'RO', 'BG',
    'GR', 'HR', 'SI', 'SK', 'EE', 'LV', 'LT', 'IE', 'GB', 'IS', 'MT', 'CY', 'LU', 'UA', 'US', 'CA', 'MX', 'BR', 'AR',
    'CL', 'PE', 'CO', 'KR']
  const view = () => find('.nx-slices')!
  /** Twenty pixels for each, wherever the open one is. */
  const over = (place: number, more = {}) => ({ clientX: 103 + place * 20, pointerType: 'mouse', ...more })
  const leave = () => fireEvent.pointerLeave(view())
  /** The one that is open, and the one that the button leads to. */
  const both = () => [Number(slider().value), codes.indexOf(way().getAttribute('href')!.slice(-2))]

  beforeEach(async () => {
    have(Object.fromEntries(codes.map((code, i) => [code, 10 + i])))
    await open()
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 100, width: 800 } as DOMRect)
  })

  it('opens the one that is as far along, for they are too narrow to point at', () => {
    for (const place of [25, 7, 38]) {
      fireEvent.pointerMove(view(), over(place))
      expect(both()).toEqual([place, place])
    }
  })

  it('has the first one back once it has left', () => {
    fireEvent.pointerMove(view(), over(7))
    leave()
    expect(both()).toEqual([39, 39])
  })

  it('keeps the one that was pressed, and can cross the others on its way to the button', () => {
    fireEvent.pointerMove(view(), over(7))
    fireEvent.click(view(), over(7))
    fireEvent.pointerMove(view(), over(8))
    fireEvent.pointerMove(view(), over(30))
    expect(both()).toEqual([7, 7])
    leave()
    expect(both()).toEqual([7, 7])
    // Another time it may look at the others.
    fireEvent.pointerMove(view(), over(20))
    expect(both()).toEqual([20, 20])
    leave()
    expect(both()).toEqual([7, 7])
  })

  it('keeps the one that it was dragged to', () => {
    fireEvent.pointerDown(view(), over(7, { buttons: 1 }))
    fireEvent.pointerMove(view(), over(12, { buttons: 1 }))
    leave()
    expect(both()).toEqual([12, 12])
  })

  it('opens nothing on its way with a press that began elsewhere', () => {
    fireEvent.pointerMove(view(), over(7, { buttons: 1 }))
    fireEvent.pointerMove(view(), over(12, { buttons: 1 }))
    leave()
    expect(both()).toEqual([39, 39])
  })

  it('keeps the one that was found, although the list closes under it', () => {
    type('spain')
    fireEvent.click(screen.getByRole('option'))
    fireEvent.pointerEnter(view(), over(30))
    fireEvent.pointerMove(view(), over(31))
    expect(both()).toEqual([3, 3])
  })

  it('gives way to the keys where it rests', () => {
    fireEvent.pointerMove(view(), over(7))
    fireEvent.change(slider(), { target: { value: 8 } })
    expect(both()).toEqual([8, 8])
  })
})

it('says of the open one how it compares, and leads on to its own page', async () => {
  await open()
  expect(says()).toEqual(['South Korea', '26 µg/m³'])
  expect(notes()).toEqual([
    '5.2 times the WHO guideline 5th of 6, clearest first',
    'South Korea since 2015',
    'Yearly averages are weighted by where people live. They are estimates from satellites and models, not measurements (WashU SatPM V5.GL.07.02). AI-made scene, not a real place.',
  ])
  expect(way().getAttribute('href')).toBe('/country/KR')
  expect(screen.getByRole('link', { name: SOURCE.name }).getAttribute('href')).toBe(SOURCE.url)
  expect(slider().getAttribute('aria-valuetext')).toBe(
    'South Korea, 26 µg/m³, 5.2 times the WHO guideline',
  )
  act(() => useLang.setState({ lang: 'ko' }))
  expect(says()).toEqual(['대한민국', '26 µg/m³'])
  expect(notes()).toEqual([
    'WHO 권고의 5.2배 맑은 순서로 6곳 중 5번째',
    '대한민국의 10년',
    '연평균은 사람이 많이 사는 곳에 무게를 둔 값입니다. 위성과 모델로 추정한 것이며, 측정값이 아닙니다(WashU SatPM V5.GL.07.02). AI로 만든 장면이며 실제 장소가 아닙니다.',
  ])
})

it('has the years that the page of the country begins with on the button to it', async () => {
  await open()
  // Those of South Korea are what it has measured itself, from 2015 on.
  expect(way().textContent).toBe('South Korea since 2015')
  fireEvent.change(slider(), { target: { value: 0 } })
  expect(way().textContent).toBe('Finland since 2022')
})

it.each([
  [0, 'Finland', 'Within the WHO guideline 1st of 6, clearest first', 'WHO 권고 안 맑은 순서로 6곳 중 1번째'],
  [1, 'Andorra', 'Within the WHO guideline 2nd of 6, clearest first', 'WHO 권고 안 맑은 순서로 6곳 중 2번째'],
  // Not "1 times".
  [2, 'Australia', 'Just above the WHO guideline 3rd of 6, clearest first', 'WHO 권고를 조금 넘음 맑은 순서로 6곳 중 3번째'],
  [5, 'Pakistan', '16.1 times the WHO guideline 6th of 6, clearest first', 'WHO 권고의 16.1배 맑은 순서로 6곳 중 6번째'],
])('opens another one: %i', async (at, name, en, ko) => {
  await open()
  fireEvent.change(slider(), { target: { value: at } })
  expect(says()[0]).toBe(name)
  expect(notes()[0]).toBe(en)
  act(() => useLang.setState({ lang: 'ko' }))
  expect(notes()[0]).toBe(ko)
})

it('has those with the same average in the same place', async () => {
  have({ FI: 3.9, DE: 8.7, JP: 8.7, KR: 15.7 })
  await open()
  expect(notes()[0]).toContain('4th of 4')
  for (const at of [1, 2]) {
    fireEvent.change(slider(), { target: { value: at } })
    expect(notes()[0]).toContain('2nd of 4')
  }
})

it('writes the same number everywhere for one that only just missed the guideline', async () => {
  have({ AU: 5.04, KR: 25.94 })
  await open()
  fireEvent.change(slider(), { target: { value: 0 } })
  expect(intro()).toContain('from Australia at 5.1 to')
  expect(says()).toEqual(['Australia', '5.1 µg/m³'])
  // The number is as large as its length allows.
  expect(find('.nx-slices')!.style.getPropertyValue('--chars')).toBe('3')
  expect(slider().getAttribute('aria-valuetext')).toBe('Australia, 5.1 µg/m³, Just above the WHO guideline')
  type('aus')
  expect(options()).toEqual(['Australia5.1'])
})

describe('begins with', () => {
  it.each<[string, Reader, string]>([
    ['the country of the city that the reader has picked', { choice: BUSAN, near: inJapan() }, 'South Korea'],
    ['the country they are in, for a city we found for them', { near: inJapan() }, 'Japan'],
    ['the same for their own location, which has no name', { choice: HERE, near: inJapan() }, 'Japan'],
    ['the same, where we have nothing on that of the city', { choice: HONG_KONG, near: inJapan() }, 'Japan'],
    ['South Korea, where that is not known', {}, 'South Korea'],
    ['South Korea, where we have nothing on it', { near: { ...inJapan(), country: 'MC' } }, 'South Korea'],
  ])('%s', async (_, reader, name) => {
    await open(reader)
    expect(says()[0]).toBe(name)
  })
})

describe('the search', () => {
  it('finds a country by any of its names or its code, and opens it', async () => {
    await open()
    type('핀')
    expect(options()).toEqual(['Finland4.6'])
    type('korea')
    expect(options()).toEqual(['South Korea26'])
    type('uae') // nobody's here
    expect(options()).toEqual([])
    type('jp')
    fireEvent.keyDown(field(), { key: 'Enter' })
    expect(says()).toEqual(['Japan', '13 µg/m³'])
    expect(field().value).toBe('')
  })

  it('has all of them in the order of the alphabet before that', async () => {
    await open()
    fireEvent.click(field())
    expect(options().map((text) => text!.replace(/[\d.]+$/, ''))).toEqual([
      'Andorra', 'Australia', 'Finland', 'Japan', 'Pakistan', 'South Korea',
    ])
    act(() => useLang.setState({ lang: 'ko' }))
    expect(options().map((text) => text!.replace(/[\d.]+$/, ''))).toEqual([
      '대한민국', '안도라', '오스트레일리아', '일본', '파키스탄', '핀란드',
    ])
  })

  it('says so when there is none', async () => {
    await open()
    type('Atlantis')
    expect(screen.getByRole('status').textContent).toBe('No match among the 6 countries we have.')
    act(() => useLang.setState({ lang: 'ko' }))
    expect(screen.getByRole('status').textContent).toBe('자료가 있는 6개 나라에는 없습니다.')
  })
})

describe('until it knows the place', () => {
  const wait = () => {
    useLocationChoiceStore.setState({ choice: null, approx: { status: 'pending' }, approxRequested: true })
    render(<Countries />)
  }

  it('says what is true of all of them, and opens none under a covered sky', () => {
    wait()
    expect(title()).toBe('In 2023, 2 of 6 countries met the WHO guideline')
    expect(intro()).toContain('from Finland at 4.6 to Pakistan at 80')
    expect(screen.getByRole('status').textContent).toBe('Finding out where you are…')
    act(() => useLang.setState({ lang: 'ko' }))
    expect(screen.getByRole('status').textContent).toBe('지금 계신 곳을 알아보는 중입니다…')
    act(() => useLang.setState({ lang: 'en' }))
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      'A covered sky: there is no value to draw yet.',
    )
    expect(find('.nx-slices-text')).toBeNull()
    // What stands below would have to make room for them.
    expect(find('.nx-compare-notes')).toBeNull()
    expect(table).not.toHaveBeenCalled()
    act(() => useLocationChoiceStore.setState({ approx: { status: 'ready', location: inJapan() } }))
    expect(says()[0]).toBe('Japan')
    expect(table).toHaveBeenCalled()
  })

  it('does not open one that would soon give way to that of the place', () => {
    // We have nothing on Hong Kong, so the country that they are in comes next.
    wait()
    act(() => useLocationChoiceStore.setState({ choice: HONG_KONG }))
    expect(find('.nx-slices-text')).toBeNull()
    act(() => useLocationChoiceStore.setState({ approx: { status: 'ready', location: inJapan() } }))
    expect(says()[0]).toBe('Japan')
  })

  it('does not wait where that would make no difference', () => {
    wait()
    act(() => useLocationChoiceStore.setState({ choice: BUSAN }))
    expect(says()[0]).toBe('South Korea')
  })

  it('opens the one that is looked for', () => {
    wait()
    type('finland')
    fireEvent.click(screen.getByRole('option'))
    expect(says()).toEqual(['Finland', '4.6 µg/m³'])
  })
})
