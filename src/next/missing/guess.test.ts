import { describe, expect, it } from 'vitest'
import { LEGACY_REDIRECTS } from '../../content/legacyRedirects'
import { CITY_ALIASES } from '../../lib/cityAliases'
import { lostLinks } from '../about/leads'
import { RECORD } from '../countries/record'
import { dayOf } from '../lib/askedCity'
import { SCREEN_PATHS } from '../routes'
import { apart, guess, MENU, PAGES, PLACES, readable } from './guess'

/** Where the address may have been meant to go. */
const meant = (path: string) => {
  const found = guess(path)
  return found && found !== 'account' ? found.way.to : found
}
const city = (name: string) => dayOf({ name })

describe('where an address may have been meant to go', () => {
  it.each([
    // Letters that are missing, too many, wrong or in the wrong order.
    ['/today/soeul', city('Seoul')],
    ['/tody', '/today'],
    ['/golbe', '/globe'],
    ['/contries', '/insights'],
    ['/methodolgy', '/methodology'],
    ['/trsut', '/trust'],
    ['/glosary', '/glossary'],
    ['/flossary', '/glossary'],
    ['/metodolgy', '/methodology'],
    ['/soeul.html', city('Seoul')],
    // Other names for what we have.
    ['/about-us', '/about'],
    ['/contact', '/about'],
    ['/home', '/'],
    ['/index.html', '/'],
    ['/api/v1', '/trust#api'],
    ['/docs', '/trust#api'],
    ['/help', '/about#faq'],
    ['/faqs', '/about#faq'],
    ['/cities', '/globe'],
    ['/chat', '/methodology#ask'],
    ['/privacy-policy', '/legal/privacy'],
    ['/terms-of-service', '/legal/terms'],
    ['/pm2.5', '/glossary'],
    ['/wildfire', '/globe'],
    ['/air-quality', '/today'],
    // The part that says most: a city before a country, and a country before a screen.
    ['/map/seoul', city('Seoul')],
    ['/usa/new-york', city('New York')],
    ['/mexico-city', city('Mexico City')],
    ['/kuwait-city', '/country/KW'],
    ['/insights/mexico', '/country/MX'],
    ['/air-quality/delhi', city('Delhi')],
    // The longer name, where one holds another.
    ['/papua-new-guinea', '/country/PG'],
    ['/guinea-bissau', '/country/GW'],
    ['/south-korea', '/country/KR'],
    // What people call a country, whatever a browser does.
    ['/usa', '/country/US'],
    ['/england', '/country/GB'],
    ['/turkey', '/country/TR'],
    // The codes of countries, but only by themselves: next to a name they are words or languages.
    ['/kr', '/country/KR'],
    ['/about/us', '/about'],
    ['/de/today', '/today'],
    ['/ja/tokyo', city('Tokyo')],
    ['/%EC%98%A4%EB%8A%98/%EC%84%9C%EC%9A%B8', city('Seoul')],
    // "서울-날씨": a name of two letters is a whole one in Korean.
    ['/%EC%84%9C%EC%9A%B8-%EB%82%A0%EC%94%A8', city('Seoul')],
    // As people write them in other scripts, and with accents or without.
    ['/%EC%84%9C%EC%9A%B8', city('Seoul')],
    ['/%EB%8C%80%ED%95%9C%EB%AF%BC%EA%B5%AD', '/country/KR'],
    ['/%EB%82%A0%EC%94%A8', '/today'],
    ['/sao-paulo', city('São Paulo')],
    ['/cote-divoire', '/country/CI'],
  ])('%s: %s', (path, to) => expect(meant(path)).toBe(to))

  it.each([
    '/xyz', '/test', '/task', '/search', '/en', '/pricing', '/2026/12/25/some-title', '/%E0%A4%A',
    '/logo', '/some', '/no/such/thing', '/is/there', '/northern-ireland', '/new-mexico',
    '/', '',
  ])('makes nothing up for "%s"', (path) => expect(guess(path)).toBeNull())

  it.each(['/login', '/wp-login.php', '/sign-up', '/account/settings', '/admin'])(
    'knows that %s is about an account',
    (path) => expect(guess(path)).toBe('account'),
  )

  it('knows the pages that we had', () => {
    expect(LEGACY_REDIRECTS.length).toBeGreaterThan(3)
    for (const { path, kind, target } of LEGACY_REDIRECTS) {
      const found = guess(path)
      if (kind === 'explain') expect(found, path).toBe('account')
      else expect(found, path).toMatchObject({ way: { to: target }, gone: true })
    }
    expect(guess('/tody')).toMatchObject({ gone: false })
  })
})

