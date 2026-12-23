import { useState, type ReactNode } from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { BP, maxWidthQuery } from '../../lib/breakpoints'
import { useT } from '../lib/lang'
import type { Screen } from '../routes'
import Footer from './Footer'
import Header from './Header'

/** Header, footer and the way past them, around every redesigned screen. */
export default function Shell({ screen, children }: { screen: Screen | null; children: ReactNode }) {
  const t = useT()
  const phone = useMediaQuery(maxWidthQuery(BP.LG))
  const [asked, setAsked] = useState(false)
  // The menu covers the screen only on a phone. Turned sideways it is gone, and
  // turning the phone back must not bring it up again.
  if (asked && !phone) setAsked(false)
  const menuOpen = asked && phone

  return (
    <>
      <a className="nx-skip" href="#main" inert={menuOpen}>
        {t('Skip to content', '본문으로 건너뛰기')}
      </a>
      <Header screen={screen} menuOpen={menuOpen} onMenu={setAsked} />
      <main id="main" tabIndex={-1} inert={menuOpen}>
        {children}
      </main>
      <Footer inert={menuOpen} />
    </>
  )
}
