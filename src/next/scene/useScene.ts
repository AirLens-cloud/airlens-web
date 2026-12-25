import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import { useMotion, usePlaying } from '../lib/motion'

interface Scene {
  play(playing: boolean): void
  destroy(): void
}

/** `null` where there are no graphics for it. `onLost` hears of it when they fail later, and
    `onDrawn` of the first frame. Until that comes the still shows. */
type Start<S> = (
  host: HTMLElement,
  on: { still: HTMLImageElement; text: HTMLElement },
  onLost: () => void,
  onDrawn: () => void,
) => S | null

/**
 * A scene that moves over a still, from when it may begin until the screen is left. The header
 * offers to pause it. What tells it what to show is an effect below this one, or there would
 * be no scene yet.
 */
export function useScene<S extends Scene>(
  start: Start<S>,
  text: RefObject<HTMLElement | null>,
  begun: boolean,
) {
  const id = useId()
  const host = useRef<HTMLDivElement>(null)
  const still = useRef<HTMLImageElement>(null)
  const scene = useRef<S | null>(null)
  const playing = usePlaying()
  const hasScene = useMotion((s) => s.moving.includes(id))
  const [isDrawn, setDrawn] = useState(false)

  useEffect(() => {
    if (!begun) return
    const { setMoving } = useMotion.getState()
    const stop = () => {
      scene.current?.destroy()
      scene.current = null
      setMoving(id, false)
      setDrawn(false)
    }
    const on = { still: still.current!, text: text.current! }
    scene.current = start(host.current!, on, stop, () => setDrawn(true))
    setMoving(id, scene.current !== null)
    return stop
  }, [start, text, begun, id])

  useEffect(() => scene.current?.play(playing), [playing, begun])

  return { host, still, scene, playing, hasScene, isDrawn }
}
