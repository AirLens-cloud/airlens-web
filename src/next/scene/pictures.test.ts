import { act, renderHook } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { CITY_ALIASES } from '../../lib/cityAliases'
import { PLACES } from '../stories/places'
import { HILLY, loseFootage, media, usePicture } from './pictures'

const pictureOf = (city?: string) => renderHook(() => usePicture(city)).result.current

it('knows its hilly cities by the names that the forecast and the stories use', () => {
  // Under any other name a city would get the plain without a word.
  const told = Object.values(PLACES).map((place) => place!.name[0])
  expect([...HILLY].filter((city) => !(city in CITY_ALIASES || told.includes(city)))).toEqual([])
})

it.each([
  ['Seoul', 'seoul'],
  ['Tokyo', 'tokyo'],
  ['Busan', 'hills'],
  ['Almora', 'hills'],
  ['Paris', 'plain'],
  [undefined, 'plain'],
])('gives %s the view of %s', (city, picture) => {
  expect(pictureOf(city)).toBe(picture)
})

it.each([
  ['KR', 'seoul'],
  ['JP', 'tokyo'],
  ['CH', 'hills'],
  ['NL', 'plain'],
])('gives the country %s the view of %s', (code, picture) => {
  expect(pictureOf(code)).toBe(picture)
})

it('has another view for a city whose footage did not come, and only for that one', () => {
  const { result } = renderHook(() => usePicture('Seoul'))
  act(() => void loseFootage('seoul'))
  expect(result.current).toBe('hills')
  expect(pictureOf('Tokyo')).toBe('tokyo')
  expect(loseFootage('tokyo')).toBe(true)
  expect([pictureOf('Tokyo'), pictureOf('Seoul')]).toEqual(['plain', 'hills'])
  expect([pictureOf('JP'), pictureOf('KR')]).toEqual(['plain', 'hills'])
  // Nothing stands in for a view that is ours.
  expect(loseFootage('hills')).toBe(false)
  expect(pictureOf('Busan')).toBe('hills')
})

it('has its films from where the site lets browsers load them', () => {
  const rules = readFileSync('public/_headers', 'utf8')
  expect(rules).toContain(` media-src 'self' ${new URL(media('')).origin};`)
})
