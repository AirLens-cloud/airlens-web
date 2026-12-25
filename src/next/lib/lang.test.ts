import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { langOf, startLang, useLang } from './lang'

const open = (address: string) => window.history.replaceState(null, '', address)
const current = () => window.location.pathname + window.location.search + window.location.hash

/** The test browser has no working localStorage (see useResolvedLocation.test.ts). */
function memoryStorage() {
  const kept = new Map<string, string>()
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage())
  useLang.setState({ lang: 'en' })
  open('/next')
})

afterEach(() => vi.unstubAllGlobals())

it('tells the language of a text by its letters', () => {
  expect(['Mongabay: smoke', '몽가베이(Mongabay)의 기록', ''].map(langOf)).toEqual(['en', 'ko', 'en'])
})

describe('language', () => {
  it('is English until someone chooses', () => {
    startLang()
    expect(useLang.getState().lang).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(current()).toBe('/next')
  })

  it('remembers the last choice and puts it in the address, ready to share', () => {
    useLang.getState().choose('ko')
    open('/next/today?city=seoul#now')
    startLang()
    expect(useLang.getState().lang).toBe('ko')
    expect(document.documentElement.lang).toBe('ko')
    expect(current()).toBe('/next/today?city=seoul&lang=ko#now')
  })

  it('follows the address over the last choice', () => {
    useLang.getState().choose('ko')
    open('/next?lang=en')
    startLang()
    expect(useLang.getState().lang).toBe('en')
    expect(current()).toBe('/next')
    // Links inside the site do not carry the language, so it has to stick.
    open('/next/today')
    startLang()
    expect(useLang.getState().lang).toBe('en')
  })

  it('keeps a later choice when Back returns to a page left in another language', () => {
    useLang.getState().choose('en')
    open('/next?lang=ko')
    startLang(true)
    expect(useLang.getState().lang).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(current()).toBe('/next')
  })

  it('ignores a language it does not have', () => {
    open('/next?lang=fr')
    startLang()
    expect(useLang.getState().lang).toBe('en')
  })

  it('still switches when the browser blocks storage', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
    startLang()
    useLang.getState().choose('ko')
    expect(useLang.getState().lang).toBe('ko')
    // Back: nothing was kept, so the address is all there is to go by.
    startLang(true)
    expect(useLang.getState().lang).toBe('ko')
  })
})
