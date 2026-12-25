import { describe, expect, it } from 'vitest'
import type { LocationSource } from '../../lib/location/resolveLocation'
import {
  askAbout,
  cityOf,
  countryAt,
  countryName,
  countryNames,
  wordsFor,
  fullCountryName,
  fullName,
  isNamed,
  spotName,
  whereIs,
  zoneAt,
} from './place'

const at = (label: string, source: LocationSource = 'search') => ({ lat: 0, lon: 0, label, source })

describe('cityOf', () => {
  it('names the city in both languages, without its country code', () => {
    expect(cityOf(at('Busan, KR'))).toEqual(['Busan', '부산'])
    expect(cityOf(at('Mexico City, MX'))).toEqual(['Mexico City', '멕시코시티'])
    expect(cityOf(at('Seoul', 'approx'))).toEqual(['Seoul', '서울'])
  })

  it('keeps the English name where there is no Korean one', () => {
    expect(cityOf(at('Reykjavik, IS'))).toEqual(['Reykjavik', 'Reykjavik'])
  })

  it('has no name for a spot known only by coordinates', () => {
    expect(cityOf(at('My location', 'geolocation'))).toBeNull()
    expect(cityOf(at('Approximate area', 'approx'))).toBeNull()
  })
})

describe('fullName', () => {
  it('puts the country next to the city', () => {
    expect(fullName(at('Tokyo, JP'))).toEqual(['Tokyo, Japan', '일본 도쿄'])
    expect(fullName(at('London, GB'))).toEqual(['London, UK', '영국 런던'])
  })

  it('does not say the same name twice', () => {
    expect(fullName(at('Hong Kong, HK'))).toEqual(['Hong Kong', '홍콩'])
  })

  it('does without the country, or the whole name, where they are not known', () => {
    expect(fullName(at('Seoul', 'approx'))).toEqual(['Seoul', '서울'])
    expect(fullName(at('My location', 'geolocation'))).toBeNull()
  })
})

it('knows the time zone of a city that has a country, and of no other place', () => {
  expect(zoneAt(at('Tokyo, JP'))).toBe('Asia/Tokyo')
  expect(zoneAt(at('Mexico City, MX'))).toBe('America/Mexico_City')
  // These are where the reader is.
  expect(zoneAt(at('Seoul', 'approx'))).toBeUndefined()
  expect(zoneAt(at('My location', 'geolocation'))).toBeUndefined()
})

it.each([
  ['US', 'Smoke over the US: what to know'],
  ['US', 'Fires in the United States.'],
  ['MM', 'Haze in Myanmar (Burma), again'],
  ['AX', 'Åland Islands: a clean winter'],
  ['KR', '한국: 겨울 공기'],
  ['IN', '인도, 새 기준을 내놓다'],
])('finds %s in "%s"', (code, text) => {
  expect(isNamed(code, text)).toBe(true)
})

it.each([
  ['US', 'Thousands leave'],
  ['US', 'What it does to us'],
  ['NE', 'Nigeria: Heavy rains'],
  ['', 'Tanzania: Heavy rains'],
  // A name that a reader may type does not tell a country in the news.
  ['US', 'Latin America: Heavy rains'],
  ['IN', '인도네시아, 산불 연기에 덮이다'],
])('does not find "%s" in "%s"', (code, text) => {
  expect(isNamed(code, text)).toBe(false)
})

it('knows a country by its short and its long name, in both languages', () => {
  expect(countryNames('GB')).toEqual(['UK', 'United Kingdom', '영국', '영국'])
  expect(countryName('GB')).toEqual(['UK', '영국'])
  // A forecast with a broken code must not take the screen down.
  expect(countryNames('')).toEqual([])
  expect(countryName('')).toEqual(['', ''])
})

it('knows what else people call it', () => {
  expect(wordsFor('US')).toEqual(['US', 'United States', '미국', '미국', 'USA', 'America'])
  expect(wordsFor('TR')).toEqual(expect.arrayContaining(['Türkiye', 'Turkey', '터키']))
  expect(wordsFor('JP')).toEqual(countryNames('JP'))
  expect(wordsFor('')).toEqual([])
})

it('writes a country in full where it stands for itself', () => {
  expect(fullCountryName('GB')).toEqual(['United Kingdom', '영국'])
  expect(fullCountryName('KR')).toEqual(['South Korea', '대한민국'])
  // Better its code than nothing.
  expect(fullCountryName('EUR')).toEqual(['EUR', 'EUR'])
})

it('knows the country of a city that was picked, and of no other place', () => {
  expect(countryAt(at('Busan, KR'))).toBe('KR')
  expect(countryAt(at('Seoul', 'approx'))).toBeUndefined()
  expect(countryAt(at('My location', 'geolocation'))).toBeUndefined()
})

it('passes no default and no guess off as the place of the reader', () => {
  const said = (label: string, source: LocationSource) => whereIs(at(label, source))[0]
  expect(said('Seoul, KR', 'default')).toBe('Showing Seoul by default, not your location.')
  expect(said('Busan, KR', 'approx')).toBe('Placed roughly, from your connection.')
  expect(said('Busan, KR', 'search')).toBe('Showing Busan, South Korea.')
  expect(said('', 'geolocation')).toBe('Showing your location.')
})

it('writes a spot no closer than a cell of the model', () => {
  expect(spotName({ lat: 37.4, lon: 127.6 }, 'KR')).toEqual([
    '37°N 128°E, South Korea',
    '한국, 북위 37도 동경 128도',
  ])
  expect(spotName({ lat: -0.6, lon: -140.2 })).toEqual(['1°S 140°W', '남위 1도 서경 140도'])
  // Not "0°S": there is one zero.
  expect(spotName({ lat: -0.4, lon: -0.2 })).toEqual(['0°N 0°E', '북위 0도 동경 0도'])
})

describe('askAbout', () => {
  it.each([
    [null, 'Can you see the air today?', '오늘, 공기가 보이나요?'],
    [at('Seoul, KR'), 'Can you see Seoul today?', '오늘, 서울이 보이나요?'],
    [at('Tokyo, JP'), 'Can you see Tokyo today?', '오늘, 도쿄가 보이나요?'],
    [at('Reykjavik, IS'), 'Can you see Reykjavik today?', '오늘 Reykjavik, 잘 보이나요?'],
    [
      at('My location', 'geolocation'),
      'Can you see far from here today?',
      '오늘, 여기서 멀리 보이나요?',
    ],
  ])('%j', (location, en, ko) => {
    const asked = (lang: 0 | 1) => askAbout(location).map((part) => part?.[lang]).join('')
    expect([asked(0), asked(1)]).toEqual([en, ko])
  })

  it('keeps the name of the city apart, for the button that changes it', () => {
    expect(askAbout(at('Tokyo, JP'))[1]).toEqual(['Tokyo', '도쿄'])
    expect(askAbout(at('My location', 'geolocation'))[1]).toBeNull()
  })
})
