import { describe, expect, it } from 'vitest'
import { SkyState, type View } from './skyState'

const LOADED = { picture: true, word: true }
const SEOUL: View = { picture: 'hills', word: 'Seoul', pm25: 40 }
const TOKYO: View = { picture: 'plain', word: 'Tokyo', pm25: 12 }

/** Shows `view` for ten seconds. Returns what each frame started from. */
function run(sky: SkyState, view: View, ready = LOADED) {
  sky.view = view
  return Array.from({ length: 600 }, () => {
    const frame = { picture: sky.picture, word: sky.word, ...values(sky) }
    sky.step(1 / 60, ready)
    return frame
  })
}

const values = ({ haze, cover, ink }: SkyState) => ({
  haze: haze.value,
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
