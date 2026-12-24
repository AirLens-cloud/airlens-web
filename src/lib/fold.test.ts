import { expect, it } from 'vitest'
import { fold, hasWords } from './fold'

it('drops accents and capitals, and leaves Korean syllables whole', () => {
  expect(fold('São Paulo')).toBe('sao paulo')
  expect(fold('성도')).not.toContain(fold('서'))
})

it.each([
  ['Emmanuel J. Candès 2023', '2023 candes', true],
  ['Emmanuel J. Candès 2023', 'candes 2019', false],
  ['관측 지점의 점수', '점수 지점', true],
  ['anything', '', true],
  ['anything', '  any ', true],
])('finds in "%s" the words "%s": %s', (text, query, found) => {
  expect(hasWords(text, query)).toBe(found)
})
