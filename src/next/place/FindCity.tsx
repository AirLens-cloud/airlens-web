import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { filterCities, loadCityCatalog, type WeatherCity } from '../../lib/cityCatalog'
import { useLang, useT, type Both } from '../lib/lang'
import { cityName, countryName, countryNames } from '../lib/place'
import './find.css'

interface FindCityProps {
  onPick: (city: WeatherCity) => void
  label?: Both
  /** The field, for a button elsewhere that leads to it. */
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
 * Finds a city by its name or its country, in either language. The list holds
 * the cities with a forecast, and is fetched when the field is first used.
 *
 * A combobox with a listbox popup (WAI-ARIA APG): the focus stays in the field,
 * the arrow keys move through the list and Enter picks.
 */
export default function FindCity({
  onPick,
  label = ['Find your city', '내 도시 찾기'],
  ref,
}: FindCityProps) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const touch = useMediaQuery('(pointer: coarse)')
  const [all, setAll] = useState<WeatherCity[] | 'unasked' | 'loading' | 'failed'>('unasked')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(-1)
  const active = useRef<HTMLButtonElement>(null)
  const id = useId()

  const cities = useMemo(() => {
    if (typeof all === 'string') return []
    const written = (city: WeatherCity) => cityName(city.name)[lang === 'ko' ? 1 : 0]
    return [...all].sort((a, b) => written(a).localeCompare(written(b), lang))
  }, [all, lang])
  const found = open ? search(cities, query) : []
  const marked = found[at]

  useEffect(() => {
    // Not returned: in newer browsers it is a promise, and React would call it.
    active.current?.scrollIntoView({ block: 'nearest' })
  }, [at, query])

  function show(text: string) {
    // The best match is marked for Enter. Without a query there is none, and a
    // mark from before the list was closed would be out of sight.
    if (!open || text !== query) setAt(text.trim() ? 0 : -1)
    setOpen(true)
    if (all !== 'unasked' && all !== 'failed') return
    setAll('loading')
    loadCityCatalog().then(setAll, () => setAll('failed'))
  }

  function pick(city: WeatherCity) {
    setQuery('')
    setOpen(false)
    // Takes the phone's keyboard away, which covers what was just picked.
    if (touch && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    onPick(city)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Keys that build a Korean syllable belong to the input method. Safari has
    // left the composition by the last of them, but still reports 229.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const next = at + (event.key === 'ArrowDown' ? 1 : -1)
      if (open) setAt(Math.min(Math.max(next, 0), found.length - 1))
      else show(query)
    } else if (event.key === 'Enter' && marked) {
      event.preventDefault()
      pick(marked)
    } else if (event.key === 'Escape') {
      if (open) setOpen(false)
      else setQuery('')
    }
  }

  return (
    <div className="nx-find">
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="8.6" cy="8.6" r="6.1" />
        <path d="m13.2 13.2 4.6 4.6" />
      </svg>
      <input
        ref={ref}
        type="text"
        role="combobox"
        aria-label={t(...label)}
        aria-autocomplete="list"
        aria-expanded={found.length > 0}
        aria-controls={found.length > 0 ? id : undefined}
        aria-activedescendant={marked && `${id}-${at}`}
        placeholder={t(...label)}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="go"
        value={query}
        onClick={() => show(query)}
        onChange={(event) => {
          setQuery(event.target.value)
          show(event.target.value)
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      />
      {found.length > 0 && (
        <div
          id={id}
          className="nx-find-list"
          role="listbox"
          aria-label={t('Cities', '도시')}
          tabIndex={-1}
          // A press on the list must not take the focus out of the field.
          onMouseDown={(event) => event.preventDefault()}
        >
          {found.map((city, i) => (
            <button
              key={`${city.name} ${city.countryCode}`}
              ref={i === at ? active : undefined}
              id={`${id}-${i}`}
              type="button"
              role="option"
              aria-selected={i === at}
              tabIndex={-1}
              onClick={() => pick(city)}
            >
              {t(...cityName(city.name))}
              <small>{t(...countryName(city.countryCode))}</small>
            </button>
          ))}
        </div>
      )}
      {open && found.length === 0 && (
        <p className="nx-find-list" role="status">
          {typeof all !== 'string'
            ? t(
                `No match among the ${all.length} cities with a forecast.`,
                `예보가 있는 ${all.length}개 도시에는 없습니다.`,
              )
            : all === 'failed'
              ? t('The list of cities could not be loaded.', '도시 목록을 불러오지 못했습니다.')
              : t('Loading the cities…', '도시 목록을 불러오는 중입니다…')}
        </p>
      )}
    </div>
  )
}
