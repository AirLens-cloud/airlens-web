import { useNow } from '../../hooks/useNow'
import {
  analysisAt,
  known,
  leading,
  otherCity,
  type Estimate,
  type Estimates,
  type Model,
  type Silence,
} from '../lib/air'
import { useAnalysis } from '../lib/analysis'
import { dayOf } from '../lib/askedCity'
import { forecastFor, useForecast } from '../lib/forecast'
import type { Both } from '../lib/lang'
import { cityOf, whereIs } from '../lib/place'
import { useAir } from '../lib/useAir'
import { href, SCREEN_PATHS } from '../routes'
import { PLACES, type Place } from './places'

/** The air at a place, and which of the models tell of it. */
export interface Here {
  name: Both
  said: Estimates
  models: Model[]
  /** Where its hours are, if we follow it. */
  day?: string
  /** Which air it is, and which not. */
  note: Both
  /** It is that of the reader, whatever the text is about. */
  own?: true
}

/** The value that its sky is drawn from, if there is one, and the place that this is for: where
    only a forecast is left, that can be the next city. */
export function shownOf(here: Here | undefined): { pm25: number; name: Both } | null {
  const shown = here && known(here.said[leading(here.said)])
  return shown ? { pm25: shown.pm25, name: otherCity(shown, here.name)?.name ?? here.name } : null
}

const models = (followed: boolean): Model[] => (followed ? ['analysis', 'forecast'] : ['analysis'])

/** The air now at the place that a story is about. Not every one is about a place. */
export function useHere(): (slug: string) => Here | undefined {
  const now = useNow()
  const frame = useAnalysis()
  const forecast = useForecast()

  function forecastAt({ name, followed }: Place): Estimate | Silence {
    if (!followed) return 'failed'
    if (typeof forecast === 'string') return forecast
    const city = forecast.cities.find((one) => one.name === name[0])
    return city ? forecastFor(forecast, city, now) : 'no-hour'
  }
  return (slug) => {
    const place = PLACES[slug]
    if (!place) return undefined
    const { name, note, followed } = place
    return {
      name,
      note,
      said: { analysis: analysisAt(frame, place, now), forecast: forecastAt(place) },
      models: models(followed),
      day: followed ? dayOf({ name: name[0] }) : undefined,
    }
  }
}

/** The same where the reader is, for a text that is about no place. */
export function useOwn(): Here | undefined {
  const { location, said } = useAir()
  if (!location) return undefined
  const { analysis, forecast } = said
  return {
    name: cityOf(location) ?? ['your place', '지금 있는 곳'],
    note: whereIs(location),
    said: { analysis, forecast: known(forecast)?.over ? 'no-hour' : forecast },
    models: models(forecast !== 'too-far'),
    day: href(SCREEN_PATHS.today),
    own: true,
  }
}
