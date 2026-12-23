import { useEffect, useRef, type CSSProperties, type RefObject } from 'react'
import { useMotion, usePlaying } from '../lib/motion'
import { lightLeft } from './haze'
import { PICTURES } from './pictures'
import { startScene, type Scene } from './scene'
import type { View } from './skyState'
import './sky.css'

/** About where the hills in the pictures stand (km), for the still's flat veil. */
const HILLS_KM = 6

interface SkyProps extends View {
  /** The text over the sky. The name goes below it. */
  text: RefObject<HTMLElement | null>
  /** What someone who cannot see the picture is told. */
  label: string
}

/**
 * A landscape as hazy as the PM2.5 value it is given, filling its parent.
 *
 * The still picture under a veil is always there. Where the graphics allow it a
 * moving canvas covers both, and the header then offers to pause it.
 */
export default function Sky({ picture, word, pm25, text, label }: SkyProps) {
  const host = useRef<HTMLDivElement>(null)
  const still = useRef<HTMLImageElement>(null)
  const scene = useRef<Scene | null>(null)
  const playing = usePlaying()
  const { src, ridge, phoneFocus } = PICTURES[picture]

  useEffect(() => {
    const stop = () => {
      scene.current?.destroy()
      scene.current = null
      useMotion.setState({ onScreen: false })
    }
    scene.current = startScene(
      host.current!,
      { still: still.current!, text: text.current! },
      stop,
    )
    useMotion.setState({ onScreen: scene.current !== null })
    return stop
  }, [text])

  // Below the effect that starts the scene, so that they find it.
  useEffect(() => scene.current?.show({ picture, word, pm25 }), [picture, word, pm25])
  useEffect(() => scene.current?.play(playing), [playing])

  return (
    <div ref={host} className="nx-sky" role="img" aria-label={label}>
      <img
        ref={still}
        src={src}
        alt=""
        fetchPriority="high"
        style={{ '--ridge': ridge, '--phone-focus': phoneFocus } as CSSProperties}
      />
      <div
        className="nx-sky-veil"
        data-covered={pm25 === null || undefined}
        style={{
          opacity: pm25 === null ? 1 : 1 - lightLeft(pm25, HILLS_KM),
          transition: playing ? undefined : 'none',
        }}
      />
    </div>
  )
}
