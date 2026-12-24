import { useMemo, useState, type Ref } from 'react'
import { filterCities, loadCityCatalog, type WeatherCity } from '../../lib/cityCatalog'
import { useLang, useT, type Both } from '../lib/lang'
import { cityName, countryName, countryNames } from '../lib/place'
import Find from './Find'

interface FindCityProps {
  onPick: (city: WeatherCity) => void
  label?: Both
  /** The only ones to find. Without them it is all that have a forecast. */
  among?: WeatherCity[] | 'loading'
  ref?: Ref<HTMLInputElement>
}

/** By name first and then by country: "인" is Incheon (인천) before it is India (인도). */
function search(cities: WeatherCity[], query: string): WeatherCity[] {
  const named = filterCities(cities, query)
  const others = cities
    .filter((city) => !named.includes(city))
    .map((city) => ({ ...city, aliases: countryNames(city.countryCode) }))
  return [...named, ...filterCities(others, query)]
}

/**
 * Finds a city by its name or its country, in either language. The list of those
 * with a forecast is fetched when the field is first used.
 */
export default function FindCity({
  onPick,
  label = ['Find your city', '내 도시 찾기'],
  among,
  ref,
}: FindCityProps) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const [loaded, setLoaded] = useState<WeatherCity[] | 'unasked' | 'loading' | 'failed'>('unasked')
  const all = among ?? loaded

  const cities = useMemo(() => {
    if (typeof all === 'string') return []
    const written = (city: WeatherCity) => cityName(city.name)[lang === 'ko' ? 1 : 0]
    return [...all].sort((a, b) => written(a).localeCompare(written(b), lang))
  }, [all, lang])

  function load() {
    if (all !== 'unasked' && all !== 'failed') return
    setLoaded('loading')
    loadCityCatalog().then(setLoaded, () => setLoaded('failed'))
  }

  function find(query: string) {
    if (all === 'failed') {
      return t('The list of cities could not be loaded.', '도시 목록을 불러오지 못했습니다.')
    }
    if (typeof all === 'string') return t('Loading the cities…', '도시 목록을 불러오는 중입니다…')
    if (all.length === 0) {
      return t('There is no city to find right now.', '지금은 찾을 수 있는 도시가 없습니다.')
    }
    const found = search(cities, query)
    return found.length > 0
      ? found
      : among
        ? t(`No match among these ${all.length} cities.`, `이 ${all.length}개 도시에는 없습니다.`)
        : t(
            `No match among the ${all.length} cities with a forecast.`,
            `예보가 있는 ${all.length}개 도시에는 없습니다.`,
          )
  }

  return (
    <Find
      ref={ref}
      label={label}
      list={['Cities', '도시']}
      find={find}
      write={({ name, countryCode }) => [
        `${name} ${countryCode}`,
        t(...cityName(name)),
        t(...countryName(countryCode)),
      ]}
      onPick={onPick}
      onUse={load}
    />
  )
}
