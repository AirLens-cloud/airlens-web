/**
 * faq.ts — the 4 `/faq` items (Faq.tsx).
 *
 * Task-centered by design (page-specs/about-faq-notfound.md §5.1): value
 * visibility, forecasts, sources, AQI scale. Account, login,
 * and payment questions do not exist in this list on purpose — AirLens has
 * no accounts and no billing (see about-faq-notfound.md §2 "비협상 원칙").
 * Faq.test.tsx asserts zero account/payment keyword matches across this
 * file's rendered text — keep new entries within that constraint.
 */

export interface FaqLink {
  label: string
  href: string
}

export interface FaqItem {
  id: string
  question: string
  answer: string
  links: FaqLink[]
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'value-not-showing',
    question: 'Why is this value not showing right now?',
    answer:
      'A value can be withheld when AirLens does not have enough confidence to show it, or marked stale when the last known reading is older than expected. Both are shown honestly, with the reason and the last-known time where available, instead of being hidden or guessed.',
    links: [
      { label: 'Glossary: withheld', href: '/glossary#withheld' },
      { label: 'Glossary: stale', href: '/glossary#stale' },
    ],
  },
  {
    id: 'forecast-source',
    question: 'How are the forecast numbers made?',
    answer:
      'The hourly city forecast is Copernicus CAMS output, read through Open-Meteo: one number per hour, with no range. For some of the cities AirLens adds a p10–p90 range of its own at 1, 6 and 24 hours ahead, shown on Insights. The forecast hours on the map come from NOAA’s GEFS-Aerosols model and have no range either.',
    links: [
      { label: 'Methodology', href: '/methodology#nature-forecast' },
      { label: 'Model Card', href: '/legal/model-card' },
    ],
  },
  {
    id: 'data-origin',
    question: 'Where does this data come from?',
    answer:
      'From public sources. The PM2.5 and PM10 map is NOAA’s GEFS-Aerosols model, and the wind is NOAA/NCEP GFS. City forecasts and the map’s gases are Copernicus CAMS, read through Open-Meteo, which also supplies the weather. Ground readings are those of AirKorea, read through OpenAQ, fire hotspots come from NASA FIRMS, and the yearly averages behind the country comparison from Washington University in St. Louis. Data Sources shows how fresh each live feed is.',
    links: [{ label: 'Data Sources', href: '/data-sources' }],
  },
  {
    id: 'aqi-scale',
    question: 'What AQI scale does AirLens use?',
    answer:
      'One of its own, not an official index. The six PM2.5 grades change at 15, 35, 55, 75 and 150 µg/m³. The US EPA and your own country’s index may draw their lines elsewhere, so the same air can carry a different name there. The map’s colors follow a separate scale, shown in its legend.',
    links: [
      { label: 'How the grades work', href: '/methodology#aqi-conversion' },
      { label: 'Glossary: AQI', href: '/glossary#aqi' },
    ],
  },
]
