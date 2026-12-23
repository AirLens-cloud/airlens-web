import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useMotion, usePlaying } from './motion'

function askForLessMotion(asked: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: asked && query === '(prefers-reduced-motion: reduce)',
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

beforeEach(() => {
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  })
})

afterEach(() => {
  cleanup()
  useMotion.setState({ paused: false })
  vi.unstubAllGlobals()
})

describe('motion', () => {
  it('plays until it is paused, and again after that', () => {
    askForLessMotion(false)
    const { result } = renderHook(usePlaying)
    expect(result.current).toBe(true)
    act(() => useMotion.getState().setPaused(true))
    expect(result.current).toBe(false)
    act(() => useMotion.getState().setPaused(false))
    expect(result.current).toBe(true)
  })

  it('never plays where the system asks for less motion', () => {
    askForLessMotion(true)
    expect(renderHook(usePlaying).result.current).toBe(false)
  })

  it('remembers the pause on the next visit, and forgets it once it plays again', async () => {
    const pausedOnNextVisit = async () => {
      vi.resetModules()
      return (await import('./motion')).useMotion.getState().paused
    }
    useMotion.getState().setPaused(true)
    expect(await pausedOnNextVisit()).toBe(true)
    useMotion.getState().setPaused(false)
    expect(await pausedOnNextVisit()).toBe(false)
  })
})
