import type { ReactNode } from 'react'

interface HeadProps {
  title: string
  /** The longest that the title can be, if it has to wait for its numbers. */
  longest?: string
  intro?: string
  /** The search beside it. */
  children: ReactNode
}

/** What a screen opens with that cuts its view to compare. */
export default function Head({ title, longest, intro, children }: HeadProps) {
  return (
    <div className="nx-wrap nx-compare-head">
      {longest ? (
        <h1 className="nx-steady" data-longest={longest}>
          <span>{title}</span>
        </h1>
      ) : (
        <h1>{title}</h1>
      )}
      <p>{intro}</p>
      {children}
    </div>
  )
}
