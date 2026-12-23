/// <reference types="node" />
// The redesign is built next to the current site, in the same deployment. These
// are the ways one could break the other without any screen looking wrong.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { fetchGlobalGridSnapshot } from '../api/gridSnapshot'
import { fetchForecast } from '../lib/today/forecastSource'

const ROOT = path.resolve(__dirname, '../..')
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8')
const page = (file: string) => new DOMParser().parseFromString(read(file), 'text/html')

function filesIn(folder: string): string[] {
  return fs.readdirSync(path.join(ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
    const file = `${folder}/${entry.name}`
    return entry.isDirectory() ? filesIn(file) : [file]
  })
}

describe('start page of the redesign', () => {
  it('stays out of search results until it is the site', () => {
    const next = page('next.html')
    expect(next.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex')
    // Naming the current front page as its original would tie the noindex to it.
    expect(next.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://airlens.cloud/next')
  })

  it('has every tag the search and share texts are written into', () => {
    // functions/_lib/render.ts changes tags that exist and adds none.
    const selectors = [...read('functions/_lib/render.ts').matchAll(/\.on\('([^']+)'/g)].map((m) => m[1])
    expect(selectors.length).toBeGreaterThan(10)
    for (const file of ['index.html', 'next.html']) {
      const missing = selectors.filter((selector) => !page(file).querySelector(selector))
      expect(missing, file).toEqual([])
    }
  })

  it('starts the two downloads that the code picks up', async () => {
    const early = [...page('next.html').querySelectorAll('link[rel="preload"][as="fetch"]')]
    const asked = vi.fn().mockRejectedValue(new Error('offline'))
    vi.stubGlobal('fetch', asked)
    await fetchGlobalGridSnapshot({ lat: 0, lon: 0, limit: 1 }).catch(() => {})
    const [grid] = asked.mock.calls[0]
    asked.mockClear()
    await fetchForecast()
    const [forecast] = asked.mock.calls[0]
    vi.unstubAllGlobals()
    // At another address, or without crossorigin, the browser would load it twice.
    expect(early.map((link) => link.getAttribute('href'))).toEqual([grid, forecast])
    expect(early.map((link) => link.getAttribute('crossorigin'))).toEqual(['', ''])
  })

  it('answers /next/… before the rule that answers everything else', () => {
    const rules = read('public/_redirects')
      .split('\n')
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => line.split(/\s+/))
    const next = rules.findIndex(([from]) => from === '/next/*')
    expect(rules[next]).toEqual(['/next/*', '/next', '200'])
    expect(next).toBeLessThan(rules.findIndex(([from]) => from === '/*'))
  })

  it('has a page for a missing asset, which is what makes the answer a 404', () => {
    // On a 404 Pages replaces the year-long Cache-Control of public/_headers with no-store.
    expect(page('public/assets/404.html').title).toContain('not found')
  })
})

describe('src/next', () => {
  it('borrows data and helpers from the current site, never its screens or styles', () => {
    const borrowed = filesIn('src/next')
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
      .flatMap((file) =>
        [...read(file).matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)].map((m) =>
          path.posix.join(path.posix.dirname(file), m[1]),
        ),
      )
      .filter((target) => !target.startsWith('src/next/'))
    expect(borrowed).toContain('src/app/router')
    expect(borrowed.filter((target) => /^src\/(pages|components|styles)\/|\.css$/.test(target))).toEqual([])
  })
})
