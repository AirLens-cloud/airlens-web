import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let moreLetters: typeof import('./letters').moreLetters
let keptLetters: typeof import('./letters').keptLetters
let readCached: typeof import('../../lib/resourceCache').readCached
const links = () => [...document.head.querySelectorAll('link')]

beforeEach(async () => {
  // What has been asked for once is kept.
  vi.resetModules()
  ;({ keptLetters, moreLetters } = await import('./letters'))
  readCached = (await import('../../lib/resourceCache')).readCached
})
afterEach(() => {
  document.head.replaceChildren()
  vi.restoreAllMocks()
})

describe('the list of letters', () => {
  const pause = () => new Promise((done) => setTimeout(done))
  const goOn = vi.fn()

  beforeEach(async () => {
    goOn.mockClear()
    void moreLetters().then(goOn)
    void moreLetters().then(goOn)
    await pause()
  })

  it('is asked for once, however many wait for it, and is used when it is here', async () => {
    expect(links()).toHaveLength(1)
    const [list] = links()
    expect(list.getAttribute('href')).toBe('/fonts/wanted-sans/WantedSansVariable.css')
    // As a style sheet on its way it would hold back all that comes to the page, in Safari.
    expect([list.rel, list.as]).toEqual(['preload', 'style'])
    list.dispatchEvent(new Event('load'))
    expect(list.rel).toBe('stylesheet')
    await pause()
    expect(goOn).not.toHaveBeenCalled()
    list.dispatchEvent(new Event('load'))
    await pause()
    expect(goOn).toHaveBeenCalledTimes(2)
    expect(list.rel).toBe('stylesheet')
  })

  it.each([
    ['does not come', []],
    ['cannot be read', ['load']],
  ])('is not waited for if it %s', async (_, before) => {
    for (const event of [...before, 'error']) links()[0].dispatchEvent(new Event(event))
    await pause()
    expect(goOn).toHaveBeenCalledTimes(2)
  })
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

describe('on the next page of a visit', () => {
  /** How much of the first piece came over the line, and the files that came before. */
  const came = (bytes: number | undefined, ...others: string[]) =>
    vi.spyOn(performance, 'getEntriesByType').mockImplementation((type) =>
      type === 'resource'
        ? ([
            ...others.map((name) => ({ name, transferSize: 0 })),
            { name: 'https://airlens.cloud/fonts/wanted-sans/woff2/WantedSansVariable.split.90.woff2', transferSize: bytes },
          ] as PerformanceResourceTiming[])
        : [],
    )

  it.each([
    ['nothing', 0],
    ['only that it is still the same', 320],
  ])('does not wait for the values where %s came of the first piece', async (_, bytes) => {
    came(bytes)
    void readCached('a value', () => new Promise(() => {}), 1000)
    keptLetters()
    expect(links()).toHaveLength(1)
    // The screen asks for them as well.
    void moreLetters()
    await new Promise((goOn) => setTimeout(goOn))
    expect(links()).toHaveLength(1)
  })

  it.each([
    ['it came whole', 44_656],
    ['the browser does not say', undefined],
  ])('waits as on the first one where %s', (_, bytes) => {
    // That the script is still here says nothing of the letters.
    came(bytes, 'https://airlens.cloud/assets/next-1a2b.js')
    keptLetters()
    expect(links()).toEqual([])
  })
})
