import { expect, it } from 'vitest'
import { zoneOf } from './zone'

/** What a clock in the city says at noon in Greenwich, in winter. */
const clockIn = (city: string, code: string) =>
  new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: zoneOf(city, code),
  }).format(Date.parse('2026-12-24T12:00Z'))

it.each([
  ['Seoul', 'KR', '21:00'],
  ['Busan', 'KR', '21:00'], // by its country: the city itself is not in the list
  ['London', 'GB', '12:00'],
  ['Delhi', 'IN', '17:30'],
  ['Los Angeles', 'US', '04:00'],
  ['New York', 'US', '07:00'],
  ['Brisbane', 'AU', '22:00'],
  ['Sydney', 'AU', '23:00'],
  ['Rio de Janeiro', 'BR', '09:00'],
])('knows what time it is in %s, %s', (city, code, clock) => {
  expect(clockIn(city, code)).toBe(clock)
})

it('does not guess in a country that keeps more than one time', () => {
  expect(zoneOf('Denver', 'US')).toBeUndefined()
  expect(zoneOf('Nowhere', '')).toBeUndefined()
})

it('is not taken in by a city of the same name', () => {
  expect(zoneOf('Perth', 'GB')).toBe('Europe/London')
})
