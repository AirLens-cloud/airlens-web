import type { ComponentType } from 'react'
import type { Screen } from './routes'

export interface ScreenProps {
  /** What the address says beyond the screen: a country, a story. */
  params: Record<string, string>
}

/** The code of every screen but the first, which would have to wait for it. */
export const LATER: Record<
  Exclude<Screen, 'home'> | 'missing',
  () => Promise<{ default: ComponentType<ScreenProps> }>
> = {
  today: () => import('./today/Today'),
  map: () => import('./map/WorldMap'),
  countries: () => import('./countries/Countries'),
  country: () => import('./countries/Country'),
  stories: () => import('./stories/Stories'),
  story: () => import('./story/Story'),
  article: () => import('./story/Article'),
  trust: () => import('./trust/Trust'),
  methods: () => import('./methods/Methods'),
  about: () => import('./about/About'),
  missing: () => import('./missing/NoPage'),
}
