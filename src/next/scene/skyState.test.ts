import { describe, expect, it } from 'vitest'
import { SkyState, type Cut, type Moment, type View } from './skyState'

const LOADED = { picture: true, word: true }
const SEOUL: View = { picture: 'hills', word: 'Seoul', pm25: 40 }
const TOKYO: View = { picture: 'plain', word: 'Tokyo', pm25: 12 }

/** Shows `view` for ten seconds. Returns what each frame started from. */
function run(sky: SkyState, view: View, ready = LOADED) {
  sky.view = view
  return Array.from({ length: 600 }, () => {
    const frame = { picture: sky.picture, word: sky.word, cut: sky.cut, air: air(sky), ...values(sky) }
    sky.step(1 / 60, ready)
    return frame
  })
}

/** The haze of every hour. */
const air = ({ hazes }: SkyState) => hazes.map((haze) => haze.value)

const values = ({ hazes, cover, ink }: SkyState) => ({
  haze: hazes[0].value,
  cover: cover.value,
  ink: ink.value,
})

describe('SkyState', () => {
  it('stays covered while there is no value', () => {
    const sky = new SkyState()
    const frames = run(sky, { ...SEOUL, pm25: null })
    expect(sky.picture).toBe('hills')
    expect(frames.every((frame) => frame.cover === 1)).toBe(true)
  })

  it('opens on clear air, and the haze comes in once the cover has lifted', () => {
    const sky = new SkyState()
    const frames = run(sky, SEOUL)
    expect(frames.filter((frame) => frame.cover > 0.3).every((frame) => frame.haze === 2)).toBe(true)
    // It comes in slowly: no frame may jump.
    const steps = frames.slice(1).map((frame, i) => frame.haze - frames[i].haze)
    expect(Math.max(...steps)).toBeLessThan(1)
    expect(values(sky)).toEqual({ haze: 40, cover: 0, ink: 1 })
  })

  it('opens on clear air too when the value comes after the picture', () => {
    const sky = new SkyState()
    sky.view = { ...SEOUL, pm25: null }
    sky.step(Infinity, LOADED) // the first picture is there at once
    const frames = run(sky, SEOUL)
    expect(frames.filter((frame) => frame.cover > 0.3).every((frame) => frame.haze === 2)).toBe(true)
    expect(values(sky)).toEqual({ haze: 40, cover: 0, ink: 1 })
  })

  it('changes the picture under the cover, and the name once the old one has faded', () => {
    const sky = new SkyState()
    run(sky, SEOUL)
    const frames = run(sky, TOKYO)
    expect(frames.findLast((frame) => frame.picture === 'hills')!.cover).toBeGreaterThan(0.98)
    expect(frames.findLast((frame) => frame.word === 'Seoul')!.ink).toBeLessThan(0.02)
    expect(sky).toMatchObject({ picture: 'plain', word: 'Tokyo' })
    expect(values(sky)).toEqual({ haze: 12, cover: 0, ink: 1 })
  })

  it('stays covered until the new picture has loaded', () => {
    const sky = new SkyState()
    run(sky, SEOUL)
    run(sky, TOKYO, { picture: false, word: false })
    expect(sky).toMatchObject({ picture: 'hills', word: 'Seoul' })
    expect(values(sky)).toMatchObject({ cover: 1, ink: 0 })
  })

  it('has the new haze in place before the cover lifts again', () => {
    const sky = new SkyState()
    run(sky, SEOUL)
    run(sky, { ...SEOUL, pm25: null })
    const frames = run(sky, { ...SEOUL, pm25: 90 })
    expect(frames.filter((frame) => frame.cover < 0.98).every((frame) => frame.haze === 90)).toBe(true)
  })

  it('goes straight to the end when nothing may move', () => {
    const sky = new SkyState()
    sky.view = SEOUL
    sky.step(Infinity, LOADED)
    expect(sky).toMatchObject({ picture: 'hills', word: 'Seoul' })
    expect(values(sky)).toEqual({ haze: 40, cover: 0, ink: 1 })
    expect(sky.step(Infinity, LOADED)).toBe(false)

    sky.view = TOKYO
    sky.step(Infinity, { picture: false, word: false })
    expect(values(sky)).toMatchObject({ cover: 1, ink: 0 })
  })
})

