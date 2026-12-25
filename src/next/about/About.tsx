import { useRef } from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useNow } from '../../hooks/useNow'
import { BP, maxWidthQuery } from '../../lib/breakpoints'
import { known, leading, MODEL_NAMES, OLD, writeValue } from '../lib/air'
import { useAnalysis } from '../lib/analysis'
import { daysIn } from '../lib/feeds'
import { useForecast } from '../lib/forecast'
import { useLang, useT } from '../lib/lang'
import { rangesAhead, useRanges } from '../lib/ranges'
import { href, type DocumentId } from '../routes'
import Credit from '../scene/Credit'
import { usePicture } from '../scene/pictures'
import Sky from '../scene/Sky'
import type { ScreenProps } from '../screens'
import { shownOf, useOwn } from '../stories/useHere'
import { HEADS } from '../titles'
import Documents from './Documents'
import Questions from './Questions'
import { useSplit } from './split'
import { CANNOT, CHECKED, FREE, MISSING, RANGES, WORKS } from './state'
import './about.css'

/** Only once the first screen has its value: on a slow connection the file would hold that up. */
function RangeCount() {
  const t = useT()
  const ranges = useRanges()
  const forecast = useForecast()
  const now = useNow()
  if (typeof ranges === 'string' || typeof forecast === 'string') return t(...RANGES[1])
  // Those of an old file are over, though its cities are still listed.
  const some = ranges.cities.filter(({ name }) => rangesAhead(ranges, name, now).length > 0).length
  const all = forecast.cities.length
  return t(`${some} of ${all} have one now.`, `지금은 ${all}곳 중 ${some}곳에 있습니다.`)
}

/**
 * Who we are, by what we can tell and what we cannot: a view as hazy as the air where the reader
 * is, with a cover that is drawn aside only so far. Under it the same line goes on between what
 * works and what does not yet. Then come questions, and the documents.
 */
export default function About({ params }: ScreenProps) {
  const t = useT()
  const writeDay = daysIn(useLang((s) => s.lang))
  const phone = useMediaQuery(maxWidthQuery(BP.LG))
  const halves = useRef<HTMLDivElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const aside = useSplit(halves)
  const settled = useAnalysis() !== 'loading'

  const own = useOwn()
  const picture = usePicture(own?.name[0])
  const shown = shownOf(own)
  const model = own && leading(own.said)
  const [name, value] = shown ? [t(...shown.name), writeValue(shown.pm25)] : []

  return (
    <>
      <div ref={halves} className="nx-about">
        <section className="nx-about-view">
          <Sky
            picture={picture}
            word="AirLens"
            pm25={shown?.pm25 ?? null}
            aside={phone ? undefined : aside}
            text={text}
            label={
              !shown
                ? t('A covered sky.', '덮인 하늘.')
                : t(
                    `A view with haze drawn from the PM2.5 value of ${name}, ${value}.`,
                    `${name}의 PM2.5 값 ${value}만큼 뿌옇게 그린 풍경.`,
                  ) + (phone ? '' : t(' To its right, a covered sky.', ' 그 오른쪽은 덮인 하늘.'))
            }
          />
          <div className="nx-halves">
            <div ref={text} className="nx-about-can">
              <h1>{t(...HEADS.about)}</h1>
              {shown && model ? (
                <>
                  <p>
                    {t(
                      `The haze is drawn from the air over ${name}: ${value} µg/m³ of PM2.5, by the latest ${MODEL_NAMES[model][0].toLowerCase()}. `,
                      `${name}의 공기만큼 뿌옇게 그렸습니다. 최근 ${MODEL_NAMES[model][1]}의 초미세먼지는 ${value} µg/m³입니다. `,
                    )}
                    {known(own.said[model])?.stale && t(...OLD)}
                  </p>
                  <p>
                    <Credit picture={picture} />
                  </p>
                </>
              ) : (
                <p>
                  {!own || !model || own.said[model] === 'loading'
                    ? t(
                        'Getting the air where you are. Until then the whole view is covered.',
                        '지금 있는 곳의 공기를 불러오는 중입니다. 그때까지 풍경 전체를 덮어 둡니다.',
                      )
                    : t(
                        `We have no value for ${own.name[0]} right now, so the whole view is covered.`,
                        `지금은 ${own.name[1]}의 값이 없어 풍경 전체를 덮었습니다.`,
                      )}
                </p>
              )}
            </div>
            <div className="nx-about-cannot">
              <h2>{t('What we can’t tell you', '알려 드리지 못하는 것')}</h2>
              <ul>
                {CANNOT.map(([what, why]) => (
                  <li key={what[0]}>
                    <h3>{t(...what)}</h3>
                    <p>{t(...why)}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
        <section className="nx-halves nx-about-state">
          <div className="nx-about-can">
            <h2>{t('What works today', '지금 되는 것')}</h2>
            <ul>
              {WORKS.map(([to, name, about]) => (
                <li key={to}>
                  <h3>
                    <a href={href(to)}>{t(...name)}</a>
                  </h3>
                  <p>{t(...about)}</p>
                </li>
              ))}
            </ul>
          </div>
          <div className="nx-about-cannot">
            <h2>{t('Not finished yet', '아직 안 된 것')}</h2>
            <ul>
              <li>
                <h3>{t(...RANGES[0])}</h3>
                <p>{settled ? <RangeCount /> : t(...RANGES[1])}</p>
              </li>
              {MISSING.map(([what, about]) => (
                <li key={what[0]}>
                  <h3>{t(...what)}</h3>
                  <p>{t(...about)}</p>
                </li>
              ))}
            </ul>
            <p>
              {t(
                `We keep this list by hand. It was last checked against the code on ${writeDay(Date.parse(CHECKED))}.`,
                `이 목록은 손으로 고칩니다. 마지막으로 코드와 맞춰 본 날은 ${writeDay(Date.parse(CHECKED))}입니다.`,
              )}
            </p>
          </div>
        </section>
      </div>
      <section className="nx-wrap nx-section">
        <div className="nx-section-head">
          <h2>{t(...FREE[0])}</h2>
          <p className="nx-lead">
            {t(...FREE[1])}{' '}
            <a href={href('/legal/privacy')}>
              {t('All of it is in Privacy', '자세한 것은 개인정보에')}
            </a>
          </p>
        </div>
      </section>
      <Questions settled={settled} />
      <Documents asked={params.doc as DocumentId | undefined} />
    </>
  )
}
