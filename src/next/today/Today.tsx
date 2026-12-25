import { useState } from 'react'
import {
  HOUR_MS,
  known,
  LEVEL_ENDS,
  LEVEL_NAMES,
  writeDoubt,
  writeValue,
  type Estimate,
  type Model,
} from '../lib/air'
import { useLang, useT, type Both } from '../lib/lang'
import { cityOf } from '../lib/place'
import { useRanges } from '../lib/ranges'
import { useReadings } from '../lib/readings'
import { sunHeight } from '../lib/sun'
import { useAir } from '../lib/useAir'
import { useSource } from '../lib/useSource'
import { useTitle } from '../lib/useTitle'
import Lost from '../place/Lost'
import Place from '../place/Place'
import Credit from '../scene/Credit'
import { usePicture } from '../scene/pictures'
import Slices, { type Slice } from '../scene/Slices'
import { writeDayHead, writeDayTitle } from '../titles'
import Advice from './Advice'
import Scale from './Scale'
import Weather from './Weather'
import './today.css'

/** The bars are drawn against at least this much, or clean air would look like a peak. */
const FULL_BAR = 30

/** An hour of the forecast, or the only value there is. */
interface Hour extends Slice {
  ms: number
  level: Estimate['tier']
}

const otherThan = (model: Model): Model => (model === 'analysis' ? 'forecast' : 'analysis')

/** The part of the scale that a level takes up: "15 to 35". */
function writeSpan(from: number | undefined, to: number): Both {
  if (from === undefined) return [`up to ${to}`, `${to}까지`]
  return to === Infinity ? [`over ${from}`, `${from} 초과`] : [`${from} to ${to}`, `${from}~${to}`]
}

/** "Thursday 24 December, 05:21", in the time of the place. */
function writeNow(now: number, lang: string, timeZone: string | undefined): string {
  const locale = lang === 'ko' ? 'ko-KR' : 'en-GB'
  const day = { weekday: 'long', day: 'numeric', month: 'long' } as const
  const time = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const
  return [day, time]
    .map((parts) => new Intl.DateTimeFormat(locale, { ...parts, timeZone }).format(now))
    .join(', ')
}

/** Asks for what the parts below will need. They are small, and the analysis is not. */
function Ahead() {
  useReadings()
  useRanges()
  return null
}

