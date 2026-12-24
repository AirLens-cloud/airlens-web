import type { ComponentType } from 'react'
import type { Screen } from './routes'

/** The code of every screen but the first, which would have to wait for it. */
export const LATER: Partial<Record<Screen, () => Promise<{ default: ComponentType }>>> = {
  today: () => import('./today/Today'),
  map: () => import('./map/WorldMap'),
  countries: () => import('./countries/Countries'),
}
