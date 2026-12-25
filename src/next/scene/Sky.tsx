import { useEffect, useState, type ComponentProps, type CSSProperties, type RefObject } from 'react'
import { veilOf } from './haze'
import { loseFootage, PICTURES, type PictureName } from './pictures'
import { startScene } from './scene'
import type { View } from './skyState'
import { useScene } from './useScene'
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
export default function Sky({
  picture,
  word,
  pm25,
  moment,
  cut,
  aside,
  pane,
  text,
  label,
}: SkyProps) {
  const [begun, setBegun] = useState(false)
  if (pm25 !== null && !begun) setBegun(true)
  const { host, still, scene, playing, hasScene } = useScene(startScene, text, begun)
  const [loaded, setLoaded] = useState<PictureName | null>(null)
  // Under the canvas too, or the still would show for a moment before it. And only on a canvas
  // can a window be wiped.
  const covered = pm25 === null || loaded !== picture || hasScene || pane !== undefined

  useEffect(
    () => scene.current?.show({ picture, word, pm25, moment, cut, aside, pane }),
    [scene, picture, word, pm25, moment, cut, aside, pane, begun],
  )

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