/** The next 24 hours at the reader's place in one view, and what there is to say about now. */
export default function Today() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const { now, location, said, lead, ahead } = useAir()
  const city = location && cityOf(location)
  const picture = usePicture(city?.[0])
  const place = location ? `${location.lat},${location.lon}` : ''
  /** The hour the reader looks at. It stays theirs in another city. */
  const [picked, pick] = useState<number>()

  const title =
    location && !city ? t('The air here today', '오늘 이곳의 공기') : t(...writeDayHead(city ?? undefined))
  // The tab names only a city that was picked, and none that we guessed or fell back on.
  useTitle(t(...writeDayTitle(location?.source === 'search' ? city : null)))

  // The view is cut by the city forecast. Without one it stays whole, and shows the
  // one value there is.
  const waiting =
    !location || said.forecast === 'loading' || (!ahead && said.analysis === 'loading')
  const model = ahead ? 'forecast' : lead
  const estimate = known(said[model])
  const [name, age] = useSource(model, said[model], city)
  const other = known(said[otherThan(model)])
  const [otherName, otherAge] = useSource(otherThan(model), said[otherThan(model)], city)

  const slices: Hour[] = []
  if (location && !waiting) {
    // The first hour began a while ago: its light is that of now.
    const add = (ms: number, { pm25, tier }: Pick<Estimate, 'pm25' | 'tier'>, name: string, foot?: string) =>
      slices.push({
        id: ms,
        ms,
        pm25,
        sun: sunHeight(Math.max(ms, now), location.lat, location.lon),
        name,
        note: t(...LEVEL_NAMES[tier]),
        level: tier,
        foot,
      })
    if (ahead) {
      for (const hour of ahead.hours.slice(0, 24)) {
        const { ms, clock, tomorrow } = hour
        const when =
          ms <= now
            ? t(`${clock}, now`, `${clock}, 지금`)
            : tomorrow
              ? t(`Tomorrow ${clock}`, `내일 ${clock}`)
              : clock
        add(ms, hour, when, clock)
      }
    } else if (estimate) {
      add(now - (now % HOUR_MS), estimate, `${name}, ${age}`)
    }
  }
  const at = Math.max(0, slices.findIndex(({ ms }) => ms === picked))
  const open: Hour | undefined = slices[at]

  return (
    <>
      <section className="nx-wrap nx-today-head">
        <div>
          <h1>{title}</h1>
          {(ahead || waiting) && (
            // Nothing moves down when it comes.
            <p>
              {ahead ? writeNow(now, lang, ahead.timeZone) : '\u00a0'}
              {ahead && !ahead.timeZone && t(' in your own time zone', ' (내 기기 시간대)')}
            </p>
          )}
        </div>
        <Place />
      </section>
      <section className="nx-today-view" aria-label={t('The hours ahead', '앞으로의 시각')}>
        <Slices
          slices={slices}
          at={at}
          onOpen={(i) => pick(slices[i].ms)}
          picture={picture}
          word={city ? t(...city) : t('Here', '여기')}
          of={place}
          fullBar={FULL_BAR}
          step={t('Hour', '시각')}
          said={open && `${open.name}, PM2.5 ${writeValue(open.pm25)}, ${open.note}`}
          label={
            !open
              ? t('A covered sky: there is no value to draw yet.', '덮인 하늘. 아직 그릴 값이 없습니다.')
              : ahead
                ? t(
                    `One view cut into the next ${slices.length} hours, hazier where the forecast is higher.`,
                    `한 풍경을 앞으로 ${slices.length}시간으로 자른 그림. 예보가 높은 시각일수록 뿌옇습니다.`,
                  )
                : t(
                    `A landscape with haze drawn from a PM2.5 value of ${writeValue(open.pm25)}.`,
                    `PM2.5 ${writeValue(open.pm25)}만큼 뿌옇게 그린 풍경.`,
                  )
          }
        >
          {waiting ? (
            <p role="status">{t('Loading the hours ahead…', '앞으로의 시각을 불러오는 중입니다…')}</p>
          ) : (
            <Lost said={said} city={city} />
          )}
        </Slices>
        {ahead && (
          <ul className="nx-today-levels">
            {LEVEL_ENDS.map(
              ([level, end], i) =>
                slices.some((slice) => slice.level === level) && (
                  <li key={level} className="nx-level" data-level={level}>
                    {t(...LEVEL_NAMES[level])}, {t(...writeSpan(LEVEL_ENDS[i - 1]?.[1], end))}
                  </li>
                ),
            )}
          </ul>
        )}
        {location && open && (
          <div className="nx-today-notes">
            <Weather
              key={place}
              location={location}
              ms={open.ms}
              when={ahead ? open.name : null}
            />
            <p>
              {ahead
                ? t(
                    `One view cut into ${slices.length} hours: point at one, or drag along them. The haze follows the city forecast (CAMS), and the light the height of the sun.`,
                    `한 풍경을 ${slices.length}시간으로 잘랐습니다. 시각을 가리키거나 옆으로 끌어 보세요. 뿌연 정도는 도시 예보(CAMS), 밝기는 해의 높이를 따릅니다.`,
                  )
                : t(
                    'There is not enough fresh city forecast to cut the view into hours. The haze follows this one value, and the light the height of the sun.',
                    '시간별로 나눌 만큼 새 도시 예보가 없습니다. 뿌연 정도는 이 값 하나를, 밝기는 지금 해의 높이를 따릅니다.',
                  )}{' '}
              {t('This is not a live camera.', '실시간 카메라가 아닙니다.')} <Credit picture={picture} />
            </p>
            <p>
              {ahead && `${name}, ${age}. `}
              {t(...writeDoubt(ahead ? ahead.hours[at] : estimate!))}{' '}
              {`${otherName}: ${other ? `${writeValue(other.pm25)}, ` : ''}${otherAge}.`}
            </p>
          </div>
        )}
      </section>
      {open && <Ahead />}
      {/* All of them, once it is clear which there are. */}
      {location && open && said.analysis !== 'loading' && (
        <>
          <Scale location={location} city={city} said={said} ahead={ahead} now={now} />
          <Advice said={said} city={city} />
        </>
      )}
    </>
  )
}
