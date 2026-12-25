import { lazy, Suspense, type ComponentType } from 'react'
import Home from './home/Home'
import { useT } from './lib/lang'
import { useTitle } from './lib/useTitle'
import { currentSiteHref, href, SCREEN_NAMES, type Place, type Screen } from './routes'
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
  const screen = place.kind === 'screen' ? place.screen : null
  const name = screen ? t(...SCREEN_NAMES[screen]) : t('Page not found', '없는 페이지')
  const Later = screen && SCREENS[screen]

  useTitle(OWN_TITLE.has(screen) ? null : name)

  return (
    <Shell screen={screen}>
      {place.kind === 'screen' && screen === 'home' ? (
        <Home />
      ) : place.kind === 'screen' && Later ? (
        <Boundary>
          <Suspense fallback={<p className="nx-wrap nx-notice">{t('Loading…', '불러오는 중입니다…')}</p>}>
            <Later params={place.params} />
          </Suspense>
        </Boundary>
      ) : (
        <section className="nx-wrap nx-notice">
          <h1>{name}</h1>
          {screen ? (
            // Every screen starts here and is replaced as it is built.
            <>
              <p>{t('This screen is still being built.', '이 화면은 아직 만드는 중입니다.')}</p>
              <a className="nx-button" href={currentSiteHref(window.location)}>
                {t('Open it on the current site', '지금 사이트에서 보기')}
              </a>
            </>
          ) : (
            <>
              <p>{t('There is no page at this address.', '이 주소에는 페이지가 없습니다.')}</p>
              <a className="nx-button" href={href('/')}>
                {t('Go to the first page', '첫 화면으로')}
              </a>
            </>
          )}
        </section>
      )}
    </Shell>
  )
}
