/** What a place is called on the redesigned screens, in both languages. */
import { CITY_ALIASES } from '../../lib/cityAliases'
import { UNNAMED_AREA, type ResolvedLocation } from '../../lib/location/resolveLocation'
import type { Spot } from './analysis'
import type { Both } from './lang'
import { zoneOf } from './zone'

/** Cities picked in the search carry a country: "Busan, KR". */
const COUNTRY = /, ([A-Z]{2})$/

/** Without a Korean name, both are the English one. */
export function cityName(english: string): Both {
  return [english, CITY_ALIASES[english]?.[0] ?? english]
}

/** "São Paulo" as it stands in an address: sao-paulo. */
export const slugOf = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[a-z0-9]+/g)
    ?.join('-')

/** The city a location stands for; `null` for a spot known only by coordinates. */
export function cityOf({ label, source }: ResolvedLocation): Both | null {
  if (source === 'geolocation' || label === UNNAMED_AREA) return null
  return cityName(label.replace(COUNTRY, ''))
}

const REGIONS = (['en', 'ko'] as const).flatMap((lang) =>
  (['short', 'long'] as const).map(
    (style) => new Intl.DisplayNames(lang, { type: 'region', style }),
  ),
)

/** "UK", "United Kingdom", "영국", "영국": what a reader may type for a country. */
export function countryNames(code: string): string[] {
  // `of` throws on what cannot be a code, and the codes come with the forecast.
  return /^[A-Z]{2}$/.test(code) ? REGIONS.map((names) => names.of(code) ?? code) : []
}

/** What people also call a country, where a browser does not. */
const ALSO: Partial<Record<string, string[]>> = {
  AE: ['UAE'],
  CD: ['DR Congo', '콩고민주공화국'],
  CI: ['Ivory Coast'],
  CZ: ['Czech Republic'],
  GB: ['Britain', 'England'],
  KR: ['Korea'],
  MM: ['Burma'],
  NL: ['Holland'],
  SZ: ['Swaziland'],
  TR: ['Turkey', '터키'],
  US: ['USA', 'America'],
  ZA: ['남아공'],
}

/** All that a reader may look for it by. */
export const wordsFor = (code: string) => [...countryNames(code), ...(ALSO[code] ?? [])]

/** The words of a text, with a space around each. */
const wordsOf = (text: string) => ` ${text.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `

/** Whether a text names a country, and does not only have its name in a longer word. */
export const isNamed = (code: string, text: string) =>
  countryNames(code).some((name) => wordsOf(text).includes(wordsOf(name)))

/** "United Kingdom", "영국": how it is written where it stands for itself. */
export function fullCountryName(code: string): Both {
  const [, en = code, , ko = code] = countryNames(code)
  return [en, ko]
}

/** "UK", "영국": how a country is written next to its city. */
export function countryName(code: string): Both {
  const [en = '', , ko = ''] = countryNames(code)
  return [en, ko]
}

/** The city with its country: "Tokyo, Japan", "일본 도쿄". */
export function withCountry(city: Both, code: string): Both {
  const [en, ko] = countryName(code)
  // Hong Kong is not in Hong Kong.
  return [
    en === city[0] ? en : `${city[0]}, ${en}`,
    ko === city[1] ? ko : `${ko} ${city[1]}`,
  ]
}

/** The country of a city that was picked, or of the one shown by default. */
export const countryAt = ({ label }: ResolvedLocation): string | undefined =>
  COUNTRY.exec(label)?.[1]

/** The same for the reader's place, as far as its names are known. */
export function fullName(location: ResolvedLocation): Both | null {
  const city = cityOf(location)
  const code = countryAt(location)
  return city && code ? withCountry(city, code) : city
}

/** Whose place it is: a default or a guess is never passed off as the reader's. */
export function whereIs(location: ResolvedLocation): Both {
  if (location.source === 'default') {
    return [
      'Showing Seoul by default, not your location.',
      '기본으로 서울을 보여 줍니다. 내 위치가 아닙니다.',
    ]
  }
  if (location.source === 'approx') {
    return ['Placed roughly, from your connection.', '접속한 곳으로 어림한 위치입니다.']
  }
  const name = fullName(location)
  return name
    ? [`Showing ${name[0]}.`, `지금 보는 곳은 ${name[1]}입니다.`]
    : ['Showing your location.', '지금 보는 곳은 내 위치입니다.']
}

/** The time zone there. Without one, it is where the reader is: their own clock will do. */
export function zoneAt(location: ResolvedLocation): string | undefined {
  const code = countryAt(location)
  return code && zoneOf(location.label.replace(COUNTRY, ''), code)
}

/** "37°N 128°E, South Korea": a cell of the model, and the country where there is one. */
export function spotName({ lat, lon }: Spot, code = ''): Both {
  const [north, east] = [Math.round(lat), Math.round(lon)]
  const [up, across] = [Math.abs(north), Math.abs(east)]
  const [en, ko] = countryName(code)
  return [
    `${up}°${north < 0 ? 'S' : 'N'} ${across}°${east < 0 ? 'W' : 'E'}${en && `, ${en}`}`,
    `${ko && `${ko}, `}${north < 0 ? '남위' : '북위'} ${up}도 ${east < 0 ? '서경' : '동경'} ${across}도`,
  ]
}

/** What a value is of. Without a name, the place is where the reader is. */
export const valueIn = (place: Both | null, at = 'in'): Both =>
  place
    ? [`PM2.5 ${at} ${place[0]}`, `${place[1]} 초미세먼지(PM2.5)`]
    : ['PM2.5 where you are', '지금 있는 곳의 초미세먼지(PM2.5)']

/** The particle that suits the last sound of a Korean word: 서울이, 도쿄가. */
export function particle(word: string, afterConsonant: string, afterVowel: string): string {
  const syllable = word.charCodeAt(word.length - 1) - 0xac00
  const closed = syllable >= 0 && syllable < 11172 && syllable % 28 > 0
  return closed ? afterConsonant : afterVowel
}

/**
 * The question on the first screen: before the city, the city, after it. `null`
 * while the place is being found.
 */
export function askAbout(
  location: ResolvedLocation | null,
): [before: Both, city: Both | null, after: Both] {
  if (!location) return [['Can you see the air today?', '오늘, 공기가 보이나요?'], null, ['', '']]
  const city = cityOf(location)
  if (!city) {
    return [['Can you see far from here today?', '오늘, 여기서 멀리 보이나요?'], null, ['', '']]
  }
  const [, ko] = city
  // No particle fits a name that is not in Korean letters.
  return /[가-힣]$/.test(ko)
    ? [['Can you see ', '오늘, '], city, [' today?', `${particle(ko, '이', '가')} 보이나요?`]]
    : [['Can you see ', '오늘 '], city, [' today?', ', 잘 보이나요?']]
}
