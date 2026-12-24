import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Frame } from '../lib/analysis'
import { useMotion } from '../lib/motion'
import { loadHours, useHours } from './useHours'

const HOUR = 3_600_000

/** This many hours after the newest analysis. */
const frame = (hours: number, lead = 0): Frame => ({
  ms: hours * HOUR,
  lead,
  south: -90,
  west: -180,
  size: 90,
  columns: 4,
  tenths: new Int16Array(12),
})
const NEWEST = frame(0)
/** As the file has them: the newest first, and then away from it. */
const OTHERS = [frame(0), frame(3, 3), frame(6, 6), frame(-3, 3), frame(-6)]

let show: (isIntersecting: boolean) => void
let watched: Set<Element>

beforeEach(() => {
  vi.useFakeTimers()
  useMotion.setState({ paused: false })
  watched = new Set()
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      element: Element | null = null
      constructor(tell: (entries: object[]) => void) {
        show = (isIntersecting) => tell([{ isIntersecting: !isIntersecting }, { isIntersecting }])
      }
      observe(element: Element) {
        this.element = element
        watched.add(element)
      }
      disconnect() {
        watched.delete(this.element!)
      }
    },
  )
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const section = document.createElement('section')

function open(newest: Frame | string = NEWEST, others: Frame[] | string = OTHERS) {
  const { result, rerender } = renderHook((props) => useHours(props.newest, props.others, { current: section }), {
    initialProps: { newest, others },
  })
  return {
    rerender,
    now: () => result.current,
    /** The hour that is shown. */
    at: () => result.current.hours[result.current.at].ms / HOUR,
    toggle: () => act(() => result.current.toggle()),
    pick: (at: number) => act(() => result.current.pick(at)),
  }
}

const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms))

it('begins with the newest analysis, among the others in the order of time', () => {
  const { now } = open()
  expect(now().hours.map(({ ms }) => ms / HOUR)).toEqual([-6, -3, 0, 3, 6])
  // Not the copy of it: the other screens have this one.
  expect(now().hours[now().at]).toBe(NEWEST)
  expect(now().running).toBe(false)
})

it('has that one alone until the others are in, and stays with it then', () => {
  const { now, at, rerender } = open(NEWEST, 'loading')
  expect(now().hours).toEqual([NEWEST])
  rerender({ newest: NEWEST, others: OTHERS })
  expect(now().at).toBe(2)
  expect(at()).toBe(0)
})

it('leaves the copy that came with the site as soon as there are newer ones', () => {
  const copy = frame(-60)
  const { now, at, rerender } = open(copy, 'loading')
  expect(now()).toMatchObject({ hours: [copy], at: 0 })
  expect(now().newest).toBe(copy)
  rerender({ newest: copy, others: OTHERS })
  expect(now().hours.map(({ ms }) => ms / HOUR)).toEqual([-6, -3, 0, 3, 6])
  expect(at()).toBe(0)
  expect(now().newest).toBe(OTHERS[0])
})

it('goes on to a newer analysis among them, though the first is only one run older', () => {
  const { now, at } = open(frame(-6), OTHERS)
  expect(at()).toBe(0)
  expect(now().newest).toBe(OTHERS[0])
  // They have that time too.
  expect(now().hours.map(({ ms }) => ms / HOUR)).toEqual([-6, -3, 0, 3, 6])
})

it('stays with the newest analysis where the hours are one run older', () => {
  const next = frame(6)
  const { now, at } = open(next, OTHERS)
  expect(at()).toBe(6)
  expect(now().newest).toBe(next)
  expect(now().hours.map(({ ms }) => ms / HOUR)).toEqual([-6, -3, 0, 3, 6])
})

it.each(['loading', 'failed'])('has none while the newest is %s', (newest) => {
  const { now } = open(newest)
  expect(now()).toMatchObject({ hours: [], at: -1 })
})

it('goes to the time that is picked, and stays there', () => {
  const { at, pick } = open()
  pick(4)
  expect(at()).toBe(6)
  pass(10_000)
  expect(at()).toBe(6)
})

it('stays at the time that is picked when the hours come anew, as long as they have it', () => {
  const { now, at, pick, rerender } = open()
  pick(4)
  rerender({ newest: NEWEST, others: OTHERS.map((hour) => ({ ...hour })) })
  expect(at()).toBe(6)
  rerender({ newest: NEWEST, others: OTHERS.slice(0, 2) })
  expect(now().hours[now().at]).toBe(NEWEST)
})

it('goes by at a press, and from the end back to the beginning', () => {
  const { now, at, toggle } = open()
  toggle()
  expect(now().running).toBe(true)
  // At once.
  expect(at()).toBe(3)
  pass(600)
  expect(at()).toBe(3)
  pass(20)
  expect(at()).toBe(6)
  // The last one stays longer.
  pass(1600)
  expect(at()).toBe(6)
  pass(100)
  expect(at()).toBe(-6)
  pass(620)
  expect(at()).toBe(-3)
})

describe('while they go by', () => {
  it.each<[string, (hours: ReturnType<typeof open>) => void]>([
    ['the reader stops them', ({ toggle }) => toggle()],
    ['the reader pauses the site', () => act(() => useMotion.setState({ paused: true }))],
    ['the tab goes away', () => act(() => void document.dispatchEvent(new Event('visibilitychange')))],
    ['the map is out of sight', () => act(() => show(false))],
  ])('they stop when %s', (_, stop) => {
    const listen = vi.spyOn(document, 'addEventListener')
    const leave = vi.spyOn(document, 'removeEventListener')
    const hours = open()
    hours.toggle()
    expect(watched).toEqual(new Set([section]))
    stop(hours)
    expect(hours.now().running).toBe(false)
    // Nothing goes on watching.
    expect(watched.size).toBe(0)
    expect(listen).toHaveBeenCalled()
    expect(leave.mock.calls).toEqual(listen.mock.calls)
    pass(10_000)
    expect(hours.at()).toBe(3)
  })

  it('they stop at a time that is picked', () => {
    const { now, at, toggle, pick } = open()
    toggle()
    pick(0)
    expect(now().running).toBe(false)
    pass(10_000)
    expect(at()).toBe(-6)
  })

  it('they go on as long as the map can be seen', () => {
    const { now, toggle } = open()
    toggle()
    act(() => show(true))
    expect(now().running).toBe(true)
  })
})

it('goes by on a site that is paused too, if it is asked to', () => {
  useMotion.setState({ paused: true })
  const { at, toggle } = open()
  toggle()
  pass(620)
  expect(at()).toBe(6)
})

it('does not go by again on its own once the site goes on', () => {
  const { now, toggle } = open()
  toggle()
  act(() => useMotion.setState({ paused: true }))
  act(() => useMotion.setState({ paused: false }))
  expect(now().running).toBe(false)
})

it('asks for the file after what the page needs first', async () => {
  const fetch = vi.fn(async (_url: string, _how: RequestInit) => new Response('', { status: 503 }))
  vi.stubGlobal('fetch', fetch)
  await expect(loadHours()).rejects.toThrow('status 503')
  const [url, how] = fetch.mock.lastCall!
  expect(url).toMatch(/^https:.+\/timeline\/pm25-pack\.v1\.ndjson$/)
  expect(how).toMatchObject({ priority: 'low', signal: expect.any(AbortSignal) })
})