describe('the places and pages to choose from', () => {
  it('are all there is: the screens of the menu first', () => {
    const { today, map, countries, stories, trust, methods, about } = SCREEN_PATHS
    expect(PAGES.slice(0, MENU.length)).toEqual(MENU)
    expect(MENU.map(({ to }) => to)).toEqual([
      today, map, countries, stories, trust, methods, about,
    ])
    expect(PLACES).toHaveLength(Object.keys(CITY_ALIASES).length + RECORD.countries.length)
    const all = [...PAGES, ...PLACES].map(({ to }) => to)
    expect(new Set(all).size).toBe(all.length)
  })

  it('lead to a screen each, or to a part of one', () => {
    const links = document.createElement('p')
    for (const { to, name } of [...PAGES, ...PLACES]) {
      links.append(Object.assign(document.createElement('a'), { href: to }))
      expect(name.every(Boolean), to).toBe(true)
    }
    expect(links.children.length).toBeGreaterThan(250)
    expect(lostLinks(links)).toEqual([])
  })

  it('are each found by their own name', () => {
    // A city goes before the country that is named after it, as Congo - Kinshasa is.
    const cities = PLACES.filter(({ kind }) => kind === 'city').flatMap(({ words }) => words)
    for (const { to, name, kind } of PLACES) {
      const found = meant(`/${encodeURIComponent(name[0])}`)
      if (kind === 'country' && cities.some((city) => name[0].includes(city))) {
        expect(found, name[0]).toMatch(/^\/today\?city=/)
      } else expect(found, name[0]).toBe(to)
    }
  })
})

it('counts how many letters two words are apart', () => {
  const tried = [
    ['seoul', 'seoul'], ['soeul', 'seoul'], ['tokio', 'tokyo'], ['paris', 'pari'], ['oslo', 'osloo'],
    ['kitten', 'sitting'], ['', 'abc'], ['abc', ''],
  ]
  expect(tried.map(([a, b]) => apart(a, b))).toEqual([0, 1, 1, 1, 1, 3, 3, 3])
})

describe('an address to read', () => {
  it.each([
    ['/today/soeul', '/today/soeul'],
    ['/%EC%84%9C%EC%9A%B8', '/서울'],
    ['/s%C3%A3o-paulo', '/são-paulo'],
    ['/%E0%A4%A6%E0%A4%BF%E0%A4%B2%E0%A5%8D%E0%A4%B2%E0%A5%80', '/दिल्ली'],
    // What would look like something else, or like nothing, stays in its code.
    ['/a%20b%2Fc%3F', '/a%20b%2Fc%3F'],
    ['/%E2%80%AEcod.exe', '/%E2%80%AEcod.exe'],
    // Letters, by Unicode, that nobody sees.
    ['/a%E3%85%A4b%EF%BE%A0c%EF%B8%8F', '/a%E3%85%A4b%EF%BE%A0c%EF%B8%8F'],
    ['/100%25', '/100%25'],
    ['/%EC%84%9C%20%EC%9A%B8', '/서%20울'],
    // Cut in half a letter, or no code at all.
    ['/%EC%84', '/%EC%84'],
    ['/100%', '/100%'],
  ])('%s is %s', (path, read) => expect(readable(path)).toBe(read))

  it('is cut where it is too long', () => {
    expect(readable(`/${'a'.repeat(59)}`)).toBe(`/${'a'.repeat(59)}`)
    expect(readable(`/${'%EC%84%9C'.repeat(200)}`)).toBe(`/${'서'.repeat(58)}…`)
  })
})
