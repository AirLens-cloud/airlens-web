/**
 * Every page in plain words, for search engines, shared links and browsers without scripts. The
 * server puts them into the start page (functions/_lib/page.ts), and the screen then takes their
 * place. The sentences and the numbers are those of the screens.
 */
import { annualPm25Standard } from '../../content/annualPm25Standards'
import { officialAnnualPm25 } from '../../content/officialAnnualPm25'
import { CITY_ALIASES } from '../../lib/cityAliases'
import { newsExcerpt } from '../../lib/content/newsExcerpt'
import { CANONICAL_ORIGIN } from '../../lib/seo/jsonld'
import type { BlogPost, BlogPostSummary } from '../../types/blog'
import type { NewsArticle } from '../../types/news'
import { QUESTIONS } from '../about/asked'
import { MODELS } from '../about/models'
import { DOCS, writeState } from '../about/texts'
import {
  latest,
  RECORD,
  SOURCE,
  writeAgainst,
  writeAverage,
  writeIntro,
  writeMet,
} from '../countries/record'
import {
  marksOf,
  writeCourse,
  writeNote,
  writeSince,
  writeWithin,
  yearsOf,
} from '../countries/years'
import {
  daysIn,
  inLang,
  langOf,
  newsroomOf,
  NO_VERSION,
  NOT_KEPT,
  NOT_OURS,
  toHeadline,
} from '../lib/feeds'
import { isWeb } from '../lib/isWeb'
import type { Both, Lang } from '../lib/lang'
import { askAbout, cityName, fullCountryName, isNamed, slugOf } from '../lib/place'
import { WORDS } from '../methods/glossary'
import { KINDS, NOTES, WAYS } from '../methods/kinds'
import {
  DOCUMENT_NAMES,
  href,
  SCREEN_NAMES,
  SCREEN_PATHS,
  type DocumentId,
  type Place,
  type Screen,
} from '../routes'
import { langsOf, readingOf } from '../story/text'
import { HEADS, TITLES, writeDayHead, writeDayTitle, writeYearsTitle } from '../titles'
import { API, API_SPEC, PATHS } from '../trust/api'
import { html, marked, type Link, type Piece } from './html'

/** What the server has read for a page. `null` is not there, and `undefined` did not come. */
export interface Found {
  story?: BlogPost | null
  stories?: BlogPostSummary[]
  article?: NewsArticle | null
  articles?: NewsArticle[]
}

export interface Asked extends Found {
  lang: Lang
  /** The path that was asked for. Under /next, all links stay there. */
  path: string
  /** As in /today?city=seoul. */
  city?: string | null
}

type Menu = keyof typeof SCREEN_PATHS

interface Page {
  title: string
  /** For the line below the title in a search result, and in a shared link. */
  about: string
  words: Piece
  /** Its address. Others can lead to it as well. */
  path: string
  /** What names it in a shared link, if that is not all in `path`. */
  query?: string
  /** The languages that it is written in, if it is not in both. */
  langs?: Lang[]
  /** The page that it lies under, besides the first one. */
  under?: Menu
  /** There is no such page. */
  gone?: true
  /** It is not for search results: the words on it are not ours, or there are none. */
  unlisted?: boolean
  /** What it is in the terms of schema.org. */
  fact?: Record<string, unknown>
}

export interface Plain extends Pick<Page, 'title' | 'about'> {
  gone: boolean
  /** Search engines may list it. */
  listed: boolean
  isArticle: boolean
  /** Where it is to be listed, the same page in each language, and what a shared link leads to. */
  url: string
  others: [lang: string, url: string][]
  shared: string
  facts: Record<string, unknown>[]
  body: string
}

const BOTH: Lang[] = ['en', 'ko']

/** The languages of a document. Only the model card is in Korean so far. */
const written = (doc: DocumentId) => (DOCS[doc].parts.length > 0 ? BOTH.slice(0, 1) : BOTH)

/** What a page is written with. */
interface Say {
  lang: Lang
  t: (en: string, ko: string) => string
  a: Link
}

