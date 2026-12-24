import type { ComponentProps } from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { isComposing } from '../lib/keys'
import './field.css'

interface FieldProps extends ComponentProps<'input'> {
  /** What to type. */
  label: string
}

/** A field to search with. Its children can open over it. */
export default function Field({ label, children, ...input }: FieldProps) {
  const touch = useMediaQuery('(pointer: coarse)')
  return (
    <div className="nx-find">
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="8.6" cy="8.6" r="6.1" />
        <path d="m13.2 13.2 4.6 4.6" />
      </svg>
      <input
        aria-label={label}
        placeholder={label}
        autoComplete="off"
        spellCheck={false}
        // What is found is there already: the keyboard of a phone gives way to it.
        // A field that does more on Enter (Find) comes with keys of its own instead.
        onKeyDown={(event) => {
          if (touch && event.key === 'Enter' && !isComposing(event)) event.currentTarget.blur()
        }}
        {...input}
      />
      {children}
    </div>
  )
}
