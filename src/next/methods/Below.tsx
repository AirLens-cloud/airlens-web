import { lazy, Suspense } from 'react'
import { ASSISTANT_API_BASE } from '../../lib/config/dataSources'
import { useT } from '../lib/lang'
import { href } from '../routes'
import Boundary from '../shell/Boundary'
import WhenNear from '../shell/WhenNear'
import Ask from './Ask'
import { KINDS, NOTES } from './kinds'
import Words from './Words'
import './below.css'

/** Its list is as long as all the rest of the screen. */
const Papers = lazy(() => import('./Papers'))

/** What there is to know before trusting a value. Links lead to every entry by its id. */
export default function Below() {
  const t = useT()
  return (
    <>
      <section id="nature-overview" className="nx-wrap nx-section">
        <div className="nx-section-head">
          <h2>{t('Seven ways a value can come about', '값이 생기는 일곱 가지 길')}</h2>
          <p className="nx-lead">
            {t(
              'Every number here is one of these. Only the first kind was measured.',
              '여기 있는 숫자는 모두 이 가운데 하나입니다. 잰 값은 첫 번째뿐입니다.',
            )}
          </p>
        </div>
        <div className="nx-kinds">
          <div aria-hidden="true">
            <span />
            <span>{t('What it is', '무엇인가')}</span>
            <span>{t('Where it falls short', '모자란 점')}</span>
            <span>{t('See it', '보러 가기')}</span>
          </div>
          {KINDS.map(({ id, name, what, short, seen }) => (
            <article key={id} id={id}>
              <h3>{t(...name)}</h3>
              <p>{t(...what)}</p>
              <p>
                <span className="nx-spoken">{t('Where it falls short: ', '모자란 점: ')}</span>
                {t(...short)}
              </p>
              <p>
                {seen ? (
                  <>
                    <span className="nx-spoken">{t('See it: ', '보러 가기: ')}</span>
                    <a href={href(seen[0])}>{t(...seen[1])}</a>
                  </>
                ) : (
                  t('Not used', '쓰지 않음')
                )}
              </p>
            </article>
          ))}
        </div>
      </section>
      <section id="reading" className="nx-reading">
        <div className="nx-wrap nx-section">
          <h2>{t('Six things to know when you read one', '값을 읽을 때 알아 둘 여섯 가지')}</h2>
          <div>
            {NOTES.map(({ id, name, text, short }) => (
              <article key={id} id={id}>
                <h3>{t(...name)}</h3>
                <p>{t(...text)}</p>
                <p>{t(...short)}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <Words />
      {ASSISTANT_API_BASE && <Ask />}
      {/* The former page called them the scholarly evidence. */}
      <div id="scholarly-evidence">
        <div id="papers">
          <WhenNear>
            <Boundary>
              <Suspense fallback={<div className="nx-wait" />}>
                <Papers />
              </Suspense>
            </Boundary>
          </WhenNear>
        </div>
      </div>
    </>
  )
}
