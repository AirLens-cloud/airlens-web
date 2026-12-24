import { useEffect, useRef, useState } from 'react'
import { useNow } from '../../hooks/useNow'
import { useResolvedLocation } from '../../hooks/useResolvedLocation'
import { logger } from '../../lib/logger'
import {
  analysisAt,
  known,
  LEVEL_NAMES,
  MODEL_NAMES,
  OFF_SCALE,
  OLD,
  writeAge,
  writeDoubt,
  writeValue,
} from '../lib/air'
import { useAnalysis, type Spot } from '../lib/analysis'
import { useLang, useT, type Both } from '../lib/lang'
import { usePlaying } from '../lib/motion'
import { cityOf, spotName, valueIn } from '../lib/place'
import Lost from '../place/Lost'
import Place from '../place/Place'
import { href } from '../routes'
import { startGround, type Ground } from './ground'
import { loadLands } from './lands'
import './map.css'

const HAZE: Both = [
  'The haze over this satellite picture follows the PM2.5 value. What looks like cloud is PM2.5. Not live.',
  '위성 사진 위에 PM2.5 값만큼 뿌연 공기를 덮었습니다. 구름처럼 보이는 것도 PM2.5이며, 실시간 사진이 아닙니다.',
]
const COVERED: Both = [
  'There are no values to show, so all of the map stays covered.',
  '보여 드릴 값이 없어 지도를 모두 덮어 두었습니다.',
]
const PLAIN: Both = [
  'The ground and the haze over it could not be drawn. The values are still here.',
  '땅과 그 위의 뿌연 공기를 그리지 못했습니다. 값은 그대로 볼 수 있습니다.',
]

const FIND: Both = ['Find a city or press the map', '도시를 찾거나 지도를 누르세요']
const ELSEWHERE: Both = [
  'Showing the place you pressed on the map.',
  '지도에서 누른 곳을 보여 줍니다.',
]

/** Stands where the level would. The map still has the rest of the world. */
const NO_VALUE = {
  loading: ['Loading the value…', '값을 불러오는 중입니다…'],
  'beyond-scale': OFF_SCALE,
  'too-far': ['The model does not reach this far.', '모델이 계산하지 않는 곳입니다.'],
} satisfies Record<string, Both>

/**
 * The world as far as its ground can be seen: a satellite picture with as much haze over
 * it as the model has PM2.5. The panel reads the value of the reader's place, or of one
 * that they press.
 */
