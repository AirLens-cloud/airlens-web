import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import type { LocationChoice } from '../../store/locationChoiceStore'
import { known, writeValue, type Model } from '../lib/air'
import { useT } from '../lib/lang'
import { askAbout } from '../lib/place'
import { useAir } from '../lib/useAir'
import Place from '../place/Place'
import Credit from '../scene/Credit'
import { usePicture } from '../scene/pictures'
import Sky from '../scene/Sky'
import Boundary from '../shell/Boundary'
import WhenNear from '../shell/WhenNear'
import Day from './Day'
import { momentOf } from './dayScroll'
import Value from './Value'
import '../scene/stage.css'
import './home.css'

/** Not with the first screen: on a slow connection it would hold the value up. */
const Below = lazy(() => import('./Below'))

/**
 * The first screen: a view as hazy as the air of the reader's own city, and then,
 * under the same sky, the next 24 hours. Where the values come from is below.
 */
export default function Home() {
  const t = useT()
  const { now, location, choice, said, lead, ahead } = useAir()
  // Another place starts from its own leading value. `location` cannot tell: it is
  // a new object once the rough place is in, even if the reader is elsewhere.
  const [picked, pick] = useState<{ choice: LocationChoice | null; model: Model }>()
  const model = picked?.choice === choice && known(said[picked.model]) ? picked.model : lead
  const pm25 = known(said[model])?.pm25 ?? null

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
  const picture = usePicture(city?.[0])
  // The "이" of "서울이 보이나요?" stays on the line of the name.
  const [particle] = /^\S*/.exec(t(...after))!

  return (
    <>
      <section className="nx-stage">
        <div className="nx-track">
          <div className="nx-view">
            {location && (
              <Sky
                picture={picture}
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
              <span><Credit picture={picture} /></span>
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
            <Place search={search} quick />
          </div>
        </div>
        {ahead && <Day ahead={ahead} section={day} />}
      </section>
      {settled && location && (
        <WhenNear>
          <Boundary>
            <Suspense fallback={null}>
              <Below location={location} city={city} analysis={known(said.analysis)} now={now} />
            </Suspense>
          </Boundary>
        </WhenNear>
      )}
    </>
  )
}
