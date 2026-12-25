/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useMotion } from '../lib/motion'
import Room from './Room'

const find = (what: string) => document.querySelector<HTMLElement>(what)!
const strips = () => [...document.querySelectorAll<HTMLElement>('.nx-room-curtain i')]
const swayOf = (strip: HTMLElement) => Number(strip.style.getPropertyValue('--sway'))

let still: boolean

beforeEach(() => {
  still = false
  vi.stubGlobal('matchMedia', () => ({ matches: still, addEventListener() {}, removeEventListener() {} }))
  useMotion.setState({ paused: false, moving: [] })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const open = () =>
  render(
    <Room outside={<i id="view" />} sill="Outside: Delhi">
      <p>A story</p>
    </Room>,
  )

it('has the view behind its window and the text on its wall', () => {
  open()
  expect(find('.nx-room-glass #view')).not.toBeNull()
  expect(find('.nx-room-wall').textContent).toBe('A story')
  // The view has said it already.
  expect(find('.nx-room-sill').getAttribute('aria-hidden')).toBe('true')
  expect(find('.nx-room-sill').textContent).toBe('Outside: Delhi')
})

it('has a curtain that is held at the top, sways most in the middle and lies on the desk', () => {
  open()
  const sways = strips().map(swayOf)
  expect(sways).toHaveLength(40)
  expect(strips().map((strip) => strip.style.getPropertyValue('--at'))).toEqual(sways.map((_, at) => `${at}`))
  expect(sways[0]).toBeLessThan(0.01)
  expect(Math.max(...sways)).toBeGreaterThan(0.95)
  expect(sways[39]).toBeLessThan(0.01)
  // Without a tear between two of them.
  expect(Math.max(...sways.slice(1).map((sway, at) => Math.abs(sway - sways[at])))).toBeLessThan(0.12)
})

it('can be paused from the header for as long as it is there', () => {
  const { unmount } = open()
  expect(useMotion.getState().moving).toHaveLength(1)
  expect(find('.nx-room-curtain').dataset.still).toBeUndefined()
  act(() => useMotion.getState().setPaused(true))
  expect(find('.nx-room-curtain').dataset.still).toBe('true')
  unmount()
  expect(useMotion.getState().moving).toEqual([])
})

it('stands still for a reader who asks for less motion', () => {
  still = true
  open()
  expect(find('.nx-room-curtain').dataset.still).toBe('true')
})

it('lets a press through to the text everywhere but on the desk, which hides it', () => {
  open()
  // The styles of a component are left out of the tests.
  document.head.append(
    Object.assign(document.createElement('style'), {
      id: 'room',
      textContent: readFileSync('src/next/story/room.css', 'utf8'),
    }),
  )
  expect(getComputedStyle(find('.nx-room-front')).pointerEvents).toBe('none')
  expect(getComputedStyle(find('.nx-room-desk')).pointerEvents).toBe('auto')
  find('#room').remove()
})
