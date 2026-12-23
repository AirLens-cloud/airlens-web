import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tierFromPm25 } from '../../lib/reading/tier'
import type { DayAhead } from '../lib/dayAhead'
import { useLang } from '../lib/lang'
import Day from './Day'

const SCREEN = 800
/** Where the day starts on the page (px). */
const TOP = 1000
/** The bars: 25 of them, 10 px each. */
const BARS = { left: 20, width: 250 }

/** From two in the morning on, one higher every hour. */
const ahead = (length = 25, more: Partial<DayAhead> = {}): DayAhead => ({
  city: ['Seoul', '서울'],
  timeZone: 'Asia/Seoul',
  hours: Array.from({ length }, (_, i) => ({
    ms: i * 3_600_000,
    pm25: 30 + i,
    tier: tierFromPm25(30 + i),
    range: undefined,
    clock: `${String((i + 2) % 24).padStart(2, '0')}:00`,
    tomorrow: i >= 22,
  })),
  ...more,
})

function Page({ day }: { day: DayAhead }) {
  return <Day ahead={day} section={useRef(null)} />
}

/** Scrolls the page, as a reader or the code does. */
function scrollTo(top: number) {
  vi.stubGlobal('scrollY', top)
  act(() => void window.dispatchEvent(new Event('scroll')))
}
const toHour = (hour: number) => scrollTo(TOP + (0.02 + hour * 0.1) * SCREEN)

const text = () => document.querySelector('.nx-day-value')!.textContent
const slider = () => screen.getByRole<HTMLInputElement>('slider', { name: 'Hour' })
const bars = () => document.querySelector('.nx-bars')!
const heights = () => [...bars().querySelectorAll('i')].map((bar) => parseFloat(bar.style.height))
/** Which bar is the one of the hour on the screen. */
const lit = () => [...bars().children].findIndex((bar) => bar.hasAttribute('data-now'))
/** A finger on the middle of a bar. */
const over = (bar: number) => ({ clientX: BARS.left + bar * 10 + 5, pointerId: 1, buttons: 1 })

