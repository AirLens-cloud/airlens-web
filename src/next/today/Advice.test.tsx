import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tierFromPm25 } from '../../lib/reading/tier'
import { LEVEL_ENDS, type Estimate, type Estimates } from '../lib/air'
import { useLang, type Both } from '../lib/lang'
import Advice from './Advice'

const estimate = (pm25: number, stale = false): Estimate => ({
  pm25,
  tier: tierFromPm25(pm25),
  ageMs: 0,
  stale,
})

function open(analysis: Estimates['analysis'], forecast: Estimates['forecast'], city: Both | null = ['Seoul', '서울']) {
  return render(<Advice said={{ analysis, forecast }} city={city} />).container
}

const title = () => screen.getByRole('heading', { level: 2 }).textContent
/** For each answer: when it holds, the level, what most people do, what sensitive ones do. */
const answers = () =>
  screen
    .queryAllByRole('article')
    .map((answer) => [...answer.querySelectorAll('p, h3, dd')].map((line) => line.textContent))

beforeEach(() => useLang.setState({ lang: 'en' }))
afterEach(cleanup)

describe('Advice', () => {
  it('answers twice where the models put the air on different levels', () => {
    open(estimate(28), estimate(41))
    expect(title()).toBe('Two values, two answers')
    expect(document.querySelector('.nx-lead')!.textContent).toBe(
      'The two models put the air on different levels. To be careful, go by the higher one.',
    )
    expect(answers()).toEqual([
      [
        'If the model analysis is right, 28',
        'Moderate',
        'If you are unusually sensitive, watch how you feel during long outdoor activity.',
        'Watch for coughing or shortness of breath during long outdoor activity.',
      ],
      [
        'If the city forecast is right, 41',
        'Unhealthy for sensitive groups',
        'Consider shortening long or heavy exertion outdoors.',
        'Limit long or heavy exertion outdoors.',
      ],
    ])
    const colours = screen.getAllByRole('heading', { level: 3 }).map(({ dataset }) => dataset.level)
    expect(colours).toEqual(['moderate', 'usg'])
    expect(screen.getByText('General guidance, not medical advice.')).toBeDefined()
  })

  it('answers once where they agree on the level', () => {
    open(estimate(16), estimate(33))
    expect(title()).toBe('What to do in Seoul now')
    expect(answers().map(([when, level]) => [when, level])).toEqual([
      ['Both models are on this level: 16, 33', 'Moderate'],
    ])
    expect(document.querySelector('.nx-lead')).toBeNull()
  })

  it.each([
    [estimate(80, true), estimate(12)],
    ['failed' as const, estimate(12)],
  ])('goes by the only fresh value', (analysis, forecast) => {
    open(analysis, forecast, null)
    expect(title()).toBe('What to do here now')
    expect(answers().map(([when, level]) => [when, level])).toEqual([
      ['Going by the city forecast, 12', 'Good'],
    ])
  })

  it('says nothing about a day that is over', () => {
    expect(open(estimate(80, true), 'too-far').innerHTML).toBe('')
  })

  it.each([estimate(12), estimate(12, true), 'failed' as const])('gives no answer while the analysis is off the scale', (forecast) => {
    open('beyond-scale', forecast)
    expect(title()).toBe('What to do in Seoul now')
    expect(answers()).toEqual([])
    expect(document.querySelector('.nx-lead')!.textContent).toBe(
      'The model analysis is off the top of our scale. Check a local source before you go out.',
    )
  })

  it('says it in Korean, with the particles that suit the words', () => {
    useLang.setState({ lang: 'ko' })
    const first = () => answers().map(([when]) => when)
    open(estimate(28), estimate(41))
    expect(title()).toBe('값이 둘이라 답도 둘입니다')
    expect(first()).toEqual(['모델 분석이 맞다면, 28', '도시 예보가 맞다면, 41'])
    cleanup()
    open(estimate(28), 'failed')
    expect(title()).toBe('지금 서울에서는')
    expect(first()).toEqual(['모델 분석으로 보면, 28'])
    cleanup()
    open('failed', estimate(28), null)
    expect(title()).toBe('지금 이곳에서는')
    expect(first()).toEqual(['도시 예보로 보면, 28'])
  })

  it.each(['en', 'ko'] as const)('has words for every level: %s', (lang) => {
    useLang.setState({ lang })
    const ends = LEVEL_ENDS.map(([, end]) => Math.min(end, 200))
    const told = ends.map((pm25) => {
      open(estimate(pm25), 'failed')
      const [, level, most, sensitive] = answers()[0]
      cleanup()
      return [level, most, sensitive]
    })
    expect(told.flat().every((words) => words.length > 1)).toBe(true)
    expect(new Set(told.map(([level]) => level)).size).toBe(6)
    expect(new Set(told.map(([, most]) => most)).size).toBe(6)
    expect(new Set(told.map(([, , sensitive]) => sensitive)).size).toBe(6)
  })
})
