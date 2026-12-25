import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { clearResourceCache } from '../../lib/resourceCache'
import { fetchForecast } from '../../lib/today/forecastSource'
import { forecastFor, useForecast } from './forecast'

vi.mock('../../lib/today/forecastSource', () => ({ fetchForecast: vi.fn() }))

const at = (time: string) => Date.parse(`2026-12-24T${time}Z`)
const HOURS = [
  { time: '2026-12-24T11:00:00Z', pm25: 40 },
  { time: '2026-12-24T12:00:00Z', pm25: 15.2 },
  { time: '2026-12-24T13:00:00Z', pm25: 8 },
]
const MADE = { generated_at: '2026-12-24T06:00:00Z' }
const seoul = (hourly = HOURS) => ({ name: 'Seoul', hourly })

beforeEach(clearResourceCache)

it('gives the hour that is not over, with its level and how old the forecast is', () => {
  const now = at('12:59:59')
  expect(forecastFor(MADE, seoul(), now)).toEqual({
    pm25: 15.2,
    tier: 'moderate',
    ageMs: now - at('06:00:00'),
    stale: false,
    city: 'Seoul',
  })
  expect(forecastFor(MADE, seoul(), at('13:00:00'))).toMatchObject({ pm25: 8, tier: 'good' })
})

it('goes on to the next hour where one has no value', () => {
  const holes = [{ ...HOURS[1], pm25: NaN }, HOURS[2]]
  expect(forecastFor(MADE, seoul(holes), at('12:30:00'))).toMatchObject({ pm25: 8 })
})

it('has nothing to say once it has run out', () => {
  expect(forecastFor(MADE, seoul(), at('14:00:00'))).toBe('no-hour')
  expect(forecastFor(MADE, seoul([]), at('12:00:00'))).toBe('no-hour')
})

it('is old after two days, and when nobody knows its age', () => {
  const made = (generated_at: string) =>
    forecastFor({ generated_at }, seoul(), at('12:00:00')) as { stale: boolean }
  expect(made('2026-12-22T12:00:00Z').stale).toBe(false)
  expect(made('2026-12-22T11:59:00Z').stale).toBe(true)
  expect(made('')).toMatchObject({ stale: true, ageMs: null })
})

it('says so where it does not come', async () => {
  vi.mocked(fetchForecast).mockResolvedValue(null)
  const { result } = renderHook(useForecast)
  expect(result.current).toBe('loading')
  await waitFor(() => expect(result.current).toBe('failed'))
})
