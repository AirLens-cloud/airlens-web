/** Where the view of the about screen stops, and the covered sky begins. */
import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react'
import { useMotion } from '../lib/motion'

/** How much of the width the view has, where no word is in the way. As in about.css. */
const SHARE = 0.58
/** Free at both sides of a word (px). */
const ROOM = 12
/** The same beside the first and the last of them, which have no neighbor there. */
const BESIDE = 20

/** `x`, or the middle of the nearest gap where it would cut one of these words in two. */
export function besides(x: number, words: Pick<DOMRect, 'left' | 'right'>[]): number {
  const at = words.findIndex(({ left, right }) => x > left - ROOM && x < right + ROOM)
  if (at < 0) return x
  const { left, right } = words[at]
  const start = at > 0 ? (words[at - 1].right + left) / 2 : left - BESIDE
  const end = at < words.length - 1 ? (right + words[at + 1].left) / 2 : right + BESIDE
  return x - start < end - x ? start : end
}

/**
 * Keeps `--split` of `host` out of the words of the menu, which lie over it. The scene asks for
 * the same place again on every frame.
 */
export function useSplit(host: RefObject<HTMLElement | null>): () => number {
  const split = useRef(0)
  // The button that pauses the scene comes with it, and pushes the words aside.
  const isMoving = useMotion((s) => s.moving.length > 0)
  useLayoutEffect(() => {
    const menu = document.querySelector('.nx-nav')
    const place = () => {
      const words = [...document.querySelectorAll('.nx-nav a')].map((word) =>
        word.getBoundingClientRect(),
      )
      split.current = Math.round(besides(host.current!.offsetWidth * SHARE, words))
      host.current!.style.setProperty('--split', `${split.current}px`)
    }
    // The words come in their own font, or in another language.
    const resizing = new ResizeObserver(place)
    if (menu) resizing.observe(menu)
    // The host is not observed: it changes its height with what is set here.
    window.addEventListener('resize', place)
    place()
    return () => {
      resizing.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [host, isMoving])
  return useCallback(() => split.current, [])
}
