import { useEffect, type ComponentType } from 'react'
import { useT } from './lib/lang'
import { moreLetters } from './lib/letters'
import { useTitle } from './lib/useTitle'
import type { Place } from './routes'
import type { ScreenProps } from './screens'
import Boundary from './shell/Boundary'
import Shell from './shell/Shell'
import { TITLES } from './titles'

interface AppProps {
  place: Exclude<Place, { kind: 'moved' }>
  /** The screen there. Without it the page says that it waits. */
  page?: ComponentType<ScreenProps>
}

export default function App({ place, page: Page }: AppProps) {
  const t = useT()
  const { screen, params } = place.kind === 'screen' ? place : { screen: null, params: {} }
  const title = TITLES[screen ?? 'missing']

  useTitle(title && t(...title))
  useEffect(() => {
    if (Page) void moreLetters()
  }, [Page])

  return (
    <Shell screen={screen}>
      {Page ? (
        <Boundary>
          <Page params={params} />
        </Boundary>
      ) : (
        <p className="nx-wrap nx-notice">{t('Loading…', '불러오는 중입니다…')}</p>
      )}
    </Shell>
  )
}
