import { useMemo } from 'react'
import { useNow } from '../../hooks/useNow'
import { useResolvedLocation } from '../../hooks/useResolvedLocation'
import { useTodayCams } from '../../hooks/useTodayCams'
import { analysisAt, forecastHere, known, leading, type Estimates } from './air'
import { useAnalysis } from './analysis'
import { dayAhead } from './dayAhead'

/** What is known about the air at the reader's place, for every screen that tells it. */
export function useAir() {
  const now = useNow()
  const { location, choice } = useResolvedLocation()
  const frame = useAnalysis()
  const cams = useTodayCams(location?.lat ?? null, location?.lon ?? null)
  // Neither waits for the other.
  const said: Estimates = {
    analysis: location ? analysisAt(frame, location, now) : 'loading',
    forecast: forecastHere(cams, now),
  }
  const lead = leading(said)

  const fresh = known(said.forecast)?.stale === false
  const ahead = useMemo(
    () => (fresh && cams.status === 'ready' ? dayAhead(cams, now) : null),
    [fresh, cams, now],
  )
  return { now, location, choice, said, lead, ahead }
}
