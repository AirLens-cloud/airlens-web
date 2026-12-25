/**
 * What the assistant reads: the words of these pages, in pieces that each make sense alone.
 * scripts/build-corpus.mjs puts them into its index, where one with a known id takes the place of
 * the former one. One that is no longer here stays until its id is deleted there
 * (workers/assistant/README.md, "Removed entries").
 */
import { QUESTIONS } from '../about/asked'
import { MODELS } from '../about/models'
import { DOCS } from '../about/texts'
import type { Both } from '../lib/lang'
import { WORDS } from '../methods/glossary'
import { KINDS, NOTES } from '../methods/kinds'
import { DOCUMENT_NAMES, type DocumentId } from '../routes'
import { API, PATHS } from '../trust/api'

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

function modelChunks(): CorpusChunk[] {
  const [card, cardKo] = DOCUMENT_NAMES['model-card']
  return MODELS.map(({ name, runs, learned, wrong }, at) =>
    chunk(
      'legal',
      `model-card:${at + 1}`,
      '/legal/model-card',
      [`${card}: ${name[0]}`, `${cardKo}: ${name[1]}`],
      [`Model: ${runs[0]}`, `모델: ${runs[1]}`],
      [`Learned: ${learned[0]}`, `배운 것: ${learned[1]}`],
      [`Goes wrong: ${wrong[0]}`, `틀리는 곳: ${wrong[1]}`],
    ),
  )
}

export const corpus = (): CorpusChunk[] => [
  ...KINDS.map(({ id, name, what, short }) =>
    chunk('methodology', id, `/methodology#${id}`, name, what, short),
  ),
  ...NOTES.map(({ id, name, text, short }) =>
    chunk('methodology', id, `/methodology#${id}`, name, text, short),
  ),
  ...WORDS.flatMap(([, words]) => words).flatMap(({ id, name, means }) =>
    id ? chunk('glossary', id, `/glossary#${id}`, name, means) : [],
  ),
  ...QUESTIONS.map(({ id, ask, answer, ways }) =>
    chunk(
      'faq',
      id,
      '/about#faq',
      ask,
      answer,
      ...ways.map(([to, [name, nameKo]]): Both => {
        const at = to.replace('mailto:', '')
        return name === at ? [at, at] : [`${name}: ${at}`, `${nameKo}: ${at}`]
      }),
    ),
  ),
  ...modelChunks(),
  ...(Object.keys(DOCS) as DocumentId[]).flatMap(documentChunks),
  chunk(
    'about',
    'api',
    '/trust#api',
    API,
    ...PATHS.map(([path, [what, whatKo]]): Both => [`${path}: ${what}`, `${path}: ${whatKo}`]),
  ),
]
