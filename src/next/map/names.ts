/** Names of cities on the map, each with its value. */
import type { WeatherCity } from '../../lib/cityCatalog'
import type { Spot } from '../lib/analysis'
import { toPlane, type Camera, type Point } from './camera'

export interface Name extends Spot {
  text: string
  value: string
  /** What a press on it picks. The name of the place that is shown has none. */
  city?: WeatherCity
}

export interface Box {
  left: number
  right: number
  top: number
  bottom: number
}

interface Written {
  name: Name
  at: Point
  element: HTMLElement
  width: number
  height: number
  /** Where a press is for it, if there is room for it: from its city to its end. */
  area?: Box
}

/** How far from the edge of the map a city has to be to have its name there (px). */
const EDGE = 12

/** How far from its place the name next to the ring begins (px). */
const RING = 18

/** How far the dot of a city goes beyond the end of its name (px). */
const DOT = 6

/** How far apart two names are, side by side and one above the other (px). */
const APART = { x: 3, y: 1 }

/** How far from a name a press still counts (px). */
const REACH = 6

/** Brighter ground takes dark letters: there both kinds have the same contrast. */
const BRIGHT = 0.54

const meet = (a: Box, b: Box, x: number, y: number) =>
  a.left - x < b.right && a.right + x > b.left && a.top - y < b.bottom && a.bottom + y > b.top

export interface Names {
  /** Where there is no room for all of them, the first ones stay. */
  write(names: Name[]): void
  /** Puts them where their cities are now, but not on `taken`. `brightAt` goes from 0 to 1. */
  place(camera: Camera, taken: Box[], brightAt: (point: Point) => number): void
  at(point: Point): Name | undefined
  stop(): void
}

/** `onSize` is told when they have to be placed again. */
export function startNames(host: HTMLElement, onSize: () => void): Names {
  const layer = document.createElement('div')
  layer.className = 'nx-map-names'
  // The list below the map says the same, and in an order.
  layer.setAttribute('aria-hidden', 'true')
  host.append(layer)
  let written: Written[] = []

  const measure = () => {
    for (const each of written) {
      each.width = each.element.offsetWidth
      each.height = each.element.offsetHeight
    }
  }
  // The letters may come later than the names.
  const sizing = new ResizeObserver(() => {
    measure()
    onSize()
  })

  return {
    write(names) {
      sizing.disconnect()
      written = names.map((name) => {
        const element = document.createElement('span')
        element.toggleAttribute('data-here', !name.city)
        const value = document.createElement('b')
        value.textContent = name.value
        element.append(`${name.text} `, value)
        return { name, element, at: toPlane(name), width: 0, height: 0 }
      })
      layer.replaceChildren(...written.map(({ element }) => element))
      for (const { element } of written) sizing.observe(element)
      measure()
    },
    place(camera, taken, brightAt) {
      const { x: middle, y: half } = camera.middle
      const there = [...taken]
      for (const each of written) {
        const { name, element, at, width, height } = each
        const { x, y } = camera.seen(at)
        const off = name.city ? 0 : RING
        // Where it would leave the map, it stands on the other side of its city.
        const turned = x + off + width > middle * 2 - EDGE
        const left = turned ? x - off - width : x + off
        const top = y - height / 2
        const dot = name.city ? DOT : 0
        const box = {
          left: left - (turned ? 0 : dot),
          right: left + width + (turned ? dot : 0),
          top,
          bottom: top + height,
        }
        // A long name can be too long for a phone on either side.
        const inside =
          x > EDGE && x < middle * 2 - EDGE && box.left > 0 && top > 0 && box.bottom < half * 2 - EDGE
        const fits = inside && !there.some((other) => meet(box, other, APART.x, APART.y))
        each.area = fits
          ? { ...box, left: Math.min(box.left, x - DOT), right: Math.max(box.right, x + DOT) }
          : undefined
        element.style.visibility = fits ? 'visible' : 'hidden'
        if (!fits) continue
        there.push(box)
        element.style.transform = `translate(${left}px, ${top}px)`
        element.toggleAttribute('data-turned', turned)
        let light = 0
        for (let i = 0.5; i < 6; i++) light += brightAt({ x: left + (width * i) / 6, y }) / 6
        element.toggleAttribute('data-dark', light > BRIGHT)
      }
    },
    at: (point) => {
      const press = { left: point.x, right: point.x, top: point.y, bottom: point.y }
      const within = (reach: number) =>
        written.find(({ area }) => area && meet(area, press, reach, reach))?.name
      // Two can stand closer together than a press reaches.
      return within(0) ?? within(REACH)
    },
    stop: () => sizing.disconnect(),
  }
}
