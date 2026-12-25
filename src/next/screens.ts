import type { ComponentType } from 'react'
import type { Screen } from './routes'

export interface ScreenProps {
  /** What the address says beyond the screen: a country, a story. */
  params: Record<string, string>
}

export interface ScreenCode {
  default: ComponentType<ScreenProps>
}

/** Each has its own code, and its own styles. None may count on those of another. */
export const SCREENS: Record<Screen | 'missing', () => Promise<ScreenCode>> = {
  home: () => import('./home/Home'),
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
