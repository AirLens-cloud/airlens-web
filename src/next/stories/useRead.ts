import { useEffect, useRef, useState } from 'react'
import { useMoved } from '../lib/drag'
import { onMove } from '../lib/onMove'

/** How far below a view that lies over the list the reader looks (CSS pixels). */
const BELOW = 90

type Box = Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right'>

/** Where in the list the reader is. Next to a view that stays put, that goes down the list as
    the view does: from the first row to the last while both can be seen. */
export function lineOf(list: Box, view: Box): number {
  if (view.right > list.left) return view.bottom + BELOW
  const height = list.bottom - list.top
  const way = height - (view.bottom - view.top)
  const gone = way > 0 ? (view.top - list.top) / way : 0
  return list.top + gone * height + 1
}

/** Which row of a list the view beside it is for: the one that the mouse passes, or that the
    keyboard has come to, or else the one that is being read. */
export function useRead() {
  const list = useRef<HTMLUListElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const [read, setRead] = useState(0)
  const [passed, setPassed] = useState(-1)
  const moved = useMoved()

  useEffect(() => {
    // Another language may have more or fewer of them.
    const rows = () => [...list.current!.children]
    const rowWith = (element: Node | null) => rows().findIndex((row) => row.contains(element))
    const look = () => {
      const line = lineOf(list.current!.getBoundingClientRect(), view.current!.getBoundingClientRect())
      const places = rows().map((row) => row.getBoundingClientRect())
      const reached = rowWith(document.activeElement)
      const isSeen =
        reached >= 0 && places[reached].bottom > 0 && places[reached].top < window.innerHeight
      setPassed(-1)
      setRead(isSeen ? reached : Math.max(0, places.findLastIndex(({ top }) => top < line)))
    }
    const pass = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && moved(event)) setPassed(rowWith(event.target as Node))
    }
    // Also once at the start, and when another language changes the list.
    const resizing = new ResizeObserver(look)
    resizing.observe(list.current!)
    list.current!.addEventListener('focusin', look)
    window.addEventListener('pointermove', pass)
    const stop = onMove(look)
    return () => {
      stop()
      window.removeEventListener('pointermove', pass)
      resizing.disconnect()
    }
  }, [moved])

  return { list, view, open: passed >= 0 ? passed : read }
}
