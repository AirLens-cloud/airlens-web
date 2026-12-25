/**
 * What a page is called: by the tab, a search result and a shared link, and at its head. The
 * screens say it, and the server writes it into the page (plain/pages.ts): a search engine that
 * runs our scripts reads both.
 */
import type { Both } from './lib/lang'
import type { Screen } from './routes'

/** What stands at the head of a page. */
export const HEADS = {
  map: ['How much ground can you see?', '땅이 얼마나 보이나요?'],
  stories: ['What the numbers leave out', '숫자가 빠뜨린 이야기'],
  noStory: ['There is no story at this address', '이 주소에는 글이 없습니다'],
  noArticle: ['This article is not on our list', '목록에 없는 기사입니다'],
  // Until the two have come.
  trust: ['How far do two models agree?', '두 모델은 얼마나 맞아떨어질까요?'],
  methods: ['How a number becomes a view', '숫자가 풍경이 되기까지'],
  about: [
    'We show you the air, and say when we can’t',
    '공기를 보여 드리고, 모르면 모른다고 합니다',
  ],
  missing: ['There is no page here', '이 주소에는 페이지가 없습니다'],
} satisfies Record<string, Both>

/** Of the screens that are always about the same. The others say what they are about. */
export const TITLES: Partial<Record<Screen | 'missing', Both>> = {
  home: ['AirLens: PM2.5 where you are', 'AirLens: 지금 있는 곳의 초미세먼지'],
  map: ['PM2.5 map of the world', '세계 초미세먼지 지도'],
  countries: ['PM2.5 by country, year by year', '나라별 초미세먼지 연평균'],
  stories: ['Stories about the air', '공기에 대한 글'],
  trust: [
    'Where the values come from, and how far to trust them',
    '값은 어디서 오고 얼마나 믿을 수 있나',
  ],
  methods: ['How a PM2.5 value becomes a view', '초미세먼지 값이 풍경이 되기까지'],
  missing: HEADS.missing,
}

export const writeDayHead = (city?: Both): Both =>
  city ? [`${city[0]} today`, `오늘의 ${city[1]}`] : ['The air today', '오늘의 공기']

/** With a city only where someone has asked for that one. */
export const writeDayTitle = (city?: Both | null): Both =>
  city
    ? [`PM2.5 in ${city[0]} today`, `오늘 ${city[1]} 초미세먼지`]
    : ['PM2.5 today, hour by hour', '오늘의 초미세먼지, 시간마다']

/** `from` is the first year that we have. */
export const writeYearsTitle = ([en, ko]: Both, from: number): Both => [
  `PM2.5 in ${en}, year by year since ${from}`,
  `${ko} 초미세먼지 연평균, ${from}년부터`,
]

/** With the name of the site, unless it begins with that. */
export const withSite = (title: string): string =>
  title.startsWith('AirLens') ? title : `${title} · AirLens`
