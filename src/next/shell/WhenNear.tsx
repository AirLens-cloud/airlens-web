import { useEffect, useRef, useState, type ReactNode } from 'react'

interface WhenNearProps {
  children: ReactNode
  /** How near: the part of a screen that is still between. */
  within?: string
}

/** Its children, from when the reader is that near to them. */
export default function WhenNear({ children, within = '150%' }: WhenNearProps) {
  const place = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)

  useEffect(() => {
    if (near) return
    const watch = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true)
      },
      { rootMargin: within },
    )
    watch.observe(place.current!)
    return () => watch.disconnect()
  }, [near, within])

  return near ? children : <div ref={place} />
}
