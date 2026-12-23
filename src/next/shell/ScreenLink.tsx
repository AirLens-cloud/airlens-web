import { useT } from '../lib/lang'
import { href, SCREEN_NAMES, SCREEN_PATHS } from '../routes'

interface ScreenLinkProps {
  screen: keyof typeof SCREEN_PATHS
  current?: 'page' | 'true'
  onClick?: () => void
}

/** A link to a screen, called what the screen is called. */
export default function ScreenLink({ screen, current, onClick }: ScreenLinkProps) {
  const t = useT()
  return (
    <a href={href(SCREEN_PATHS[screen])} aria-current={current} onClick={onClick}>
      {t(...SCREEN_NAMES[screen])}
    </a>
  )
}
