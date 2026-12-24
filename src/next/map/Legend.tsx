import type { CSSProperties, Ref } from 'react'
import { useT } from '../lib/lang'
import { hazeOver } from './shader'
import './legend.css'

/** The same piece of ground, in Italy, under this much PM2.5. */
export const Piece = ({ pm25 }: { pm25: number }) => (
  <i className="nx-map-piece" style={{ '--haze': hazeOver(pm25) } as CSSProperties} />
)

/** What the haze on the map stands for (µg/m³). */
export default function Legend({ ref }: { ref?: Ref<HTMLOListElement> }) {
  const t = useT()
  return (
    <ol
      ref={ref}
      className="nx-legend"
      aria-label={t(
        'The same ground under more and more PM2.5',
        '같은 땅을 점점 많은 PM2.5로 덮은 모습',
      )}
    >
      {[5, 15, 35, 75, 150].map((pm25) => (
        <li key={pm25}>
          <Piece pm25={pm25} />
          {pm25}
          {pm25 === 150 && ' µg/m³'}
        </li>
      ))}
    </ol>
  )
}
