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

function luminance(token: string): number {
  const hex = new RegExp(`${token}:\\s*#([0-9a-f]{6})`).exec(css)?.[1]
  if (!hex) throw new Error(`${token} is not a six-digit colour in tokens.css`)
  return luminanceOf([0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16)))
}

function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}

/** The shade over a scene that is all white: no scene is harder to read on. */
function shaded(share: number): number[] {
  const shade = /--nx-shade: (\d+) (\d+) (\d+);/.exec(css)!.slice(1).map(Number)
  return shade.map((channel) => channel * share + 255 * (1 - share))
}

const above = (ground: number[], light: number) => (light + 0.05) / (luminanceOf(ground) + 0.05)

describe('colours of the redesigned screens', () => {
  it.each([
    ['--nx-ink', '--nx-paper'],
    ['--nx-ink', '--nx-floor'],
    ['--nx-ink-soft', '--nx-paper'],
    ['--nx-ink-soft', '--nx-floor'],
    ['--nx-paper', '--nx-ink'],
    ['--nx-paper', '--nx-ink-hover'],
    ['--nx-ink', '--nx-card'],
    ['--nx-ink-soft', '--nx-card'],
    ['--nx-ink', '--nx-air'],
    ['--nx-on-shade', '--nx-ink'],
    ['--nx-on-ink-soft', '--nx-ink'],
    ['--nx-on-ink-soft', '--nx-ink-deep'],
    ['--nx-paper', '--nx-ink-deep'],
    ['--nx-ink', '--nx-gold'],
    ['--nx-ink', '--nx-gold-hover'],
  ])('%s on %s reads as small text', (text, ground) => {
    expect(contrast(text, ground)).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['day.css', 'below.css'])('shades a scene enough for the text on it (%s)', (file) => {
    // Where the shade has come in, the text begins.
    const share = Number(/--nx-shade\) \/ ([\d.]+)\) var\(--fade\)/.exec(styles(`../home/${file}`))![1])
    expect(above(shaded(share), luminance('--nx-on-shade'))).toBeGreaterThanOrEqual(4.5)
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
