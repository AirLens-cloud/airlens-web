import { annualPm25Standard } from '../../content/annualPm25Standards'
import { officialAnnualPm25 } from '../../content/officialAnnualPm25'
import { WHO_PM25_ANNUAL_GUIDELINE as GUIDELINE } from '../../lib/config/countryCenters'
import { useT } from '../lib/lang'
import { fullCountryName } from '../lib/place'
import { useTitle } from '../lib/useTitle'
import { Missing } from '../place/Lost'
import { href } from '../routes'
import Credit from '../scene/Credit'
import Head from '../scene/Head'
import { usePicture } from '../scene/pictures'
import Slices from '../scene/Slices'
import { useOpen } from '../scene/useOpen'
import type { ScreenProps } from '../screens'
import WhenNear from '../shell/WhenNear'
import Cities from './Cities'
import Estimated from './Estimated'
import FindCountry from './FindCountry'
import Neighbors from './Neighbors'
import { RECORD, SOURCE, writeAgainst, writeAverage } from './record'
import Standards from './Standards'
import { marksOf, writeCourse, writeNote, writeSince, yearsOf, type Year } from './years'
import '../scene/compare.css'
import './countries.css'
import './country.css'

/** The bars are drawn against at least this much, or clean air would look like a peak. */
const FULL_BAR = 15

/** Where the averages are from, and what stands under each of them. */
function Source({ code }: { code: string }) {
  const t = useT()
  const official = officialAnnualPm25(code)
  if (!official) {
    return (
      <>
        <Estimated />{' '}
        {t(
          'Checked against ground stations, ranges like the one under the value held the measured average about seven times in ten.',
          '지상 관측과 견주면 열 번 중 일곱 번쯤은 관측한 연평균이 이 정도 범위 안에 있었습니다.',
        )}
      </>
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
        '). The satellite estimate under a value is the one we compare countries by (',
        '). 값 아래의 위성 추정은 나라끼리 견줄 때 쓰는 값입니다(',
      )}
      <a href={SOURCE.url}>{SOURCE.name}</a>).
    </>
  )
}

/** One view for all years of a country, each with the haze of its average. */
export default function Country({ params }: ScreenProps) {
  const t = useT()
  const code = params.code.toUpperCase()
  const name = fullCountryName(code)
  const picture = usePicture(code)
  const { picked, passed, pick, pass } = useOpen<number>()
  useTitle(t(...name))

  const country = RECORD.countries.find((one) => one.code === code)
  const years = country ? yearsOf(country, RECORD.from) : []

  const standard = annualPm25Standard(code)
  const marks = marksOf(standard)
  const limits = marks.map(({ pm25 }) => pm25)
  const write = (pm25: number) => writeAverage(pm25, limits)

  const last = years.length - 1
  const found = years.findIndex(({ year }) => year === (passed ?? picked))
  const at = found < 0 ? Math.max(0, last) : found
  const open: Year | undefined = years[at]
  const against = open && t(...writeAgainst(open.pm25))
  const over = open && standard?.pm25 && open.pm25 > standard.pm25
  /** Of today, because an earlier year may have had another one, or none. */
  const within =
    standard?.pm25 &&
    t(
      `${over ? 'Over' : 'Within'} today’s ${standard.eu ? 'EU' : 'national'} standard of ${standard.pm25}`,
      `지금의 ${standard.eu ? '유럽연합' : '자국'} 기준(${standard.pm25})${over ? '을 넘음' : ' 안'}`,
    )
  const notes = years.map((year) => writeNote(year, write)).map((note) => note && t(...note))

  return (
    <>
      <section className="nx-compare nx-country">
        <Head
          title={t(...(country ? writeSince(name, years) : name))}
          intro={country && t(...writeCourse(years, write))}
        >
          <FindCountry
            countries={RECORD.countries}
            label={['Find another country', '다른 나라 찾기']}
            onPick={({ code }) => window.location.assign(href(`/country/${code}`))}
          />
        </Head>
        <Slices
          slices={years.map(({ year, pm25 }, i) => ({
            id: year,
            pm25,
            name: t(String(year), `${year}년`),
            note: notes[i],
            level: pm25 <= GUIDELINE ? 'met' : 'over',
            foot: String(year),
          }))}
          at={at}
          onOpen={(i) => pick(years[i].year)}
          onPass={(i) => pass(i === null ? undefined : years[i].year)}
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
                  `One view cut into ${years.length} years, hazier where the yearly average was higher.`,
                  `한 풍경을 ${years.length}년으로 자른 그림. 연평균이 높은 해일수록 뿌옇습니다.`,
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
          <Missing
            way={
              <a className="nx-button" href={href('/insights')}>
                {t(
                  `See the ${RECORD.countries.length} countries we have`,
                  `자료가 있는 ${RECORD.countries.length}개국 보기`,
                )}
              </a>
            }
          >
            {t(`We have no yearly averages for ${name[0]}.`, `${name[1]}의 연평균 자료가 없습니다.`)}
          </Missing>
        </Slices>
        {open && (
          <div className="nx-compare-notes">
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
              <Source code={code} /> <Credit picture={picture} />
            </p>
          </div>
        )}
      </section>
      {open && (
        <Standards {...{ name, standard, marks, picture, write }} last={years[last]} />
      )}
      {country && <Neighbors record={RECORD} country={country} />}
      <WhenNear>
        <Cities code={code} known={country !== undefined} />
      </WhenNear>
    </>
  )
}
