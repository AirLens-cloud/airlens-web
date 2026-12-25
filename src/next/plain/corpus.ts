/**
 * What the assistant reads: the words of these pages, in pieces that each make sense alone.
 * scripts/build-corpus.mjs puts them into its index, where one with a known id takes the place of
 * the former one. Where the former site had a text on the same matter, ours has its id. One that
 * is no longer here stays until its id is deleted there (workers/assistant/README.md, "Removed
 * entries").
 */
import { QUESTIONS } from '../about/asked'
import { MODELS } from '../about/models'
import { CANNOT, FREE, MISSING, RANGES, WORKS } from '../about/state'
import { DOCS } from '../about/texts'
import type { Both } from '../lib/lang'
import { WORDS } from '../methods/glossary'
import { KINDS, NOTES, WAYS } from '../methods/kinds'
import { DOCUMENT_NAMES, type DocumentId } from '../routes'
import { API, API_ABOUT, API_SPEC, PATHS } from '../trust/api'

export interface CorpusChunk {
  id: string
  text: string
  source_title: string
  source_url: string
  category: string
}

/** Both languages in one, so that a question in either finds it. */
const chunk = (
  category: string,
  id: string,
  source_url: string,
  name: Both,
  ...lines: Both[]
): CorpusChunk => ({
  id: `${category}:${id}`,
  text: [0, 1].map((lang) => [name, ...lines].map((line) => line[lang]).join('\n')).join('\n\n'),
  source_title: name[0],
  source_url,
  category,
})

const line = ([name, nameKo]: Both, [about, aboutKo]: Both): Both => [
  `${name}: ${about}`,
  `${nameKo}: ${aboutKo}`,
]

const same = (text: string): Both => [text, text]

/** Without the marks of `Marked`. */
const unmarked = (text: string) =>
  text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replaceAll('**', '')

function documentChunks(doc: DocumentId): CorpusChunk[] {
  const [name, nameKo] = DOCUMENT_NAMES[doc]
  const { about, parts } = DOCS[doc]
  const to = `/legal/${doc}`
  return [
    chunk('legal', doc, to, [name, nameKo], about, ...parts.map(([part]) => part)),
    // What it says is in English only so far.
    ...parts
      .flatMap(([part, text]) => text.split('\n\n').map((paragraph) => ({ part, paragraph })))
      .map(({ part, paragraph }, at) => ({
        id: `legal:${doc}:${at + 1}`,
        text: `${name}: ${part[0]} (${nameKo}: ${part[1]})\n${unmarked(paragraph)}`,
        source_title: `${name}: ${part[0]}`,
        source_url: to,
        category: 'legal',
      })),
  ]
}

export const corpus = (): CorpusChunk[] => [
  chunk('methodology', 'nature-overview', '/methodology#nature-overview', ...WAYS, [
    KINDS.map(({ name }) => name[0]).join(', '),
    KINDS.map(({ name }) => name[1]).join(', '),
  ]),
  ...KINDS.map(({ id, name, what, short }) =>
    chunk('methodology', id, `/methodology#${id}`, name, what, short),
  ),
  ...NOTES.map(({ id, name, text, short }) =>
    chunk('methodology', id, `/methodology#${id}`, name, text, short),
  ),
  ...WORDS.flatMap(([, words]) => words).map(({ id, under, name, means }) =>
    id === undefined
      ? chunk('glossary', under, `/methodology#${under}`, name, means)
      : chunk('glossary', id, `/glossary#${id}`, name, means),
  ),
  ...QUESTIONS.map(({ id, ask, answer, ways }) =>
    chunk(
      'faq',
      id,
      '/about#faq',
      ask,
      answer,
      ...ways.map(([to, name]) => {
        const at = to.replace('mailto:', '')
        return name[0] === at ? name : line(name, same(at))
      }),
    ),
  ),
  ...MODELS.map(({ name, runs, seen, learned, wrong }, at) =>
    chunk(
      'legal',
      `model:${at + 1}`,
      '/legal/model-card',
      line(DOCUMENT_NAMES['model-card'], name),
      line(['Model', '모델'], runs),
      line(['Seen on', '보이는 곳'], seen[1]),
      line(['Learned', '배운 것'], learned),
      line(['Goes wrong', '틀리는 곳'], wrong),
    ),
  ),
  ...(Object.keys(DOCS) as DocumentId[]).flatMap(documentChunks),
  chunk(
    'about',
    'works',
    '/about',
    ['What works today', '지금 되는 것'],
    ...WORKS.map(([, name, about]) => line(name, about)),
  ),
  chunk(
    'about',
    'roadmap',
    '/about',
    ['Not finished yet', '아직 안 된 것'],
    ...[RANGES, ...MISSING].map(([name, about]) => line(name, about)),
  ),
  chunk(
    'about',
    'cannot',
    '/about',
    ['What we can’t tell you', '알려 드리지 못하는 것'],
    ...CANNOT.map(([name, why]) => line(name, why)),
  ),
  chunk('about', 'principles', '/about', ...FREE),
  chunk('about', 'api', '/trust#api', API, API_ABOUT, line(['The API spec', 'API 규격'], same(API_SPEC))),
  chunk(
    'about',
    'api-paths',
    '/trust#api',
    API,
    ...PATHS.map(([path, what]) => line(same(new URL(path, API_SPEC).href), what)),
  ),
]
