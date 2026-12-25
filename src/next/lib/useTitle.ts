import { useEffect } from 'react'
import { withSite } from '../titles'

/** What the browser's tab says. Without a title it is left to a screen further down. */
export function useTitle(title: string | undefined): void {
  useEffect(() => {
    if (title) document.title = withSite(title)
  }, [title])
}
