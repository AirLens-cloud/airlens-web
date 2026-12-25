// newsExcerpt — the outlet's own opening words, with the cut marked.
import { describe, it, expect } from 'vitest'
import { newsExcerpt } from './newsExcerpt'

describe('newsExcerpt', () => {
  it('marks a cut when the short field is the start of a longer feed text', () => {
    expect(newsExcerpt('named after the local dialect of ', null, 'named after the local dialect of Marathi.')).toBe(
      'named after the local dialect of…',
    )
  })

  it('ends at the last whole word', () => {
    const full = 'named after the local dialect of Marathi.'
    expect(newsExcerpt('named after the local dia', null, full)).toBe('named after the local…')
    expect(newsExcerpt('named after the local', null, full)).toBe('named after the local…')
    // There is no other word before it.
    expect(newsExcerpt('nam', null, full)).toBe('nam…')
  })

  it('leaves a complete text alone', () => {
    expect(newsExcerpt('A whole sentence.', null, 'A whole sentence.')).toBe('A whole sentence.')
    expect(newsExcerpt('And then…', null, 'And then…')).toBe('And then…')
  })

  it('falls back from English to Korean to the full text, and to null', () => {
    expect(newsExcerpt(null, '한국어', 'raw')).toBe('한국어')
    expect(newsExcerpt(null, null, 'raw')).toBe('raw')
    expect(newsExcerpt(null, null, null)).toBeNull()
  })
})