beforeEach(() => {
  scrollTo(0)
  vi.stubGlobal('scrollTo', vi.fn(({ top }: ScrollToOptions) => scrollTo(top!)))
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return (parseFloat(this.style.height) / 100) * SCREEN
  })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return (this === bars() ? BARS : { top: TOP - window.scrollY }) as DOMRect
  })
  Element.prototype.setPointerCapture = vi.fn()
  useLang.setState({ lang: 'en' })
})

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(Element.prototype, 'setPointerCapture')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Day', () => {
  it('starts with the hour it is, and says what forecast this is', () => {
    render(<Page day={ahead()} />)
    // The number stays on the line of its unit.
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(
      'The next 24\u00a0hours over Seoul',
    )
    expect(screen.getByText(/^City forecast \(CAMS\), hour by hour\./).textContent).not.toContain('zone')
    expect(text()).toBe('30 µg/m³02:00 ModerateThis model gives no range or quality score.')
    expect(lit()).toBe(0)
    expect(slider().getAttribute('aria-valuetext')).toBe('02:00, PM2.5 30, Moderate')
  })

  it('goes through the hours as the reader scrolls', () => {
    render(<Page day={ahead()} />)
    toHour(6.4)
    expect(text()).toContain('36 µg/m³08:00 Unhealthy for sensitive groups')
    expect(lit()).toBe(6)
    expect(slider().value).toBe('6')
    toHour(23)
    expect(text()).toContain('53 µg/m³Tomorrow 01:00')
    toHour(99)
    expect(text()).toContain('54 µg/m³Tomorrow 02:00')
    toHour(-10)
    expect(text()).toContain('30 µg/m³02:00')
  })

  it('tells the hour that is there once a phone is turned', () => {
    render(<Page day={ahead()} />)
    toHour(9)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return (parseFloat(this.style.height) / 100) * SCREEN * 2
    })
    fireEvent(window, new Event('resize'))
    // 0.92 of a screen into the section is 0.46 of one now.
    expect(text()).toContain('34 µg/m³06:00')
    expect(slider().value).toBe('4')
  })

  it('starts with the hour the page was left at', () => {
    toHour(9)
    render(<Page day={ahead()} />)
    expect(text()).toContain('39 µg/m³11:00')
  })

  it('lets go of the page with the reader', () => {
    const letGo = vi.spyOn(window, 'removeEventListener')
    render(<Page day={ahead()} />).unmount()
    expect(letGo.mock.calls.map(([event]) => event)).toEqual(expect.arrayContaining(['scroll', 'resize']))
  })

  it('goes to the hour of a bar that is pressed', () => {
    render(<Page day={ahead()} />)
    fireEvent.click(bars(), over(12))
    expect(text()).toContain('42 µg/m³14:00')
    // The page has moved with it, at once: the sky follows the page.
    expect(vi.mocked(window.scrollTo)).toHaveBeenCalledExactlyOnceWith({
      top: TOP + 1.22 * SCREEN,
      behavior: 'instant',
    })
    // A finger may slip off the ends. The page stays in the day.
    fireEvent.click(bars(), { clientX: BARS.left + BARS.width + 90 })
    expect(window.scrollY).toBeCloseTo(TOP + 2.42 * SCREEN)
    fireEvent.click(bars(), { clientX: BARS.left - 90 })
    expect(window.scrollY).toBeCloseTo(TOP + 0.02 * SCREEN)
  })

  it('goes along with a finger that drags, and lets one that scrolls be', () => {
    render(<Page day={ahead()} />)
    fireEvent.pointerMove(bars(), { ...over(9), buttons: 0 }) // a mouse that only passes by
    expect(lit()).toBe(0)

    fireEvent.pointerDown(bars(), over(3))
    expect(vi.mocked(Element.prototype.setPointerCapture)).toHaveBeenCalledWith(1)
    fireEvent.pointerMove(bars(), { ...over(3), clientX: over(3).clientX + 5 })
    expect(lit()).toBe(0)
    fireEvent.pointerMove(bars(), over(5))
    expect(lit()).toBe(5)
    fireEvent.pointerMove(bars(), over(3)) // and back to where it began
    expect(lit()).toBe(3)
    fireEvent.pointerUp(bars(), over(3))
    fireEvent.pointerMove(bars(), over(9))
    expect(lit()).toBe(3)

    // The browser takes over a finger that turns out to scroll the page.
    fireEvent.pointerDown(bars(), over(9))
    fireEvent.pointerCancel(bars(), over(9))
    fireEvent.pointerMove(bars(), over(15))
    expect(lit()).toBe(3)
  })

  it('does not follow a mouse whose release a menu kept to itself', () => {
    render(<Page day={ahead()} />)
    fireEvent.pointerDown(bars(), { ...over(3), button: 2, buttons: 2 })
    fireEvent.pointerMove(bars(), { ...over(9), buttons: 0 })
    expect(lit()).toBe(0)
  })

  it('goes to the hour the keyboard asks for', () => {
    render(<Page day={ahead()} />)
    fireEvent.change(slider(), { target: { value: '7' } })
    expect(text()).toContain('37 µg/m³09:00')
    expect(lit()).toBe(7)
    expect(window.scrollY).toBeCloseTo(TOP + 0.72 * SCREEN)
  })

  it('stands the bars on the highest hour, and clean air low all the same', () => {
    const { rerender } = render(<Page day={ahead()} />)
    expect(Math.max(...heights())).toBe(100)
    const clean = ahead(3)
    clean.hours.forEach((hour, i) => (hour.pm25 = i * 5))
    rerender(<Page day={clean} />)
    expect(heights()).toEqual([10, 32.5, 55])
  })

  it('says how many hours are left, and stays on one of them', () => {
    const { rerender } = render(<Page day={ahead()} />)
    toHour(24)
    rerender(<Page day={ahead(21)} />)
    expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('The next 20')
    expect(text()).toContain('50 µg/m³22:00')
    expect(slider().max).toBe('20')
  })

  it('counts the hours that have no value', () => {
    const day = ahead()
    day.hours.splice(5, 2)
    render(<Page day={day} />)
    expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('The next 24')
    expect(slider().max).toBe('22')
  })

  it('writes the range of an hour that has one', () => {
    const day = ahead()
    day.hours[2].range = [21, 48]
    render(<Page day={day} />)
    toHour(2)
    expect(text()).toContain('Eight times out of ten it is between 21 and 48.')
  })

  it('says whose clock it is where that is not the clock of the city', () => {
    render(<Page day={ahead(25, { timeZone: undefined })} />)
    expect(screen.getByText(/Times are in your own time zone\.$/)).toBeDefined()
  })

  it('reads the same in Korean', () => {
    useLang.setState({ lang: 'ko' })
    render(<Page day={ahead(25, { timeZone: undefined })} />)
    toHour(24)
    expect(document.querySelector('.nx-day-text')!.textContent).toBe(
      '앞으로 24시간, 서울의 하늘' +
        '도시 예보(CAMS)를 한 시간씩 보여 줍니다. 계속 내리거나 막대를 끌어 보세요. 시각은 내 기기의 시간대입니다.' +
        '54 µg/m³내일 02:00 민감군 주의이 모델은 값의 범위나 품질 점수를 주지 않습니다.' +
        '02:0008:0014:0020:0002:00',
    )
    expect(screen.getByRole('slider', { name: '시각' }).getAttribute('aria-valuetext')).toBe(
      '내일 02:00, PM2.5 54, 민감군 주의',
    )
  })
})
