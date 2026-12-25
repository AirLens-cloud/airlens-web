import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { filterCities } from '../../lib/cityCatalog'
import { known, leading, MODEL_NAMES, writeValue, type Model } from '../lib/air'
import { useT, type Both } from '../lib/lang'
import { useMotion } from '../lib/motion'
import { particle } from '../lib/place'
import Find from '../place/Find'
import Credit from '../scene/Credit'
import { usePicture } from '../scene/pictures'
import Sky from '../scene/Sky'
import { shownOf, useOwn } from '../stories/useHere'
import { HEADS } from '../titles'
import { guess, MENU, PAGES, PLACES, readable, type Way } from './guess'
import { Steam } from './steam'
import '../scene/stage.css'
import './missing.css'

/** What stands beside a name in the list, as a city and a country can share one. */
const KINDS: Record<Way['kind'], Both> = {
  city: ['City, hour by hour', '도시, 시간마다'],
  country: ['Country, year by year', '나라, 해마다'],
  page: ['Page', '화면'],
}

/** Every one with the names that `filterCities` looks at. */
const ALL = [...PAGES, ...PLACES].map((way) => ({
  way,
  name: way.name[0],
  countryCode: '',
  aliases: way.words,
}))

const COVERED: Both = [
  'Where we have nothing to show, we cover the sky. ',
  '보여 드릴 것이 없으면 하늘을 덮어 둡니다. ',
]
const behind = ([en, ko]: Both, value: string, model: Model, isOld: boolean): Both => [
  `Wipe it to see ${en} at ${value} µg/m³ of PM2.5, ` +
    `by ${isOld ? 'an old' : 'the latest'} ${MODEL_NAMES[model][0].toLowerCase()}. `,
  `닦으면 ${isOld ? '오래된' : '최근'} ${MODEL_NAMES[model][1]}의 초미세먼지 ${value} µg/m³로 ` +
    `그린 ${ko}${particle(ko, '이', '가')} 보입니다. `,
]
/** The most that it comes to, with what `Credit` says. Nothing moves when the value comes. */
const [LONG_EN] = behind(['Seoul', ''], '188', 'analysis', false)
const [, LONG_KO] = behind(['', '부에노스아이레스'], '188', 'analysis', true)
const LONGEST: Both = [
  `${COVERED[0]}${LONG_EN}Jongmyo and Bukhansan, Seoul. Video from Pexels.`,
  `${COVERED[1]}${LONG_KO}AI로 만든 장면이며 실제 장소가 아닙니다.`,
]

/** Where the reader may have wanted to go, if the address tells. */
function Meant() {
  const t = useT()
  const [meant] = useState(() => guess(window.location.pathname.replace(/^\/next(?=\/|$)/, '')))
  if (!meant) return null
  if (meant === 'account') {
    return (
      <p>
        {t(
          'AirLens has no accounts, so there is nothing to sign in to.',
          'AirLens에는 계정이 없어서 로그인할 곳도 없습니다.',
        )}
      </p>
    )
  }
  const { way, gone } = meant
  const [en, ko] = way.name
  const link = (
    <a href={way.to}>
      {way.kind === 'city' ? t(`${en} today`, `${ko}의 오늘`) : t(en, ko)}
    </a>
  )
  return (
    <p>
      {gone
        ? t(
            <>We no longer have this page. The nearest to it is {link}.</>,
            <>없어진 화면입니다. 지금은 {link} 화면이 가장 가깝습니다.</>,
          )
        : t(<>Did you mean {link}?</>, <>혹시 {link} 화면을 찾으셨나요?</>)}
    </p>
  )
}

/**
 * Nothing is at this address, and where there is nothing to show the sky is covered. This
 * cover is steam: the screen wipes the middle of it, and the reader as much as they like.
 */
export default function NoPage() {
  const t = useT()
  const section = useRef<HTMLElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [steam] = useState(() => new Steam())
  const canWipe = useMotion((s) => s.moving.length > 0)

  const own = useOwn()
  const picture = usePicture(own?.name[0])
  const shown = shownOf(own)
  const model = own && leading(own.said)
  const isOld = !!(model && known(own.said[model])?.stale)

  useLayoutEffect(() => {
    const parts = [section, text, panel].map(({ current }) => current!)
    const [all, above, below] = parts
    const resizing = new ResizeObserver(() =>
      steam.fit({
        width: all.offsetWidth,
        height: all.offsetHeight,
        top: above.offsetTop + above.offsetHeight,
        bottom: below.offsetTop,
      }),
    )
    for (const part of parts) resizing.observe(part)
    return () => resizing.disconnect()
  }, [steam])

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    // Whoever is on the way to a link is not wiping.
    if ((event.target as Element).closest('a, .nx-missing-panel')) return steam.lift()
    const { top } = event.currentTarget.getBoundingClientRect()
    steam.rub(event.clientX, event.clientY - top, event.timeStamp)
  }

  function find(query: string) {
    if (!query.trim()) return MENU
    const found = filterCities(ALL, query).map(({ way }) => way)
    return found.length > 0
      ? found
      : t('Nothing here goes by that name.', '그런 이름은 없습니다.')
  }

  return (
    <section
      ref={section}
      className="nx-missing"
      onPointerMove={onPointerMove}
      onPointerLeave={() => steam.lift()}
    >
      <Sky
        picture={picture}
        word="404"
        pm25={shown?.pm25 ?? null}
        pane={steam}
        text={text}
        label={
          shown && canWipe
            ? t(
                'A covered sky, wiped clear in the middle. 404 stands behind the hills.',
                '덮인 하늘의 가운데가 닦여 있고, 산 뒤에 404가 서 있습니다.',
              )
            : t('A covered sky.', '덮인 하늘.')
        }
      />
      <div ref={text} className="nx-wrap nx-ask">
        <div>
          <h1>{t(...HEADS.missing)}</h1>
          <code>{window.location.host + readable(window.location.pathname)}</code>
          <Meant />
        </div>
        <p className="nx-ask-side nx-steady" data-longest={t(...LONGEST)}>
          <span>
            {t(...COVERED)}
            {shown && model && canWipe && (
              <>
                {t(...behind(shown.name, writeValue(shown.pm25), model, isOld))}
                <Credit picture={picture} />
              </>
            )}
          </span>
        </p>
      </div>
      <div ref={panel} className="nx-missing-panel">
        <Find
          label={['Find a city, country or page', '도시, 나라, 화면 찾기']}
          list={['Places and pages', '도시와 나라와 화면']}
          find={find}
          write={({ to, name, kind }) => [to, t(...name), t(...KINDS[kind])]}
          onPick={({ to }) => window.location.assign(to)}
        />
        <nav aria-label={t('Pages', '화면')}>
          {MENU.map(({ to, name }) => (
            <a key={to} href={to}>
              {t(...name)}
            </a>
          ))}
        </nav>
      </div>
    </section>
  )
}
