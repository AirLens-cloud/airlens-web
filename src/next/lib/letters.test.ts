import { afterEach, beforeEach, expect, it, vi } from 'vitest'

let moreLetters: typeof import('./letters').moreLetters
let readCached: typeof import('../../lib/resourceCache').readCached
const links = () => [...document.head.querySelectorAll('link')]

beforeEach(async () => {
  // What has been asked for once is kept.
  vi.resetModules()
  moreLetters = (await import('./letters')).moreLetters
  readCached = (await import('../../lib/resourceCache')).readCached
})
afterEach(() => document.head.replaceChildren())

it.each(['load', 'error'])('asks for the list once, however many wait for it, until its %s', async (end) => {
  const goOn = vi.fn()
  void moreLetters().then(goOn)
  void moreLetters().then(goOn)
  await vi.waitFor(() =>
    expect(links().map((link) => [link.rel, link.getAttribute('href')])).toEqual([
      ['stylesheet', '/fonts/wanted-sans/WantedSansVariable.css'],
    ]),
  )
  expect(goOn).not.toHaveBeenCalled()
  links()[0].dispatchEvent(new Event(end))
  await vi.waitFor(() => expect(goOn).toHaveBeenCalledTimes(2))
})

it('lets the values of the screen go first, also those that it asks for right after', async () => {
  let come = () => {}
  let fail = (_: Error) => {}
  void readCached('a value', () => new Promise<void>((goOn) => (come = goOn)), 1000)
  void moreLetters()
  readCached('another', () => new Promise<void>((_, no) => (fail = no)), 1000).catch(() => {})
  const pause = () => new Promise((goOn) => setTimeout(goOn))
  await pause()
  expect(links()).toEqual([])
  come()
  await pause()
  expect(links()).toEqual([])
  // Without that value there is no more to wait for either.
  fail(new Error('offline'))
  await pause()
  expect(links()).toHaveLength(1)
})
