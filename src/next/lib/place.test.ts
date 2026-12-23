import { describe, expect, it } from 'vitest'
import type { LocationSource } from '../../lib/location/resolveLocation'
import { askAbout, cityOf } from './place'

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
    expect(askAbout(location)).toEqual([en, ko])
  })
})
