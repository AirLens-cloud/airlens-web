/// <reference types="node" />
// public/_routes.json — which addresses skip the Pages Function. Static files
// skip it, so they do not count against the daily Function requests. That skips
// functions/_middleware.ts (airlens.pages.dev to airlens.cloud) for them, on
// purpose: pages still go through it. A route under functions/ must never be
// skipped: it would stop answering.
// Format and limits: https://developers.cloudflare.com/pages/functions/routing/
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { SCREEN_PATHS } from '../src/next/routes'

const ROOT = path.resolve(__dirname, '..')

const routes: { version: number; include: string[]; exclude: string[] } = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', '_routes.json'), 'utf8'),
)

function filesUnder(dir: string): string[] {
  return fs
    .readdirSync(path.join(ROOT, dir), { recursive: true, encoding: 'utf8' })
    .filter((f) => fs.statSync(path.join(ROOT, dir, f)).isFile())
    .map((f) => `/${f.split(path.sep).join('/')}`)
}

/** The addresses functions/ answers. A dynamic one ends where its parameter starts. That of
    functions/[[path]].ts is every address: see below. */
const functionRoutes = filesUnder('functions')
  .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && !f.startsWith('/_'))
  .map((f) => {
    const route = f.slice(0, -'.ts'.length)
    const parameter = route.indexOf('[')
    if (parameter >= 0) return { at: route.slice(0, parameter), dynamic: true }
    return { at: route.replace(/\/index$/, '') || '/', dynamic: false }
  })
  .filter(({ at }) => at !== '/')

/** `*` stands for any number of characters, slashes included. */
function matches(rule: string, address: string): boolean {
  const literal = rule.split('*').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return new RegExp(`^${literal.join('.*')}$`).test(address)
}

/** Could this rule skip any address of this route? Errs on the side of yes. */
function skips(rule: string, route: { at: string; dynamic: boolean }): boolean {
  if (!route.dynamic) return matches(rule, route.at)
  const fixed = rule.split('*')[0]
  return fixed.startsWith(route.at) || (rule.includes('*') && route.at.startsWith(fixed))
}

describe('public/_routes.json', () => {
  it('keeps the format and limits Pages accepts', () => {
    const rules = [...routes.include, ...routes.exclude]
    expect(routes.version).toBe(1)
    // Everything not excluded goes to the Function, as it did without this file.
    expect(routes.include).toEqual(['/*'])
    expect(rules.length).toBeLessThanOrEqual(100)
    for (const rule of rules) {
      expect(rule.startsWith('/'), rule).toBe(true)
      expect(rule.length, rule).toBeLessThanOrEqual(100)
    }
  })

  it('skips no route under functions/', () => {
    expect(functionRoutes.length).toBeGreaterThan(0)
    for (const route of functionRoutes) {
      const rules = routes.exclude.filter((rule) => skips(rule, route))
      expect(rules, `${route.at}${route.dynamic ? '…' : ''} is answered by functions/`).toEqual([])
    }
  })

  it('skips no page, nor an address that is led on or not there', () => {
    const pages = ['/', ...Object.values(SCREEN_PATHS), '/country/KR', '/blog/a', '/news/a', '/legal/privacy']
    for (const address of [...pages, '/glossary', '/faq', '/nowhere', '/next', '/next/today', '/ko/today']) {
      expect(routes.exclude.filter((rule) => matches(rule, address)), address).toEqual([])
    }
  })

  it('excludes only what the site holds', () => {
    // /assets/ is written by the build, so public/ does not hold its files.
    const held = filesUnder('public')
    for (const rule of routes.exclude.filter((r) => r !== '/assets/*')) {
      expect(held.some((f) => matches(rule, f)), `${rule} matches nothing in public/`).toBe(true)
    }
  })
})
