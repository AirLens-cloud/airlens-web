import { expect, it } from 'vitest'
import { CITY_ALIASES } from '../../lib/cityAliases'
import { HILLY, pictureFor } from './pictures'

it('knows its hilly cities by the names the forecast uses', () => {
  // Under any other name a city would get the plain without a word.
  expect([...HILLY].filter((city) => !(city in CITY_ALIASES))).toEqual([])
})

it.each([
  ['Seoul', 'hills'],
  ['Tokyo', 'plain'],
  [undefined, 'plain'],
])('gives %s the %s', (city, picture) => {
  expect(pictureFor(city)).toBe(picture)
})
