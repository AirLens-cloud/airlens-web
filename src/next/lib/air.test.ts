import { expect, it } from 'vitest'
import { writeAge, writeValue } from './air'

it.each([
  [0, '0'],
  [7.34, '7.3'],
  [9.97, '10'],
  [12.4, '12'],
  [255.5, '256'],
])('writes a PM2.5 value of %d as %s', (pm25, written) => {
  expect(writeValue(pm25)).toBe(written)
})

it.each([
  [0.1, '1 hour ago', '1시간 전'],
  [5.4, '5 hours ago', '5시간 전'],
  [47, '47 hours ago', '47시간 전'],
  [50, '2 days ago', '2일 전'],
])('writes an age of %d hours in both languages', (hours, en, ko) => {
  const age = hours * 3_600_000
  expect([writeAge(age, 'en'), writeAge(age, 'ko')]).toEqual([en, ko])
})
