import { useEffect, type RefObject } from 'react'
import { useT } from '../lib/lang'
import { useScene } from '../scene/useScene'
import smoke from './pictures/smoke.webp'
import { startSmoke } from './smokeScene'
import '../scene/sky.css'

interface SmokeProps {
  /** What stands in it, if anything. */
  word: string
  /** The text in its sky. The word goes below that. */
  text: RefObject<HTMLElement | null>
  /** The rest of the screen is there: a film would have held it up. */
  begun: boolean
}

/** Smoke between hills, behind the story about it. It is AI-made and stands for no value. */
export default function Smoke({ word, text, begun }: SmokeProps) {
  const t = useT()
  const { host, still, scene } = useScene(startSmoke, text, begun)
  useEffect(() => scene.current?.write(word), [scene, word, begun])

  return (
    <div
      ref={host}
      className="nx-sky"
      role="img"
      aria-label={t(
        'Smoke drifting between wooded hills under a pale sun. An AI-made scene.',
        '희미한 해 아래 숲이 우거진 언덕 사이로 흐르는 연기. AI로 만든 장면.',
      )}
    >
      <img ref={still} src={smoke} alt="" fetchPriority="high" />
    </div>
  )
}
