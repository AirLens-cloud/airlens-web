import { useEffect } from 'react'

/** What the browser's tab says. With `null` it is left to a screen further down. */
export function useTitle(name: string | null): void {
  useEffect(() => {
    if (name) document.title = name === 'AirLens' ? name : `${name} · AirLens`
  }, [name])
}
