import { useEffect, useId, type CSSProperties, type ReactNode } from 'react'
import { ease } from '../lib/ease'
import { useMotion, usePlaying } from '../lib/motion'
import room from './pictures/room.webp'
import './room.css'

/** The curtain hangs in so many strips. Each is a little behind the one above it. */
const STRIPS = 40

/** How far a strip goes, from 0 to 1: the curtain is held at the top, and lies on the desk below. */
function swayOf(strip: number): number {
  const down = (strip + 0.5) / STRIPS
  return ease(0, 0.6, down) * (1 - ease(0.65, 1, down))
}

function Curtain() {
  const id = useId()
  const playing = usePlaying()

  // The header offers to pause it.
  useEffect(() => {
    const { setMoving } = useMotion.getState()
    setMoving(id, true)
    return () => setMoving(id, false)
  }, [id])

  return (
    <div className="nx-room-curtain" data-still={!playing || undefined}>
      {Array.from({ length: STRIPS }, (_, at) => (
        <i key={at} style={{ '--at': at, '--sway': swayOf(at) } as CSSProperties} />
      ))}
    </div>
  )
}

/** Over all that is there: the room, and what is outside. */
function Light({ warmth }: { warmth?: number }) {
  const playing = usePlaying()
  if (warmth === undefined) return null
  return <i className="nx-room-light" data-still={!playing || undefined} style={{ opacity: warmth }} />
}

interface RoomProps {
  /** What the window looks out on. */
  outside: ReactNode
  /** What is written below the window. The view says the same to those who cannot see it. */
  sill: ReactNode
  /** How warm the light is, 0 to 1. */
  warmth?: number
  /** What there is to read, on the wall next to the window. */
  children: ReactNode
}

/** A room with a window and a desk. The text goes by on its wall, and behind the desk. */
export default function Room({ outside, sill, warmth, children }: RoomProps) {
  return (
    <div className="nx-room">
      <div className="nx-room-back">
        <div className="nx-room-view">
          <div className="nx-room-all">
            <div className="nx-room-glass">{outside}</div>
            <img src={room} alt="" />
            <Curtain />
            <p className="nx-room-sill" aria-hidden="true">
              {sill}
            </p>
          </div>
          <Light warmth={warmth} />
        </div>
      </div>
      <div className="nx-room-wall">{children}</div>
      <div className="nx-room-front">
        <div className="nx-room-view">
          <div className="nx-room-all">
            <div className="nx-room-desk">
              <Light warmth={warmth} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
