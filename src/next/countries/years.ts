/** The years of one country, and what its page says of them. */
import type { AnnualPm25Standard } from '../../content/annualPm25Standards'
import { officialAnnualPm25 } from '../../content/officialAnnualPm25'
import { WHO_PM25_ANNUAL_GUIDELINE } from '../../lib/config/countryCenters'
import type { Both } from '../lib/lang'
import { LIKELY, type Country } from './record'

export interface Year {
  year: number
  /** Its average (µg/m³). */
  pm25: number
  /** Where it is likely to lie, if it is an estimate. */
  range?: [low: number, high: number]
  /** What the estimate says of a year that was measured. */
  estimate?: number
}

/** What a government has measured goes before the estimates. */
export function yearsOf({ code, years }: Country, from: number): Year[] {
  const official = officialAnnualPm25(code)
  if (!official) {
    const [low, high] = LIKELY
    return years.map((pm25, i) => ({ year: from + i, pm25, range: [pm25 * low, pm25 * high] }))
  }
  return official.points.map((point) => ({ ...point, estimate: years[point.year - from] }))
}

/** Those of them that were measured, and that the estimates have as well. */
export const measuredOf = (country: Country, from: number): Year[] =>
  yearsOf(country, from).filter(({ estimate }) => estimate !== undefined)

/** A value that the averages are set against. */
export interface Mark {
  of: Both
  pm25: number
  /** Its line is drawn through, to tell it from that of the WHO. */
  solid?: true
}

export function marksOf(standard: AnnualPm25Standard | null): Mark[] {
  const who: Mark = { of: ['WHO guideline', 'WHO 권고'], pm25: WHO_PM25_ANNUAL_GUIDELINE }
  if (!standard?.pm25) return [who]
  const of: Both = standard.eu
    ? ['EU standard', '유럽연합 기준']
    : ['National standard', '자국 기준']
  return [who, { of, pm25: standard.pm25, solid: true }]
}

/** "Over today’s EU standard of 25". It is that of today: an earlier year may have had another
    one, or none. */
export function writeWithin(pm25: number, standard: AnnualPm25Standard | null): Both | undefined {
  if (!standard?.pm25) return undefined
  const over = pm25 > standard.pm25
  return [
    `${over ? 'Over' : 'Within'} today’s ${standard.eu ? 'EU' : 'national'} standard of ${standard.pm25}`,
    `지금의 ${standard.eu ? '유럽연합' : '자국'} 기준(${standard.pm25})${over ? '을 넘음' : ' 안'}`,
  ]
}

/** How an average is written. */
export type Write = (pm25: number) => string

/** "South Korea since 2015", "대한민국의 10년". */
export const writeSince = ([en, ko]: Both, years: Year[]): Both => [
  `${en} since ${years[0].year}`,
  `${ko}의 ${years.length}년`,
]

/** "In 2025 the estimated yearly average was 8.7 µg/m³, down from 13 in 1998. The highest was
    15, in 2000." */
export function writeCourse(years: Year[], write: Write): Both {
  const [first, last] = [years[0], years[years.length - 1]]
  const [how, howKo] = last.range ? ['estimated', '추정한'] : ['measured', '관측한']
  const [was, is] = [write(first.pm25), write(last.pm25)]
  const [up, went] = last.pm25 > first.pm25 ? ['up', '올랐습니다'] : ['down', '내렸습니다']
  const course: Both =
    was === is
      ? [
          `about the same as in ${first.year}`,
          `${howKo} ${last.year}년 연평균은 ${is} µg/m³이며 ${first.year}년과 거의 같습니다.`,
        ]
      : [
          `${up} from ${was} in ${first.year}`,
          `${howKo} 연평균은 ${first.year}년 ${was}에서 ${last.year}년 ${is} µg/m³까지 ${went}.`,
        ]
  const extreme = writeExtreme(years, write)
  return [
    `In ${last.year} the ${how} yearly average was ${is} µg/m³, ${course[0]}. ${extreme[0]}`,
    `${course[1]} ${extreme[1]}`,
  ]
}

/** The highest of the years, unless there is more to say of the last one. */
function writeExtreme(years: Year[], write: Write): Both {
  const averages = years.map(({ pm25 }) => pm25)
  const [highest, lowest] = [write(Math.max(...averages)), write(Math.min(...averages))]
  /** The years that have it, as it is written. */
  const at = (value: string) =>
    years.filter(({ pm25 }) => write(pm25) === value).map(({ year }) => year)
  const n = years.length
  const isLast = ([first]: number[]) => first === years[n - 1].year

  if (isLast(at(highest))) {
    return [`It was the highest of the ${n} years.`, `${n}년 가운데 가장 높은 값입니다.`]
  }
  if (isLast(at(lowest))) {
    return [`It was the lowest of the ${n} years.`, `${n}년 가운데 가장 낮은 값입니다.`]
  }
  const [first, ...more] = at(highest)
  return more.length > 1
    ? [
        `The highest was ${highest}, first in ${first}.`,
        `가장 높은 값은 ${first}년에 처음 나온 ${highest}입니다.`,
      ]
    : [
        `The highest was ${highest}, in ${[first, ...more].join(' and ')}.`,
        `가장 높은 값은 ${[first, ...more].map((year) => `${year}년`).join('과 ')}의 ${highest}입니다.`,
      ]
}

/** "likely 21 to 38", or what the estimate says where the average was measured. */
export function writeNote({ range, estimate }: Year, write: Write): Both | undefined {
  if (range) {
    const [low, high] = range.map(write)
    return [`likely ${low} to ${high}`, `${low}~${high} 사이로 추정`]
  }
  if (estimate === undefined) return undefined
  return [`satellite estimate ${write(estimate)}`, `위성 추정 ${write(estimate)}`]
}
