import type { ReactNode } from 'react'

interface HeadProps {
  title: string
  intro?: string
  /** The search beside it. */
  children: ReactNode
}

/** What a screen about yearly averages opens with. */
export default function Head({ title, intro, children }: HeadProps) {
  return (
    <div className="nx-wrap nx-countries-head">
      <h1>{title}</h1>
      <p>{intro}</p>
      {children}
    </div>
  )
}
