import { beforeEach, describe, expect, it } from 'vitest'
import { Steam } from './steam'

const ROOM = { width: 1440, height: 900, top: 200, bottom: 760 }
const PHONE = { width: 390, height: 844, top: 300, bottom: 660 }

let steam: Steam
let room: typeof ROOM

/** How clear the window is there: 0 for steam, 1 and more for clear. */
function clearAt(x: number, y: number): number {
  const { columns, wiped } = steam
  const rows = wiped.length / columns
  const row = Math.floor((y / room.height) * rows)
  return wiped[row * columns + Math.floor((x / room.width) * columns)]
}

/** Time goes by, as many frames a second as a screen shows. */
function wait(seconds: number) {
  let more = true
  for (let frame = 0; frame < Math.round(seconds * 60); frame++) more = steam.step(1 / 60)
  return more
}

function begin(size = ROOM) {
  room = size
  steam = new Steam()
  steam.fit(size)
}
beforeEach(() => begin())

describe('the hand of the screen', () => {
  it('begins with steam all over', () => {
    expect(steam.step(0)).toBe(true)
    expect(Math.max(...steam.wiped)).toBe(0)
  })

  it('goes across the top, back through the middle and across the bottom', () => {
    const left = 0.2 * room.width
    const right = 0.8 * room.width
    expect(wait(0.4)).toBe(true)
    expect(clearAt(left, 330)).toBeGreaterThan(1)
    expect(clearAt(right, 330)).toBe(0)
    wait(0.45)
    expect(clearAt(right, 330)).toBeGreaterThan(1)
    // On its way back it comes from the right.
    expect(clearAt(right, 500)).toBeGreaterThan(1)
    expect(clearAt(left, 560)).toBe(0)
    wait(0.45)
    expect(clearAt(left, 500)).toBeGreaterThan(1)
    expect(clearAt(right, 700)).toBe(0)
    wait(0.6)
    expect(clearAt(right, 650)).toBeGreaterThan(1)
  })

  it.each([
    ['a computer', ROOM],
    ['a phone', PHONE],
  ])('leaves what stands on the window of %s on steam', (_what, size) => {
    begin(size)
    expect(wait(2)).toBe(false)
    const middle = room.width / 2
    const { top, bottom } = room
    const high = bottom - top
    // The arm goes in an arch, so in the middle everything is a little higher.
    for (let y = top + 0.05 * high; y < bottom - 0.25 * high; y += 20) {
      expect(clearAt(middle, y), `${y}`).toBeGreaterThan(0.9)
    }
    expect(clearAt(middle, top - 0.11 * high)).toBeLessThan(0.05)
    expect(clearAt(0.15 * room.width, top - 10)).toBeLessThan(0.05)
    expect(clearAt(middle, bottom)).toBeLessThan(0.05)
  })

  it('stays wiped, and asks for no more frames', () => {
    wait(2)
    const before = steam.wiped.slice()
    expect(wait(30)).toBe(false)
    expect(steam.wiped).toEqual(before)
  })

  it('is done at once while the motion is paused', () => {
    expect(steam.step(Infinity)).toBe(false)
    const paused = steam.wiped.slice()
    begin()
    wait(2)
    expect(steam.wiped).toEqual(paused)
  })

  it('wipes a window of another size anew, as far as it was', () => {
    wait(2)
    room = PHONE
    steam.fit(PHONE)
    steam.step(0)
    const turned = steam.wiped.slice()
    begin(PHONE)
    wait(2)
    expect(steam.wiped).toEqual(turned)
  })
})

describe('the hand of the reader', () => {
  it('wipes where it goes, in one stroke', () => {
    steam.rub(100, 60, 1000)
    steam.rub(700, 60, 1100)
    expect(steam.step(0)).toBe(true)
    for (let x = 100; x <= 700; x += 50) expect(clearAt(x, 60), `${x}`).toBeGreaterThan(1)
    expect(clearAt(900, 60)).toBe(0)
  })

  it.each([
    ['lifted', () => steam.lift(), 1100],
    ['still for a while', () => {}, 1300],
  ])('begins anew after it was %s', (_what, rest, later) => {
    steam.rub(100, 60, 1000)
    rest()
    steam.rub(700, 60, later)
    steam.step(0)
    expect(clearAt(100, 60)).toBeGreaterThan(1)
    expect(clearAt(400, 60)).toBe(0)
    expect(clearAt(700, 60)).toBeGreaterThan(1)
  })

  it('is smaller on a phone', () => {
    const at = (size: typeof ROOM) => {
      begin(size)
      steam.rub(size.width / 2, 100, 0)
      steam.step(0)
      return clearAt(size.width / 2, 100 + size.height * 0.085)
    }
    expect(at(ROOM)).toBeGreaterThan(0.3)
    expect(at(PHONE)).toBe(0)
  })

  it('is steamed over again, and what the screen wiped is not', () => {
    wait(2)
    steam.rub(100, 60, 0)
    wait(4.5)
    expect(clearAt(100, 60)).toBeCloseTo(1.2 / Math.E, 1)
    wait(16)
    expect(clearAt(100, 60)).toBe(0)
    expect(clearAt(720, 480)).toBeGreaterThan(1)
  })

  it('asks for a frame while the motion is paused, and nothing steams over', () => {
    steam.step(Infinity)
    steam.rub(100, 60, 0)
    expect(steam.step(Infinity)).toBe(true)
    expect(steam.step(Infinity)).toBe(false)
    for (let frame = 0; frame < 600; frame++) steam.step(Infinity)
    expect(clearAt(100, 60)).toBeGreaterThan(1)
  })

  it('may go off the window, and come before its size is known', () => {
    steam.rub(-30, 450, 0)
    steam.rub(1470, 850, 300)
    steam.step(0)
    expect(clearAt(10, 450)).toBeGreaterThan(0.5)
    expect(clearAt(1430, 850)).toBeGreaterThan(0.5)
    // Not on the other side of it.
    expect(clearAt(1430, 450)).toBe(0)
    expect(clearAt(10, 850)).toBe(0)
    steam.rub(700, -900, 600)
    steam.rub(700, 1800, 700)
    steam.step(0)
    expect(clearAt(700, 10)).toBeGreaterThan(1)
    steam = new Steam()
    steam.rub(100, 60, 0)
    steam.step(0)
    expect(Math.max(...steam.wiped)).toBe(0)
  })
})
