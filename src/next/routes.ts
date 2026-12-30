/**
 * Addresses of the screens. None of them writes one by hand: every link goes through `href()`.
 *
 * They were built at `/next/…`, next to the former site. functions/_lib/page.ts leads on from
 * there, and where it does not run (`npm run dev`) this table still answers those addresses.
 */
import { LEGACY_REDIRECTS } from '../app/redirects'
import { matchRoute, type Route } from '../app/router'

export type Screen =
  | 'home'
  | 'today'
  | 'map'
  | 'countries'
  | 'country'
  | 'stories'
  | 'story'
  | 'article'
  | 'trust'
  | 'methods'
  | 'about'

/** [English, Korean] — the words the menu, the footer and the tab title use. */
export const SCREEN_NAMES: Record<Screen, [en: string, ko: string]> = {
  home: ['AirLens', 'AirLens'],
  today: ['Today', '오늘'],
  map: ['Map', '지도'],
  countries: ['Countries', '나라별'],
  country: ['Country', '나라'],
  stories: ['Stories', '글'],
  story: ['Story', '글'],
  article: ['Article', '기사'],
  trust: ['Trust', '신뢰'],
  methods: ['Methods', '방법'],
  about: ['Who we are', '소개'],
}

/** The address a menu uses for each screen it can point at. */
export const SCREEN_PATHS = {
  today: '/today',
  map: '/globe',
  countries: '/insights',
  stories: '/blog',
  trust: '/trust',
  methods: '/methodology',
  about: '/about',
} as const satisfies Partial<Record<Screen, string>>

export type DocumentId =
  | 'privacy'
  | 'terms'
  | 'ai-disclaimer'
  | 'aup'
  | 'data-contribution'
  | 'model-card'

/** What stands at /legal/…, and what it is called. */
export const DOCUMENT_NAMES: Record<DocumentId, [en: string, ko: string]> = {
  privacy: ['Privacy', '개인정보'],
  terms: ['Terms', '이용약관'],
  'ai-disclaimer': ['AI disclaimer', 'AI 안내'],
  aup: ['Acceptable use', '이용 규칙'],
  'data-contribution': ['Data contribution', '자료 보내기'],
  'model-card': ['Model card', '모델 카드'],
}

/** What an address leads to. */
export type Place =
  /** `part` is the id of what it opens at, unless a `#` names another. */
  | { kind: 'screen'; screen: Screen; params: Record<string, string>; part?: string }
  | { kind: 'moved'; to: string }
  | { kind: 'missing' }

const screenAt = (path: string, screen: Screen, part?: string): Route<Place> => ({
  path,
  render: (params) => ({ kind: 'screen', screen, params, part }),
})

/** What can be the code of a country (countries/record.ts). */
const CODE = /^[a-z]{2}$/i

const SCREENS: Route<Place>[] = [
  screenAt('/', 'home'),
  screenAt('/today', 'today'),
  screenAt('/globe', 'map'),
  screenAt('/insights', 'countries'),
  {
    path: '/country/:code',
    // Anything else would be on the page as the name of a country.
    render: ({ code }) =>
      CODE.test(code) ? { kind: 'screen', screen: 'country', params: { code } } : { kind: 'missing' },
  },
  screenAt('/blog', 'stories'),
  screenAt('/dispatch', 'stories', 'elsewhere'),
  screenAt('/blog/:slug', 'story'),
  screenAt('/news/:slug', 'article'),
  screenAt('/trust', 'trust'),
  screenAt('/methodology', 'methods'),
  screenAt('/glossary', 'methods', 'terms'),
  screenAt('/about', 'about'),
  ...Object.keys(DOCUMENT_NAMES).map(
    (doc): Route<Place> => ({
      path: `/legal/${doc}`,
      render: () => ({ kind: 'screen', screen: 'about', params: { doc }, part: 'docs' }),
    }),
  ),
]

/** Pages of the former site that became a part of another screen, and two addresses that never
    were: visitors have looked for the documents there. */
const FOLDED = [
  { from: '/data-sources', to: '/trust#sources' },
  { from: '/datasets', to: '/trust#api' },
  { from: '/research', to: '/methodology#papers' },
  { from: '/learn', to: '/methodology#reading' },
  { from: '/faq', to: '/about#faq' },
  { from: '/privacy', to: '/legal/privacy' },
  { from: '/terms', to: '/legal/terms' },
]

const PREVIEW = /^\/next(?=\/|$)/

/** `to` as a link from the page at `from`: kept inside `/next` when it is there. */
export function href(to: string, from: string = window.location.pathname): string {
  if (!PREVIEW.test(from)) return to
  return `/next${to}`.replace(/^\/next\/(?=$|[?#])/, '/next')
}

type Address = Pick<Location, 'pathname' | 'search' | 'hash'>

/** The page that the former site had at this address. */
export function currentSiteHref({ pathname, search, hash }: Address): string {
  return (pathname.replace(PREVIEW, '') || '/') + search + hash
}

/** `to`, carrying over the query and the `#` of the address that led here. */
function moved(to: string, query: URLSearchParams, { pathname, hash }: Address): Place {
  const target = new URL(to, 'https://airlens.cloud')
  // Not `target.searchParams`, which writes the whole address anew with every part.
  const params = new URLSearchParams(target.search)
  const own = new Set(params.keys())
  query.forEach((value, key) => {
    if (!own.has(key)) params.append(key, value)
  })
  target.search = params.toString()
  return {
    kind: 'moved',
    to: href(target.pathname + target.search + (target.hash || hash), pathname),
  }
}

export function resolve(address: Address): Place {
  const path = address.pathname.replace(PREVIEW, '').replace(/\/+$/, '') || '/'
  const query = new URLSearchParams(address.search)

  // Posts, country pages and search results link to one country this way.
  const country = path === '/insights' ? query.get('country') : null
  if (country && CODE.test(country)) {
    query.delete('country')
    return moved(`/country/${country.toUpperCase()}`, query, address)
  }

  const old = [...LEGACY_REDIRECTS, ...FOLDED].find(({ from }) => from === path)
  if (old) return moved(old.to, query, address)

  return matchRoute(path, SCREENS) ?? { kind: 'missing' }
}
