import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let moreLetters: typeof import('./letters').moreLetters
let keptLetters: typeof import('./letters').keptLetters
let readCached: typeof import('../../lib/resourceCache').readCached
const links = () => [...document.head.querySelectorAll('link')]

/** Enough for a page to ask for more, once the last thing it asked for is here. */
const MOMENT_MS = 100
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)

beforeEach(async () => {
  vi.useFakeTimers()
  // What has been asked for once is kept.
  vi.resetModules()
  ;({ keptLetters, moreLetters } = await import('./letters'))
  readCached = (await import('../../lib/resourceCache')).readCached
})
afterEach(() => {
  document.head.replaceChildren()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('the list of letters', () => {
  const goOn = vi.fn()

  beforeEach(async () => {
    goOn.mockClear()
    void moreLetters().then(goOn)
    void moreLetters().then(goOn)
    await pass(MOMENT_MS)
  })

  it('is asked for once, however many wait for it, and is used when it is here', async () => {
    expect(links()).toHaveLength(1)
    const [list] = links()
    expect(list.getAttribute('href')).toBe('/fonts/wanted-sans/WantedSansVariable.css')
    // As a style sheet on its way it would hold back all that comes to the page, in Safari.
    expect([list.rel, list.as]).toEqual(['preload', 'style'])
    list.dispatchEvent(new Event('load'))
    expect(list.rel).toBe('stylesheet')
    await pass(0)
    expect(goOn).not.toHaveBeenCalled()
    list.dispatchEvent(new Event('load'))
    await pass(0)
    expect(goOn).toHaveBeenCalledTimes(2)
    expect(list.rel).toBe('stylesheet')
  })

  it.each([
    ['does not come', []],
    ['cannot be read', ['load']],
  ])('is not waited for if it %s', async (_, before) => {
    for (const event of [...before, 'error']) links()[0].dispatchEvent(new Event(event))
    await pass(0)
    expect(goOn).toHaveBeenCalledTimes(2)
  })
})

it('lets the values of the screen go first', async () => {
  let come = () => {}
  void readCached('a value', () => new Promise<void>((goOn) => (come = goOn)), 1000)
  void moreLetters()
  await pass(9000)
  expect(links()).toEqual([])
  come()
  await pass(MOMENT_MS)
  expect(links()).toHaveLength(1)
})

it('does not wait for ever for a value that neither comes nor fails', async () => {
  void readCached('a value', () => new Promise(() => {}), 1000)
  void moreLetters()
  await pass(9999)
  expect(links()).toEqual([])
  await pass(1)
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
    await pass(10_000)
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
