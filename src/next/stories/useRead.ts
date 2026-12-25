import { useEffect, useRef, useState } from 'react'
import { useMoved } from '../lib/drag'
import { onMove } from '../lib/onMove'

/** How far below a view that lies over the list the reader looks (CSS pixels). */
const BELOW = 90

type Box = Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right'>

/** How much of the window a view that lies over the list takes at its top. */
export const coverOf = (list: Box, view: Box): number =>
  view.right > list.left ? Math.max(0, view.bottom) : 0

/** Where in the list the reader is. Next to a view that stays put, that goes down the list as
    the view does: from the first row to the last while both can be seen. */
export function lineOf(list: Box, view: Box): number {
  if (view.right > list.left) return coverOf(list, view) + BELOW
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
      const box = list.current!.getBoundingClientRect()
      const cover = view.current!.getBoundingClientRect()
      const line = lineOf(box, cover)
      const places = rows().map((row) => row.getBoundingClientRect())
      // A link that was only pressed keeps the focus, too.
      const reached = rowWith(document.querySelector(':focus-visible'))
      const isSeen =
        reached >= 0 &&
        places[reached].bottom > coverOf(box, cover) &&
        places[reached].top < window.innerHeight
      setPassed(-1)
      setRead(isSeen ? reached : Math.max(0, places.findLastIndex(({ top }) => top < line)))
    }
    let isKnown = false
    const pass = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      // The first time, that tells where the mouse is, not that it has moved.
      if (moved(event) && isKnown) setPassed(rowWith(event.target as Node))
      isKnown = true
    }
    // Also once at the start, and when another language changes the list.
    const resizing = new ResizeObserver(look)
    resizing.observe(list.current!)
    const gone = new AbortController()
    list.current!.addEventListener('focusin', look, { signal: gone.signal })
    window.addEventListener('pointermove', pass, { signal: gone.signal })
    const stop = onMove(look)
    return () => {
      stop()
      gone.abort()
      resizing.disconnect()
    }
  }, [moved])

  return { list, view, open: passed >= 0 ? passed : read }
}
