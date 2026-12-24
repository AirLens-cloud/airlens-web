import { filterCities } from '../../lib/cityCatalog'
import { useLang, useT, type Both } from '../lib/lang'
import { countryNames } from '../lib/place'
import Find from '../place/Find'
import { latest, writeAverage, type Country } from './record'

interface FindCountryProps {
  countries: Country[]
  label: Both
  /** Says their averages too, where the page is about those. */
  averages?: boolean
  onPick: (country: Country) => void
}

/** Finds a country by any of its names, in either language. */
export default function FindCountry({ countries, label, averages, onPick }: FindCountryProps) {
  const t = useT()
  const lang = useLang((s) => s.lang)

  function find(query: string) {
    const named = countries.map((country) => ({
      country,
      name: t(...country.name),
      countryCode: country.code,
      aliases: countryNames(country.code),
    }))
    const found = filterCities(
      named.sort((a, b) => a.name.localeCompare(b.name, lang)),
      query,
    )
    return found.length > 0
      ? found.map(({ country }) => country)
      : t(
          `No match among the ${countries.length} countries we have.`,
          `자료가 있는 ${countries.length}개 나라에는 없습니다.`,
        )
  }

  return (
    <Find
      label={label}
      list={['Countries', '나라']}
      find={find}
      write={(country) => [
        country.code,
        t(...country.name),
        averages ? writeAverage(latest(country)) : '',
      ]}
      onPick={onPick}
    />
  )
}
