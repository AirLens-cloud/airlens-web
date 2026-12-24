import { useRef, useState, type MouseEvent, type PointerEvent } from 'react'

/** A finger that moves sideways by this much is dragging (px). */
const DRAG = 6

/** Which of the parts of an element is here. They lie side by side and are as wide as each
    other. A hand that has gone past an end stays with the part there. */
export function partAt(element: Element, x: number, parts: number): number {
  const { left, width } = element.getBoundingClientRect()
  return Math.min(parts - 1, Math.max(0, Math.floor(((x - left) / width) * parts)))
}

/** Tells whether the mouse has moved since the last time that it was asked about. Safari also
    reports one that rests while the page scrolls under it. */
export function useMoved() {
  const [moved] = useState(() => {
    let spot = ''
    return ({ clientX, clientY }: Pick<MouseEvent, 'clientX' | 'clientY'>): boolean => {
      const last = spot
      spot = `${clientX} ${clientY}`
      return spot !== last
    }
  })
  return moved
}

/** For something that is pressed, or dragged along sideways: `go` is told where. */
export function useDrag(go: (event: MouseEvent) => void) {
  /** The last press. A finger may be about to scroll the page. */
  const press = useRef({ from: 0, isDown: false, drags: false })
  const end = () => {
    press.current.isDown = false
  }
  return {
    onPointerDown({ clientX, currentTarget, pointerId }: PointerEvent) {
      currentTarget.setPointerCapture(pointerId)
      press.current = { from: clientX, isDown: true, drags: false }
    },
    onPointerMove(event: PointerEvent) {
      // The menu of a right click may keep its release to itself.
      if (!press.current.isDown || event.buttons !== 1) return
      press.current.drags ||= Math.abs(event.clientX - press.current.from) > DRAG
      if (press.current.drags) go(event)
    },
    onPointerUp: end,
    onPointerCancel: end,
    onClick(event: MouseEvent) {
      // A mouse that has dragged ends with a click too, and that is no press of its own.
      if (!press.current.drags) go(event)
      press.current.drags = false
    },
  }
}
