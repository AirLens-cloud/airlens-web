// readingCopy — pure formatter tests (AAA). Pins the exact source-disclosure
// wording every headline surface (Home hero, the floating capsule) prints,
// and the Glass-box distinction that a CAMS secondary line under an analysis
// headline names its own staleness separately from the analysis number's
// (never silently inherited, never silently dropped).
import { describe, it, expect } from 'vitest'
import { adviceLevel, readingSourceLine, secondaryForecastLine, staleReadingNote } from './readingCopy'
import type { PrimaryReadingReady, PrimaryReadingSecondary } from './resolvePrimaryReading'

/** A ready reading with sane defaults — spreadable per test so each only
 * names the fields it cares about (same pattern `resolvePrimaryReading.test.ts` uses). */
function readingReady(overrides: Partial<PrimaryReadingReady> = {}): PrimaryReadingReady {
  return {
    status: 'ready',
    source: 'analysis',
    pm25: 20,
    tier: 'moderate',
    stale: false,
    place: { label: 'Seoul, KR', countryCode: null, distanceKm: 1.2 },
    validTimeIso: '2026-08-26T05:00:00Z',
    validTimeMs: new Date('2026-08-26T05:00:00Z').getTime(),
    ageMs: 3_600_000,
    natureLabel: '[ANALYSIS]',
    secondary: null,
    agreement: null,
    agreeCount: 1,
    resolvedCount: 1,
    hudStatus: 'ready',
    dqss: { available: false, reason: 'not measured for this grid cell' },
    uncertainty: { available: false, reason: 'this data source publishes no uncertainty range' },
    refreshMs: 3 * 60 * 60 * 1000,
    updatedAtIso: '2026-08-26T05:00:00Z',
    ...overrides,
  }
}

function secondaryReading(overrides: Partial<PrimaryReadingSecondary> = {}): PrimaryReadingSecondary {
  return {
    cityName: 'Seoul',
    countryCode: 'KR',
    distanceKm: 12.3,
    pm25: 22.4,
    tier: 'moderate',
    validTimeIso: '2026-08-26T11:00:00Z',
    stale: false,
    ...overrides,
  }
}

describe('readingSourceLine', () => {
  it('names an analysis reading "Model analysis" with the rounded grid-cell distance', () => {
    // Arrange
    const reading = readingReady({
      source: 'analysis',
      place: { label: 'Seoul, KR', countryCode: null, distanceKm: 12.3 },
    })
    // Act
    const line = readingSourceLine(reading)
    // Assert
    expect(line).toBe('Model analysis, nearest grid cell · 12 km')
  })

  it('omits the distance suffix for an analysis reading whose place carries no distance', () => {
    // Arrange
    const reading = readingReady({
      source: 'analysis',
      place: { label: 'Seoul, KR', countryCode: null, distanceKm: null },
    })
    // Act
    const line = readingSourceLine(reading)
    // Assert
    expect(line).toBe('Model analysis, nearest grid cell')
  })

  it('names a forecast reading "CAMS forecast for" the city, its country code and the rounded distance', () => {
    // Arrange
    const reading = readingReady({
      source: 'forecast',
      place: { label: 'Seoul', countryCode: 'KR', distanceKm: 4.5 },
    })
    // Act
    const line = readingSourceLine(reading)
    // Assert
    expect(line).toBe('CAMS forecast for Seoul, KR · 5 km')
  })

  it('omits the country code for a forecast reading whose place carries none, while still showing the distance', () => {
    // Arrange
    const reading = readingReady({
      source: 'forecast',
      place: { label: 'Busan', countryCode: null, distanceKm: 7.8 },
    })
    // Act
    const line = readingSourceLine(reading)
    // Assert
    expect(line).toBe('CAMS forecast for Busan · 8 km')
  })
})

