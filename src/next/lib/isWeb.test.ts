import { expect, it } from 'vitest'
import { isWeb } from './isWeb'

it.each([
  ['https://news.example/1', true],
  ['http://news.example/1', true],
  ['HTTPS://NEWS.EXAMPLE', true],
  ['javascript:alert("https://news.example")', false],
  ['//news.example/1', false],
  ['/news/1', false],
  ['', false],
  [null, false],
])('knows of %s whether it is a page on the web: %s', (address, is) => {
  expect(isWeb(address)).toBe(is)
})
