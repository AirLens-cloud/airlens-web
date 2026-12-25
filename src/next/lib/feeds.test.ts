import { expect, it } from 'vitest'
import { langOf } from './feeds'

it('tells the language of a text by its letters', () => {
  expect(['Mongabay: smoke', '몽가베이(Mongabay)의 기록', ''].map(langOf)).toEqual(['en', 'ko', 'en'])
})
