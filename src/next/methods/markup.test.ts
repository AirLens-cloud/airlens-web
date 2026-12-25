/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { GLOSSARY_TERMS } from '../../content/glossaryTerms'
import { METHODOLOGY_SECTIONS } from '../../content/methodologySections'
import { LEVEL_ENDS, LEVEL_NAMES } from '../lib/air'
import { WORDS } from './glossary'
import { entryAt, langOf, leadOf } from './markup'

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

/** What the assistant is told of this site, on one line. */
const TOLD = readFileSync('workers/assistant/src/prompts.ts', 'utf8')
  .match(/<platform_context>\n[^]+<\/data_interpretation>/)![0]
  .replace(/\s+/g, ' ')

it('leads to all that the assistant is told to point to', () => {
  const links = TOLD.match(/(?<=[(\s])\/[a-z][\w/-]*/gi)!
  expect(links).toContain('/data-sources')
  expect(links).toContain('/legal/model-card')
  expect(links.filter((link) => !leadOf(link))).toEqual([])
})

it('tells the assistant of the levels that the pages have', () => {
  const ends = LEVEL_ENDS.map(([, end]) => end).filter(Number.isFinite)
  const names = LEVEL_ENDS.map(([level]) => {
    const [en, ko] = LEVEL_NAMES[level]
    return `${en.toLowerCase()} (${ko})`
  })
  expect(TOLD).toContain(
    `${ends.slice(0, -1).join(', ')} and ${ends.at(-1)} µg/m³: ${names.join(', ')}.`,
  )
})

it('tells the assistant of the words that a score has here', () => {
  const score = WORDS.flatMap(([, words]) => words).find(({ id }) => id === 'dqss-grade')!
  const [cuts] = score.means[0].split('. ')
  expect(TOLD).toContain(`the score is ${cuts}.`)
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