/** The address of a page in a language. English has the plain one. */
function inLanguage(to: string, lang: Lang): string {
  const url = new URL(to, CANONICAL_ORIGIN)
  if (lang !== 'en') url.searchParams.set('lang', lang)
  // Two slashes would lead to another site, and `/..//` is only now that.
  return url.pathname.replace(/^\/+/, '/') + url.search + url.hash
}

/** Where a page is listed in each of its languages, and what each of them says of the others. */
export function listingOf(path: string, langs = BOTH) {
  const [en, ko] = BOTH.map((lang) => CANONICAL_ORIGIN + inLanguage(path, lang))
  const others: Plain['others'] = [['en', en], ['ko', ko], ['x-default', en]]
  return {
    urls: langs.map((lang) => (lang === 'en' ? en : ko)),
    others: langs.length < 2 ? [] : others,
  }
}

/** Every page that search engines may list. For the stories, the feed has to be read first. */
export const allPages = (
  posts: BlogPost[],
): { path: string; langs?: Lang[]; changed?: string | null }[] => [
  ...['/', ...Object.values(SCREEN_PATHS)].map((path) => ({ path })),
  ...DOCUMENTS.map((doc) => ({ path: `/legal/${doc}`, langs: written(doc), changed: DOCS[doc].changed })),
  ...RECORD.countries.map(({ code }) => ({ path: `/country/${code}` })),
  ...posts.map((post) => ({ path: `/blog/${post.slug}`, langs: langsOf(post), changed: post.publishedAt })),
]

const sayIn = (lang: Lang, path: string): Say => ({
  lang,
  t: (en, ko) => (lang === 'ko' ? ko : en),
  a(to, name) {
    // A browser reads a backslash as a slash, and two of them lead to another site.
    const ours = /^\/(?![/\\])/.test(to)
    if (!ours && !to.startsWith('mailto:') && !isWeb(to)) return name
    return html`<a href="${ours ? inLanguage(href(to, path), lang) : to}">${name}</a>`
  },
})

const ABOUT: Record<Menu | 'home', Both> = {
  home: [
    'See how far the haze lets you see where you are. We draw the view from the newest PM2.5 value, and say where that came from and how old it is.',
    '지금 있는 곳이 얼마나 뿌연지 풍경으로 보여 드립니다. 가장 새 초미세먼지(PM2.5) 값으로 그리고, 그 값이 어디서 왔고 얼마나 오래됐는지 함께 적습니다.',
  ],
  today: [
    'The next 24 hours of PM2.5 in your city, as one view cut into hours. With what two models and the ground stations say now, and what it means for going out.',
    '앞으로 24시간 동안 내 도시의 초미세먼지(PM2.5)를 한 시간에 한 칸씩 풍경으로 보여 드립니다. 두 모델과 관측 지점의 지금 값, 밖에 나갈 때의 조언도 있습니다.',
  ],
  map: [
    'PM2.5 all over the world, every three hours from yesterday to tomorrow. The higher it is, the less of the ground you see. With the wind, fires, and cities from the clearest to the haziest.',
    '전 세계의 초미세먼지(PM2.5)를 어제부터 내일까지 세 시간마다 보여 드립니다. 값이 높을수록 땅이 뿌옇게 가려집니다. 바람과 불, 맑은 차례로 늘어놓은 도시도 있습니다.',
  ],
  countries: [
    `Yearly averages of PM2.5 in ${RECORD.countries.length} countries, from ${RECORD.from} to ${RECORD.to}, next to the WHO guideline.`,
    `${RECORD.countries.length}개국의 초미세먼지(PM2.5) 연평균을 ${RECORD.from}년부터 ${RECORD.to}년까지 WHO 권고와 나란히 보여 드립니다.`,
  ],
  stories: [
    'Short pieces about the air, written by AI from the sources that they link to, and what other newsrooms write about the environment.',
    '공기에 대한 짧은 글과 다른 매체의 환경 소식입니다. 글은 AI가 쓰고, 바탕이 된 자료를 함께 겁니다.',
  ],
  trust: [
    'Every source that we draw from: who makes it, how old it is, what it cannot tell and its license. And how far two models agree, city by city.',
    '저희가 쓰는 자료마다 누가 만들고, 얼마나 오래됐고, 무엇을 알려 주지 못하고, 이용 조건이 무엇인지 적었습니다. 두 모델이 도시마다 얼마나 맞아떨어지는지도 보여 드립니다.',
  ],
  methods: [
    'Where a PM2.5 value comes from and what it leaves out, step by step. What the words on our pages mean, and the papers that we have read.',
    '초미세먼지(PM2.5) 값이 어디서 오고 무엇을 빠뜨리는지 차례로 보여 드립니다. 화면에 나오는 말의 뜻과 저희가 읽은 논문도 있습니다.',
  ],
  about: [
    'What we can tell you about the air and what we cannot, what works today and what is not finished yet, and answers to what people ask.',
    '공기에 대해 알려 드릴 수 있는 것과 없는 것, 지금 되는 것과 아직 안 된 것, 자주 묻는 질문의 답입니다.',
  ],
}

