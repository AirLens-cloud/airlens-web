import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fetchTime, useTime } from './time'

const answer = (text: string, status = 206) => {
  const fetch = vi.fn(async (_url: string, _how: RequestInit) => new Response(text, { status }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('reads the time from the first bytes, and asks for no more', async () => {
  // They end in the middle of something.
  const fetch = answer('{"refTime":"2026-12-24T13:50:30.599998+00:00","source":"VIIRS_NO')
  expect(await fetchTime('/fires.json')).toBe(Date.UTC(2026, 11, 24, 13, 50, 30, 599))
  const [file, how] = fetch.mock.lastCall!
  expect(file).toBe('/fires.json')
  expect(how.headers).toEqual({ Range: 'bytes=0-499' })
  expect(how.signal).toBeInstanceOf(AbortSignal)
})

it('takes the first of several, whether or not a space stands before it', async () => {
  answer('[{"header":{"nx":180,"refTime": "2026-12-24T06:00:00+00:00"},"data":[]},{"header":{"refTime": "2026-12-25T06:00:00+00:00"}}]', 200)
  expect(await fetchTime('/wind.json')).toBe(Date.UTC(2026, 11, 24, 6))
})

it.each([
  ['is missing', '{}', 404],
  ['does not say when it is from', '{"source":"VIIRS"}', 206],
  ['has a time that is none', '{"refTime":"soon"}', 206],
])('fails for a file that %s', async (_, text, status) => {
  answer(text, status)
  expect(await fetchTime('/fires.json')).toBe('failed')
})

it('keeps the times of two files apart', async () => {
  vi.stubGlobal('fetch', vi.fn(async (file: string) => new Response(`{"refTime":"2026-12-${file.slice(1)}"}`)))
  const { result } = renderHook(() => [useTime('/23'), useTime('/24')])
  expect(result.current).toEqual(['loading', 'loading'])
  await waitFor(() => expect(result.current).toEqual([Date.UTC(2026, 11, 23), Date.UTC(2026, 11, 24)]))
})

it('fails where there is no connection', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))))
  expect(await fetchTime('/fires.json')).toBe('failed')
})
