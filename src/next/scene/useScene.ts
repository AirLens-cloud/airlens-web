import { useEffect, useId, useRef, type RefObject } from 'react'
import { useMotion, usePlaying } from '../lib/motion'

interface Scene {
  play(playing: boolean): void
  destroy(): void
}

/** `null` where there are no graphics for it. `onLost` hears of it when they fail later. */
type Start<S> = (
  host: HTMLElement,
  on: { still: HTMLImageElement; text: HTMLElement },
  onLost: () => void,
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
  const isDrawn = useMotion((s) => s.moving.includes(id))

  useEffect(() => {
    if (!begun) return
    const { setMoving } = useMotion.getState()
    const stop = () => {
      scene.current?.destroy()
      scene.current = null
      setMoving(id, false)
    }
    scene.current = start(host.current!, { still: still.current!, text: text.current! }, stop)
    setMoving(id, scene.current !== null)
    return stop
  }, [start, text, begun, id])

  useEffect(() => scene.current?.play(playing), [playing, begun])

  return { host, still, scene, playing, isDrawn }
}
