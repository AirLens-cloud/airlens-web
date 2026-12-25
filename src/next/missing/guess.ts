/** Where an address that leads nowhere may have been meant to go. */
import { matchLegacyRedirect } from '../../content/legacyRedirects'
import { CITY_ALIASES } from '../../lib/cityAliases'
import { fold } from '../../lib/fold'
import { RECORD } from '../countries/record'
import { dayOf } from '../lib/askedCity'
import type { Both } from '../lib/lang'
import { cityName, wordsFor } from '../lib/place'
import { DOCUMENT_NAMES, href, SCREEN_NAMES, SCREEN_PATHS, type DocumentId } from '../routes'

/** Of two that fit as well, the first is what the reader would rather see. */
const KINDS = ['city', 'country', 'page'] as const

/** Somewhere to go. */
export interface Way {
  kind: (typeof KINDS)[number]
  to: string
  name: Both
  /** All that it goes by. */
  words: string[]
}

const page = (to: string, name: Both, words: string): Way => ({
  kind: 'page',
  to: href(to),
  name,
  words: [...name, ...words.split(' ')],
})
const screen = (at: keyof typeof SCREEN_PATHS, words: string) =>
  page(SCREEN_PATHS[at], SCREEN_NAMES[at], words)
const legal = (id: DocumentId, words: string) =>
  page(`/legal/${id}`, DOCUMENT_NAMES[id], `${id} ${words}`)

/** The screens, in the order of the menu. */
export const MENU: Way[] = [
  screen('today', 'air quality forecast weather hourly now camera 예보 날씨 시간별'),
  screen('map', 'maps globe earth world city cities wind fires wildfire smoke 지구본 세계 도시 바람 산불'),
  screen('countries', 'country insights ranking analytics averages 나라 국가 순위 연평균'),
  screen('stories', 'story blog news article articles dispatch 뉴스 기사 소식 블로그'),
  screen('trust', 'data sources status 자료 출처'),
  screen('methods', 'method methodology research papers learn 연구 논문'),
  screen('about', 'about contact mail email team company 회사 문의'),
]

export const PAGES: Way[] = [
  ...MENU,
  page('/', ['Home', '처음'], 'index main start airlens 홈 첫화면'),
  page('/trust#api', ['Open API', '공개 API'], 'api datasets developers docs mcp 개발'),
  page('/glossary', ['Glossary', '용어'], 'aqi pm25 pm10 ozone dqss 뜻'),
  page('/methodology#ask', ['Ask a question', '물어보기'], 'ask chat chatbot assistant 채팅 질문'),
  page('/about#faq', ['Questions people ask', '자주 묻는 질문'], 'faq faqs help support 도움말'),
  legal('privacy', 'policy cookies cookie gdpr'),
  legal('terms', 'legal tos'),
  legal('ai-disclaimer', 'disclaimer'),
  legal('aup', 'rules'),
  legal('data-contribution', 'contribute upload submit'),
  legal('model-card', 'models model'),
]

export const PLACES: Way[] = [
  ...Object.entries(CITY_ALIASES).map(
    ([name, others]): Way => ({
      kind: 'city',
      to: dayOf({ name }),
      name: cityName(name),
      words: [name, ...others],
    }),
  ),
  ...RECORD.countries.map(
    ({ code, name }): Way => ({
      kind: 'country',
      to: href(`/country/${code}`),
      name,
      words: [code, ...wordsFor(code)],
    }),
  ),
]

/** "São Paulo" and "sao-paulo" are the same. */
const plain = (text: string) => fold(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** How many letters may be off. Too short a word has too many neighbors. */
const leeway = (word: string) => (word.length < 4 ? 0 : word.length < 8 ? 1 : 2)

/** How many letters are missing, too many, wrong, or have changed places with the next one. */
export function apart(a: string, b: string): number {
  const rows = [...Array(a.length + 1)].map((_, i) => [i])
  for (let j = 1; j <= b.length; j++) {
    rows[0][j] = j
    for (let i = 1; i <= a.length; i++) {
      const same = a[i - 1] === b[j - 1]
      const swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + (same ? 0 : 1),
        swapped ? rows[i - 2][j - 2] + 1 : Infinity,
      )
    }
  }
  return rows[a.length][b.length]
}

/** How far a part of an address is from a name, where it may be meant. */
function offBy(part: string, word: string): number | null {
  // "about-us" is not about the United States.
  const named = word.length > 2 ? ` ${part} `.includes(` ${word} `) : part === word
  if (named) return 0
  const most = Math.min(leeway(part), leeway(word))
  if (Math.abs(part.length - word.length) > most) return null
  // "logo" is one letter from "Togo", and still no slip of the finger.
  if (part.length < 5 && part[0] !== word[0]) return null
  const off = apart(part, word)
  return off > most ? null : off
}

const WORDS = [...PLACES, ...PAGES].flatMap((way) =>
  way.words.map((word) => ({ way, word: plain(word) })),
)

/** What a part of an address names, or all but names. */
function nearest(part: string): Way | undefined {
  const near = WORDS.flatMap(({ way, word }) => {
    const off = offBy(part, word)
    // Papua New Guinea before Guinea.
    return off === null ? [] : [{ way, rank: [off, KINDS.indexOf(way.kind), -word.length] }]
  })
  near.sort(({ rank: a }, { rank: b }) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
  return near[0]?.way
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text // A link that was cut can end in half a letter.
  }
}

/** The parts of an address, in words. */
const partsOf = (path: string) =>
  path
    .split('/')
    .map((part) => plain(decode(part).replace(/\.(html?|php|aspx?)$/, '')))
    .filter(Boolean)

/** By itself this is a country. Next to anything else it is a word or a language: "/about/us"
    and "/de/today" are about neither the United States nor Germany. */
const CODE = /^[a-z]{2}$/

/** These have the name of a country in theirs, and are not in it. */
const ELSEWHERE = /\b(northern ireland|inner mongolia|new (england|mexico))\b/

const ACCOUNT = /\b(log ?in|sign ?(in|up)|auth|account|profile|password|register|admin)\b/

/** `account` for what would need one. `gone` says that we had a page there. */
export function guess(path: string): { way: Way; gone: boolean } | 'account' | null {
  const old = matchLegacyRedirect(path)
  const parts = partsOf(old?.target ?? path)
  if (parts.some((part) => ACCOUNT.test(part))) return 'account'
  const ways = parts
    .filter((part) => !ELSEWHERE.test(part) && (parts.length === 1 || !CODE.test(part)))
    .map(nearest)
  for (const kind of KINDS) {
    const way = ways.find((one) => one?.kind === kind)
    if (way) return { way, gone: old !== undefined }
  }
  return null
}

/** What is no letter, and the letters that nobody sees: some are blanks. */
const UNREADABLE = /[^\p{L}\p{M}\p{N}]|\p{Default_Ignorable_Code_Point}/gu

/** An address as a reader may have typed it: in letters of any script. What only looks like one,
    or like nothing at all, stays in its code. */
export function readable(path: string): string {
  const text = path.replace(/(%[0-9a-f]{2})+/gi, (codes) => {
    const read = decode(codes)
    return read === codes ? codes : read.replace(UNREADABLE, encodeURIComponent)
  })
  const letters = [...text]
  return letters.length > 60 ? `${letters.slice(0, 59).join('')}…` : text
}
