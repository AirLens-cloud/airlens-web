import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLang, useT } from '../lib/lang'
import { daysIn } from '../lib/stories'
import { useTitle } from '../lib/useTitle'
import { DOCUMENT_NAMES, href, resolve, SCREEN_NAMES, type DocumentId } from '../routes'
import Marked, { type LinkProps } from '../shell/Marked'
import { DOCS } from './texts'
import { MODELS } from './models'

/** Which of them an address names. */
function documentAt(address: Location | HTMLAnchorElement): DocumentId | undefined {
  const place = resolve(address)
  return place.kind === 'screen' ? (place.params.doc as DocumentId | undefined) : undefined
}

const Way = ({ name, to }: LinkProps) => <a href={to.startsWith('/') ? href(to) : to}>{name}</a>

function Models() {
  const t = useT()
  return MODELS.map(({ name, runs, seen, learned, wrong }) => (
    <section key={name[0]}>
      <h3>{t(...name)}</h3>
      <dl>
        <dt>{t('Model', '모델')}</dt>
        <dd>{t(...runs)}</dd>
        <dt>{t('Seen on', '보이는 곳')}</dt>
        <dd>
          <a href={href(seen[0])}>{t(...seen[1])}</a>
        </dd>
        <dt>{t('Learned', '배운 것')}</dt>
        <dd>{t(...learned)}</dd>
        <dt>{t('Goes wrong', '틀리는 곳')}</dt>
        <dd>{t(...wrong)}</dd>
      </dl>
    </section>
  ))
}

/**
 * Our six documents, one at a time. Each has an address of its own, /legal/terms. On this screen
 * a link to one of them changes only what is here, and the address with it.
 */
export default function Documents({ asked }: { asked?: DocumentId }) {
  const t = useT()
  const writeDay = daysIn(useLang((s) => s.lang))
  const [named, setNamed] = useState(asked)
  const head = useRef<HTMLHeadingElement>(null)
  const open = named ?? 'privacy'
  const { about, changed, parts } = DOCS[open]
  const day = writeDay(Date.parse(changed))
  useTitle(t(...(named ? DOCUMENT_NAMES[named] : SCREEN_NAMES.about)))

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    // Wherever on the screen the link is: in the list, in a text or at the foot of the page.
    document.addEventListener(
      'click',
      (event) => {
        const link = (event.target as Element).closest('a')
        const doc = link?.origin === window.location.origin && documentAt(link)
        if (!doc || event.defaultPrevented) return
        // With one of these keys it opens somewhere else, as a page.
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        const url = new URL(window.location.href)
        url.pathname = link.pathname
        url.hash = ''
        if (url.href !== window.location.href) window.history.pushState(null, '', url)
        flushSync(() => setNamed(doc))
        head.current!.focus({ preventScroll: true })
        head.current!.scrollIntoView({ behavior: 'instant' })
      },
      { signal },
    )
    // At once: the browser goes back to where the reader was, and that text may be longer.
    const back = () => flushSync(() => setNamed(documentAt(window.location)))
    window.addEventListener('popstate', back, { signal })
    return () => controller.abort()
  }, [])

  return (
    <section className="nx-wrap nx-section">
      <div id="docs" className="nx-docs">
        <div>
          <h2>{t('Documents', '문서')}</h2>
          <nav aria-label={t('Documents', '문서')}>
            {(Object.keys(DOCS) as DocumentId[]).map((doc) => (
              <a
                key={doc}
                href={href(`/legal/${doc}`)}
                aria-current={doc === open ? 'page' : undefined}
              >
                {t(...DOCUMENT_NAMES[doc])}
              </a>
            ))}
          </nav>
        </div>
        <article>
          <h2 ref={head} tabIndex={-1}>
            {t(...DOCUMENT_NAMES[open])}
          </h2>
          <p className="nx-lead">{t(...about)}</p>
          <p>
            {t(
              `Draft 0.1, not checked by a lawyer yet. Last changed on ${day}. `,
              `초안 0.1이고 아직 변호사 검토를 받지 않았습니다. 마지막으로 고친 날은 ${day}입니다. `,
            )}
            {parts.length > 0 &&
              t(
                'It has not been written in Korean yet.',
                '한국어판이 아직 없어 영어 원문을 그대로 싣습니다.',
              )}
          </p>
          {parts.map(([name, text]) => (
            <section key={name[0]}>
              <h3>{t(...name)}</h3>
              <Marked text={text} lang="en" Link={Way} />
            </section>
          ))}
          {open === 'model-card' && <Models />}
        </article>
      </div>
    </section>
  )
}
