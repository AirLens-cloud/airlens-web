import { useEffect, useRef, useState } from 'react'
import { useLang, useT, type Lang } from '../lib/lang'
import { useMotion, useReducedMotion } from '../lib/motion'
import { href, type Screen } from '../routes'
import Logo from './Logo'
import ScreenLink from './ScreenLink'

const MENU = ['today', 'map', 'countries', 'stories', 'trust'] as const

/** The menu entry a screen sits under when it has none of its own. */
const SITS_UNDER: Partial<Record<Screen, Screen>> = {
  country: 'countries',
  story: 'stories',
  article: 'stories',
  methods: 'trust',
}

const LANGUAGES: [Lang, string][] = [
  ['en', 'EN'],
  ['ko', '한국어'],
]

/** Where the header is; shell.css says what each one looks like. */
type Bar = 'top' | 'away' | 'shown' | 'hidden'

/** How far down the page the header stops belonging to its top (px). */
const LEAVES_TOP = 130
/** Smaller scrolls than this are a resting finger, not a direction (px). */
const DIRECTION = 5

function nextBar(bar: Bar, y: number, moved: number): Bar {
  if (y <= 2) return 'top'
  if (bar === 'top') return y > LEAVES_TOP ? 'away' : 'top'
  if (Math.abs(moved) < DIRECTION) return bar
  return moved < 0 ? 'shown' : 'hidden'
}

/** Out of the way going down, back as soon as the reader scrolls up. */
function useBar(paused: boolean): Bar {
  const [bar, setBar] = useState<Bar>('top')
  useEffect(() => {
    if (paused) return
    let last = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      const moved = y - last
      if (Math.abs(moved) >= DIRECTION) last = y
      setBar((now) => nextBar(now, y, moved))
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [paused])
  return bar
}

/** Stops and restarts the landscape; there only while one can move. */
function PauseButton() {
  const t = useT()
  const { moving, paused, setPaused } = useMotion()
  const reduced = useReducedMotion()
  if (moving.length === 0 || reduced) return null
  return (
    <button
      type="button"
      className="nx-pause"
      aria-label={
        paused
          ? t('Play background motion', '배경 움직임 켜기')
          : t('Pause background motion', '배경 움직임 멈추기')
      }
      onClick={() => setPaused(!paused)}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d={paused ? 'M4 2v12l10-6z' : 'M3 2h3.5v12H3zM9.5 2H13v12H9.5z'} />
      </svg>
    </button>
  )
}

interface HeaderProps {
  screen: Screen | null
  menuOpen: boolean
  onMenu: (open: boolean) => void
}

export default function Header({ screen, menuOpen, onMenu }: HeaderProps) {
  const t = useT()
  const { lang, choose } = useLang()
  const bar = useBar(menuOpen)
  const menuButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const root = document.documentElement
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      onMenu(false)
      menuButton.current?.focus()
    }
    root.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeyDown)
    return () => {
      root.style.overflow = ''
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen, onMenu])

  return (
    <header className="nx-top" data-bar={bar} data-menu={menuOpen ? 'open' : undefined}>
      <div className="nx-wrap nx-bar">
        {/* Back restores the page as it was left: leave it with the menu closed. */}
        <a className="nx-logo" href={href('/')} aria-label="AirLens" onClick={() => onMenu(false)}>
          <Logo />
        </a>
        <button
          ref={menuButton}
          type="button"
          className="nx-menu"
          aria-label={t('Menu', '메뉴')}
          aria-expanded={menuOpen}
          aria-controls="nx-nav"
          onClick={() => onMenu(!menuOpen)}
        >
          <svg viewBox="0 0 22 22" aria-hidden="true">
            <path d="M2 7h18M2 15h18" />
          </svg>
        </button>
        <nav id="nx-nav" className="nx-nav" aria-label={t('Main', '주 메뉴')}>
          {MENU.map((entry) => (
            <ScreenLink
              key={entry}
              screen={entry}
              current={
                entry === screen ? 'page' : screen && SITS_UNDER[screen] === entry ? 'true' : undefined
              }
              onClick={() => onMenu(false)}
            />
          ))}
        </nav>
        <PauseButton />
        <div className="nx-lang" role="group" aria-label={t('Language', '언어')}>
          {LANGUAGES.map(([code, label]) => (
            <button
              key={code}
              type="button"
              lang={code}
              aria-pressed={lang === code}
              onClick={() => choose(code)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </header>
  )
}