const MENU = Object.keys(SCREEN_PATHS) as Menu[]
const DOCUMENTS = Object.keys(DOCUMENT_NAMES) as DocumentId[]

/** A screen that is always about the same. */
const screen =
  (name: Menu | 'home', head: Both, words: (say: Say) => Piece = () => null) =>
  (say: Say): Page => {
    const about = say.t(...ABOUT[name])
    return {
      title: say.t(...(TITLES[name] ?? SCREEN_NAMES[name])),
      about,
      path: name === 'home' ? '/' : SCREEN_PATHS[name],
      words: html`<h1>${say.t(...head)}</h1><p>${about}</p>${words(say)}`,
    }
  }

/** One that names something that there is not, or that did not come. */
const without = (title: string, path: string, about = title, gone?: true): Page => ({
  title,
  about,
  path,
  words: html`<h1>${title}</h1>${about !== title && html`<p>${about}</p>`}`,
  gone,
})

const US = { '@id': `${CANONICAL_ORIGIN}/#organization` }

/** Yearly averages, as search engines for data look for them. */
const dataset = (name: string, description: string, from: number, to: number, more: object) => ({
  '@type': 'Dataset',
  name,
  description,
  temporalCoverage: `${from}/${to}`,
  variableMeasured: 'Yearly average of PM2.5 (µg/m³)',
  isAccessibleForFree: true,
  ...more,
})
const ESTIMATED = {
  creator: { '@type': 'Organization', name: 'Washington University in St. Louis' },
  isBasedOn: SOURCE.url,
  license: 'https://creativecommons.org/licenses/by/4.0/',
}

function country({ t, a }: Say, code: string): Page {
  const name = fullCountryName(code)
  const path = `/country/${code}`
  const found = RECORD.countries.find((one) => one.code === code)
  if (!found) {
    const about = t('We have no yearly averages of it.', '이 나라의 연평균 자료가 없습니다.')
    return without(t(...name), path, about, true)
  }
  const years = yearsOf(found, RECORD.from)
  const [first, last] = [years[0], years[years.length - 1]]
  const standard = annualPm25Standard(code)
  const limits = marksOf(standard).map(({ pm25 }) => pm25)
  const write = (pm25: number) => writeAverage(pm25, limits)
  const course = t(...writeCourse(years, write))
  const within = writeWithin(last.pm25, standard)
  const official = officialAnnualPm25(code)
  const title = t(...writeYearsTitle(name, first.year))
  const sources = [
    official && a(official.sourceUrl, t(official.sourceName, official.sourceNameKo)),
    a(SOURCE.url, SOURCE.name),
    standard && a(standard.url, standard.law),
  ].filter(Boolean)
  return {
    title,
    about: course,
    path,
    under: 'countries',
    words: html`<h1>${t(...writeSince(name, years))}</h1>
<p>${course}</p>
<p>${t(...writeAgainst(last.pm25))}. ${within && `${t(...within)}.`}</p>
<table><tr><th>${t('Year', '연도')}</th><th>PM2.5 (µg/m³)</th><th></th></tr>${years.map((year) => {
      const note = writeNote(year, write)
      return html`
<tr><td>${year.year}</td><td>${write(year.pm25)}</td><td>${note && t(...note)}</td></tr>`
    })}</table>
<ul>${sources.map((source) => html`<li>${source}</li>`)}</ul>`,
    fact: dataset(title, course, first.year, last.year, {
      spatialCoverage: name[0],
      ...(official
        ? {
            creator: { '@type': 'Organization', name: official.sourceName },
            isBasedOn: official.sourceUrl,
          }
        : ESTIMATED),
    }),
  }
}

