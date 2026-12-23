import { useRef, type MouseEvent, type PointerEvent } from 'react'

/** A finger that moves sideways by this much is dragging (px). */
const DRAG = 6

/** For something that is pressed, or dragged along sideways: `go` is told where. */
export function useDrag(go: (event: MouseEvent) => void) {
  /** The press that is under way. A finger may be about to scroll the page. */
  const press = useRef<{ from: number; drags: boolean } | null>(null)
  const end = () => {
    press.current = null
  }
  return {
    onPointerDown({ clientX, currentTarget, pointerId }: PointerEvent) {
      currentTarget.setPointerCapture(pointerId)
      press.current = { from: clientX, drags: false }
    },
    onPointerMove(event: PointerEvent) {
      // The menu of a right click may keep its release to itself.
      if (!press.current || event.buttons !== 1) return
      press.current.drags ||= Math.abs(event.clientX - press.current.from) > DRAG
      if (press.current.drags) go(event)
    },
    onPointerUp: end,
    onPointerCancel: end,
    onClick: go,
  }
}