describe('SkyState over the day ahead', () => {
  const at = (moment: Partial<Moment>): View => ({
    ...SEOUL,
    moment: () => ({ light: 1, sun: 30, pm25: 90, clock: '14:00', sunk: 0, ...moment }),
  })

  it('takes on the haze of the hour as its light comes in', () => {
    const sky = new SkyState()
    run(sky, at({ light: 0 }))
    expect(sky.hazes[0].value).toBe(40)
    run(sky, at({ light: 0.5 }))
    expect(sky.hazes[0].value).toBe(65)
    run(sky, at({}))
    expect(sky.hazes[0].value).toBe(90)
    // The page has no hours for this place yet, or no longer.
    run(sky, { ...SEOUL, moment: () => null })
    expect(sky).toMatchObject({ word: 'Seoul', moment: { light: 0, sunk: 0 } })
    expect(sky.hazes[0].value).toBe(40)
  })

  it('writes the time over the name, and the next one over that, without a fade', () => {
    const sky = new SkyState()
    run(sky, SEOUL)
    for (const [moment, word] of [
      [{ sunk: 1 }, '14:00'],
      [{}, '14:00'],
      [{ clock: '15:00' }, '15:00'],
      [{ clock: null, sunk: 1 }, 'Seoul'],
    ] as const) {
      sky.view = at(moment)
      sky.step(1 / 60, LOADED)
      expect(sky.word).toBe(word)
      expect(sky.ink.value).toBe(1)
    }
  })

  it('waits for the letters of the clock', () => {
    const sky = new SkyState()
    run(sky, SEOUL)
    run(sky, at({}), { picture: true, word: false })
    expect(sky.word).toBe('Seoul')
  })

  it('keeps up with a reader who goes from hour to hour', () => {
    /** The haze half a second after `view` took the place of the same one in clear air. */
    const soon = (view: View) => {
      const sky = new SkyState()
      run(sky, { ...view, pm25: 0, moment: view.moment && at({ pm25: 0 }).moment })
      sky.view = view
      for (let i = 0; i < 30; i++) sky.step(1 / 60, LOADED)
      return sky.hazes[0].value
    }
    expect(soon(at({ pm25: 100 }))).toBeGreaterThan(75)
    // Or tries a number, which stands there as the clock does.
    expect(soon({ ...at({ light: 0 }), pm25: 100 })).toBeGreaterThan(75)
    expect(soon({ ...SEOUL, pm25: 100 })).toBeLessThan(60)
  })

  it.each<Partial<Moment>>([{ light: 0.4 }, { sun: 12 }, { sunk: 0.3 }, { square: 40 }])(
    'is moving while the reader scrolls it to %j',
    (moment) => {
      const sky = new SkyState()
      run(sky, at({ pm25: SEOUL.pm25! })) // so that the haze has nowhere to go
      expect(sky.step(1 / 60, LOADED)).toBe(false)
      sky.view = at({ pm25: SEOUL.pm25!, ...moment })
      expect(sky.step(1 / 60, LOADED)).toBe(true)
      expect(sky.step(1 / 60, LOADED)).toBe(false)
    },
  )
})

describe('SkyState cut into slices', () => {
  const cut = (of: string, ...air: number[]): Cut => ({
    of,
    slices: air.map((pm25, i) => ({ pm25, sun: i * 15 })),
    edges: () => air.map((_, i) => i * 100),
  })
  const seoul: View = { ...SEOUL, cut: cut('Seoul', 40, 60, 20) }
  /** Another place with hills, so that the picture stays. */
  const jeju: View = { ...SEOUL, word: 'Jeju', pm25: 9, cut: cut('Jeju', 9, 12, 5) }

  it('opens every slice on clear air, and lets the haze of each come in', () => {
    const sky = new SkyState()
    const frames = run(sky, seoul)
    expect(frames.findLast((frame) => frame.cover > 0.3)!.air).toEqual([2, 2, 2])
    expect(air(sky)).toEqual([40, 60, 20])
    expect(sky.cover.value).toBe(0)
  })

  it('changes to those of another place under the cover', () => {
    const sky = new SkyState()
    run(sky, seoul)
    const frames = run(sky, jeju)
    const last = frames.findLast((frame) => frame.cut === seoul.cut)!
    expect(last.cover).toBeGreaterThan(0.98)
    expect(last.air).toEqual([40, 60, 20])
    expect(frames.find((frame) => frame.cut === jeju.cut)!.air).toEqual([9, 12, 5])
    expect(sky.cover.value).toBe(0)
  })

  it('goes on to the next hour in the open', () => {
    const sky = new SkyState()
    run(sky, seoul)
    const later: View = { ...SEOUL, cut: cut('Seoul', 60, 20) }
    sky.view = later
    sky.step(1 / 60, LOADED)
    expect(sky.cut).toBe(later.cut)
    expect(sky.cover.value).toBe(0)
    expect(air(sky)[0]).toBeGreaterThan(40)
    expect(air(sky)[0]).toBeLessThan(42)
    run(sky, later)
    expect(air(sky).slice(0, 2)).toEqual([60, 20])
  })

  it('goes along with slices that depend on where the reader is', () => {
    const sky = new SkyState()
    let now = cut('Seoul', 40, 60)
    const live: Cut = { ...now, get slices() { return now.slices } }
    run(sky, { ...SEOUL, cut: live })
    expect(air(sky)).toEqual([40, 60])
    now = cut('Seoul', 0, 0, 0)
    run(sky, { ...SEOUL, cut: live })
    expect(air(sky)).toEqual([0, 0, 0])
    expect(sky.cover.value).toBe(0)
  })

  it('becomes one view again, under the cover, where there are none', () => {
    const sky = new SkyState()
    run(sky, seoul)
    sky.view = SEOUL
    sky.step(1 / 60, LOADED)
    expect(sky.cut).toBe(seoul.cut)
    run(sky, { ...SEOUL, pm25: 33 })
    expect(sky.cut).toBeUndefined()
    expect(values(sky)).toMatchObject({ haze: 33, cover: 0 })
  })
})
