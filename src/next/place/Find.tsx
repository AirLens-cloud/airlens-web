import { useEffect, useId, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useT, type Both } from '../lib/lang'
import './find.css'

interface FindProps<Item> {
  label: Both
  /** What the list is of. */
  list: Both
  /** What matches, the best first, or what to say while there is nothing. */
  find: (query: string) => Item[] | string
  /** What tells it from the others, its name, and what stands beside that. */
  write: (item: Item) => [key: string, name: string, beside: string]
  onPick: (item: Item) => void
  /** The reader turns to the field. */
  onUse?: () => void
  /** The field, for a button elsewhere that leads to it. */
  ref?: Ref<HTMLInputElement>
}

/**
 * A field that finds something by its name.
 *
 * A combobox with a listbox popup (WAI-ARIA APG): the focus stays in the field,
 * the arrow keys move through the list and Enter picks.
 */
export default function Find<Item>({
  label,
  list,
  find,
  write,
  onPick,
  onUse,
  ref,
}: FindProps<Item>) {
  const t = useT()
  const touch = useMediaQuery('(pointer: coarse)')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(-1)
  const active = useRef<HTMLButtonElement>(null)
  const id = useId()

  const answer = open ? find(query) : []
  const found = typeof answer === 'string' ? [] : answer
  const marked = found[at]

  useEffect(() => {
    // Not returned: in newer browsers it is a promise, and React would call it.
    active.current?.scrollIntoView({ block: 'nearest' })
  }, [at, query])

  function show(text: string) {
    // The best match is marked for Enter. Without a query there is none, and a
    // mark from before the list was closed would be out of sight.
    if (!open || text !== query) setAt(text.trim() ? 0 : -1)
    setOpen(true)
    onUse?.()
  }

  function pick(item: Item) {
    setQuery('')
    setOpen(false)
    // Takes the phone's keyboard away, which covers what was just picked.
    if (touch && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    onPick(item)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Keys that build a Korean syllable belong to the input method. Safari has
    // left the composition by the last of them, but still reports 229.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const next = at + (event.key === 'ArrowDown' ? 1 : -1)
      if (open) setAt(Math.min(Math.max(next, 0), found.length - 1))
      else show(query)
    } else if (event.key === 'Enter' && marked) {
      event.preventDefault()
      pick(marked)
    } else if (event.key === 'Escape') {
      if (open) setOpen(false)
      else setQuery('')
    }
  }

  return (
    <div className="nx-find">
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="8.6" cy="8.6" r="6.1" />
        <path d="m13.2 13.2 4.6 4.6" />
      </svg>
      <input
        ref={ref}
        type="text"
        role="combobox"
        aria-label={t(...label)}
        aria-autocomplete="list"
        aria-expanded={found.length > 0}
        aria-controls={found.length > 0 ? id : undefined}
        aria-activedescendant={marked && `${id}-${at}`}
        placeholder={t(...label)}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="go"
        value={query}
        onClick={() => show(query)}
        onChange={(event) => {
          setQuery(event.target.value)
          show(event.target.value)
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      />
      {found.length > 0 && (
        <div
          id={id}
          className="nx-find-list"
          role="listbox"
          aria-label={t(...list)}
          tabIndex={-1}
          // A press on the list must not take the focus out of the field.
          onMouseDown={(event) => event.preventDefault()}
        >
          {found.map((item, i) => {
            const [key, name, beside] = write(item)
            return (
              <button
                key={key}
                ref={i === at ? active : undefined}
                id={`${id}-${i}`}
                type="button"
                role="option"
                aria-selected={i === at}
                tabIndex={-1}
                onClick={() => pick(item)}
              >
                {name}
                <small>{beside}</small>
              </button>
            )
          })}
        </div>
      )}
      {typeof answer === 'string' && (
        <p className="nx-find-list" role="status">
          {answer}
        </p>
      )}
    </div>
  )
}
