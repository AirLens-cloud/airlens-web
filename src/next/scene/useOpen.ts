import { useRef, useState } from 'react'

/**
 * Which of the slices is open, where what stands below the picture is about that one.
 *
 * One that was picked stays open. One that the mouse passes is open while it passes.
 */
export function useOpen<Id>() {
  const [picked, setPicked] = useState<Id>()
  const [passed, setPassed] = useState<Id>()
  /** Until the mouse has left the picture. The search may have closed under it, and it has
      to cross the picture to get to what is said below. */
  const holds = useRef(false)

  function pick(id: Id) {
    holds.current = true
    setPicked(id)
    setPassed(undefined)
  }

  /** Without one the mouse has left. */
  function pass(id?: Id) {
    if (id === undefined) holds.current = false
    setPassed(holds.current ? undefined : id)
  }

  return { picked, passed, pick, pass }
}