describe('secondaryForecastLine', () => {
  it('renders the CAMS city, country, rounded distance, rounded pm25 and the hour it is for', () => {
    // Arrange
    const sec = secondaryReading({ distanceKm: 12.3, pm25: 22.4 })
    // Act
    const line = secondaryForecastLine(sec)
    // Assert
    expect(line).toBe('City forecast (CAMS) · Seoul, KR · 12 km · 22 µg/m³ at 11:00 UTC')
  })

  it('appends "· stale" when the secondary is explicitly stale', () => {
    // Arrange
    const sec = secondaryReading({ stale: true })
    // Act
    const line = secondaryForecastLine(sec)
    // Assert
    expect(line).toBe('City forecast (CAMS) · Seoul, KR · 12 km · 22 µg/m³ at 11:00 UTC · stale')
  })

  it('does not append "· stale" when the secondary is explicitly fresh', () => {
    // Arrange
    const sec = secondaryReading({ stale: false })
    // Act
    const line = secondaryForecastLine(sec)
    // Assert
    expect(line).toBe('City forecast (CAMS) · Seoul, KR · 12 km · 22 µg/m³ at 11:00 UTC')
    expect(line).not.toContain('stale')
  })

  it('does not append "· stale" when staleness could not be determined (null)', () => {
    // Arrange
    const sec = secondaryReading({ stale: null })
    // Act
    const line = secondaryForecastLine(sec)
    // Assert
    expect(line).toBe('City forecast (CAMS) · Seoul, KR · 12 km · 22 µg/m³ at 11:00 UTC')
    expect(line).not.toContain('stale')
  })
})

describe('adviceLevel', () => {
  // Riyadh, 2026-12-23: the grid analysis said 7 and the city forecast 255.
  const good = { pm25: 7, tier: 'good' } as const
  const hazardous = { pm25: 255.2, tier: 'hazardous' } as const

  it('follows the headline when there is no second model', () => {
    expect(adviceLevel(readingReady(good))).toEqual({ tier: 'good', note: null })
  })

  it('follows the city forecast when it is worse, and says so with its value', () => {
    // Act
    const advice = adviceLevel(readingReady({ ...good, secondary: secondaryReading(hazardous) }))
    // Assert
    expect(advice.tier).toBe('hazardous')
    expect(advice.note).toBe(
      'This follows the city forecast (255 µg/m³, hazardous): the two models disagree, and it is the higher one.',
    )
  })

  it('never lets a lower city forecast talk the headline down', () => {
    expect(adviceLevel(readingReady({ ...hazardous, secondary: secondaryReading(good) }))).toEqual({
      tier: 'hazardous',
      note: null,
    })
  })

  it('says nothing when both land on the same level', () => {
    expect(adviceLevel(readingReady({ secondary: secondaryReading() })).note).toBeNull()
  })

  it('ignores a worse forecast for a city more than one grid cell away', () => {
    // Busan, whose nearest feed city is Seoul, must not be warned about Seoul's air.
    expect(adviceLevel(readingReady({ ...good, secondary: secondaryReading({ ...hazardous, distanceKm: 325 }) }))).toEqual({
      tier: 'good',
      note: null,
    })
  })

  it.each([true, null])('ignores a worse forecast that is stale or of unknown age (stale: %s)', (stale) => {
    expect(adviceLevel(readingReady({ ...good, secondary: secondaryReading({ ...hazardous, stale }) })).tier).toBe('good')
  })

  it('gives no advice from a stale headline, even when a fresh city forecast is worse', () => {
    expect(
      adviceLevel(readingReady({ ...good, stale: true, ageMs: 50 * 3_600_000, secondary: secondaryReading(hazardous) })),
    ).toEqual({
      tier: 'unknown',
      note: 'Stale — published more than 48h ago, so it may not reflect the air now.',
    })
  })

  it('gives no advice when the headline is only a faraway city’s forecast', () => {
    // Without a grid value, Busan would fall back to Seoul's forecast.
    expect(
      adviceLevel(readingReady({ ...good, source: 'forecast', place: { label: 'Seoul', countryCode: 'KR', distanceKm: 325 } })),
    ).toEqual({
      tier: 'unknown',
      note: 'The nearest city with a forecast is Seoul, 325 km away, so there is no advice for this place.',
    })
  })

  it('follows a city-forecast headline when that city is near', () => {
    expect(
      adviceLevel(readingReady({ ...hazardous, source: 'forecast', place: { label: 'Riyadh', countryCode: 'SA', distanceKm: 4 } })),
    ).toEqual({ tier: 'hazardous', note: null })
  })
})

describe('staleReadingNote', () => {
  it('names the 48h threshold when the age is known', () => {
    // Arrange
    const reading = readingReady({ stale: true, ageMs: 50 * 3_600_000 })
    // Act
    const note = staleReadingNote(reading)
    // Assert
    expect(note).toBe('Stale — published more than 48h ago, so it may not reflect the air now.')
  })

  it('says the publish time is unknown — never an age — when the resolver reports none', () => {
    // Arrange
    const reading = readingReady({ stale: true, ageMs: null })
    // Act
    const note = staleReadingNote(reading)
    // Assert
    expect(note).toBe('Stale — its publish time is unknown, so it may not reflect the air now.')
  })
})
