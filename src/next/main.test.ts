import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { start, asked, map } = vi.hoisted(() => {
  const asked: string[] = []
  return { asked, start: vi.fn(() => void asked.push('start')), map: { comes: true } }
})
vi.mock('./start', () => ({ start }))
vi.mock('./screens', () => ({
  LATER: {
    // Not a mock: those take care of a rejection that nobody else does.
    map: async () => {
      asked.push('map')
      if (!map.comes) throw new Error('offline')
    },
  },
}))

async function open(address: string) {
  window.history.replaceState(null, '', address)
  await import('./main')
  await vi.waitFor(() => expect(start).toHaveBeenCalledOnce())
}

beforeEach(() => {
  vi.resetModules()
  map.comes = true
})

afterEach(() => {
  asked.length = 0
  start.mockClear()
})

describe('the start', () => {
  it('asks for the code of the screen at the address without waiting for the rest', async () => {
    await open('/next/globe')
    expect(asked).toEqual(['map', 'start'])
    expect(start).toHaveBeenCalledWith({ kind: 'screen', screen: 'map', params: {} })
  })

  it('goes on when that code does not come', async () => {
    map.comes = false
    await open('/next/globe')
    expect(asked).toEqual(['map', 'start'])
  })

  it.each([
    ['/next', { kind: 'screen', screen: 'home', params: {} }],
    ['/next/nowhere', { kind: 'missing' }],
  ])('asks for no other screen at %s', async (address, place) => {
    await open(address)
    expect(asked).toEqual(['start'])
    expect(start).toHaveBeenCalledWith(place)
  })
})
