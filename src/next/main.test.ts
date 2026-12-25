import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ANALYSIS_URL, BLOG_FEED_URL, FORECAST_URL, NEWS_FEED_URL } from '../lib/config/dataSources'
import type { ScreenCode } from './screens'

/** Something that comes when the test says so. */
function awaited<T>() {
  let come = (_: T) => {}
  let fail = (_: Error) => {}
  const promise = new Promise<T>((resolve, reject) => {
    come = resolve
    fail = reject
  })
  return { promise, come, fail }
}

let asked: string[]
let code: ReturnType<typeof awaited<ScreenCode>>
let rest: ReturnType<typeof awaited<{ start: typeof start }>>
const start = vi.fn()

async function open(address: string) {
  window.history.replaceState(null, '', address)
  await import('./main')
  await vi.waitFor(() => expect(asked).toContain('the rest'))
}

beforeEach(() => {
  document.head.replaceChildren()
  vi.resetModules()
  start.mockClear()
  asked = []
  code = awaited()
  rest = awaited()
  vi.doMock('./start', () => {
    asked.push('the rest')
    return rest.promise
  })
  const ask = (_: object, screen: string) => () => {
    asked.push(`the ${screen}`)
    return code.promise
  }
  vi.doMock('./screens', () => ({ SCREENS: new Proxy({}, { get: ask }) }))
  vi.doMock('./frames', () => {
    asked.push('the frames')
    return {}
  })
})

/** The files that come before the screen asks for them, as it will ask for them. Or they would come twice. */
const early = () =>
  [...document.head.querySelectorAll<HTMLLinkElement>('link[rel=preload]')].map(({ as, crossOrigin, href }) => {
    expect([as, crossOrigin]).toEqual(['fetch', 'anonymous'])
    return href
  })

const NOW = [ANALYSIS_URL, FORECAST_URL]
const pause = () => new Promise((goOn) => setTimeout(goOn))

describe('the start', () => {
  it('asks for the code of the screen at the address and for the rest at once', async () => {
    await open('/next/globe')
    // Neither has come yet.
    expect(asked).toEqual(['the map', 'the rest'])
    expect(start).not.toHaveBeenCalled()
    rest.come({ start })
    // Nor does it wait for the map then.
    await vi.waitFor(() => expect(start).toHaveBeenCalled())
    expect(start).toHaveBeenCalledExactlyOnceWith({ kind: 'screen', screen: 'map', params: {} }, code.promise)
  })

  it('has the visitor statistics count a page once, before their script comes', async () => {
    // It would take every new address for another page: the language in it, a part to go to.
    delete (window as { __cfBeacon?: unknown }).__cfBeacon
    await open('/next/globe')
    expect(window).toHaveProperty('__cfBeacon', { spa: false })
  })

  it.each([
    ['/next/blog', [BLOG_FEED_URL], NOW],
    ['/next/blog/a-story', [BLOG_FEED_URL], NOW],
    ['/next/news/an-article', [NEWS_FEED_URL], NOW],
    ['/next/globe', [], []],
    ['/next/nowhere', [], []],
  ])('asks for the text of %s along with its code, and then for the values next to it', async (address, text, values) => {
    await open(address)
    expect(early()).toEqual(text)
    code.come({ default: () => null })
    await pause()
    expect(early()).toEqual([...text, ...values])
  })

  it('asks for no text that the server has put into the page', async () => {
    const given = Object.assign(document.createElement('script'), { type: 'application/json', id: 'given' })
    document.head.append(given)
    await open('/next/blog/a-story')
    expect(early()).toEqual([])
    code.come({ default: () => null })
    await pause()
    expect(early()).toEqual(NOW)
  })

  it('counts the frames only where the address asks for that', async () => {
    await open('/next/globe?fps')
    await vi.waitFor(() => expect(asked).toContain('the frames'))
  })

  it('goes on when that code does not come, and asks for no values then', async () => {
    await open('/next/blog/a-story')
    // Nobody else takes care of this: the test run would end with an error.
    code.fail(new Error('offline'))
    rest.come({ start })
    await vi.waitFor(() => expect(start).toHaveBeenCalledOnce())
    expect(early()).toEqual([BLOG_FEED_URL])
  })

  it.each([
    ['/next', { kind: 'screen', screen: 'home', params: {} }, ['the home', 'the rest']],
    // That there is nothing is a screen as well.
    ['/next/nowhere', { kind: 'missing' }, ['the missing', 'the rest']],
  ])('asks for what there is to see at %s, and for no more', async (address, place, parts) => {
    await open(address)
    rest.come({ start })
    await vi.waitFor(() => expect(start).toHaveBeenCalledExactlyOnceWith(place, code.promise))
    expect(asked).toEqual(parts)
  })
})
