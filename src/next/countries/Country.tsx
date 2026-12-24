import { annualPm25Standard } from '../../content/annualPm25Standards'
import { officialAnnualPm25 } from '../../content/officialAnnualPm25'
import { WHO_PM25_ANNUAL_GUIDELINE as GUIDELINE } from '../../lib/config/countryCenters'
import { useT } from '../lib/lang'
import { fullCountryName } from '../lib/place'
import { useTitle } from '../lib/useTitle'
import { Missing } from '../place/Lost'
import { href } from '../routes'
import Credit from '../scene/Credit'
import { usePicture } from '../scene/pictures'
import Slices from '../scene/Slices'
import { useOpen } from '../scene/useOpen'
import type { ScreenProps } from '../screens'
import FindCountry from './FindCountry'
import Head from './Head'
import Neighbors from './Neighbors'
import { useRecord, writeAgainst, writeAverage, type Country as Averages } from './record'
import Standards from './Standards'
import { marksOf, writeCourse, writeNote, writeSince, yearsOf } from './years'
import './countries.css'
import './country.css'

/** The bars are drawn against at least this much, or clean air would look like a peak. */
const FULL_BAR = 15

/** Its sentences are about as long as those to come: nothing moves when they do. */
const STAND_IN: Omit<Averages, 'code' | 'name'> = {
  years: Array.from({ length: 26 }, (_, i) => (i === 16 ? 29 : 19 + i / 4)),
  ranges: [],
  adjusted: false,
}

/** Where the averages are from, and what stands under each of them. */
function Source({ country, to }: { country: Averages; to: number }) {
  const t = useT()
  const official = officialAnnualPm25(country.code)
  if (!official) {
    const ranged = country.ranges.every(Boolean)
    return t(
      `Yearly averages are weighted by where people live. They are estimates from satellites and models${country.adjusted ? ', adjusted to ground stations in the country' : ''}, not measurements (WashU ACAG).${ranged ? ' Checked against ground stations, ranges like the one under the value held the measured average about eight times in ten.' : ''}`,
      `연평균은 사람이 많이 사는 곳에 무게를 둔 값입니다. 위성과 모델로 추정${country.adjusted ? '하고 이 나라의 지상 관측에 맞춘' : '한'} 것이며, 측정값이 아닙니다(WashU ACAG).${ranged ? ' 지상 관측과 견주면 열 번 중 여덟 번쯤은 관측한 연평균이 이 정도 범위 안에 있었습니다.' : ''}`,
    )
  }
  return (
    <>
      {t(
        `Yearly averages measured by stations on the ground: the ${official.basis} (`,
        `땅 위의 관측 지점에서 잰 연평균이며, ${official.basisKo}입니다(`,
      )}
      <a href={official.sourceUrl}>{t(official.sourceName, official.sourceNameKo)}</a>
      {t(
        `). The satellite estimate under each value, up to ${to}, is the one we compare countries by.`,
        `). 값 아래의 위성 추정은 ${to}년까지 있으며, 나라끼리 견줄 때 쓰는 값입니다.`,
      )}
    </>
  )
}

