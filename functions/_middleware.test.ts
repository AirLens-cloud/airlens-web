// What runs before the functions, for every address that public/_routes.json does not take out.
import { expect, it, vi } from 'vitest'
import { onRequest } from './_middleware'

/** Where an address leads, or nothing if it is left to what comes next. */
async function ask(address: string) {
  const page = new Response('A page')
  const answer = await onRequest({ request: new Request(address), next: vi.fn(async () => page) })
  return answer === page ? null : [answer.status, answer.headers.get('location')]
}

it('leads from the host of the project to ours, but lets every other build be seen', async () => {
  expect(await ask('https://airlens.pages.dev/today?lang=ko')).toEqual([301, 'https://airlens.cloud/today?lang=ko'])
  expect(await ask('https://a1b2c3.airlens.pages.dev/today')).toBeNull()
})

it('makes one slash of several in a row, and stays on this site', async () => {
  for (const [from, to] of [
    ['//', '/'],
    ['//today?from=//a', '/today?from=//a'],
    ['/today//', '/today/'],
    ['/country///KR', '/country/KR'],
    ['//example.com/a', '/example.com/a'],
    ['/\\example.com', '/example.com'],
  ]) {
    expect(await ask(`https://airlens.cloud${from}`)).toEqual([301, `https://airlens.cloud${to}`])
  }
  expect(await ask('https://airlens.cloud/today?from=https://example.com')).toBeNull()
})