function document({ t, a, lang }: Say, doc: DocumentId): Page {
  const { about, changed, parts } = DOCS[doc]
  const title = t(...DOCUMENT_NAMES[doc])
  const day = daysIn(lang)(Date.parse(changed))
  return {
    title,
    about: t(...about),
    path: `/legal/${doc}`,
    langs: written(doc),
    under: 'about',
    words: html`<h1>${title}</h1>
<p>${t(...about)}</p>
<p>${t(...writeState(day, parts.length > 0))}</p>${parts.map(
      ([name, text]) => html`
<h2>${t(...name)}</h2>
<div lang="en">${marked(text, a)}</div>`,
    )}${
      doc === 'model-card' &&
      MODELS.map(
        ({ name, runs, learned, wrong }) => html`
<h2>${t(...name)}</h2>
<p>${t(...runs)}. ${t(...learned)} ${t(...wrong)}</p>`,
      )
    }`,
  }
}

function story({ t, a, lang }: Say, slug: string, { story: post }: Found): Page {
  const path = `/blog/${slug}`
  if (post === null) {
    return without(t(...HEADS.noStory), path, undefined, true)
  }
  if (!post) return without(t('Story', '글'), path)
  const { lang: own, title, about: written, publishedMs, byAi, parts, sources } = readingOf(post, lang)
  // The feed has one that it cut out of the text, in the first language that this has.
  const begins = post.bodyLang === own ? post.dek : null
  const about = written ?? begins ?? title
  // None while its text is still to come.
  const langs = langsOf(post)
  return {
    title,
    about,
    path,
    langs: langs.length > 0 ? langs : undefined,
    unlisted: langs.length === 0,
    under: 'stories',
    words: html`${own !== lang && html`<p>${t(...NO_VERSION)}</p>`}
<article lang="${own}"><h1>${title}</h1>${written && html`<p>${written}</p>`}
<p>${!Number.isNaN(publishedMs) && `${daysIn(own)(publishedMs)}. `}${
      byAi && (own === 'ko' ? 'AI가 썼습니다.' : 'Written by AI.')
    }</p>${parts.map(({ heading, text }) => [heading && html`<h2>${heading}</h2>`, marked(text, a)])}
<ul>${sources.map(({ name, to }) => html`<li>${a(to, name)}</li>`)}</ul></article>`,
    fact: {
      '@type': 'BlogPosting',
      headline: title,
      description: about,
      inLanguage: own,
      datePublished: post.publishedAt ?? undefined,
      author: US,
      publisher: US,
      citation: sources.map(({ to }) => to).filter(isWeb),
    },
  }
}

/** One of another newsroom: how it begins, and the way there. */
function article({ t, a, lang }: Say, slug: string, { article: found }: Found): Page {
  const path = `/news/${slug}`
  if (found === null) {
    return without(t(...HEADS.noArticle), path, t(...NOT_KEPT), true)
  }
  if (!found) return { ...without(t('Article', '기사'), path), unlisted: true }
  const { title, articleUrl: url, countryCode: code } = found
  const newsroom = newsroomOf(found)
  const begins = newsExcerpt(found.summaryEn, found.summaryKo, found.summary)
  const day = Date.parse(found.publishedAt ?? '')
  const by = [newsroom, !Number.isNaN(day) && daysIn(lang)(day)].filter(Boolean).join(', ')
  return {
    title,
    about: begins ?? title,
    path,
    unlisted: true,
    under: 'stories',
    words: html`<article><h1 lang="${langOf(title)}">${title}</h1>
<p>${by}</p>
<p lang="${langOf(begins ?? '')}">${begins}</p>
<p>${t(...NOT_OURS)}</p>
<p>${isWeb(url) && a(url, t(`Read it at ${newsroom}`, `${newsroom}에서 읽기`))}</p>${
      code &&
      isNamed(code, `${title} ${begins ?? ''}`) &&
      html`
<p>${a(`/country/${code}`, t(...fullCountryName(code)))}</p>`
    }</article>`,
  }
}

