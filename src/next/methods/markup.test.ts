import { expect, it } from 'vitest'
import { GLOSSARY_TERMS } from '../../content/glossaryTerms'
import { METHODOLOGY_SECTIONS } from '../../content/methodologySections'
import {
  blocksOf,
  entryAt,
  langOf,
  leadOf,
  piecesOf,
  soFar,
  type Block,
  type Item,
  type Piece,
} from './markup'

/** Every shape that the replies had when we asked, on December 25, 2026. */
const REPLY = `Here is how to find out [1, 2].
Two steps:
1.  **Where to look**: [/today](/today) or our [map (/globe)](/globe).

2.  **How to read it**:
    *   **WHO**: **15 µg/m³** for a day [3].
    *   **Korea**: from 36 on it is "bad"
        for most.
3. **The season**

   Spring is worse.

**In short**
It depends [12].

* **Size**: a single one

- Another
This answer is for reference only.`

it('reads paragraphs and lists, one inside the other', () => {
  expect(blocksOf(REPLY)).toEqual([
    ['Here is how to find out [1, 2].', 'Two steps:'],
    {
      from: 1,
      items: [
        { lines: ['**Where to look**: [/today](/today) or our [map (/globe)](/globe).'] },
        {
          lines: ['**How to read it**:'],
          list: {
            items: [
              { lines: ['**WHO**: **15 µg/m³** for a day [3].'] },
              { lines: ['**Korea**: from 36 on it is "bad"', 'for most.'] },
            ],
          },
        },
        { lines: ['**The season**', 'Spring is worse.'] },
      ],
    },
    ['**In short**', 'It depends [12].'],
    {
      items: [
        { lines: ['**Size**: a single one'] },
        { lines: ['Another', 'This answer is for reference only.'] },
      ],
    },
  ])
})

it('goes on with a list only while it is one of the same kind', () => {
  expect(blocksOf('- a\n1. b\n2) c\n\nd\n3. e')).toEqual([
    { items: [{ lines: ['a'] }] },
    { from: 1, items: [{ lines: ['b'] }, { lines: ['c'] }] },
    ['d'],
    { from: 3, items: [{ lines: ['e'] }] },
  ])
  // Neither is an item: a number in a sentence, and words in bold.
  expect(blocksOf('2.5 is small\n**So** is it')).toEqual([['2.5 is small', '**So** is it']])
})

it('takes an item for one inside another from two spaces on', () => {
  expect(blocksOf('- a\n  - b\n - c')).toEqual([
    { items: [{ lines: ['a'], list: { items: [{ lines: ['b'] }] } }, { lines: ['c'] }] },
  ])
  // More than where the list itself stands.
  expect(blocksOf('  - a\n  - b')).toEqual([{ items: [{ lines: ['a'] }, { lines: ['b'] }] }])
})

it('takes a heading for a line in bold, and a rule for nothing', () => {
  expect(blocksOf('## The **range**\nWide\n---\nNarrow\n* * *')).toEqual([
    ['**The range**', 'Wide'],
    ['Narrow'],
  ])
  expect(blocksOf('')).toEqual([])
})

it('begins a new line wherever the text does, in whatever way', () => {
  expect(blocksOf('a\r\n## b\r- c\u2028- d\u2029\u2029e')).toEqual([
    ['a', '**b**'],
    { items: [{ lines: ['c'] }, { lines: ['d'] }] },
    ['e'],
  ])
})

it('reads bold words, links and the numbers of texts', () => {
  expect(piecesOf('Our **[map](/globe) of *all***: see [1] and [2,3], not [this].')).toEqual([
    'Our ',
    { bold: [{ name: 'map', to: '/globe' }, ' of *all'] },
    '*: see ',
    { texts: [1] },
    ' and ',
    { texts: [2, 3] },
    ', not [this].',
  ])
  // The end of the bold words has not come yet.
  expect(piecesOf('**Half a wo')).toEqual([{ bold: ['Half a wo'] }])
  // A link is one already, whatever its name says of itself.
  expect(piecesOf('[**Today**, here](/today)')).toEqual([{ name: 'Today, here', to: '/today' }])
  expect(piecesOf('')).toEqual([])
})

