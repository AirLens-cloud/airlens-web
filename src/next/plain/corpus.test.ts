// @vitest-environment node
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { resolve } from '../routes'
import { corpus } from './corpus'
import { plainOf } from './pages'

const ALL = corpus()
const idsOf = (category: string) =>
  ALL.filter((one) => one.category === category).map(({ id }) => id.replace(`${category}:`, ''))

it('has a name for each text that the index can keep', () => {
  const ids = ALL.map(({ id }) => id)
  expect(new Set(ids).size).toBe(ids.length)
  // Vectorize takes 64 bytes.
  for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9:-]{1,63}$/)
})

it('keeps the names that the test of the index asks for', () => {
  const asked = readFileSync('workers/assistant/eval/retrieval.eval.test.ts', 'utf8').matchAll(
    /expectedId: '([^']+)'/g,
  )
  const ids = [...asked].map(([, id]) => id)
  expect(ids.length).toBeGreaterThan(4)
  for (const id of ids) expect(ALL.map((one) => one.id)).toContain(id)
})

it('leads to the place where a page says it', () => {
  for (const { id, source_url: to } of ALL) {
    const place = resolve(new URL(to, 'https://airlens.cloud'))
    if (place.kind !== 'screen') throw new Error(`${id} leads to ${to}, which is ${place.kind}`)
    const { body } = plainOf(place, { lang: 'en', path: to.split('#')[0] })
    const part = to.split('#')[1]
    if (part) expect(body, id).toContain(`id="${part}"`)
  }
})

it('has the words of the pages in both languages, without their marks', () => {
  const [levels] = ALL.filter(({ id }) => id === 'methodology:aqi-conversion')
  expect(levels.text).toMatch(/^Levels\nWe sort PM2\.5 into six levels.*\n.*\n\n등급\nPM2\.5를 15, 35, 55/)
  expect(levels.source_title).toBe('Levels')
  for (const { id, text } of ALL) {
    expect(text, id).toMatch(/[a-z]{3}/)
    expect(text, id).toMatch(/[가-힣]{2}/)
    expect(text, id).not.toMatch(/\]\(|\*\*|undefined/)
  }
})

it('takes in every document, and what is on the model card', () => {
  const legal = idsOf('legal')
  for (const doc of ['privacy', 'terms', 'ai-disclaimer', 'aup', 'data-contribution', 'model-card']) {
    expect(legal).toContain(doc)
    expect(legal).toContain(`${doc}:1`)
  }
  const kept = ALL.find(({ text }) => text.includes('destroyed after 90 days'))
  expect(kept?.source_title).toBe('Privacy: How personal details are masked')
  const range = ALL.find(({ source_title: title }) => title === 'Model card: Forecast range')
  expect(range?.text).toMatch(/\nModel: TimesFM 2\.5 of Google, run by us\nLearned: From visits/)
})

it('answers the questions with their links', () => {
  const [origin] = ALL.filter(({ id }) => id === 'faq:data-origin')
  expect(origin.text).toContain('자료마다 나이와 이용 조건: /trust#sources')
  const [mail] = ALL.filter(({ id }) => id === 'faq:wrong-number')
  expect(mail.text).toMatch(/the hour\.\njoy@airlens\.cloud\n\n틀린 숫자/)
})

it('is short enough for the model to see each text whole', () => {
  const worker = readFileSync('workers/assistant/src/rag.ts', 'utf8')
  const most = Number(worker.match(/EXCERPT_CHARS = (\d+)/)?.[1])
  for (const { id, text } of ALL) expect(text.length, id).toBeLessThanOrEqual(most)
})
