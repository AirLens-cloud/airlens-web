/**
 * National annual-mean PM2.5 as a government publishes it from its own
 * monitoring stations — measured values, unlike the satellite-based estimates
 * that countries are compared by.
 *
 * Hand-copied, so each entry says where it came from and when it was last
 * compared with the source. Korea only for now. The estimates of the current
 * site (`api/countrySeries.ts`) agree with it up to 2019 (24 measured, 24.3
 * estimated) and then part from it (2023: 19 and 25.9): alone they would hide
 * that Korea's air got cleaner. Those of the redesign
 * (`next/countries/averages.json`) stay within 10% of it. The source page lists
 * its next release, which adds 2025, for 2026-12-31.
 */
export interface OfficialAnnualPm25 {
  /** Ascending by year. Whole numbers, exactly as published. */
  points: { year: number; pm25: number }[]
  /** How the national figure is put together. */
  basis: string
  basisKo: string
  sourceName: string
  sourceNameKo: string
  sourceUrl: string
  /** Date the source page was last updated, YYYY-MM-DD. */
  sourceUpdated: string
  /** Date these values were last compared with the source, YYYY-MM-DD. */
  checkedOn: string
}

const BY_COUNTRY: Record<string, OfficialAnnualPm25> = {
  KR: {
    points: [
      { year: 2015, pm25: 26 },
      { year: 2016, pm25: 26 },
      { year: 2017, pm25: 25 },
      { year: 2018, pm25: 23 },
      { year: 2019, pm25: 24 },
      { year: 2020, pm25: 19 },
      { year: 2021, pm25: 19 },
      { year: 2022, pm25: 18 },
      { year: 2023, pm25: 19 },
      { year: 2024, pm25: 16 },
    ],
    basis: 'mean of 17 cities and provinces, weighted by population',
    basisKo: '17개 시도의 값을 인구로 무게를 두어 평균한 것',
    sourceName: 'National Institute of Environmental Research, Annual Report of Air Quality in Korea',
    sourceNameKo: '국립환경과학원, 대기환경연보',
    sourceUrl: 'https://www.index.go.kr/unity/potal/indicator/IndexInfo.do?cdNo=210&idxCd=8058',
    sourceUpdated: '2026-01-26',
    checkedOn: '2026-12-23',
  },
}

/** The government series for a country, or null when none is recorded here. */
export function officialAnnualPm25(countryCode: string): OfficialAnnualPm25 | null {
  return BY_COUNTRY[countryCode.toUpperCase()] ?? null
}
