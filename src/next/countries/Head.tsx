import type { ReactNode } from 'react'

interface HeadProps {
  title: string
  intro: string
  /** What stands for the title until it is known. Sentences about as long as those to
      come then keep their places: nothing moves when they do. */
  meanwhile?: string
  /** The search beside it. */
  children: ReactNode
}

/** What a screen about yearly averages opens with. */
export default function Head({ title, intro, meanwhile, children }: HeadProps) {
  const waits = meanwhile !== undefined
  return (
    <div className="nx-wrap nx-countries-head" data-waiting={waits || undefined}>
      <h1>
        {waits && <span>{meanwhile}</span>}
        <span aria-hidden={waits}>{title}</span>
      </h1>
      <p>
        <span aria-hidden={waits}>{intro}</span>
      </p>
      {children}
    </div>
  )
}
