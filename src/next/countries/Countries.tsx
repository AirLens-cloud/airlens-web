import { useResolvedLocation } from '../../hooks/useResolvedLocation'
import { WHO_PM25_ANNUAL_GUIDELINE as GUIDELINE } from '../../lib/config/countryCenters'
import { useT, type Both } from '../lib/lang'
import { countryAt } from '../lib/place'
import { href } from '../routes'
import Credit from '../scene/Credit'
import Head from '../scene/Head'
import Slices from '../scene/Slices'
import { useOpen } from '../scene/useOpen'
import Estimated from './Estimated'
import FindCountry from './FindCountry'
import { latest, RECORD, writeAgainst, writeAverage, type CountryRecord } from './record'
import Table from './Table'
import { writeSince, yearsOf } from './years'
import '../scene/compare.css'
import './countries.css'
import './many.css'

/** Where the scale of the bars ends (µg/m³), unless a country is above it. */
const FULL_BAR = 70

const ORDINAL = new Intl.PluralRules('en', { type: 'ordinal' })
const ENDINGS: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'st', two: 'nd', few: 'rd' }

/** "112th", "112번째". */
const writeNth = (n: number): Both => [`${n}${ENDINGS[ORDINAL.select(n)] ?? 'th'}`, `${n}번째`]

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
    `The guideline is a yearly average of ${GUIDELINE} µg/m³ or less. Here one view is hidden by each country’s estimated average, from ${first.name[0]} at ${low} to ${last.name[0]} at ${high}.`,
    `권고는 연평균 ${GUIDELINE} µg/m³ 이하입니다. 한 풍경을 나라마다 추정한 연평균만큼 가렸습니다. ${first.name[1]} ${low}에서 ${last.name[1]} ${high}까지입니다.`,
  ]
}

/** One view for all countries, each with the haze of its yearly average, the clearest first. */
export default function Countries() {
  const t = useT()
  const { location, approx } = useResolvedLocation()
  const { picked, passed, pick, pass } = useOpen<string>()

  const { countries } = RECORD
  /** The place of the first of these that we have. */
  const find = (...codes: (string | null | undefined)[]) =>
    codes
      .map((code) => countries.findIndex((country) => country.code === code))
      .find((place) => place >= 0)
  const own = find(passed, picked, location && countryAt(location))
  // While the country that they are in may still come, one opened without it would soon give way.
  const waiting = own === undefined && approx.status === 'pending'
  const at = own ?? find(approx.status === 'ready' ? approx.location.country : null, 'KR') ?? 0
  const open = waiting ? undefined : countries[at]
  const against = open && t(...writeAgainst(latest(open)))
  // Those with the same average share a place.
  const nth = writeNth(1 + countries.filter((one) => open && latest(one) < latest(open)).length)

  return (
    <>
      <section className="nx-compare nx-many">
        <Head title={t(...writeTitle(RECORD))} intro={t(...writeIntro(RECORD))}>
          <FindCountry
            countries={countries}
            label={['Find a country', '나라 찾기']}
            averages
            onPick={({ code }) => pick(code)}
          />
        </Head>
        <Slices
          slices={(open ? countries : []).map((country) => ({
            id: country.code,
            pm25: latest(country),
            name: t(...country.name),
            level: latest(country) <= GUIDELINE ? 'met' : 'over',
          }))}
          at={at}
          onOpen={(i) => pick(countries[i].code)}
          onPass={(i) => pass(i === null ? undefined : countries[i].code)}
          picture="hills"
          word={String(RECORD.to)}
          of="countries"
          even
          fullBar={FULL_BAR}
          write={writeAverage}
          lines={[{ pm25: GUIDELINE, name: `WHO ${GUIDELINE}` }]}
          label={
            open
              ? t(
                  `One landscape cut into ${countries.length} strips, one per country, from clear to hidden.`,
                  `한 풍경을 나라마다 한 칸씩 ${countries.length}칸으로 잘라 맑은 칸부터 가려진 칸까지 이은 그림.`,
                )
              : t('A covered sky: there is no value to draw yet.', '덮인 하늘. 아직 그릴 값이 없습니다.')
          }
          step={t('Country, clearest first', '맑은 순서로 본 나라')}
          said={open && `${t(...open.name)}, ${writeAverage(latest(open))} µg/m³, ${against}`}
        >
          <p role="status">{t('Finding out where you are…', '지금 계신 곳을 알아보는 중입니다…')}</p>
        </Slices>
        {open && (
          <div className="nx-compare-notes">
            <p>
              <b>{against}</b>{' '}
              {t(
                `${nth[0]} of ${countries.length}, clearest first`,
                `맑은 순서로 ${countries.length}곳 중 ${nth[1]}`,
              )}
            </p>
            <a className="nx-button" href={href(`/country/${open.code}`)}>
              {t(...writeSince(open.name, yearsOf(open, RECORD.from)))}
            </a>
            <p>
              <Estimated /> <Credit picture="hills" />
            </p>
          </div>
        )}
      </section>
      {open && <Table record={RECORD} />}
    </>
  )
}
