// AAA coverage for the city search catalog: loading reads the live forecast
// feed's city list (not a bundled snapshot), and filtering matches name, other
// names people type, or country code without mutating the input list.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { filterCities, loadCityCatalog, type WeatherCity } from './cityCatalog'
import { clearResourceCache } from './resourceCache'

const FIXTURE: WeatherCity[] = [
  { name: 'Seoul', lat: 37.5665, lon: 126.978, countryCode: 'KR' },
  { name: 'Tokyo', lat: 35.6762, lon: 139.6503, countryCode: 'JP' },
  { name: 'Paris', lat: 48.8566, lon: 2.3522, countryCode: 'FR' },
]

describe('filterCities', () => {
  it('returns every city unchanged when the query is empty', () => {
    const result = filterCities(FIXTURE, '')
    expect(result).toEqual(FIXTURE)
  })

  it('matches by city name, case-insensitively', () => {
    const result = filterCities(FIXTURE, 'seo')
    expect(result.map((c) => c.name)).toEqual(['Seoul'])
  })

  it('matches by country code, case-insensitively', () => {
    const result = filterCities(FIXTURE, 'jp')
    expect(result.map((c) => c.name)).toEqual(['Tokyo'])
  })

  it('returns an empty array when nothing matches', () => {
    const result = filterCities(FIXTURE, 'zzz')
    expect(result).toEqual([])
  })

  it('does not mutate the input array', () => {
    const before = [...FIXTURE]
    filterCities(FIXTURE, 'tokyo')
    expect(FIXTURE).toEqual(before)
  })

  it('matches the other names on file, such as the Korean one', () => {
    const cities: WeatherCity[] = [
      { name: 'Seoul', lat: 37.5665, lon: 126.978, countryCode: 'KR', aliases: ['서울'] },
      { name: 'Tokyo', lat: 35.6762, lon: 139.6503, countryCode: 'JP', aliases: ['도쿄', '동경'] },
    ]
    expect(filterCities(cities, '서울').map((c) => c.name)).toEqual(['Seoul'])
    expect(filterCities(cities, '동경').map((c) => c.name)).toEqual(['Tokyo'])
  })

  it('ignores accents, so a plain keyboard finds São Paulo', () => {
    const cities: WeatherCity[] = [{ name: 'São Paulo', lat: -23.55, lon: -46.63, countryCode: 'BR' }]
    expect(filterCities(cities, 'sao paulo').map((c) => c.name)).toEqual(['São Paulo'])
  })

  it('puts names that start with the query first — Enter picks the first row', () => {
    const cities: WeatherCity[] = [
      { name: 'Bandar Seri Begawan', lat: 4.9, lon: 114.94, countryCode: 'BN' },
      { name: 'Kinshasa', lat: -4.44, lon: 15.27, countryCode: 'CD' },
      { name: 'Seoul', lat: 37.57, lon: 126.98, countryCode: 'KR' },
      { name: 'Shanghai', lat: 31.23, lon: 121.47, countryCode: 'CN' },
    ]
    expect(filterCities(cities, 'se').map((c) => c.name)).toEqual(['Seoul', 'Bandar Seri Begawan'])
    expect(filterCities(cities, 'sha').map((c) => c.name)).toEqual(['Shanghai', 'Kinshasa'])
  })

  it('puts a whole-name match above a name that only starts with it: LA is Los Angeles', () => {
    const cities: WeatherCity[] = [
      { name: 'La Paz', lat: -16.5, lon: -68.15, countryCode: 'BO', aliases: ['라파스'] },
      { name: 'Los Angeles', lat: 34.05, lon: -118.24, countryCode: 'US', aliases: ['로스앤젤레스', '엘에이', 'LA'] },
    ]
    expect(filterCities(cities, 'LA').map((c) => c.name)).toEqual(['Los Angeles', 'La Paz'])
  })

  it('compares whole Korean syllables, so 서 is the start of 서울 but not of 성도', () => {
    const cities: WeatherCity[] = [
      { name: 'Chengdu', lat: 30.57, lon: 104.07, countryCode: 'CN', aliases: ['청두', '성도'] },
      { name: 'Seoul', lat: 37.57, lon: 126.98, countryCode: 'KR', aliases: ['서울'] },
    ]
    expect(filterCities(cities, '서').map((c) => c.name)).toEqual(['Seoul'])
    expect(filterCities(cities, '성').map((c) => c.name)).toEqual(['Chengdu'])
  })
})

describe('loadCityCatalog', () => {
  function stubFeed(answer: (url: string) => unknown) {
    const fetchMock = vi.fn(async (url: string) => {
      const body = answer(String(url))
      if (!body) return { ok: false, status: 404 } as Response
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => body,
      } as unknown as Response
    })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  afterEach(() => {
    clearResourceCache()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('lists the live forecast feed’s cities, by name, with the other names on file', async () => {
    // Arrange
    const fetchMock = stubFeed((url) =>
      url.includes('aq-data/forecast.json')
        ? {
            generated_at: '2026-12-23T06:52:52Z',
            model_version: 'test',
            cities: [
              { name: 'Tokyo', lat: 35.6762, lon: 139.6503, country_code: 'JP', hourly: [] },
              { name: 'Seoul', lat: 37.5665, lon: 126.978, country_code: 'KR', hourly: [] },
            ],
          }
        : null,
    )

    // Act
    const cities = await loadCityCatalog()

    // Assert
    expect(cities).toEqual([
      { name: 'Seoul', lat: 37.5665, lon: 126.978, countryCode: 'KR', aliases: ['서울'] },
      { name: 'Tokyo', lat: 35.6762, lon: 139.6503, countryCode: 'JP', aliases: ['도쿄', '동경'] },
    ])
    // The April snapshot this used to read had neither Seoul nor Tokyo.
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('tft.json'))).toBe(false)
  })

  it('takes 광주 to Gwangju in Korea, not to Guangzhou', async () => {
    // Arrange
    stubFeed((url) =>
      url.includes('aq-data/forecast.json')
        ? {
            generated_at: '2026-12-23T06:52:52Z',
            model_version: 'test',
            cities: [
              { name: 'Guangzhou', lat: 23.1291, lon: 113.2644, country_code: 'CN', hourly: [] },
              { name: 'Gwangju', lat: 35.1595, lon: 126.8526, country_code: 'KR', hourly: [] },
            ],
          }
        : null,
    )

    // Act
    const cities = await loadCityCatalog()

    // Assert
    expect(filterCities(cities, '광주').map((c) => c.name)).toEqual(['Gwangju'])
    expect(filterCities(cities, '광저우').map((c) => c.name)).toEqual(['Guangzhou'])
  })

  it('rejects when no source answers, so the search says so instead of showing an empty list', async () => {
    // Arrange
    stubFeed(() => null)

    // Act / Assert
    await expect(loadCityCatalog()).rejects.toThrow()
  })
})
