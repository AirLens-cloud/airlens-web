import { useEffect, useId, useRef, type CSSProperties, type RefObject } from 'react'
import { useT } from '../lib/lang'
import { useMotion, usePlaying } from '../lib/motion'
import smoke from './pictures/smoke.webp'
import { startSmoke, type Smoke as Scene } from './smokeScene'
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
  const id = useId()
  const host = useRef<HTMLDivElement>(null)
  const still = useRef<HTMLImageElement>(null)
  const scene = useRef<Scene | null>(null)
  const playing = usePlaying()

  useEffect(() => {
    if (!begun) return
    const { setMoving } = useMotion.getState()
    const stop = () => {
      scene.current?.destroy()
      scene.current = null
      setMoving(id, false)
    }
    scene.current = startSmoke(host.current!, { still: still.current!, text: text.current! }, stop)
    setMoving(id, scene.current !== null)
    return stop
  }, [text, begun, id])

  // Below the effect that starts the scene, so that they find it.
  useEffect(() => scene.current?.write(word), [word, begun])
  useEffect(() => scene.current?.play(playing), [playing, begun])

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
      <img
        ref={still}
        src={smoke}
        alt=""
        fetchPriority="high"
        style={{ '--shape': 16 / 9, '--ridge': 0.73, '--phone-focus': 0.285 } as CSSProperties}
      />
    </div>
  )
}
