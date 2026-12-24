import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type RefObject,
} from 'react'
import { useMotion, usePlaying } from '../lib/motion'
import { veilOf } from './haze'
import { loseFootage, PICTURES, type PictureName } from './pictures'
import { startScene, type Scene } from './scene'
import type { View } from './skyState'
import './sky.css'

interface SkyProps extends View {
  /** The text over the sky. The name goes below it. */
  text: RefObject<HTMLElement | null>
  /** What someone who cannot see the picture is told. */
  label: string
}

interface StillProps extends ComponentProps<'img'> {
  picture: PictureName
  /** It is not asked for yet. */
  waits?: boolean
}

/** The still of a landscape, where the CSS of a sky puts it. */
export function Still({ picture, waits, ...more }: StillProps) {
  const { src, shape, ridge, phoneFocus } = PICTURES[picture]
  return (
    <img
      // As the canvas asks for it, or it would be loaded twice.
      crossOrigin="anonymous"
      src={waits ? undefined : src}
      alt=""
      onError={() => loseFootage(picture)}
      style={{ '--shape': shape, '--ridge': ridge, '--phone-focus': phoneFocus } as CSSProperties}
      {...more}
    />
  )
}

/**
 * A landscape as hazy as the PM2.5 value it is given, filling its parent.
 *
 * It is covered until there is a value, and fetches nothing: on a slow connection
 * a picture would only hold the value up. Then comes a still under a veil. Where
 * the graphics allow it a moving canvas goes over both and lifts a cover of its
 * own, a film goes on from the still, and the header offers to pause it all.
 */
export default function Sky({ picture, word, pm25, moment, cut, text, label }: SkyProps) {
  const id = useId()
  const host = useRef<HTMLDivElement>(null)
  const still = useRef<HTMLImageElement>(null)
  const scene = useRef<Scene | null>(null)
  const playing = usePlaying()

  const [begun, setBegun] = useState(false)
  if (pm25 !== null && !begun) setBegun(true)
  const [loaded, setLoaded] = useState<PictureName | null>(null)
  // Under the canvas too, or the still would show for a moment before it.
  const hasCanvas = useMotion((s) => s.moving.includes(id))
  const covered = pm25 === null || loaded !== picture || hasCanvas

  useEffect(() => {
    if (!begun) return
    const { setMoving } = useMotion.getState()
    const stop = () => {
      scene.current?.destroy()
      scene.current = null
      setMoving(id, false)
    }
    scene.current = startScene(
      host.current!,
      { still: still.current!, text: text.current! },
      stop,
    )
    setMoving(id, scene.current !== null)
    return stop
  }, [text, begun, id])

  // Below the effect that starts the scene, so that they find it.
  useEffect(
    () => scene.current?.show({ picture, word, pm25, moment, cut }),
    [picture, word, pm25, moment, cut, begun],
  )
  useEffect(() => scene.current?.play(playing), [playing, begun])

  return (
    <div ref={host} className="nx-sky" role="img" aria-label={label}>
      <Still
        ref={still}
        picture={picture}
        waits={!begun}
        fetchPriority="high"
        onLoad={() => setLoaded(picture)}
      />
      <div
        className="nx-sky-veil"
        data-covered={covered || undefined}
        style={{
          // Slices side by side bring their own veils.
          opacity: covered ? 1 : cut ? 0 : veilOf(pm25),
          transition: playing ? undefined : 'none',
        }}
      />
    </div>
  )
}
