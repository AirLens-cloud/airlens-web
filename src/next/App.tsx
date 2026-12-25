import { lazy, Suspense, type ComponentType } from 'react'
import Home from './home/Home'
import { useT } from './lib/lang'
import { useTitle } from './lib/useTitle'
import type { Place } from './routes'
import { LATER, type ScreenProps } from './screens'
import Boundary from './shell/Boundary'
import Shell from './shell/Shell'
import { TITLES } from './titles'

const SCREENS: Partial<Record<string, ComponentType<ScreenProps>>> = Object.fromEntries(
  Object.entries(LATER).map(([screen, load]) => [screen, lazy(load)]),
)

export default function App({ place }: { place: Exclude<Place, { kind: 'moved' }> }) {
  const t = useT()
  const { screen, params } = place.kind === 'screen' ? place : { screen: null, params: {} }
  const Later = SCREENS[screen ?? 'missing']
  const title = TITLES[screen ?? 'missing']

  useTitle(title && t(...title))

  return (
    <Shell screen={screen}>
      {Later ? (
        <Boundary>
          <Suspense fallback={<p className="nx-wrap nx-notice">{t('Loading…', '불러오는 중입니다…')}</p>}>
            <Later params={params} />
          </Suspense>
        </Boundary>
      ) : (
        <Home />
      )}
    </Shell>
  )
}
