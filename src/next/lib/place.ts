/** What a place is called on the redesigned screens, in both languages. */
import { CITY_ALIASES } from '../../lib/cityAliases'
import { UNNAMED_AREA, type ResolvedLocation } from '../../lib/location/resolveLocation'

/** Ready for `t(...)`. Without a Korean name, both are the English one. */
export type Both = [en: string, ko: string]

export function cityName(english: string): Both {
  return [english, CITY_ALIASES[english]?.[0] ?? english]
}

/** The city a location stands for; `null` for a spot known only by coordinates. */
export function cityOf({ label, source }: ResolvedLocation): Both | null {
  if (source === 'geolocation' || label === UNNAMED_AREA) return null
  // Cities picked in the search carry a country: "Busan, KR".
  return cityName(label.replace(/, [A-Z]{2}$/, ''))
}

/** Adds the particle that suits the last sound of a Korean word: 서울이, 도쿄가. */
export function withParticle(word: string, afterConsonant: string, afterVowel: string): string {
  const syllable = word.charCodeAt(word.length - 1) - 0xac00
  const closed = syllable >= 0 && syllable < 11172 && syllable % 28 > 0
  return word + (closed ? afterConsonant : afterVowel)
}

/** The question on the first screen. `null` while the place is being found. */
export function askAbout(location: ResolvedLocation | null): Both {
  if (!location) return ['Can you see the air today?', '오늘, 공기가 보이나요?']
  const city = cityOf(location)
  if (!city) return ['Can you see far from here today?', '오늘, 여기서 멀리 보이나요?']
  const [en, ko] = city
  return [
    `Can you see ${en} today?`,
    // No particle fits a name that is not in Korean letters.
    /[가-힣]$/.test(ko)
      ? `오늘, ${withParticle(ko, '이', '가')} 보이나요?`
      : `오늘 ${ko}, 잘 보이나요?`,
  ]
}
