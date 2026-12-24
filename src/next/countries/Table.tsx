import { memo, useId, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { WHO_PM25_ANNUAL_GUIDELINE as GUIDELINE } from '../../lib/config/countryCenters'
import { useLang, useT, type Both } from '../lib/lang'
import { href } from '../routes'
import {
  changeOf,
  latest,
  writeAverage,
  writeChange,
  type Country,
  type CountryRecord,
} from './record'
import { countriesOf, REGIONS, type Region } from './regions'
import { measuredOf } from './years'
import './table.css'

/** Where the scale ends (µg/m³), unless a country is above it. */
const END = 95

/** As many as there are until the reader asks for the others. */
const FIRST = 20

type Order = [name: Both, compare: (a: Country, b: Country) => number]

const ORDERS: Order[] = [
  [['Biggest drop', '많이 내린 순서'], (a, b) => changeOf(a) - changeOf(b)],
  [['Biggest rise', '많이 오른 순서'], (a, b) => changeOf(b) - changeOf(a)],
  [['Clearest first', '맑은 순서'], (a, b) => latest(a) - latest(b)],
  [['Haziest first', '뿌연 순서'], (a, b) => latest(b) - latest(a)],
]

/** What the estimates can miss, by a country where stations measured a change that is not
    even half as large in them. */
function writeMissed({ from, countries }: CountryRecord): Both | undefined {
  for (const country of countries) {
    const measured = measuredOf(country, from)
    if (measured.length === 0) continue
    const [first, last] = [measured[0], measured[measured.length - 1]]
    const [then, now] = [first.estimate!, last.estimate!]
    const change = last.pm25 - first.pm25
    if (change === 0 || (now - then) / change >= 0.5) continue
    const [en, ko] = country.name
    return [
      `Estimates can miss a change: stations in ${en} measured ${first.pm25} in ${first.year} and ${last.pm25} in ${last.year}, where these have ${writeAverage(then)} and ${writeAverage(now)}.`,
      `추정이라 놓치는 변화도 있습니다. ${ko}의 관측값은 ${first.year}년 ${first.pm25}, ${last.year}년 ${last.pm25}인데 이 추정은 ${writeAverage(then)}, ${writeAverage(now)}입니다.`,
    ]
  }
}

/** Every country in a row of its own: where it was and where it is.
    It stays as it is while the mouse goes over the picture above it. */
export default memo(function Table({ record }: { record: CountryRecord }) {
  const { from, to, countries } = record
  const t = useT()
  const lang = useLang((s) => s.lang)
  const id = useId()
  const rows = useRef<HTMLDivElement>(null)
  const [region, setRegion] = useState<Region>()
  const [order, setOrder] = useState(0)
  const [whole, setWhole] = useState(false)

  const orders: Order[] = [
    ...ORDERS,
    [['By name', '이름 순서'], (a, b) => t(...a.name).localeCompare(t(...b.name), lang)],
  ]
  const there = region && countriesOf(region)
  const list = countries.filter(({ code }) => !there || there.includes(code)).sort(orders[order][1])
  const shown = there || whole ? list : list.slice(0, FIRST)

  const end = Math.max(END, ...countries.flatMap((country) => [country.years[0], latest(country)]))
  const missed = writeMissed(record)
  // As it is written: one that shows no change is not clearer.
  const down = countries.filter((country) => writeChange(changeOf(country)).startsWith('−')).length

  function showAll() {
    flushSync(() => setWhole(true))
    // The button is gone. The reader goes on with the first one that it has brought.
    rows.current!.querySelectorAll('a')[FIRST].focus({ preventScroll: true })
  }

  return (
    <section className="nx-wrap nx-section">
      <div className="nx-section-head">
        <h2 id={id}>
          {t(
            `${down} countries are clearer than in ${from}, ${countries.length - down} are not`,
            `${from}년보다 맑아진 나라 ${down}곳, 그렇지 않은 나라 ${countries.length - down}곳`,
          )}
        </h2>
        <p className="nx-lead">
          {t(
            `The open dot is ${from}, the filled dot is ${to}, and the upright line is the WHO guideline.`,
            `빈 점은 ${from}년, 찬 점은 ${to}년입니다. 세로선이 WHO 권고입니다.`,
          )}{' '}
          {missed && t(...missed)}
        </p>
      </div>
      <div className="nx-table-tools">
        <div className="nx-table-regions" role="group" aria-label={t('Region', '지역')}>
          <button type="button" aria-pressed={!region} onClick={() => setRegion(undefined)}>
            {t(`All ${countries.length}`, `모두 ${countries.length}곳`)}
          </button>
          {REGIONS.map(([key, name]) => (
            <button
              key={key}
              type="button"
              aria-pressed={region === key}
              onClick={() => setRegion(key)}
            >
              {t(...name)}
            </button>
          ))}
        </div>
        <label>
          {t('Order', '순서')}
          <span>
            <select value={order} onChange={(event) => setOrder(Number(event.target.value))}>
              {orders.map(([name], i) => (
                <option key={name[0]} value={i}>
                  {t(...name)}
                </option>
              ))}
            </select>
          </span>
        </label>
      </div>
      <p className="nx-spoken" role="status">
        {t(`${list.length} countries`, `나라 ${list.length}곳`)}
      </p>
      <div
        ref={rows}
        className="nx-table"
        role="table"
        aria-labelledby={id}
        style={{ '--limit': GUIDELINE / end } as CSSProperties}
      >
        <div role="row">
          <span role="columnheader">
            <span className="nx-spoken">{t('Country', '나라')}</span>
            <span aria-hidden="true">{t('Yearly average, µg/m³', '연평균, µg/m³')}</span>
          </span>
          <span className="nx-table-way" aria-hidden="true">
            {[GUIDELINE, 25, 50, 75].map((value) => (
              <small key={value} style={{ '--at': value / end } as CSSProperties}>
                {value === GUIDELINE ? `WHO ${value}` : value}
              </small>
            ))}
          </span>
          <span role="columnheader">
            {to}
            <span className="nx-spoken">, µg/m³</span>
          </span>
          <span role="columnheader">{t(`since ${from}`, `${from}년보다`)}</span>
        </div>
        {shown.map((country) => (
          <div key={country.code} role="row">
            <span role="rowheader">
              <a href={href(`/country/${country.code}`)}>{t(...country.name)}</a>
            </span>
            <span
              className="nx-table-way"
              aria-hidden="true"
              style={
                { '--from': country.years[0] / end, '--to': latest(country) / end } as CSSProperties
              }
            >
              <i />
              <i />
            </span>
            <span role="cell">{writeAverage(latest(country))}</span>
            <span role="cell">
              {writeChange(changeOf(country))}
              {/* The scale shows where it was, but only to the eye. */}
              <span className="nx-spoken">
                {t(
                  `, from ${writeAverage(country.years[0])} in ${from}`,
                  `, ${from}년에는 ${writeAverage(country.years[0])}`,
                )}
              </span>
            </span>
          </div>
        ))}
      </div>
      {shown.length < list.length && (
        <button type="button" className="nx-button" onClick={showAll}>
          {t(`Show all ${list.length}`, `${list.length}곳 모두 보기`)}
        </button>
      )}
    </section>
  )
})
