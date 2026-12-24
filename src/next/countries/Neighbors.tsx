import { airPolicy } from '../../content/airPolicies'
import { WHO_PM25_ANNUAL_GUIDELINE as GUIDELINE } from '../../lib/config/countryCenters'
import { useT, type Both } from '../lib/lang'
import { countryName } from '../lib/place'
import { href } from '../routes'
import { neighborsOf } from './borders'
import Courses, { type Course } from './Courses'
import { latest, writeAverage, type Country, type CountryRecord } from './record'
import { measuredOf, type Year } from './years'

/** As many lines as can be told apart beside that of the country. */
const MOST = 5

/** As it is written: two that look the same are the same. */
const written = (country: Country) => Number(writeAverage(latest(country)))

function writeTitle(country: Country, near: Country[], to: number): Both {
  const n = near.length
  const clearer = near.filter((one) => written(one) < written(country)).length
  if (clearer === 0) {
    return [
      `In ${to}, ${n === 2 ? 'neither' : 'none'} of these ${n} neighbors had clearer air`,
      `${to}년에 아래 이웃 나라 ${n}곳 가운데 공기가 더 맑은 곳은 없었습니다`,
    ]
  }
  if (clearer === n) {
    return [
      `In ${to}, ${n === 2 ? 'both' : `all ${n}`} of these neighbors had clearer air`,
      `${to}년에는 아래 이웃 나라 ${n}곳 모두 공기가 더 맑았습니다`,
    ]
  }
  return [
    `In ${to}, ${clearer} of these ${n} neighbors had clearer air`,
    `${to}년에는 아래 이웃 나라 ${n}곳 중 ${clearer}곳의 공기가 더 맑았습니다`,
  ]
}

function writeMeasured(measured: Year[]): Both {
  const [first, last] = [measured[0], measured[measured.length - 1]]
  return [
    `The dots are what stations in the country measured: ${first.pm25} in ${first.year}, ${last.pm25} in ${last.year}.`,
    `점은 이 나라의 관측 지점에서 잰 값으로, ${first.year}년 ${first.pm25}, ${last.year}년 ${last.pm25}입니다.`,
  ]
}

interface NeighborsProps {
  country: Country
  record: CountryRecord
}

/** A country beside those around it. */
export default function Neighbors({ country, record }: NeighborsProps) {
  const t = useT()
  const { from, to, countries } = record
  const all = neighborsOf(country.code).flatMap(
    (code) => countries.find((one) => one.code === code) ?? [],
  )
  const near = all.slice(0, MOST)
  // One line beside another says little of what goes on around them.
  if (near.length < 2) return null

  const { code, years } = country
  const measured = measuredOf(country, from)
  const policy = airPolicy(code)
  const courses: Course[] = [{ id: code, name: countryName(code), years, as: 'own' }]
  const until = measured.at(-1)?.year
  if (until) {
    courses.push({
      id: 'measured',
      // A government publishes its averages later than they are estimated.
      name: until < to ? [`Measured (to ${until})`, `관측값(${until}년까지)`] : ['Measured', '관측값'],
      years: years.map((_, i) => measured.find(({ year }) => year === from + i)?.pm25),
      as: 'measured',
    })
  }
  for (const { code, years } of near) {
    courses.push({ id: code, name: countryName(code), years, to: href(`/country/${code}`) })
  }
  courses.push({ id: 'WHO', name: ['WHO', 'WHO'], years: years.map(() => GUIDELINE), as: 'limit' })

  return (
    <section className="nx-wrap nx-section nx-neighbors">
      <div className="nx-section-head">
        <h2>{t(...writeTitle(country, near, to))}</h2>
        <p className="nx-lead">
          {t(
            'These are yearly averages estimated from satellites and models. Countries near each other share winds and weather: where these lines rise or fall together, the reason may lie beyond the country itself.',
            '위성과 모델에서 추정한 연평균입니다. 가까운 나라끼리는 바람과 날씨를 함께 겪습니다. 선이 함께 오르내린 때는 까닭이 이 나라 밖에 있을 수도 있습니다.',
          )}{' '}
          {until && t(...writeMeasured(measured))}
        </p>
      </div>
      <Courses
        courses={courses}
        from={from}
        label={t(
          `Lines of the yearly averages from ${from} to ${to}.`,
          `${from}년부터 ${to}년까지의 연평균을 이은 선.`,
        )}
      />
      {all.length > MOST && (
        <p className="nx-country-source">
          {t(
            `Of its ${all.length} neighbors in this record, these are the ${MOST} with the most people.`,
            `이 자료에 있는 이웃 나라 ${all.length}곳 가운데 사람이 많은 ${MOST}곳입니다.`,
          )}
        </p>
      )}
      {policy && (
        <p className="nx-country-source">
          {t('An air policy of this country: ', '이 나라의 대기 정책 하나: ')}
          <a href={policy.url}>{t(policy.name, policy.nameKo)}</a>
          {t(
            `, from ${policy.from}. These lines cannot tell whether it changed the air.`,
            `, ${policy.from}년부터. 이 정책이 공기를 바꾸었는지는 이 선들로 알 수 없습니다.`,
          )}
        </p>
      )}
    </section>
  )
}
