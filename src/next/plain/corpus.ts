/**
 * What the assistant reads: the words of these pages, in pieces that each make sense alone.
 * scripts/build-corpus.mjs puts them into its index, where one with a known id takes the place of
 * the former one. Where the former site had a text on the same matter, ours has its id. One that
 * is no longer here stays until its id is deleted there (workers/assistant/README.md, "Removed
 * entries").
 */
import { QUESTIONS } from '../about/asked'
import { MODELS } from '../about/models'
import { CANNOT, FREE, HEADINGS, MISSING, RANGES, WORKS } from '../about/state'
import { DOCS } from '../about/texts'
import type { Both } from '../lib/lang'
import { WORDS } from '../methods/glossary'
import { KINDS, NOTES, WAYS } from '../methods/kinds'
import { DOCUMENT_NAMES, type DocumentId } from '../routes'
import { API, API_ABOUT, API_SPEC } from '../trust/api'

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
    ...parts.map(([part, text], at) => ({
      id: `legal:${doc}:${at + 1}`,
      text: `${name}: ${part[0]} (${nameKo}: ${part[1]})\n${unmarked(text)}`,
      source_title: `${name}: ${part[0]}`,
      source_url: to,
      category: 'legal',
    })),
  ]
}

const ENTRIES = WORDS.flatMap(([, words]) => words)

/** Readers know the score and the method by letters that only the glossary has. */
const known = (note: string): Both[] =>
  ENTRIES.filter(({ under }) => under === note).map(({ name, means }) => line(name, means))

export const corpus = (): CorpusChunk[] => [
  chunk('methodology', 'nature-overview', '/methodology#nature-overview', ...WAYS, [
    KINDS.map(({ name }) => name[0]).join(', '),
    KINDS.map(({ name }) => name[1]).join(', '),
  ]),
  ...KINDS.map(({ id, name, what, short }) =>
    chunk('methodology', id, `/methodology#${id}`, name, what, short),
  ),
  ...NOTES.map(({ id, name, text, short }) =>
    chunk('methodology', id, `/methodology#${id}`, name, ...known(id), text, short),
  ),
  ...ENTRIES.map(({ id, under, name, means }) =>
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
    HEADINGS.works,
    // Nobody asks what works: they ask what they can do here.
    ['What you can do on this site', '이 사이트에서 할 수 있는 일'],
    ...WORKS.map(([, name, about]) => line(name, about)),
  ),
  chunk(
    'about',
    'roadmap',
    '/about',
    HEADINGS.missing,
    ...[RANGES, ...MISSING].map(([name, about]) => line(name, about)),
  ),
  chunk('about', 'cannot', '/about', HEADINGS.cannot, ...CANNOT.map(([name, why]) => line(name, why))),
  chunk('about', 'principles', '/about', ...FREE),
  // Not its paths: with a bit of every subject, they came up for questions on all of them.
  chunk('about', 'api', '/trust#api', API, API_ABOUT, line(['The API spec', 'API 규격'], same(API_SPEC))),
]
