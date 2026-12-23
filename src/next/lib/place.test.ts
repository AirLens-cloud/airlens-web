import { describe, expect, it } from 'vitest'
import type { LocationSource } from '../../lib/location/resolveLocation'
import { askAbout, cityOf, countryName, countryNames, fullName } from './place'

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

it('knows a country by its short and its long name, in both languages', () => {
  expect(countryNames('GB')).toEqual(['UK', 'United Kingdom', '영국', '영국'])
  expect(countryName('GB')).toEqual(['UK', '영국'])
  // A forecast with a broken code must not take the screen down.
  expect(countryNames('')).toEqual([])
  expect(countryName('')).toEqual(['', ''])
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
