/// <reference types="node" />
// Declared colours only. Text over a moving scene is measured on the rendered
// screen instead, at its lowest and its highest value (DESIGN.md §9-4).
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const css = fs.readFileSync(path.join(path.resolve(__dirname), 'tokens.css'), 'utf8')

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
  ])('%s on %s reads as small text', (text, ground) => {
    expect(contrast(text, ground)).toBeGreaterThanOrEqual(4.5)
  })

  it('shades a scene enough for text on it, were the scene all white', () => {
    const shade = /--nx-shade: (\d+) (\d+) (\d+);/.exec(css)!.slice(1).map(Number)
    const day = fs.readFileSync(path.join(path.resolve(__dirname), '../home/day.css'), 'utf8')
    // Where the shade has come in, the text begins.
    const thick = Number(/--nx-shade\) \/ ([\d.]+)\) var\(--fade\)/.exec(day)![1])
    const ground = luminanceOf(shade.map((channel) => channel * thick + 255 * (1 - thick)))
    expect((luminance('--nx-on-shade') + 0.05) / (ground + 0.05)).toBeGreaterThanOrEqual(4.5)
  })

  it('draws a focus ring that shows on paper and on ink', () => {
    // Two rings side by side: whichever ground they are on, one stands out.
    for (const ground of ['--nx-paper', '--nx-floor', '--nx-ink']) {
      const best = Math.max(contrast('--nx-gold', ground), contrast('--nx-ink', ground))
      expect(best, ground).toBeGreaterThanOrEqual(3)
    }
  })
})
