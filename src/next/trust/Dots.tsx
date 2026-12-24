import type { CSSProperties } from 'react'
import { LEVEL_ENDS, type Model } from '../lib/air'
import { riseOf } from '../lib/scale'
import type { Pair } from './pairs'

const MODELS: Model[] = ['analysis', 'forecast']

/** Where one level ends and the next begins (µg/m³). */
const BETWEEN = LEVEL_ENDS.slice(0, -1).map(([, end]) => end)

const at = (pm25: number) => ({ '--at': riseOf(pm25) }) as CSSProperties

interface DotsProps {
  pairs: Pair[]
  /** The one that is open. */
  open: number
}

/** Both values of each city, under its part of the view. */
export default function Dots({ pairs, open }: DotsProps) {
  return (
    <div className="nx-slices-row nx-dots" aria-hidden="true">
      {pairs.map((pair, i) => {
        const [from, to] = MODELS.map((model) => 1 - riseOf(pair[model].pm25))
        const isOpen = i === open
        return (
          <div
            key={pair.city.name}
            data-open={isOpen || undefined}
            data-agree={pair.agree || undefined}
          >
            <svg viewBox="0 0 1 1" preserveAspectRatio="none">
              <line
                x1={isOpen ? 0 : 0.5}
                y1={from}
                x2={isOpen ? 1 : 0.5}
                y2={to}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {MODELS.map((model) => (
              <i key={model} data-model={model} style={at(pair[model].pm25)} />
            ))}
            {isOpen &&
              BETWEEN.map((pm25) => (
                <small key={pm25} style={at(pm25)}>
                  {pm25}
                </small>
              ))}
          </div>
        )
      })}
    </div>
  )
}