/** One view for all years of a country, each with the haze of its average. */
export default function Country({ params }: ScreenProps) {
  const t = useT()
  const code = params.code.toUpperCase()
  const name = fullCountryName(code)
  const said = useRecord()
  const picture = usePicture(code)
  const { picked, passed, pick, pass } = useOpen<number>()
  useTitle(t(...name))

  const record = typeof said === 'string' ? null : said
  const country = record?.countries.find((one) => one.code === code)
  const years = yearsOf(country ?? { ...STAND_IN, code, name }, record?.from ?? 1998)

  const standard = annualPm25Standard(code)
  const marks = marksOf(standard)
  const limits = marks.map(({ pm25 }) => pm25)
  const write = (pm25: number) => writeAverage(pm25, limits)

  const shown = country ? years : []
  const last = shown.length - 1
  const found = shown.findIndex(({ year }) => year === (passed ?? picked))
  const at = found < 0 ? Math.max(0, last) : found
  const open = shown[at]
  const against = open && t(...writeAgainst(open.pm25))
  const over = open && standard?.pm25 && open.pm25 > standard.pm25
  /** Of today, because an earlier year may have had another one, or none. */
  const within =
    standard?.pm25 &&
    t(
      `${over ? 'Over' : 'Within'} today’s ${standard.eu ? 'EU' : 'national'} standard of ${standard.pm25}`,
      `지금의 ${standard.eu ? '유럽연합' : '자국'} 기준(${standard.pm25})${over ? '을 넘음' : ' 안'}`,
    )
  const notes = shown.map((year) => writeNote(year, write)).map((note) => note && t(...note))

  return (
    <>
      <section className="nx-countries nx-country">
        <Head
          title={t(...(record && !country ? name : writeSince(name, years)))}
          intro={record && !country ? '' : t(...writeCourse(years, write))}
          meanwhile={record ? undefined : t(...name)}
        >
          <FindCountry
            countries={record?.countries ?? []}
            label={['Find another country', '다른 나라 찾기']}
            onPick={({ code }) => window.location.assign(href(`/country/${code}`))}
          />
        </Head>
        <Slices
          slices={shown.map(({ year, pm25 }, i) => ({
            id: year,
            pm25,
            name: t(String(year), `${year}년`),
            note: notes[i],
            level: pm25 <= GUIDELINE ? 'met' : 'over',
            foot: String(year),
          }))}
          at={at}
          onOpen={(i) => pick(shown[i].year)}
          onPass={(i) => pass(i === null ? undefined : shown[i].year)}
          picture={picture}
          word={t(...name)}
          of={code}
          even
          fullBar={Math.max(FULL_BAR, ...limits)}
          write={write}
          lines={marks}
          label={
            open
              ? t(
                  `One view cut into ${shown.length} years, hazier where the yearly average was higher.`,
                  `한 풍경을 ${shown.length}년으로 자른 그림. 연평균이 높은 해일수록 뿌옇습니다.`,
                )
              : t('A covered sky: there is no value to draw yet.', '덮인 하늘. 아직 그릴 값이 없습니다.')
          }
          step={t('Year', '연도')}
          said={
            open &&
            [open.year, `${write(open.pm25)} µg/m³`, notes[at], against, within]
              .filter(Boolean)
              .join(', ')
          }
        >
          {said === 'loading' ? (
            <p role="status">{t('Loading the yearly averages…', '연평균을 불러오는 중입니다…')}</p>
          ) : said === 'failed' ? (
            <Missing>
              {t('We could not load the country record.', '나라별 자료를 불러오지 못했습니다.')}
            </Missing>
          ) : (
            <Missing
              way={
                <a className="nx-button" href={href('/insights')}>
                  {t(
                    `See the ${said.countries.length} countries we have`,
                    `자료가 있는 ${said.countries.length}개국 보기`,
                  )}
                </a>
              }
            >
              {t(
                `We have no yearly averages for ${name[0]}.`,
                `${name[1]}의 연평균 자료가 없습니다.`,
              )}
            </Missing>
          )}
        </Slices>
        {record && country && (
          <div className="nx-countries-notes">
            <p>
              <b>{against}</b> {within}
            </p>
            <ul className="nx-country-marks">
              {marks.map(({ of, pm25, solid }) => (
                <li key={of[0]} data-solid={solid}>
                  {t(...of)} {pm25}
                </li>
              ))}
            </ul>
            <p>
              <Source country={country} to={record.to} /> <Credit picture={picture} />
            </p>
          </div>
        )}
      </section>
      {open && (
        <Standards {...{ name, standard, marks, picture, write }} last={shown[last]} />
      )}
      {record && country && <Neighbors {...{ record, country }} />}
    </>
  )
}
