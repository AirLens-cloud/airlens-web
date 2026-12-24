import { lazy, Suspense } from 'react'
import { useAnalysis } from '../lib/analysis'
import Boundary from '../shell/Boundary'
import How from './How'

/** Not with the view: on a slow connection it would hold up the value. */
const Below = lazy(() => import('./Below'))

/** How a number becomes a view, and what the words and values of these pages mean. */
export default function Methods() {
  const frame = useAnalysis()
  return (
    <>
      <How />
      {frame === 'loading' ? (
        <div className="nx-wait" />
      ) : (
        <Boundary>
          <Suspense fallback={<div className="nx-wait" />}>
            <Below />
          </Suspense>
        </Boundary>
      )}
    </>
  )
}
