import { useRef, useState } from 'react'
import { useResolvedLocation } from '../../hooks/useResolvedLocation'
import { WHO_PM25_ANNUAL_GUIDELINE as GUIDELINE } from '../../lib/config/countryCenters'
import { useT, type Both } from '../lib/lang'
import { countryAt } from '../lib/place'
import { Missing } from '../place/Lost'
import { href } from '../routes'
import Credit from '../scene/Credit'
import Slices from '../scene/Slices'
import FindCountry from './FindCountry'
import { latest, useRecord, writeAverage, type Country, type CountryRecord } from './record'
import Table from './Table'
import './countries.css'

/** Where the scale of the bars ends (µg/m³), unless a country is above it. */
const FULL_BAR = 85

const ORDINAL = new Intl.PluralRules('en', { type: 'ordinal' })
const ENDINGS: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'st', two: 'nd', few: 'rd' }

/** "112th", "112번째". */
const writeNth = (n: number): Both => [`${n}${ENDINGS[ORDINAL.select(n)] ?? 'th'}`, `${n}번째`]

/** "5.2 times the WHO guideline". */
function writeAgainst(pm25: number): Both {
  if (pm25 <= GUIDELINE) return ['Within the WHO guideline', 'WHO 권고 안']
  const times = Math.round((pm25 / GUIDELINE) * 10) / 10
  return times > 1
    ? [`${times} times the WHO guideline`, `WHO 권고의 ${times}배`]
    : ['Just above the WHO guideline', 'WHO 권고를 조금 넘음']
}

function writeTitle({ to, countries }: CountryRecord): Both {
  const met = countries.filter((country) => latest(country) <= GUIDELINE).length
  return [
    `In ${to}, ${met} of ${countries.length} countries met the WHO guideline`,
    `${to}년에 WHO 권고를 지킨 나라는 ${countries.length}곳 중 ${met}곳입니다`,
  ]
}

function writeIntro({ countries }: CountryRecord): Both {
  const [first, last] = [countries[0], countries[countries.length - 1]]
  const [low, high] = [first, last].map((country) => writeAverage(latest(country)))
  return [
    `The guideline is a yearly average of ${GUIDELINE} µg/m³ or less. Here one view is hidden by each country’s average, from ${first.name[0]} at ${low} to ${last.name[0]} at ${high}.`,
    `권고는 연평균 ${GUIDELINE} µg/m³ 이하입니다. 한 풍경을 나라마다 그 연평균만큼 가렸습니다. ${first.name[1]} ${low}에서 ${last.name[1]} ${high}까지입니다.`,
  ]
}

/** Its sentences are about as long as those to come: nothing moves when they do. */
const STAND_IN: CountryRecord = {
  from: 1998,
  to: 2023,
  adjusted: 40,
  countries: Array.from({ length: 163 }, (_, i) => ({
    code: '',
    name: i ? ['Pakistan', '파키스탄'] : ['Finland', '핀란드'],
    years: [i < 2 ? 4.6 : 80],
  })),
}

/** One view for all countries, each with the haze of its yearly average, the clearest first. */
export default function Countries() {
  const t = useT()
  const said = useRecord()
  const { location, approx } = useResolvedLocation()
  const [picked, setPicked] = useState<string>()
  /** The one that the mouse is passing. */
  const [passed, setPassed] = useState<string>()
  /** Until the mouse has left the picture. The search may have closed under it, and it has
      to cross the picture to get to what is said below. */
  const holds = useRef(false)

  function pick({ code }: Country) {
    holds.current = true
    setPicked(code)
    setPassed(undefined)
  }

  // Before the place is known there would be one open that soon gives way to another.
  const record = typeof said === 'string' || !location ? null : said
  const countries = record?.countries ?? []
  /** The one that is open: the first of these that we have. */
  const wanted = [
    passed,
    picked,
    location && countryAt(location),
    approx.status === 'ready' ? approx.location.country : null,
    'KR',
  ]
  const find = (code?: string | null) => countries.findIndex((country) => country.code === code)
  const at = Math.max(0, wanted.map(find).find((i) => i >= 0) ?? 0)
  const open: Country | undefined = countries[at]
  const against = open && t(...writeAgainst(latest(open)))

  return (
    <>
      <section className="nx-countries">
        <div className="nx-wrap nx-countries-head" data-waiting={!record || undefined}>
          <h1>
            {!record && <span>{t('Countries', '나라별')}</span>}
            <span aria-hidden={!record}>{t(...writeTitle(record ?? STAND_IN))}</span>
          </h1>
          <p>
            <span aria-hidden={!record}>{t(...writeIntro(record ?? STAND_IN))}</span>
          </p>
          {/* It only keeps its place while there is nothing to find. */}
          <FindCountry
            countries={countries}
            label={['Find a country', '나라 찾기']}
            onPick={pick}
          />
        </div>
        <Slices
          slices={countries.map((country) => ({
            id: country.code,
            pm25: latest(country),
            name: t(...country.name),
            level: latest(country) <= GUIDELINE ? 'met' : 'over',
          }))}
          at={at}
          onOpen={(i) => pick(countries[i])}
          onPass={(i) => {
            if (i === null) holds.current = false
            setPassed(i === null || holds.current ? undefined : countries[i].code)
          }}
          picture="hills"
          word={String((record ?? STAND_IN).to)}
          of="countries"
          even
          fullBar={FULL_BAR}
          write={writeAverage}
          line={['WHO', GUIDELINE]}
          label={
            record
              ? t(
                  `One landscape cut into ${countries.length} strips, one per country, from clear to hidden.`,
                  `한 풍경을 나라마다 한 칸씩 ${countries.length}칸으로 잘라 맑은 칸부터 가려진 칸까지 이은 그림.`,
                )
              : t('A covered sky: there is no value to draw yet.', '덮인 하늘. 아직 그릴 값이 없습니다.')
          }
          step={t('Country, clearest first', '맑은 순서로 본 나라')}
          said={open && `${t(...open.name)}, ${writeAverage(latest(open))} µg/m³, ${against}`}
        >
          {said === 'failed' ? (
            <Missing>
              {t('We could not load the country record.', '나라별 자료를 불러오지 못했습니다.')}
            </Missing>
          ) : (
            <p role="status">{t('Loading the yearly averages…', '연평균을 불러오는 중입니다…')}</p>
          )}
        </Slices>
        {record && open && (
          <div className="nx-countries-notes">
            <p>
              <b>{against}</b>{' '}
              {t(
                `${writeNth(at + 1)[0]} of ${countries.length}, clearest first`,
                `맑은 순서로 ${countries.length}곳 중 ${writeNth(at + 1)[1]}`,
              )}
            </p>
            <a className="nx-button" href={href(`/country/${open.code}`)}>
              {t(
                `${open.name[0]} since ${record.from}`,
                `${open.name[1]}의 ${record.to - record.from + 1}년`,
              )}
            </a>
            <p>
              {t(
                `Yearly averages are weighted by where people live. They are estimates from satellites and models, adjusted to ground stations in ${record.adjusted} countries, not measurements (WashU ACAG).`,
                `연평균은 사람이 많이 사는 곳에 무게를 둔 값입니다. 위성과 모델로 추정하고 ${record.adjusted}개국은 지상 관측에 맞췄으며, 측정값이 아닙니다(WashU ACAG).`,
              )}{' '}
              <Credit picture="hills" />
            </p>
          </div>
        )}
      </section>
      {record && <Table record={record} />}
    </>
  )
}
