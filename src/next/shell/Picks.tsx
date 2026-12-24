import './tools.css'

interface PicksProps<Key> {
  /** What the choice is about. */
  label: string
  options: [key: Key, name: string][]
  picked: Key
  onPick: (key: Key) => void
}

/** Buttons of which one is pressed: what to show of a list. */
export default function Picks<Key>({ label, options, picked, onPick }: PicksProps<Key>) {
  return (
    <div className="nx-picks" role="group" aria-label={label}>
      {options.map(([key, name]) => (
        <button key={name} type="button" aria-pressed={key === picked} onClick={() => onPick(key)}>
          {name}
        </button>
      ))}
    </div>
  )
}
