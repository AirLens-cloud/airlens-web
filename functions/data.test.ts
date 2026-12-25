/**
 * functions/data/[[path]].ts — the /data/* guard: a missing file is a 404, and
 * what the asset server says about a file that exists is passed on.
 */
import { describe, it, expect } from 'vitest'
import { onRequest } from './data/[[path]]'

function run(answer: Response, path = '/data/countries-50m.json'): Promise<Response> {
  return onRequest({
    request: new Request(`https://airlens.cloud${path}`),
    env: { ASSETS: { fetch: async () => answer } },
  })
}

describe('/data/* guard', () => {
  it('keeps a 304 a 304, with its headers and no body', async () => {
    // Arrange — what the asset server says to a matching If-None-Match.
    const answer = new Response(null, {
      status: 304,
      headers: { etag: '"abc"', 'cache-control': 'public, max-age=86400' },
    })
    // Act
    const res = await run(answer)
    // Assert
    expect(res.status).toBe(304)
    expect(res.headers.get('etag')).toBe('"abc"')
    expect(res.headers.get('cache-control')).toBe('public, max-age=86400')
    expect(await res.text()).toBe('')
  })

  it('passes a real file through unchanged', async () => {
    const answer = new Response('{"a":1}', { headers: { 'content-type': 'application/json', etag: '"abc"' } })
    const res = await run(answer)
    expect(res).toBe(answer)
    expect(await res.text()).toBe('{"a":1}')
  })

  it("answers 404 when the site's own page comes in place of a missing file", async () => {
    const answer = new Response('<!doctype html>', { headers: { 'content-type': 'text/html; charset=utf-8' } })
    const res = await run(answer, '/data/nope.json')
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'not_found', path: '/data/nope.json' })
  })

  it('keeps a real 404 a 404', async () => {
    const res = await run(new Response('gone', { status: 404 }), '/data/nope.json')
    expect(res.status).toBe(404)
  })
})
