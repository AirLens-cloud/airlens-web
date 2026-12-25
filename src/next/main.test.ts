import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BLOG_FEED_URL, NEWS_FEED_URL } from '../lib/config/dataSources'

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
let map: ReturnType<typeof awaited<void>>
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
  map = awaited()
  rest = awaited()
  vi.doMock('./start', () => {
    asked.push('the rest')
    return rest.promise
  })
  const code = (_: object, screen: string) => () => {
    asked.push(`the ${screen}`)
    return screen === 'map' ? map.promise : Promise.resolve()
  }
  vi.doMock('./screens', () => ({ LATER: new Proxy({}, { get: code }) }))
  vi.doMock('./frames', () => {
    asked.push('the frames')
    return {}
  })
})

describe('the start', () => {
  it('asks for the code of the screen at the address and for the rest at once', async () => {
    await open('/next/globe')
    // Neither has come yet.
    expect(asked).toEqual(['the map', 'the rest'])
    expect(start).not.toHaveBeenCalled()
    rest.come({ start })
    // Nor does it wait for the map then.
    await vi.waitFor(() => expect(start).toHaveBeenCalled())
    expect(start).toHaveBeenCalledExactlyOnceWith({ kind: 'screen', screen: 'map', params: {} })
  })

  it('has the visitor statistics count a page once, before their script comes', async () => {
    // It would take every new address for another page: the language in it, a part to go to.
    delete (window as { __cfBeacon?: unknown }).__cfBeacon
    await open('/next/globe')
    expect(window).toHaveProperty('__cfBeacon', { spa: false })
  })

  it.each([
    ['/next/blog', [BLOG_FEED_URL]],
    ['/next/blog/a-story', [BLOG_FEED_URL]],
    ['/next/news/an-article', [NEWS_FEED_URL]],
    ['/next/globe', []],
    ['/next/nowhere', []],
  ])('asks for the text that %s opens with along with its code', async (address, files) => {
    await open(address)
    const early = [...document.head.querySelectorAll<HTMLLinkElement>('link[rel=preload]')]
    // As the page will ask for them, or they would come twice.
    expect(early.map(({ as, crossOrigin, href }) => [as, crossOrigin, href])).toEqual(
      files.map((file) => ['fetch', 'anonymous', file]),
    )
  })

  it('asks for no text that the server has put into the page', async () => {
    const given = Object.assign(document.createElement('script'), { type: 'application/json', id: 'given' })
    document.head.append(given)
    await open('/next/blog/a-story')
    expect(document.head.querySelector('link')).toBeNull()
  })

  it('counts the frames only where the address asks for that', async () => {
    await open('/next/globe?fps')
    await vi.waitFor(() => expect(asked).toContain('the frames'))
  })

  it('goes on when that code does not come', async () => {
    await open('/next/globe')
    // Nobody else takes care of this: the test run would end with an error.
    map.fail(new Error('offline'))
    rest.come({ start })
    await vi.waitFor(() => expect(start).toHaveBeenCalledOnce())
  })

  it.each([
    ['/next', { kind: 'screen', screen: 'home', params: {} }, ['the rest']],
    // That there is nothing is a screen as well.
    ['/next/nowhere', { kind: 'missing' }, ['the missing', 'the rest']],
  ])('asks for what there is to see at %s, and for no more', async (address, place, parts) => {
    await open(address)
    rest.come({ start })
    await vi.waitFor(() => expect(start).toHaveBeenCalledExactlyOnceWith(place))
    expect(asked).toEqual(parts)
  })
})
