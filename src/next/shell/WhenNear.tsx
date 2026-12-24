import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Its children, from when the reader is a screen and a half away from them. */
export default function WhenNear({ children }: { children: ReactNode }) {
  const place = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)

  useEffect(() => {
    if (near) return
    const watch = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true)
      },
      { rootMargin: '150%' },
    )
    watch.observe(place.current!)
    return () => watch.disconnect()
  }, [near])

  return near ? children : <div ref={place} />
}
