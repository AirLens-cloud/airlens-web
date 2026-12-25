import { lazy, Suspense, type ComponentType } from 'react'
import Home from './home/Home'
import { useT } from './lib/lang'
import { useTitle } from './lib/useTitle'
import { SCREEN_NAMES, type Place, type Screen } from './routes'
import { LATER, type ScreenProps } from './screens'
import Boundary from './shell/Boundary'
import Shell from './shell/Shell'

const SCREENS: Partial<Record<string, ComponentType<ScreenProps>>> = Object.fromEntries(
  Object.entries(LATER).map(([screen, load]) => [screen, lazy(load)]),
)

/** These say in their title what they are about. */
const OWN_TITLE: ReadonlySet<Screen | null> = new Set([
  'today',
  'country',
  'story',
  'article',
  'about',
] as const)

export default function App({ place }: { place: Exclude<Place, { kind: 'moved' }> }) {
  const t = useT()
  const { screen, params } = place.kind === 'screen' ? place : { screen: null, params: {} }
  const Later = SCREENS[screen ?? 'missing']
  const name = screen ? t(...SCREEN_NAMES[screen]) : t('Page not found', '없는 페이지')

  useTitle(OWN_TITLE.has(screen) ? null : name)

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
