/// <reference types="node" />
// Declared colours only. Text over a moving scene is measured on the rendered
// screen instead, at its lowest and its highest value (DESIGN.md §9-4).
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const styles = (file: string) => fs.readFileSync(path.join(path.resolve(__dirname), file), 'utf8')
const css = styles('tokens.css')

/** Of a colour with channels from 0 to 255. */
function luminanceOf(colour: number[]): number {
  const [r, g, b] = colour.map((channel) => {
    const share = channel / 255
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function channelsOf(token: string): number[] {
  const hex = new RegExp(`${token}:\\s*#([0-9a-f]{6})`).exec(css)?.[1]
  if (!hex) throw new Error(`${token} is not a six-digit colour in tokens.css`)
  return [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16))
}

const luminance = (token: string) => luminanceOf(channelsOf(token))

function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}

/** What lies under text on a scene: shadow over one that is all white, or haze over
    one that is all black. No scene is harder to read on. */
function shaded(share: number, token = '--nx-shade', scene = 255): number[] {
  const [, ...tint] = new RegExp(`${token}: (\\d+) (\\d+) (\\d+);`).exec(css)!
  return tint.map((channel) => Number(channel) * share + scene * (1 - share))
}

function above(ground: number[], light: number): number {
  const [low, high] = [luminanceOf(ground), light].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}

describe('colours of the redesigned screens', () => {
  it.each([
    ['--nx-ink', '--nx-paper'],
    ['--nx-ink', '--nx-floor'],
    ['--nx-ink-soft', '--nx-paper'],
    ['--nx-ink-soft', '--nx-floor'],
    ['--nx-ink', '--nx-named'],
    ['--nx-ink-soft', '--nx-named'],
    ['--nx-paper', '--nx-ink'],
    ['--nx-paper', '--nx-ink-hover'],
    ['--nx-ink', '--nx-card'],
    ['--nx-ink-soft', '--nx-card'],
    ['--nx-ink', '--nx-air'],
    ['--nx-ink-soft', '--nx-air'],
    ['--nx-ink', '--nx-wall'],
    ['--nx-on-shade', '--nx-ink'],
    ['--nx-on-ink-soft', '--nx-ink'],
    ['--nx-on-ink-soft', '--nx-ink-deep'],
    ['--nx-paper', '--nx-ink-deep'],
    ['--nx-ink', '--nx-gold'],
    ['--nx-ink', '--nx-gold-hover'],
  ])('%s on %s reads as small text', (text, ground) => {
    expect(contrast(text, ground)).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['shell.css', '../home/below.css'])('shades a scene enough for the text on it (%s)', (file) => {
    // Where the shade has come in, the text begins.
    const share = Number(/\) \/ ([\d.]+)\) var\(--fade\)/.exec(styles(file))![1])
    expect(above(shaded(share), luminance('--nx-on-shade'))).toBeGreaterThanOrEqual(4.5)
    expect(above(shaded(share, '--nx-mist', 0), luminance('--nx-ink'))).toBeGreaterThanOrEqual(4.5)
  })

  it('leaves the text on the wall of a story readable in the light of a smoky day', () => {
    const light = channelsOf('--nx-ember')
    const wall = channelsOf('--nx-wall').map((channel, at) => (channel * light[at]) / 255)
    expect(above(wall, luminance('--nx-ink'))).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['good', 'moderate', 'usg', 'unhealthy', 'very-unhealthy', 'hazardous'])(
    'keeps the bars and dots of the %s level apart from what they stand on',
    (level) => {
      expect(contrast(`--nx-${level}`, '--nx-paper')).toBeGreaterThanOrEqual(3)
      expect(contrast(`--nx-${level}`, '--nx-floor')).toBeGreaterThanOrEqual(3)
    },
  )

  it('keeps the bars of the yearly averages apart from the paper they stand on', () => {
    expect(contrast('--nx-year', '--nx-paper')).toBeGreaterThanOrEqual(3)
  })

  it('keeps the bars of the day ahead apart from what they stand on', () => {
    // A little less than the shade there, which grows from 0.6 to 0.82 on the way down.
    const ground = shaded(0.7)
    const white = Number(/--nx-bar: rgb\(255 255 255 \/ ([\d.]+)\)/.exec(css)![1])
    const bar = ground.map((channel) => channel * (1 - white) + 255 * white)
    expect(above(ground, luminanceOf(bar))).toBeGreaterThanOrEqual(3)
    expect(above(ground, luminance('--nx-gold'))).toBeGreaterThanOrEqual(3)
  })

  it('draws a focus ring that shows on paper and on ink', () => {
    // Two rings side by side: whichever ground they are on, one stands out.
    for (const ground of ['--nx-paper', '--nx-floor', '--nx-ink']) {
      const best = Math.max(contrast('--nx-gold', ground), contrast('--nx-ink', ground))
      expect(best, ground).toBeGreaterThanOrEqual(3)
    }
  })
})
