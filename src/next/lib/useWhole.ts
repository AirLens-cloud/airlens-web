import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'

/** For a list of links that shows its first few until the reader asks for all of them. */
export function useWhole<List extends HTMLElement>(first: number) {
  const list = useRef<List>(null)
  const [whole, setWhole] = useState(false)

  function showAll() {
    flushSync(() => setWhole(true))
    // The button is gone. The reader goes on with the first one that it has brought.
    list.current!.querySelectorAll('a')[first].focus({ preventScroll: true })
  }

  return { list, whole, showAll }
}
