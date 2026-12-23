import type { ResolvedLocation } from '../../lib/location/resolveLocation'
import { ADVICE_RADIUS_KM } from '../../lib/reading/readingCopy'
import type {
  PrimaryReading,
  PrimaryReadingReady,
} from '../../lib/reading/resolvePrimaryReading'
import { LEVEL_NAMES, writeAge, writeValue } from '../lib/air'
import { useLang, useT, type Both } from '../lib/lang'
import { cityName, cityOf } from '../lib/place'

/** Which model the number comes from, how old it is, and what it is for. */
function useSource({ source, place, ageMs }: PrimaryReadingReady, city: Both | null): string {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const age = ageMs === null ? '' : writeAge(ageMs, lang)
  if (source === 'analysis') return t('Model analysis', '모델 분석') + (age && `, ${age}`)
  // Its number is for now: the age is that of the forecast.
  const made = age && t(`, made ${age}`, `, ${age}에 계산`)
  if (place.label === city?.[0]) return t('City forecast', '도시 예보') + made
  const [en, ko] = cityName(place.label)
  const km = Math.round(place.distanceKm ?? 0)
  return t(`City forecast for ${en}, ${km} km away`, `${km}km 떨어진 ${ko}의 도시 예보`) + made
}

/** The source, and what the reader should know before trusting the number. */
function About({ reading, city }: { reading: PrimaryReadingReady; city: Both | null }) {
  const t = useT()
  const source = useSource(reading, city)
  const { stale, secondary: other } = reading

  return (
    <>
      <p>{source}</p>
      {stale && (
        <p>
          {t(
            'This value is old. The air may be different now.',
            '오래된 값입니다. 지금 공기와 다를 수 있습니다.',
          )}
        </p>
      )}
      {other &&
        other.stale === false &&
        other.distanceKm <= ADVICE_RADIUS_KM &&
        other.tier !== reading.tier && (
          <p>
            {t(
              `The city forecast says ${writeValue(other.pm25)}, ${LEVEL_NAMES[other.tier][0].toLowerCase()}.`,
              `도시 예보는 ${writeValue(other.pm25)}, ‘${LEVEL_NAMES[other.tier][1]}’입니다.`,
            )}
          </p>
        )}
    </>
  )
}

/** Whose place this is, when the reader has not chosen one. */
function PlaceNote({ location }: { location: ResolvedLocation | null }) {
  const t = useT()
  if (location?.source === 'default') {
    return (
      <p>
        {t(
          'Showing Seoul by default, not your location.',
          '기본으로 서울을 보여 줍니다. 내 위치가 아닙니다.',
        )}
      </p>
    )
  }
  if (location?.source === 'approx') {
    return <p>{t('Placed roughly, from your connection.', '접속한 곳으로 어림한 위치입니다.')}</p>
  }
  return null
}

interface ValueProps {
  reading: PrimaryReading
  location: ResolvedLocation | null
}

/** The value the haze is drawn from. */
export default function Value({ reading, location }: ValueProps) {
  const t = useT()
  const city = location && cityOf(location)
  const ready = reading.status === 'ready' ? reading : null

  if (reading.status === 'unavailable') {
    return (
      <div className="nx-value" role="alert">
        <div>
          <h2>
            {city
              ? t(`We could not load the air in ${city[0]}.`, `${city[1]}의 공기를 불러오지 못했습니다.`)
              : t('We could not load the air here.', '이곳의 공기를 불러오지 못했습니다.')}
          </h2>
          <div className="nx-value-about">
            <p>
              {t(
                'When there is no value we leave the sky covered instead of guessing a number.',
                '값이 없을 때는 숫자를 지어내지 않고 하늘을 덮어 둡니다.',
              )}
            </p>
            <PlaceNote location={location} />
          </div>
        </div>
        <button type="button" className="nx-button" onClick={() => window.location.reload()}>
          {t('Try again', '다시 불러오기')}
        </button>
      </div>
    )
  }

  return (
    <div className="nx-value" aria-live="polite">
      <div>
        <h2>
          {city
            ? t(`PM2.5 in ${city[0]}`, `${city[1]} 초미세먼지(PM2.5)`)
            : t('PM2.5 where you are', '지금 있는 곳의 초미세먼지(PM2.5)')}
        </h2>
        <p className="nx-value-number">
          <b>{ready ? writeValue(ready.pm25) : '–'}</b> µg/m³
        </p>
      </div>
      <div className="nx-value-about">
        {ready ? (
          <>
            <p className="nx-level" data-level={ready.tier}>
              {t(...LEVEL_NAMES[ready.tier])}
            </p>
            <About reading={ready} city={city} />
          </>
        ) : (
          <p>{t('Loading the value…', '값을 불러오는 중입니다…')}</p>
        )}
        <PlaceNote location={location} />
      </div>
    </div>
  )
}
