// The redesigned screens answer every address the former site answered: links
// from search results, posts and old bookmarks must not end on "no such page".
import { describe, expect, it } from 'vitest'
import { routes as currentRoutes } from '../App'
import { LEGACY_REDIRECTS } from '../app/redirects'
import { LEGAL_DOCS } from '../content/legal'
import { RECORD } from './countries/record'
import { currentSiteHref, DOCUMENT_NAMES, href, resolve, SCREEN_PATHS, type Place } from './routes'

const at = (address: string): Place => resolve(new URL(address, 'https://airlens.cloud'))

const EXAMPLES: Record<string, string[]> = {
  ':code': ['KR'],
  ':slug': ['wildfire-smoke-and-heat'],
  ':doc': LEGAL_DOCS.map((doc) => doc.id),
}

/** Real addresses for a route such as `/country/:code`. */
function addressesOf(path: string): string[] {
  const name = path.split('/').find((part) => part.startsWith(':'))
  return name ? EXAMPLES[name].map((value) => path.replace(name, value)) : [path]
}

describe('resolve', () => {
  it('leads every address of the former site to a screen', () => {
    const addresses = currentRoutes.flatMap((route) => addressesOf(route.path))
    expect(addresses.length).toBeGreaterThan(currentRoutes.length)
    for (const address of addresses) {
      const place = at(address)
      const last = place.kind === 'moved' ? at(place.to) : place
      expect(last.kind, address).toBe('screen')
    }
  })

  it('knows every address the former site already forwarded', () => {
    for (const { from, to } of LEGACY_REDIRECTS) {
      expect(at(from), from).toEqual({ kind: 'moved', to })
    }
  })

  it('reads the country and the story out of the address', () => {
    expect(at('/country/KR')).toEqual({ kind: 'screen', screen: 'country', params: { code: 'KR' } })
    expect(at('/news/abc')).toEqual({ kind: 'screen', screen: 'article', params: { slug: 'abc' } })
    expect(at('/trust/')).toMatchObject({ kind: 'screen', screen: 'trust' })
  })

  it('opens the methods at the words for the address of the former glossary', () => {
    expect(at('/glossary')).toEqual({ kind: 'screen', screen: 'methods', params: {}, part: 'terms' })
    expect(at('/methodology')).toEqual({ kind: 'screen', screen: 'methods', params: {} })
  })

  it('opens the stories at those from elsewhere for the address of the former news page', () => {
    expect(at('/dispatch')).toEqual({ kind: 'screen', screen: 'stories', params: {}, part: 'elsewhere' })
    expect(at('/blog')).toEqual({ kind: 'screen', screen: 'stories', params: {} })
  })

  it('opens a document on the screen that says who we are, at the documents', () => {
    expect(at('/legal/terms')).toEqual({
      kind: 'screen',
      screen: 'about',
      params: { doc: 'terms' },
      part: 'docs',
    })
    expect(at('/about')).toEqual({ kind: 'screen', screen: 'about', params: {} })
    // The former site showed the first of them for a name that it does not know.
    expect(at('/legal/nothing')).toEqual({ kind: 'missing' })
    expect(Object.keys(DOCUMENT_NAMES)).toEqual(LEGAL_DOCS.map((doc) => doc.id))
  })

  it('opens the country page for a link to one country', () => {
    expect(at('/insights?country=kr')).toEqual({ kind: 'moved', to: '/country/KR' })
    expect(at('/insights?country=../x')).toMatchObject({ kind: 'screen', screen: 'countries' })
  })

  it('keeps the query and the # when it forwards', () => {
    expect(at('/insights?country=KR&lang=ko#cities')).toEqual({ kind: 'moved', to: '/country/KR?lang=ko#cities' })
    expect(at('/weather?lang=ko')).toEqual({ kind: 'moved', to: '/today?tab=conditions&lang=ko' })
    // The server does this as well, and a very long query must not keep it busy.
    const begun = performance.now()
    at(`/weather?${'a&'.repeat(20_000)}`)
    expect(performance.now() - begun).toBeLessThan(1_000)
    // The part of the page the address moved to beats a # from the old page.
    expect(at('/data-sources#openaq')).toEqual({ kind: 'moved', to: '/trust#sources' })
  })

  it('leads to the documents from where visitors have looked for them', () => {
    expect(at('/privacy?lang=ko')).toEqual({ kind: 'moved', to: '/legal/privacy?lang=ko' })
    expect(at('/terms')).toEqual({ kind: 'moved', to: '/legal/terms' })
  })

  it('stays inside /next while the screens are being built', () => {
    expect(at('/next')).toMatchObject({ kind: 'screen', screen: 'home' })
    expect(at('/next/')).toMatchObject({ kind: 'screen', screen: 'home' })
    expect(at('/next/camera')).toEqual({ kind: 'moved', to: '/next/today' })
    expect(at('/next/faq')).toEqual({ kind: 'moved', to: '/next/about#faq' })
  })

  it('says so when there is no such page', () => {
    for (const address of ['/nowhere', '/next/nowhere', '/nextdoor', '/country/%']) {
      expect(at(address), address).toEqual({ kind: 'missing' })
    }
  })

  it('takes no other words for the code of a country', () => {
    for (const words of ['korea', 'KOR', 'K', 'K1', 'KR%20', 'Account%20locked', '%3Cb%3E']) {
      expect(at(`/country/${words}`), words).toEqual({ kind: 'missing' })
      expect(at(`/insights?country=${words}`), words).toMatchObject({ screen: 'countries' })
    }
    for (const { code } of [...RECORD.countries, { code: 'kr' }]) {
      expect(at(`/country/${code}`), code).toMatchObject({ screen: 'country', params: { code } })
    }
  })
})

describe('links', () => {
  it('point inside /next only from inside /next', () => {
    expect(href('/today', '/next')).toBe('/next/today')
    expect(href('/', '/next/today')).toBe('/next')
    expect(href('/?lang=ko', '/next/today')).toBe('/next?lang=ko')
    expect(href('/today', '/globe')).toBe('/today')
  })

  it('open the same page on the former site', () => {
    expect(currentSiteHref(new URL('https://airlens.cloud/next/country/KR?lang=ko'))).toBe('/country/KR?lang=ko')
    expect(currentSiteHref(new URL('https://airlens.cloud/next'))).toBe('/')
  })

  it('give each menu entry the screen it is named after', () => {
    for (const [screen, path] of Object.entries(SCREEN_PATHS)) {
      expect(at(path), path).toMatchObject({ kind: 'screen', screen })
    }
  })
})
