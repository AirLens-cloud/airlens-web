import { useEffect, useState } from 'react'
import type { ResolvedLocation } from '../../lib/location/resolveLocation'
import { useT } from '../lib/lang'
import { fetchWeatherHours, weatherAt, type WeatherHour } from './weatherHours'

interface WeatherProps {
  /** Another place needs another `key`. */
  location: ResolvedLocation
  /** The hour the reader looks at, and how it is written. `null` for now. */
  ms: number
  when: string | null
}

/** With a real minus sign: a screen reader takes a hyphen for a pause. */
const writeWarmth = (warmth: number) => `${Math.round(warmth)}\u00a0°C`.replace('-', '−')

/** One line about the weather at the chosen hour. */
export default function Weather({ location: { lat, lon }, ms, when }: WeatherProps) {
  const t = useT()
  const [hours, setHours] = useState<WeatherHour[] | 'loading' | 'failed'>('loading')

  useEffect(() => {
    let gone = false
    void fetchWeatherHours(lat, lon).then((answer) => {
      if (!gone) setHours(answer)
    })
    return () => {
      gone = true
    }
  }, [lat, lon])

  if (hours === 'loading') return <p>{t('Loading the weather…', '날씨를 불러오는 중입니다…')}</p>
  if (hours === 'failed') {
    return <p>{t('The weather could not be loaded.', '날씨를 불러오지 못했습니다.')}</p>
  }
  const { warmth = null, wind = null, wet = null } = weatherAt(hours, ms) ?? {}
  const facts = [
    warmth !== null && writeWarmth(warmth),
    wind !== null && t(`wind ${Math.round(wind)}\u00a0m/s`, `바람 ${Math.round(wind)}\u00a0m/s`),
    wet !== null && t(`${Math.round(wet)}% chance of rain or snow`, `비나 눈이 올 확률 ${Math.round(wet)}%`),
  ].filter(Boolean)
  return (
    <p>
      {when && <b>{when}</b>}{' '}
      {facts.length > 0
        ? facts.join(', ')
        : t('There is no weather for this hour.', '이 시각의 날씨는 없습니다.')}{' '}
      <a href="https://open-meteo.com/">Open-Meteo</a>
    </p>
  )
}