export default function WorldMap() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const now = useNow()
  const playing = usePlaying()
  const { location, choice } = useResolvedLocation()
  const city = location && cityOf(location)
  const frame = useAnalysis()

  // A place pressed on the map goes before the reader's own, until they ask for one.
  const [pressed, press] = useState<(Spot & { country?: string }) | null>(null)
  const [asked, setAsked] = useState(choice)
  if (asked !== choice) {
    setAsked(choice)
    press(null)
  }
  const spot = pressed ?? location
  const said = frame === 'failed' ? frame : spot ? analysisAt(frame, spot, now) : 'loading'
  const value = known(said)

  const world = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const ground = useRef<Ground | null>(null)
  const [ends, setEnds] = useState({ near: false, far: false })
  const [plain, setPlain] = useState(false)

  // Not before the values are in: on a slow connection the picture would hold them up.
  const begun = typeof frame !== 'string'
  useEffect(() => {
    if (!begun) return
    const started = startGround(world.current!, panel.current!, {
      onEnds: setEnds,
      onPlain: () => setPlain(true),
      onPick: (spot, country) => press({ ...spot, country }),
    })
    ground.current = started
    loadLands().then(started.outline, (error) => logger.warn('borders unavailable:', error))
    return () => {
      ground.current = null
      started.destroy()
    }
  }, [begun])

  // Below the effect that starts the ground, so that they find it.
  useEffect(() => ground.current?.play(playing), [begun, playing])
  useEffect(() => {
    if (begun) ground.current?.show(frame)
  }, [begun, frame])
  const { lat, lon } = location ?? {}
  useEffect(() => {
    if (pressed) ground.current?.mark(pressed)
    else if (lat !== undefined && lon !== undefined) ground.current?.go({ lat, lon })
    // With `choice`: the same city can be asked for again.
  }, [begun, lat, lon, pressed, choice])

  const zoom = (by: number, label: Both, path: string, end: boolean) => (
    // Not `disabled`: that would take the keyboard's focus away with it.
    <button
      type="button"
      aria-label={t(...label)}
      aria-disabled={!begun || end}
      onClick={() => end || ground.current?.zoom(by)}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d={path} />
      </svg>
    </button>
  )

  const seen = plain
    ? t('A world map with the borders of the countries.', '나라 경계를 그린 세계 지도.')
    : t('A world map, hazier where there is more PM2.5.', 'PM2.5가 많은 곳일수록 뿌연 세계 지도.')
  const marks = pressed
    ? t('The place you pressed is marked.', '누른 곳에 표시가 있습니다.')
    : // The map ends where the model does.
      city && said !== 'too-far'
      ? t(`${city[0]} is marked.`, `${city[1]}에 표시가 있습니다.`)
      : ''
  const keys = t(
    'The arrow keys move it, plus and minus zoom, and Enter reads the value in its middle.',
    '화살표로 옮기고, 더하기와 빼기로 확대하고 축소하며, 엔터로 한가운데의 값을 읽습니다.',
  )

  const spotted = pressed && spotName(pressed, pressed.country)
  const back = () => {
    press(null)
    // The button goes away, and the keyboard would be left nowhere.
    world.current?.focus({ preventScroll: true })
  }

  return (
    <section className="nx-map">
      <div className="nx-wrap nx-map-head">
        <h1>{t('How much ground can you see?', '땅이 얼마나 보이나요?')}</h1>
        <p>
          {t(...(plain ? PLAIN : frame === 'failed' ? COVERED : HAZE))}{' '}
          <span>NOAA GEFS-Aerosols, NASA Blue Marble</span>
        </p>
      </div>
      <div
        ref={world}
        className="nx-map-world"
        // Empty until the values are in. Then the arrow keys are for it, and not for a
        // screen reader.
        role={begun ? 'application' : undefined}
        tabIndex={begun ? 0 : undefined}
        aria-label={begun ? [seen, marks, keys].filter(Boolean).join(' ') : undefined}
      />
      <div className="nx-map-over">
        <div className="nx-map-zoom">
          {zoom(1 / 1.8, ['Zoom out', '축소'], 'M2.5 8h11', ends.far)}
          {zoom(1.8, ['Zoom in', '확대'], 'M2.5 8h11M8 2.5v11', ends.near)}
        </div>
        <div ref={panel} className="nx-map-panel">
          {said === 'failed' ? (
            <Lost said={{ analysis: said }} city={city} />
          ) : (
            // As many lines while it loads, so that the panel stays as it is.
            <div className="nx-map-here" aria-live="polite">
              <h2>
                {t(...(spotted ? valueIn(spotted, 'at') : valueIn(city)))}
              </h2>
              <p className="nx-value-number">
                <b>{value ? writeValue(value.pm25) : '–'}</b> µg/m³
              </p>
              <p className="nx-level" data-level={value?.tier}>
                {t(...(typeof said === 'string' ? NO_VALUE[said] : LEVEL_NAMES[said.tier]))}
              </p>
              <p className="nx-map-about">
                {t(...MODEL_NAMES.analysis)}
                {begun && `, ${writeAge(now - frame.ms, lang)}`}. {value?.stale && `${t(...OLD)} `}
                {t(...writeDoubt({}))}
              </p>
              {pressed ? (
                <button type="button" onClick={back}>
                  {city
                    ? t(`Back to ${city[0]}`, `${city[1]} 다시 보기`)
                    : t('Back to where you are', '지금 있는 곳 다시 보기')}
                </button>
              ) : (
                <a href={href('/today')}>
                  {city
                    ? t(`Today in ${city[0]}`, `${city[1]}의 오늘`)
                    : t('Today where you are', '지금 있는 곳의 오늘')}
                </a>
              )}
            </div>
          )}
          <Place
            elsewhere={pressed ? ELSEWHERE : undefined}
            // Without values there is no map to press.
            label={frame === 'failed' ? undefined : FIND}
          />
        </div>
      </div>
    </section>
  )
}
