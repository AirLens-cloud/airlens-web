/**
 * What this browser remembers between visits, or this tab until it is closed.
 * Storage can be blocked; a choice then lasts until the page is left.
 */
type Store = 'localStorage' | 'sessionStorage'

export function recall(key: string, store: Store = 'localStorage'): string | null {
  try {
    return window[store].getItem(key)
  } catch {
    return null
  }
}

/** `null` forgets it. */
export function remember(key: string, value: string | null, store: Store = 'localStorage'): void {
  try {
    if (value === null) window[store].removeItem(key)
    else window[store].setItem(key, value)
  } catch {
    // Blocked: see above.
  }
}
