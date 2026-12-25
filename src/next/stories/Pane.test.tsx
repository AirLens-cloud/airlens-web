/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Pane from './Pane'

let near: () => void

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(tell: (entries: object[]) => void) {
        near = () => tell([{ isIntersecting: true }])
      }
      observe() {}
      disconnect() {}
    },
  )
})

afterEach(() => {
  cleanup()
  document.head.replaceChildren()
  vi.unstubAllGlobals()
})

it('takes the words away under the sky of a story without a place, but not its cover', () => {
  // From the disk: Vitest leaves nothing of a sheet that a module imports.
  const sheet = document.head.appendChild(document.createElement('style'))
  sheet.textContent = readFileSync('src/next/stories/stories.css', 'utf8')
  render(
    <section className="nx-tales">
      <Pane ref={null} />
    </section>,
  )
  act(() => near())
  const seen = (what: string) => getComputedStyle(document.querySelector(what)!).visibility
  expect(seen('.nx-sky-veil[data-covered]')).toBe('visible')
  expect(seen('.nx-tales-note[data-covered]')).toBe('hidden')
})