const textOf = (piece: Piece): string => {
  if (typeof piece === 'string') return piece
  if ('bold' in piece) return piece.bold.map(textOf).join('')
  return 'texts' in piece ? `<${piece.texts}>` : piece.name
}
const linesOf = (block: Block | Item): string[] =>
  Array.isArray(block)
    ? block
    : 'items' in block
      ? block.items.flatMap(linesOf)
      : [...block.lines, ...(block.list ? linesOf(block.list) : [])]

it('shows no mark that is half written, wherever the reply has come to', () => {
  const shown = (text: string) =>
    blocksOf(text)
      .flatMap(linesOf)
      .map((line) => piecesOf(line).map(textOf).join(''))
      .join('\n')
  let before = 0
  for (let end = 0; end <= REPLY.length; end++) {
    const now = shown(soFar(REPLY.slice(0, end)))
    expect(now, REPLY.slice(0, end)).not.toMatch(/[*[\]]/)
    // Nothing that could be read goes away again, but for the name of a link.
    expect(now.length).toBeGreaterThanOrEqual(before - 1)
    before = now.length
  }
  expect(shown(soFar(REPLY))).toBe(shown(REPLY))
  // Another kind of bracket stays.
  expect(soFar('Not [this] one')).toBe('Not [this] one')
  // A number that begins a line can still become the mark of an item.
  expect([soFar('Three:\n3'), soFar('It is 3')]).toEqual(['Three:', 'It is 3'])
})

it.each([
  ['/today', { to: '/today', screen: 'today' }],
  ['https://airlens.cloud/country/KR', { to: '/country/KR', screen: 'country' }],
  ['/trust#sources', { to: '/trust#sources', screen: 'trust' }],
  // A former address.
  ['/weather', { to: '/today?tab=conditions', screen: 'today' }],
  // Parts of this very screen: the page stays open.
  ['/methodology', { to: '#main', screen: 'methods' }],
  ['/glossary', { to: '#terms', screen: 'methods' }],
  ['/glossary#pm25', { to: '#pm25', screen: 'methods' }],
  ['/research', { to: '#papers', screen: 'methods' }],
  ['/methodology#ask', { to: '#ask', screen: 'methods' }],
  // An address of the preview is not taken there twice.
  ['/next/trust#sources', { to: '/trust#sources', screen: 'trust' }],
])('leads from %s to a place of ours', (link, lead) => {
  expect(leadOf(link)).toEqual(lead)
})

it.each([
  '/nowhere',
  'https://example.com/today',
  '//example.com',
  'javascript:alert(1)',
  'http://[',
  // As the model is told of it, and what it could make up.
  '/country/:code',
  '/country/korea',
  '/blog/fine-dust-in-winter',
  '/news/fine-dust-in-winter',
  '/glossary#fine-dust',
  '/methodology#fine-dust',
])('leads nowhere from %s', (link) => {
  expect(leadOf(link)).toBeUndefined()
})

it('leads to all that the answers are made from', () => {
  const links = [
    ...GLOSSARY_TERMS.map(({ termId }) => `/glossary#${termId}`),
    ...METHODOLOGY_SECTIONS.map(({ sectionId, exampleHref }) => exampleHref ?? `/methodology#${sectionId}`),
  ]
  expect(links.filter((link) => !leadOf(link))).toEqual([])
})

it('tells the language of a text, also when it quotes a word of the other', () => {
  expect(langOf('AirLens는 PM2.5를…')).toBe('ko')
  expect(langOf('CAMS forecast 뭐예요?')).toBe('ko')
  expect(langOf('24 µg/m³ (p10–p90)')).toBe('en')
  expect(langOf('In Korea this is "나쁨" (bad).')).toBe('en')
  expect(langOf('What does 나쁨 mean?')).toBe('en')
})

it('knows the entries of this screen by their name here', () => {
  expect(entryAt('#pm25')?.[0]).toBe('PM2.5')
  expect(entryAt('#grid-vs-station')).toEqual(['A cell or a station', '칸과 지점'])
  expect(entryAt('#nature-forecast')?.[1]).toBe('예보')
  expect(entryAt('#main')).toBeUndefined()
  expect(entryAt('/today')).toBeUndefined()
})
