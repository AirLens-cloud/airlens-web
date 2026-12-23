import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { useNow } from '../../hooks/useNow'
import { usePrimaryReading } from '../../hooks/usePrimaryReading'
import { useResolvedLocation } from '../../hooks/useResolvedLocation'
import { logger } from '../../lib/logger'
import type { LocationChoice } from '../../store/locationChoiceStore'
import { estimatesHere, known, writeValue, type Model } from '../lib/air'
import { useT } from '../lib/lang'
import { askAbout } from '../lib/place'
import { pictureFor } from '../scene/pictures'
import Sky from '../scene/Sky'
import Day from './Day'
import { dayAhead, momentOf } from './dayAhead'
import Lost from './Lost'
import Place from './Place'
import Value from './Value'
import WhenNear from './WhenNear'
import './home.css'

/** Not with the first screen: on a slow connection it would hold the value up. */
const Below = lazy(() =>
  import('./Below').catch((error: unknown) => {
    logger.error('the lower part of the first page did not load:', error)
    return { default: Lost }
  }),
)

/**
 * The first screen: a view as hazy as the air of the reader's own city, and then,
 * under the same sky, the next 24 hours. Where the values come from is below.
 */
export default function Home() {
  const t = useT()
  const now = useNow()
  const { location, choice } = useResolvedLocation()
  const primary = usePrimaryReading(location, now)
  const said = estimatesHere(primary, now)
  // Which model leads is decided once for the whole site (DESIGN.md §8). Where its
  // value is from too far away, the other one leads.
  const first = primary.reading.status === 'ready' ? primary.reading.source : 'analysis'
  const lead = said[first] === 'too-far' && known(said.forecast) ? 'forecast' : first
  // Another place starts from its own leading value. `location` cannot tell: it is
  // a new object once the rough place is in, even if the reader is elsewhere.
  const [picked, pick] = useState<{ choice: LocationChoice | null; model: Model }>()
  const model = picked?.choice === choice && known(said[picked.model]) ? picked.model : lead
  const pm25 = known(said[model])?.pm25 ?? null

  const { cams } = primary
  const fresh = known(said.forecast)?.stale === false
  const ahead = useMemo(
    () => (fresh && cams.status === 'ready' ? dayAhead(cams, now) : null),
    [fresh, cams, now],
  )
  const day = useRef<HTMLElement>(null)
  const moment = useMemo(
    () => (ahead && location ? () => day.current && momentOf(day.current, ahead, location) : undefined),
    [ahead, location],
  )

  // Until then the day ahead may still come in between, and once there it stays.
  const [settled, settle] = useState(false)
  if (!settled && said.analysis !== 'loading' && said.forecast !== 'loading') settle(true)

  const question = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const [before, city, after] = askAbout(location)
  // The "이" of "서울이 보이나요?" stays on the line of the name.
  const [particle] = /^\S*/.exec(t(...after))!

  return (
    <>
      <section className="nx-stage">
        <div className="nx-track">
          <div className="nx-view">
            {location && (
              <Sky
                picture={pictureFor(city?.[0])}
                word={city ? t(...city) : t('Here', '여기')}
                pm25={pm25}
                moment={moment}
                text={question}
                label={
                  pm25 === null
                    ? t('A covered sky: there is no value to draw yet.', '덮인 하늘. 아직 그릴 값이 없습니다.')
                    : t(
                        `A landscape with haze drawn from a PM2.5 value of ${writeValue(pm25)}.`,
                        `PM2.5 ${writeValue(pm25)}만큼 뿌옇게 그린 풍경.`,
                      ) +
                      (ahead
                        ? t(
                            ' Further down the page it follows the hours ahead.',
                            ' 아래로 내리면 앞으로의 시각을 따라 바뀝니다.',
                          )
                        : '')
                }
              />
            )}
          </div>
        </div>
        <div className="nx-first">
          <div ref={question} className="nx-wrap nx-ask">
            <h1>
              {t(...before)}
              {city && (
                <span className="nx-ask-city">
                  <button
                    type="button"
                    title={t('Change city', '도시 바꾸기')}
                    onClick={() => {
                      search.current?.focus()
                      // Safari is content with a part of it in view.
                      search.current?.scrollIntoView({ block: 'nearest' })
                      // The focus alone does not open the list, a press does.
                      search.current?.click()
                    }}
                  >
                    {t(...city)}
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="m3 6 5 5 5-5" />
                    </svg>
                  </button>
                  {particle}
                </span>
              )}
              {t(...after).slice(particle.length)}
            </h1>
            <p className="nx-ask-side">
              <span>{t('The haze follows the value you pick below.', '뿌연 정도는 아래에서 고른 값을 따릅니다.')}</span>{' '}
              <span>{t('This is not a live camera.', '실시간 카메라가 아닙니다.')}</span>{' '}
              <span>{t('AI-made scene, not a real place.', 'AI로 만든 장면이며 실제 장소가 아닙니다.')}</span>
            </p>
          </div>
          <div className="nx-value">
            <Value
              said={said}
              lead={lead}
              model={model}
              onPick={(chosen) => pick({ choice, model: chosen })}
              city={city}
            />
            <Place search={search} />
          </div>
        </div>
        {ahead && <Day ahead={ahead} section={day} />}
      </section>
      {settled && location && (
        <WhenNear>
          <Suspense fallback={null}>
            <Below location={location} city={city} analysis={known(said.analysis)} now={now} />
          </Suspense>
        </WhenNear>
      )}
    </>
  )
}
