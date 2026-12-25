import { useEffect, type ReactNode, type RefObject } from 'react'
import { useT } from '../lib/lang'
import clear from '../scene/pictures/hills.webp'
import { useScene } from '../scene/useScene'
import smoke from '../stories/pictures/smoke.webp'
import Room from './Room'
import { STAGES, useReached } from './stages'
import { startStages } from './stageScene'
import '../scene/sky.css'

interface SmokyRoomProps {
  /** The story, with a section for each of its parts. */
  text: RefObject<HTMLElement | null>
  /** It is there: a film would have held it up. */
  begun: boolean
  children: ReactNode
}

/** The room of our story about smoke. The view from its window goes with the text, and the light
    in it with the view. They are AI-made and stand for no value. */
export default function SmokyRoom({ text, begun, children }: SmokyRoomProps) {
  const t = useT()
  const stage = STAGES[Math.min(useReached(text), STAGES.length - 1)]
  const { host, still, scene, isDrawn } = useScene(startStages, text, begun)
  useEffect(() => scene.current?.show(stage), [scene, stage, begun])

  // The stills under the scene have the smoke, but nothing that is cut or covered.
  const shown = isDrawn || stage.smoke === 0 ? stage : STAGES[1]
  const [en, ko] = shown.name
  return (
    <Room
      outside={
        <div
          ref={host}
          className="nx-sky"
          role="img"
          aria-label={t(`Outside the window: ${en}. An AI-made scene.`, `창밖: ${ko}. AI로 만든 장면.`)}
        >
          <img ref={still} src={smoke} alt="" />
          <img src={clear} alt="" fetchPriority="high" data-gone={stage.smoke > 0 || undefined} />
        </div>
      }
      sill={t(`Outside: ${en}`, `창밖: ${ko}`)}
      warmth={shown.warmth}
    >
      {children}
    </Room>
  )
}