/** The city that an address names, if it is one that we have a name for. */
function cityAt(slug: string | null | undefined): Both | undefined {
  const asked = slug && slugOf(slug)
  const name = asked && Object.keys(CITY_ALIASES).find((one) => slugOf(one) === asked)
  return name ? cityName(name) : undefined
}

const PAGES: Record<
  Screen | 'missing',
  (say: Say, params: Record<string, string>, asked: Asked) => Page
> = {
  home: screen('home', askAbout(null)[0], ({ t, a }) =>
    html`<ul>${MENU.map(
      (name) => html`
<li>${a(SCREEN_PATHS[name], t(...SCREEN_NAMES[name]))}: ${t(...ABOUT[name])}</li>`,
    )}</ul>`,
  ),

  today(say, _params, { city: slug }) {
    const { t } = say
    const city = cityAt(slug)
    return {
      ...screen('today', writeDayHead(city))(say),
      title: t(...writeDayTitle(city)),
      query: city && `?city=${slugOf(city[0])}`,
    }
  },

  map: screen('map', HEADS.map),

  countries(say) {
    const page = screen('countries', writeMet(RECORD), ({ t, a }) => [
      html`<p>${t(...writeIntro(RECORD))}</p>
<ol>${RECORD.countries.map(
        (one) => html`
<li>${a(`/country/${one.code}`, t(...one.name))} ${writeAverage(latest(one))}</li>`,
      )}</ol>
<p>${a(SOURCE.url, SOURCE.name)}</p>`,
    ])(say)
    return { ...page, fact: dataset(page.title, page.about, RECORD.from, RECORD.to, ESTIMATED) }
  },

  country: (say, { code }) => country(say, code.toUpperCase()),

  stories: (say, _params, { stories = [], articles = [] }) =>
    screen('stories', HEADS.stories, ({ t, a, lang }) => {
      const write = daysIn(lang)
      const ours = stories.flatMap((post) => inLang(post, lang))
      const others = articles.flatMap(toHeadline).filter(({ aboutAir }) => aboutAir)
      return [
        html`<ul>${ours.map(
          ({ slug, heading, about }) => html`
<li>${a(`/blog/${slug}`, heading)}${about && `: ${about}`}</li>`,
        )}</ul>
<h2>${t('From other newsrooms', '다른 매체의 소식')}</h2>
<ul>${others.slice(0, 30).map(
          ({ title, url, newsroom, publishedMs }) => html`
<li>${a(url, title)}, ${newsroom}, ${write(publishedMs)}</li>`,
        )}</ul>`,
      ]
    })(say),

  story: (say, { slug }, found) => story(say, slug, found),
  article: (say, { slug }, found) => article(say, slug, found),

  trust: screen(
    'trust',
    HEADS.trust,
    ({ t, a }) =>
      html`<p id="sources">${t(
        'We draw from NOAA GEFS-Aerosols and GFS, Copernicus CAMS (through Open-Meteo), Open-Meteo, AirKorea (through OpenAQ), WashU SatPM and NASA FIRMS. The two models of PM2.5 stand next to each other: we never average them.',
        'NOAA GEFS-Aerosols와 GFS, 코페르니쿠스 CAMS(Open-Meteo 경유), Open-Meteo, 에어코리아(OpenAQ 경유), WashU SatPM, NASA FIRMS의 자료를 씁니다. PM2.5의 두 모델은 나란히 보여 드리고 평균 내지 않습니다.',
      )}</p>
<h2 id="api">${t(...API)}</h2>
<dl>${PATHS.map(
        ([path, what]) => html`
<dt>${path}</dt><dd>${t(...what)}</dd>`,
      )}</dl>
<p>${a(API_SPEC, t('The API spec', 'API 규격'))}</p>`,
  ),

  methods: screen(
    'methods',
    HEADS.methods,
    ({ t }) => [
      html`
<h2 id="nature-overview">${t(...WAYS[0])}</h2>
<dl>${KINDS.map(
        ({ id, name, what, short }) => html`
<dt id="${id}">${t(...name)}</dt><dd>${t(...what)} ${t(...short)}</dd>`,
      )}</dl>
<h2 id="reading">${t('Reading a value', '값을 읽을 때')}</h2>
<dl>${NOTES.map(
        ({ id, name, text, short }) => html`
<dt id="${id}">${t(...name)}</dt><dd>${t(...text)} ${t(...short)}</dd>`,
      )}</dl>`,
      WORDS.map(
        ([group, terms]) => html`
<h2>${t(...group)}</h2>
<dl>${terms.map(
          ({ id, name, means }) => html`
<dt${id && html` id="${id}"`}>${t(...name)}</dt><dd>${t(...means)}</dd>`,
        )}</dl>`,
      ),
    ],
  ),

  about(say, { doc }) {
    if (doc) return document(say, doc as DocumentId)
    const { t } = say
    return {
      ...screen(
        'about',
        HEADS.about,
        ({ a }) => [
          html`
<h2 id="faq">${t('Questions people ask', '자주 묻는 질문')}</h2>`,
          QUESTIONS.map(
            ({ ask, answer, ways }) => html`
<h3>${t(...ask)}</h3>
<p>${t(...answer)}${ways.map(([to, name]) => [' ', a(to, t(...name))])}</p>`,
          ),
        ],
      )(say),
      fact: {
        '@type': 'FAQPage',
        mainEntity: QUESTIONS.map(({ ask, answer }) => ({
          '@type': 'Question',
          name: t(...ask),
          acceptedAnswer: { '@type': 'Answer', text: t(...answer) },
        })),
      },
    }
  },

  missing: ({ t }) => without(t(...HEADS.missing), '', undefined, true),
}

