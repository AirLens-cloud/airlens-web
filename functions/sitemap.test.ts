/// <reference types="node" />
// /sitemap.xml — the address robots.txt and llms.txt announce has to be one this
// project really answers. It had no route, so it fell through to the SPA shell:
// 200 with an HTML page, which no crawler can read as a sitemap.
import { describe, it, expect, vi, afterEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { onRequest } from './sitemap.xml'

const ROOT = path.resolve(__dirname, '..')

/** Every AirLens sitemap address a public text file tells crawlers about. */
function announcedPaths(file: string): string[] {
  const text = fs.readFileSync(path.join(ROOT, 'public', file), 'utf8')
  return [...text.matchAll(/https:\/\/airlens\.cloud(\/[\w-]*sitemap[\w-]*\.xml)/g)].map((m) => m[1])
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('/sitemap.xml', () => {
  it.each(['robots.txt', 'llms.txt'])('%s announces only sitemap addresses this project serves', (file) => {
    const announced = announcedPaths(file)
    expect(announced.length).toBeGreaterThan(0)
    for (const p of announced) {
      const served = [path.join(ROOT, 'functions', `${p}.ts`), path.join(ROOT, 'public', p)].some((f) => fs.existsSync(f))
      expect(served, `${p} is announced in ${file} but nothing answers it`).toBe(true)
    }
  })

  it('answers with XML, not the page shell', async () => {
    // Arrange — every feed unreachable: the sitemap may be empty, never HTML.
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 }) as Response))
    const next = vi.fn()
    // Act
    const res = await onRequest({
      request: new Request('https://airlens.cloud/sitemap.xml'),
      env: {} as never,
      next,
    })
    // Assert
    expect(res.headers.get('content-type')).toContain('application/xml')
    expect(await res.text()).toContain('<urlset')
    expect(next).not.toHaveBeenCalled()
  })
})
