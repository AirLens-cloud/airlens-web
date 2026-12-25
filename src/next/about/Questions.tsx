import { useNow } from '../../hooks/useNow'
import { writeValue } from '../lib/air'
import { useAnalysis } from '../lib/analysis'
import { useForecast } from '../lib/forecast'
import { useT } from '../lib/lang'
import { cityName } from '../lib/place'
import { href } from '../routes'
import { pairsOf } from '../trust/pairs'
import { QUESTIONS, writeOthers } from './asked'

/** With the names and numbers of now. */
function Others() {
  const t = useT()
  const now = useNow()
  const frame = useAnalysis()
  const forecast = useForecast()
  const pair =
    typeof frame === 'string' || typeof forecast === 'string'
      ? undefined
      : pairsOf(frame, forecast, now).at(-1)
  if (!pair) return t(...writeOthers())
  const [one, other] = [pair.analysis, pair.forecast].map(({ pm25 }) => writeValue(pm25))
  return t(...writeOthers(cityName(pair.city.name), one, other))
}

/** The longest name of a city and the widest numbers: nothing below moves when they come. */
const LONGEST = writeOthers(['Ho Chi Minh City', '부에노스아이레스'], '888', '888')

export default function Questions({ settled }: { settled: boolean }) {
  const t = useT()
  return (
    <section id="faq" className="nx-wrap nx-section">
      <h2>{t('Questions people ask', '자주 묻는 질문')}</h2>
      <div className="nx-asked">
        {QUESTIONS.map(({ ask, answer, ways, live }) => (
          <article key={ask[0]}>
            <h3>{t(...ask)}</h3>
            <div>
              {live ? (
                <p className="nx-steady" data-longest={t(...LONGEST)}>
                  <span>{settled ? <Others /> : t(...answer)}</span>
                </p>
              ) : (
                <p>{t(...answer)}</p>
              )}
              <p>
                {ways.map(([to, name]) => (
                  <a key={to} href={to.startsWith('/') ? href(to) : to}>
                    {t(...name)}
                  </a>
                ))}
              </p>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
