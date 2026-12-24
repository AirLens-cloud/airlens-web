import { describe, expect, it } from 'vitest'
import type { Country } from './record'
import { writeAverage } from './record'
import { marksOf, measuredOf, writeCourse, writeNote, writeSince, yearsOf, type Year } from './years'

const write = (pm25: number) => writeAverage(pm25)
/** The years from 1998 on, estimated at these averages. */
const since1998 = (...averages: number[]): Year[] =>
  averages.map((pm25, i) => ({ year: 1998 + i, pm25, range: [pm25 / 2, pm25 * 2] }))
const course = (...averages: number[]) => writeCourse(since1998(...averages), write)

const country = (code: string, years: number[]): Country => ({
  code,
  name: ['Its name', '그 이름'],
  years,
})

describe('the years of a country', () => {
  it('are the estimates, each with where it may lie', () => {
    expect(yearsOf(country('JP', [20, 10]), 2022)).toEqual([
      { year: 2022, pm25: 20, range: [17, 32] },
      { year: 2023, pm25: 10, range: [8.5, 16] },
    ])
  })

  it('are what its government measured, where there is that, beside the estimates', () => {
    const years = yearsOf(country('KR', [23.2, 25.94]), 2022)
    expect(years[0]).toEqual({ year: 2015, pm25: 26, estimate: undefined })
    expect(years.slice(-3)).toEqual([
      { year: 2022, pm25: 18, estimate: 23.2 },
      { year: 2023, pm25: 19, estimate: 25.94 },
      { year: 2024, pm25: 16, estimate: undefined },
    ])
  })

  it('were measured only where a government did, and only those of the record count', () => {
    expect(measuredOf(country('KR', [27.7, 24.1, 23.7]), 2016)).toEqual([
      { year: 2016, pm25: 26, estimate: 27.7 },
      { year: 2017, pm25: 25, estimate: 24.1 },
      { year: 2018, pm25: 23, estimate: 23.7 },
    ])
    expect(measuredOf(country('JP', [12.8, 13.2]), 2022)).toEqual([])
  })

  it('are named after the first of them, or by how many there are', () => {
    expect(writeSince(['Japan', '일본'], since1998(13, 11, 16))).toEqual(['Japan since 1998', '일본의 3년'])
  })
})

describe('the course of the years', () => {
  it('goes up or down, and says when it was highest', () => {
    expect(course(19.1, 29, 26)).toEqual([
      'In 2000 the estimated yearly average was 26 µg/m³, up from 19 in 1998. The highest was 29, in 1999.',
      '추정한 연평균은 1998년 19에서 2000년 26 µg/m³까지 올랐습니다. 가장 높은 값은 1999년의 29입니다.',
    ])
    expect(course(12, 15, 11, 11.2)).toEqual([
      'In 2001 the estimated yearly average was 11 µg/m³, down from 12 in 1998. The highest was 15, in 1999.',
      '추정한 연평균은 1998년 12에서 2001년 11 µg/m³까지 내렸습니다. 가장 높은 값은 1999년의 15입니다.',
    ])
  })

  it('ends at the highest or the lowest of them', () => {
    expect(course(19, 22, 26)).toEqual([
      'In 2000 the estimated yearly average was 26 µg/m³, up from 19 in 1998. It was the highest of the 3 years.',
      '추정한 연평균은 1998년 19에서 2000년 26 µg/m³까지 올랐습니다. 3년 가운데 가장 높은 값입니다.',
    ])
    expect(course(18, 12, 8.8)).toEqual([
      'In 2000 the estimated yearly average was 8.8 µg/m³, down from 18 in 1998. It was the lowest of the 3 years.',
      '추정한 연평균은 1998년 18에서 2000년 8.8 µg/m³까지 내렸습니다. 3년 가운데 가장 낮은 값입니다.',
    ])
  })

  it('has not moved where both ends are written alike', () => {
    expect(course(13.4, 11, 15, 12.6)).toEqual([
      'In 2001 the estimated yearly average was 13 µg/m³, about the same as in 1998. The highest was 15, in 2000.',
      '추정한 2001년 연평균은 13 µg/m³이며 1998년과 거의 같습니다. 가장 높은 값은 2000년의 15입니다.',
    ])
  })

  it('says so where they were measured', () => {
    const years = yearsOf(country('KR', []), 1998)
    expect(writeCourse(years, write)).toEqual([
      'In 2024 the measured yearly average was 16 µg/m³, down from 26 in 2015. It was the lowest of the 10 years.',
      '관측한 연평균은 2015년 26에서 2024년 16 µg/m³까지 내렸습니다. 10년 가운데 가장 낮은 값입니다.',
    ])
  })

  it('tells years apart only as far as their numbers do', () => {
    // 16.4 is the highest, but all of these are written as 16.
    expect(course(11, 15.6, 16.4, 12)[0]).toContain('The highest was 16, in 1999 and 2000.')
    expect(course(11, 15.6, 16.4, 12)[1]).toContain('가장 높은 값은 1999년과 2000년의 16입니다.')
    expect(course(11, 15.6, 16.4, 15.9, 12)[0]).toContain('The highest was 16, first in 1999.')
    expect(course(11, 15.6, 16.4, 15.9, 12)[1]).toContain('가장 높은 값은 1999년에 처음 나온 16입니다.')
    // Nor is the last one the lowest beside another 12.
    expect(course(18, 12.3, 12.1)[0]).toContain('The highest was 18, in 1998.')
  })
})

describe('what stands under an average', () => {
  it('is where the estimate may lie', () => {
    const note = writeNote({ year: 2023, pm25: 8.8, range: [6.24, 11.2] }, write)
    expect(note).toEqual(['likely 6.2 to 11', '6.2~11 사이로 추정'])
  })

  it('is the estimate where it was measured', () => {
    const note = writeNote({ year: 2023, pm25: 19, estimate: 25.94 }, write)
    expect(note).toEqual(['satellite estimate 26', '위성 추정 26'])
  })

  it('is nothing for a year that the estimates do not have', () => {
    expect(writeNote({ year: 2024, pm25: 16, estimate: undefined }, write)).toBeUndefined()
  })
})

it('sets the averages against the WHO, and against the law where we have read it', () => {
  const read = { law: 'A law', url: 'https://law.example/', checkedOn: '2026-12-24' }
  const who = { of: ['WHO guideline', 'WHO 권고'], pm25: 5 }
  expect(marksOf(null)).toEqual([who])
  expect(marksOf({ ...read, pm25: 15 })).toEqual([
    who,
    { of: ['National standard', '자국 기준'], pm25: 15, solid: true },
  ])
  expect(marksOf({ ...read, pm25: 25, eu: true })[1].of).toEqual(['EU standard', '유럽연합 기준'])
})
