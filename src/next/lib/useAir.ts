import { useMemo } from 'react'
import { useNow } from '../../hooks/useNow'
import { usePrimaryReading } from '../../hooks/usePrimaryReading'
import { useResolvedLocation } from '../../hooks/useResolvedLocation'
import { estimatesHere, known } from './air'
import { dayAhead } from './dayAhead'

/** What is known about the air at the reader's place, for every screen that tells it. */
export function useAir() {
  const now = useNow()
  const { location, choice } = useResolvedLocation()
  const primary = usePrimaryReading(location, now)
  const said = estimatesHere(primary, now)
  // Which model leads is decided once for the whole site (DESIGN.md §8). Where its
  // value is from too far away, the other one leads.
  const first = primary.reading.status === 'ready' ? primary.reading.source : 'analysis'
  const lead = said[first] === 'too-far' && known(said.forecast) ? 'forecast' : first

  const { cams } = primary
  const fresh = known(said.forecast)?.stale === false
  const ahead = useMemo(
    () => (fresh && cams.status === 'ready' ? dayAhead(cams, now) : null),
    [fresh, cams, now],
  )
  return { now, location, choice, said, lead, ahead }
}
