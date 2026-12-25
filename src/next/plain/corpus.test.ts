// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { escapeHtml } from '../../lib/seo/jsonld'
import { DOCS } from '../about/texts'
import { WORDS } from '../methods/glossary'
import { resolve } from '../routes'
import { corpus } from './corpus'
import { plainOf } from './pages'

const ALL = corpus()
const find = (id: string) => {
  const found = ALL.find((one) => one.id === id)
  if (!found) throw new Error(`${id} is not there`)
  return found
}
const worker = (file: string) => readFileSync(`workers/assistant/${file}`, 'utf8')

describe('what the Worker takes', () => {
  it('has a name for each text that the index can keep', () => {
    const ids = ALL.map(({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
    // Vectorize takes 64 bytes.
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9:-]{1,63}$/)
  })

  it('has only its categories: it refuses all of a request for one that it does not know', () => {
    const [, known] = worker('src/index.ts').match(/VALID_CHUNK_CATEGORIES = new Set\(\[(.+)\]\)/)!
    for (const { id, category } of ALL) {
      expect(known, id).toContain(`'${category}'`)
      expect(id.startsWith(`${category}:`), id).toBe(true)
    }
  })

  it('is short enough for the model to see each text whole', () => {
    const most = Number(worker('src/rag.ts').match(/EXCERPT_CHARS = (\d+)/)?.[1])
    for (const { id, text } of ALL) expect(text.length, id).toBeLessThanOrEqual(most)
  })

  it('keeps the names that the test of the index asks for', () => {
    const cases = [...worker('eval/retrieval.eval.test.ts').matchAll(/answers: \[([^\]]+)\]/g)]
    expect(cases.length).toBeGreaterThan(4)
    for (const id of cases.flatMap(([, ids]) => ids.match(/[a-z][\w:-]+/g)!)) {
      expect(find(id).text).not.toBe('')
    }
  })
})

describe('what it says', () => {
  it('leads to the page that says it, and to the part', () => {
    for (const { id, source_title: title, source_url: to } of ALL) {
      const place = resolve(new URL(to, 'https://airlens.cloud'))
      if (place.kind !== 'screen') throw new Error(`${id} leads to ${to}, which is ${place.kind}`)
      const [path, part] = to.split('#')
      const { body } = plainOf(place, { lang: 'en', path })
      if (part) expect(body, id).toContain(`id="${part}"`)
      // Without scripts, the page of About has only the questions.
      if (to === '/about') continue
      for (const name of title.split(': ')) expect(body, id).toContain(escapeHtml(name))
    }
  })

  it('has both languages, without the marks of the pages', () => {
    const levels = find('methodology:aqi-conversion')
    expect(levels.text).toMatch(/^Levels\nWe sort PM2\.5 into six levels.*\n.*\n\n등급\nPM2\.5를 15, 35, 55/)
    expect(levels.source_title).toBe('Levels')
    for (const { id, text } of ALL) {
      expect(text, id).toMatch(/[a-z]{3}/)
      expect(text, id).toMatch(/[가-힣]{2}/)
      expect(text, id).not.toMatch(/\]\(|\*\*|undefined/)
    }
  })

  it('has every word of the glossary, those too that the kinds say more about', () => {
    const words = WORDS.flatMap(([, list]) => list)
    expect(ALL.filter(({ category }) => category === 'glossary')).toHaveLength(words.length)
    // Readers know the score and the method by these letters. The text among the notes lacks them.
    expect(find('glossary:dqss')).toMatchObject({
      source_url: '/methodology#dqss',
      text: expect.stringContaining('관측 지점의 점수(DQSS)'),
    })
    expect(find('glossary:sdid').text).toContain('(SDID)')
    for (const [note, letters] of [['dqss', '(DQSS): '], ['sdid', '(SDID): ']]) {
      const [en, ko] = find(`methodology:${note}`).text.split('\n\n')
      expect(en).toContain(letters)
      expect(ko).toContain(letters)
    }
    expect(find('glossary:nature-policy').source_url).toBe('/methodology#nature-policy')
  })

  it('has every part of the documents', () => {
    for (const [doc, { parts }] of Object.entries(DOCS)) {
      const ours = ALL.filter(({ id }) => new RegExp(`^legal:${doc}:\\d+$`).test(id))
      expect(ours.map(({ source_title: title }) => title.split(': ')[1]), doc).toEqual(
        parts.map(([[name]]) => name),
      )
      expect(find(`legal:${doc}`).source_url).toBe(`/legal/${doc}`)
    }
    const kept = ALL.find(({ text }) => text.includes('destroyed after 90 days'))
    expect(kept?.source_title).toBe('Privacy: How personal details are masked')
    expect(kept?.text).toContain('It does not look for names at all.')
  })

  it('has the model card, with where each value is seen', () => {
    const [range] = ALL.filter(({ source_title: title }) => title === 'Model card: Forecast range')
    expect(range.text).toMatch(
      /\nModel: TimesFM 2\.5 of Google, run by us\nSeen on: Today\nLearned: From visits/,
    )
    const [own] = ALL.filter(({ text }) => text.includes('AirLens v2.0, run by us'))
    expect(own.text).toContain('\n보이는 곳: API에만 있음\n')
  })

  it('answers the questions with their links', () => {
    expect(find('faq:data-origin').text).toContain('자료마다 나이와 이용 조건: /trust#sources')
    expect(find('faq:wrong-number').text).toMatch(/the hour\.\njoy@airlens\.cloud\n\n틀린 숫자/)
  })

  it('tells what works, what does not yet, and where the API is', () => {
    expect(find('about:works').text).toMatch(/\n이 사이트에서 할 수 있는 일\n오늘: 한 도시의 공기를/)
    expect(find('about:roadmap').text).toMatch(/A range for every city: Only some .*\nGround readings/)
    expect(find('about:cannot').text).toContain('방 안의 공기: 이 사이트의 값은 모두 바깥 공기입니다.')
    expect(find('about:api').text).toContain('https://api.airlens.cloud/v1/openapi.json')
  })
})