export function plainOf(place: Exclude<Place, { kind: 'moved' }>, asked: Asked): Plain {
  const { lang, path: from } = asked
  const say = sayIn(lang, from)
  const { t, a } = say
  const [name, params] = place.kind === 'screen' ? [place.screen, place.params] : ['missing' as const, {}]
  const page = PAGES[name](say, params, asked)

  const { title, about, words, under, gone = false, unlisted, fact } = page
  const langs = page.langs ?? BOTH
  const own = langs.includes(lang) ? lang : langs[0]
  const at = (to: string, one = own) => CANONICAL_ORIGIN + inLanguage(href(to, from), one)
  const url = gone ? CANONICAL_ORIGIN + from : at(page.path)
  const above: [name: string, to: string][] = [
    ['AirLens', '/'],
    ...(under ? [[t(...SCREEN_NAMES[under]), SCREEN_PATHS[under]] as [string, string]] : []),
  ]

  return {
    title,
    about,
    gone,
    // Under /next it is a preview: the pages of the current site are the ones to list.
    listed: !gone && !unlisted && !/^\/next(?=\/|$)/.test(from),
    isArticle: name === 'story' && !gone,
    url,
    others: gone ? [] : listingOf(href(page.path, from), langs).others,
    shared: gone ? url : at(page.path + (page.query ?? '')),
    facts: gone
      ? []
      : [
          fact && { url, ...fact },
          name !== 'home' && {
            '@type': 'BreadcrumbList',
            itemListElement: [...above, [title, page.path]].map(([name, to], i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name,
              // Its name is in the language of the reader, and only the page itself is in its own.
              item: at(to, i < above.length ? lang : own),
            })),
          },
        ].flatMap((one) => (one ? [{ '@context': 'https://schema.org', ...one }] : [])),
    body: html`<div class="nx-plain">${words}
<nav>${[
      ...above,
      ...MENU.map((one) => [t(...SCREEN_NAMES[one]), SCREEN_PATHS[one]]),
      ...DOCUMENTS.map((one) => [t(...DOCUMENT_NAMES[one]), `/legal/${one}`]),
    ]
      .filter(([, to], i, all) => all.findIndex(([, one]) => one === to) === i)
      .map(([name, to]) => [a(to, name), ' '])}</nav></div>`.text,
  }
}
