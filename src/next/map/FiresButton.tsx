import { useEffect, useState, type Ref } from 'react'
import { logger } from '../../lib/logger'
import type { Spot } from '../lib/analysis'
import { useT, type Both } from '../lib/lang'
import { loadFires, type Fires } from './fires'

const NONE: Spot[] = []

const LOADING: Both = ['Loading the fires…', '불 자료를 불러오는 중입니다…']
const FAILED: Both = [
  'The fires of the last 2 days did not load.',
  '최근 2일의 불을 불러오지 못했습니다.',
]
/** What the dots are. Short, since it covers some of the map. */
const describe = ({ count }: Fires): Both => {
  const written = count.toLocaleString('en')
  return [
    `The ${written} strongest hot spots, NASA FIRMS`,
    `가장 센 열점 ${written}개, NASA FIRMS`,
  ]
}

interface FiresButtonProps {
  /** There is a map to show them on. */
  ready: boolean
  /** What is said of them lies on the map too. */
  note: Ref<HTMLParagraphElement>
  /** Has to stay the same function. */
  onSpots: (spots: Spot[]) => void
}

/** Shows the fires on the map. They are loaded for those who ask for them. */
export default function FiresButton({ ready, note, onSpots }: FiresButtonProps) {
  const t = useT()
  const [on, setOn] = useState(false)
  const [fires, setFires] = useState<Fires | 'none' | 'loading' | 'failed'>('none')
  const loaded = typeof fires === 'string' ? null : fires

  useEffect(() => onSpots(on && loaded ? loaded.spots : NONE), [on, loaded, onSpots])

  const press = () => {
    if (!ready) return
    setOn(!on)
    if (on || loaded || fires === 'loading') return
    setFires('loading')
    loadFires().then(setFires, (error) => {
      logger.warn('fires unavailable:', error)
      setFires('failed')
      setOn(false)
    })
  }

  return (
    <>
      <p ref={note} className="nx-map-note" role="status">
        {on && t(...(loaded ? describe(loaded) : LOADING))}
        {fires === 'failed' && t(...FAILED)}
      </p>
      <button
        type="button"
        className="nx-map-fires"
        aria-pressed={on}
        aria-disabled={!ready}
        onClick={press}
      >
        {t('Fires, last 2 days', '최근 2일의 불')}
      </button>
    </>
  )
}
