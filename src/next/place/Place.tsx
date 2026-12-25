import type { Ref } from 'react'
import { useResolvedLocation } from '../../hooks/useResolvedLocation'
import type { WeatherCity } from '../../lib/cityCatalog'
import { useT, type Both } from '../lib/lang'
import { cityName, cityOf, whereIs } from '../lib/place'
import FindCity from './FindCity'
import './place.css'

/** To jump to from the first screen. */
const QUICK: WeatherCity[] = [
  { name: 'Seoul', lat: 37.5665, lon: 126.978, countryCode: 'KR' },
  { name: 'Tokyo', lat: 35.6762, lon: 139.6503, countryCode: 'JP' },
  { name: 'Delhi', lat: 28.7041, lon: 77.1025, countryCode: 'IN' },
  { name: 'London', lat: 51.5074, lon: -0.1278, countryCode: 'GB' },
  { name: 'Cairo', lat: 30.0444, lon: 31.2357, countryCode: 'EG' },
]

const FINDING: Both = ['Finding the place…', '장소를 알아보는 중입니다…']

interface PlaceProps {
  /** The search field, for a button elsewhere that leads to it. */
  search?: Ref<HTMLInputElement>
  /** Offers a few cities to a reader who only wants to look around. */
  quick?: boolean
  /** Said instead, while the values are for somewhere else. */
  elsewhere?: Both
  /** Of the search field. */
  label?: Both
}

/** Which place the values are for, and the ways to another one. */
export default function Place({ search, quick = false, elsewhere, label }: PlaceProps) {
  const t = useT()
  const { location, requesting, denied, requestGeolocation, selectCity } = useResolvedLocation()
  const where = location ? whereIs(location) : FINDING
  const here = location && cityOf(location)?.[0]
  const mine = (
    <button type="button" onClick={requestGeolocation}>
      {requesting ? t('Finding you…', '찾는 중…') : t('Use my location', '내 위치로 보기')}
    </button>
  )

  return (
    <div className="nx-place" data-short={!quick || undefined}>
      <div className="nx-place-where" aria-live="polite">
        <p>{t(...(elsewhere ?? where))}</p>
        {denied && (
          <p>
            {t(
              'Your browser did not share your location.',
              '브라우저가 위치를 알려 주지 않았습니다.',
            )}
          </p>
        )}
      </div>
      {!quick && <div className="nx-place-quick">{mine}</div>}
      <FindCity ref={search} label={label} onPick={selectCity} />
      {quick && (
        <div className="nx-place-quick">
          {mine}
          {QUICK.filter(({ name }) => name !== here)
            .slice(0, 4)
            .map((city, i) => (
              // Keyed by position: a city leaves the row when it is pressed, and
              // the keyboard's focus must not leave with it. The second press of a
              // double click would be on the city that took its place.
              <button
                key={i}
                type="button"
                onClick={(event) => event.detail < 2 && selectCity(city)}
              >
                {t(...cityName(city.name))}
              </button>
            ))}
        </div>
      )}
    </div>
  )
}
