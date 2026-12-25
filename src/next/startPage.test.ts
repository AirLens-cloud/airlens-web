/// <reference types="node" />
// The redesign is built next to the current site, in the same deployment. These
// are the ways one could break the other without any screen looking wrong.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { fetchForecast } from '../lib/today/forecastSource'
import { fetchAnalysis } from './lib/analysis'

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

  it.each([
    ['index.html', 'render.ts'],
    ['next.html', 'page.ts'],
  ])('%s has every tag that functions/_lib/%s writes into', (file, writer) => {
    // It changes tags that exist and adds none.
    const written = read(`functions/_lib/${writer}`).matchAll(/'((?:meta|link)\[[^']+|title|html|head|#root)'/g)
    const selectors = [...written].map((match) => match[1])
    expect(selectors.length).toBeGreaterThan(10)
    expect(selectors.filter((selector) => !page(file).querySelector(selector))).toEqual([])
  })

  it('starts the two downloads that the code picks up', async () => {
    const early = [...page('next.html').querySelectorAll('link[rel="preload"][as="fetch"]')]
    const asked = vi.fn().mockRejectedValue(new Error('offline'))
    vi.stubGlobal('fetch', asked)
    await fetchAnalysis()
    const [analysis] = asked.mock.calls[0]
    asked.mockClear()
    await fetchForecast()
    const [forecast] = asked.mock.calls[0]
    vi.unstubAllGlobals()
    // At another address, or without crossorigin, the browser would load it twice.
    expect(early.map((link) => link.getAttribute('href'))).toEqual([analysis, forecast])
    expect(early.map((link) => link.getAttribute('crossorigin'))).toEqual(['', ''])
  })

  it('has the letters that every page needs at once, and leaves the others for later', () => {
    const [early] = page('next.html').querySelectorAll('link[rel="preload"][as="font"]')
    const rules = (css: string) =>
      [...read(css).matchAll(/@font-face \{[^}]*url\(["']([^"']+)["']\)[^}]*unicode-range:([^;]+);/g)].map(
        ([, file, letters]) => ({ file: file.split('/').pop(), letters: letters.replace(/\s+/g, ' ').trim() }),
      )
    const [first, ...none] = rules('src/next/styles/base.css')
    expect(none).toEqual([])
    expect(early.getAttribute('href')).toContain(first.file)
    // As the list has it, or some letters would be in neither.
    const list = rules('public/fonts/wanted-sans/WantedSansVariable.css')
    expect(list).toContainEqual(first)
    for (const { file } of list) expect(fs.existsSync(path.join(ROOT, `public/fonts/wanted-sans/woff2/${file}`))).toBe(true)
    // The list comes with lib/letters.ts.
    expect(page('next.html').querySelector('link[rel="stylesheet"]')).toBeNull()
  })

  it('writes in every font that it describes, ours before those of the device', () => {
    const css = read('src/next/styles/base.css')
    const described = [...css.matchAll(/@font-face \{\s*font-family: '([^']+)'/g)].map(([, name]) => name)
    const used = css.match(/\nbody \{[^}]*font-family:([^;]+);/)?.[1].split(',').map((name) => name.trim())
    expect(used).toEqual([
      "'Wanted Sans Variable'",
      ...[...new Set(described)].map((name) => `'${name}'`),
      'system-ui',
      'sans-serif',
    ])
  })

  it('loads nothing from a company that its privacy text does not name', () => {
    // Every one of them sees the reader's address (about/texts.ts). The current page has its
    // fonts from Google, as src/content/legal.ts says. This one has its own.
    const parts = page('next.html').querySelectorAll(
      'link:is([rel="preload"], [rel="preconnect"], [rel="stylesheet"]), script[src]',
    )
    const hosts = [...parts].map((part) => {
      const from = part.getAttribute('href') ?? part.getAttribute('src')!
      return new URL(from, 'https://airlens.cloud').host
    })
    expect(new Set(hosts)).toEqual(new Set(['huggingface.co', 'airlens.cloud']))
  })

  it('sets no cookie, as its privacy text says', () => {
    // What Cloudflare might add is not in the code. A browser that had opened nine pages of the
    // live site, and the check that the reader is a person, held none on December 25, 2026.
    const code = ['src', 'functions', 'public', 'workers/api', 'workers/assistant', 'workers/public-api']
      .flatMap(filesIn)
      .filter((file) => !/node_modules|\.test\./.test(file) && /\.(ts|tsx|js|html)$|_headers$/.test(file))
    expect(code).toContain('functions/edge-geo.ts')
    const sets = /document\.cookie|cookieStore|set-cookie/i
    expect([...code, 'index.html', 'next.html'].filter((file) => sets.test(read(file)))).toEqual([])
  })

  it('has a chat that keeps things as long as its privacy text says', () => {
    // "seven days at most", then "destroyed after 90 days" (about/texts.ts, src/content/legal.ts).
    const server = read('workers/assistant/README.md')
    expect(server).toContain('removed by a bucket lifecycle rule after 7 days')
    expect(server).toContain('set to NULL after 90 days')
  })

  it('starts with a file that waits for no package', () => {
    // It asks for the rest, so whatever it needs itself holds everything up.
    const first = page('next.html').querySelector('script[type="module"]')?.getAttribute('src')?.slice(1)
    const files = [first!]
    const packages: string[] = []
    for (const file of files) {
      for (const [, from] of read(file).matchAll(/^(?:import|export)\b(?! type)(?:[^'=()]*\bfrom)? '([^']+)'/gm)) {
        const target = path.posix.join(path.posix.dirname(file), from)
        if (!from.startsWith('.')) packages.push(`${file}: ${from}`)
        else if (!from.endsWith('.css')) files.push(['.ts', '.tsx'].map((end) => target + end).find((name) => fs.existsSync(path.join(ROOT, name)))!)
      }
    }
    expect(files).toContain('src/next/screens.ts')
    expect(packages).toEqual([])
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
