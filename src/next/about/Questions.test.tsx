import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ForecastPayload } from '../../types/forecast'
import { LEVEL_ENDS } from '../lib/air'
import { useAnalysis, type Frame } from '../lib/analysis'
import { useForecast } from '../lib/forecast'
import { useLang } from '../lib/lang'
import { asWritten, lostLinks } from './leads'
import Questions from './Questions'

vi.mock(import('../lib/analysis'), async (load) => ({ ...(await load()), useAnalysis: vi.fn() }))
vi.mock(import('../lib/forecast'), async (load) => ({ ...(await load()), useForecast: vi.fn() }))

const HOUR = 3_600_000
const ago = (hours: number) => Date.now() - hours * HOUR

/** What the two models say of each city. They lie ten degrees apart, on the equator. */
function say(air: Record<string, [analysis: number, forecast: number]>) {
  const names = Object.keys(air)
  vi.mocked(useAnalysis).mockReturnValue({
    ms: ago(5),
    lead: 0,
    south: 0,
    west: 0,
    size: 10,
    columns: 36,
    tenths: Int16Array.from({ length: 36 }, (_, i) => (air[names[i]]?.[0] ?? -0.1) * 10),
  } satisfies Frame)
  vi.mocked(useForecast).mockReturnValue({
    generated_at: new Date(ago(3)).toISOString(),
    model_version: 'v1',
    cities: names.map((name, i) => ({
      name,
      country_code: 'KR',
      lat: 0,
      lon: i * 10,
      hourly: [{ time: new Date(ago(0.5)).toISOString(), pm25: air[name][1] }],
    })),
  } satisfies ForecastPayload)
}

/** The answer to the question that begins like this, and the links below it. */
function answer(question: RegExp) {
  const [text, ways] = screen
    .getByRole('heading', { name: question })
    .closest('article')!
    .querySelectorAll('p')
  return { text: text.textContent, longest: text.dataset.longest, ways }
}

beforeEach(() => {
  useLang.setState({ lang: 'en' })
  say({ Seoul: [19, 40], Delhi: [69, 147.4], London: [7.6, 3.9] })
})
afterEach(cleanup)

describe('why another app shows another number', () => {
  it('has the city where our own two models are furthest apart now', () => {
    render(<Questions settled />)
    expect(answer(/^Why does another app/).text).toBe(
      'It may read a station nearby, use another model or another hour, or show an index instead of µg/m³. Even the two models that we show can be far apart: right now one puts Delhi at 69 µg/m³ and the other at 147. We show both and never average them.',
    )
    act(() => useLang.setState({ lang: 'ko' }))
    expect(answer(/^다른 앱과/).text).toBe(
      '다른 앱은 가까운 관측소의 값을 보이거나, 다른 모델이나 다른 시각의 값을 쓰거나, µg/m³ 대신 지수로 적기도 합니다. 저희가 보여 드리는 두 모델도 크게 다를 때가 있습니다. 지금 델리를 한 모델은 69 µg/m³, 다른 모델은 147 µg/m³라고 봅니다. 평균을 내지 않고 둘 다 보여 드립니다.',
    )
  })

  it.each([
    ['before the first value is there', false, () => {}],
    ['while a file is on its way', true, () => vi.mocked(useForecast).mockReturnValue('loading')],
    ['where one did not come', true, () => vi.mocked(useAnalysis).mockReturnValue('failed')],
    ['where no city has both', true, () => say({})],
  ])('goes without one %s', (_when, settled, set) => {
    set()
    render(<Questions settled={settled} />)
    expect(answer(/^Why does another app/).text).toBe(
      'It may read a station nearby, use another model or another hour, or show an index instead of µg/m³. Even the two models that we show can be far apart. We show both and never average them.',
    )
    act(() => useLang.setState({ lang: 'ko' }))
    expect(answer(/^다른 앱과/).text).toMatch(/크게 다를 때가 있습니다\. 평균을 내지 않고/)
  })

  it('keeps room for the longest that this can be, so that nothing below moves', () => {
    render(<Questions settled={false} />)
    const { longest } = answer(/^Why does another app/)
    expect(longest).toContain('one puts Ho Chi Minh City at 888 µg/m³ and the other at 888.')
    act(() => useLang.setState({ lang: 'ko' }))
    expect(answer(/^다른 앱과/).longest).toContain('지금 부에노스아이레스를 한 모델은 888 µg/m³')
  })
})

describe('every answer', () => {
  it('leads on to a screen that there is, and to a part that this has', () => {
    render(<Questions settled />)
    const faq = document.getElementById('faq')!
    expect(faq.querySelectorAll('a[href^="/"]')).toHaveLength(9)
    expect(lostLinks(faq)).toEqual([])
    // It would find one.
    render(
      <p id="lost">
        <a href="/nowhere">1</a>
        <a href="/glossary#nothing">2</a>
        <a href="/trust#pm25">3</a>
        <a href="/trust">4</a>
        <a href="https://example.com/nowhere">5</a>
      </p>,
    )
    expect(lostLinks(document.getElementById('lost')!).map((to) => new URL(to).pathname)).toEqual([
      '/nowhere',
      '/glossary',
      '/trust',
    ])
  })

  it('leads there inside /next as long as this is, and to the mail as ever', () => {
    window.history.replaceState(null, '', '/next/about')
    render(<Questions settled />)
    window.history.replaceState(null, '', '/')
    const [mail, ...ours] = asWritten(document.getElementById('faq')!).toReversed()
    expect(mail).toBe('mailto:joy@airlens.cloud')
    expect(ours).toHaveLength(9)
    for (const to of ours) expect(to).toMatch(/^\/next\/[a-z]/)
  })

  it('is there in both languages', () => {
    render(<Questions settled />)
    const read = () => [...document.querySelectorAll('#faq article')].map((one) => one.textContent)
    const english = read()
    act(() => useLang.setState({ lang: 'ko' }))
    const korean = read()
    expect(english).toHaveLength(7)
    for (const [i, one] of english.entries()) {
      expect(one).not.toMatch(/[가-힣]/)
      expect(korean[i]).toMatch(/[가-힣]/)
    }
  })

  it('says where our levels end as the scale has them', () => {
    const ends = LEVEL_ENDS.map(([, end]) => end).filter(Number.isFinite)
    const last = ends.pop()
    render(<Questions settled />)
    expect(answer(/^Are your levels/).text).toContain(`change at ${ends.join(', ')} and ${last} µg/m³`)
  })
})
