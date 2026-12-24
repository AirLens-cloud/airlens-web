import { useState } from 'react'
import { useLang, useT, type Both } from '../lib/lang'
import { useNews, type Headline } from '../lib/news'
import { useWhole } from '../lib/useWhole'
import Picks from '../shell/Picks'
import WhenNear from '../shell/WhenNear'
import '../shell/rows.css'

/** As many as there are until the reader asks for the others. */
const FIRST = 12

/** What to show of them. The keys are also those of /dispatch?category=policy. */
const KINDS: [key: string, name: Both, has: (one: Headline) => boolean][] = [
  ['air', ['About air', '공기'], ({ aboutAir }) => aboutAir],
  ['policy', ['Policy', '정책'], ({ kind }) => kind === 'policy'],
  ['research', ['Research', '연구'], ({ kind }) => kind === 'research'],
  ['environment', ['Other', '그 밖'], ({ kind }) => kind === 'environment'],
  ['all', ['All', '전체'], () => true],
]

function askedKind(): string {
  const asked = new URLSearchParams(window.location.search).get('category')
  return KINDS.find(([key]) => key === asked)?.[0] ?? 'air'
}

/** What other newsrooms wrote, first of all about air. */
export default function Elsewhere() {
  const t = useT()
  return (
    <section id="elsewhere" className="nx-wrap nx-section nx-elsewhere">
      <div className="nx-section-head">
        <h2>{t('Air in the news elsewhere', '다른 매체가 전한 공기')}</h2>
        <p className="nx-lead">
          {t(
            'Headlines from newsrooms that write about the environment. Each opens the article on the site of its publisher.',
            '환경을 다루는 매체들의 기사입니다. 제목을 누르면 그 매체의 사이트에서 열립니다. 제목은 원문인 영어 그대로 둡니다.',
          )}
        </p>
      </div>
      <WhenNear>
        <Headlines />
      </WhenNear>
    </section>
  )
}

function Headlines() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const { status, headlines } = useNews()
  const [picked, setPicked] = useState(askedKind)
  const { list, whole, showAll } = useWhole<HTMLUListElement>(FIRST)

  if (status === 'loading') return <div className="nx-wait" />
  if (headlines.length === 0) {
    return (
      <>
        <p className="nx-found" role="status">
          {status === 'unavailable'
            ? t(
                'The headlines could not be loaded. That does not mean there were none.',
                '기사 목록을 불러오지 못했습니다. 기사가 없었다는 뜻은 아닙니다.',
              )
            : t('There are none right now.', '지금은 모아 둔 기사가 없습니다.')}
        </p>
        {status === 'unavailable' && (
          <button type="button" className="nx-button" onClick={() => window.location.reload()}>
            {t('Try again', '다시 불러오기')}
          </button>
        )}
      </>
    )
  }

  const all = headlines.length
  const found = headlines.filter(KINDS.find(([key]) => key === picked)![2])
  const count = found.length
  const writeDay = ({ publishedMs }: Headline, month: 'long' | 'short') =>
    new Intl.DateTimeFormat(lang, { month, day: 'numeric', timeZone: 'UTC' }).format(publishedMs)
  const since = writeDay(headlines[all - 1], 'long')
  const shown = (whole ? found : found.slice(0, FIRST)).map((one) => ({
    ...one,
    day: writeDay(one, 'short'),
  }))

  return (
    <>
      <div className="nx-tools">
        <Picks
          label={t('Headlines', '기사')}
          options={KINDS.map(([key, name, has]): [string, string] => [
            key,
            `${t(...name)} ${headlines.filter(has).length}`,
          ])}
          picked={picked}
          onPick={setPicked}
        />
      </div>
      <p className="nx-found" role="status">
        {picked === 'all'
          ? t(`${all} headlines since ${since}.`, `${since}부터 들어온 기사 ${all}건입니다.`)
          : t(
              `${count} of the ${all} headlines since ${since}, picked by the words in them.`,
              `${since}부터 들어온 기사 ${all}건 가운데 낱말로 고른 ${count}건입니다.`,
            )}
      </p>
      <ul ref={list} className="nx-rows">
        {shown.map(({ slug, title, url, newsroom, publishedMs, day }, i) => (
          <li key={slug}>
            <time
              dateTime={new Date(publishedMs).toISOString()}
              className={day === shown[i - 1]?.day ? 'nx-spoken' : undefined}
            >
              {day}
            </time>
            <a lang="en" href={url}>
              {title}
            </a>
            <span>{newsroom}</span>
          </li>
        ))}
      </ul>
      {shown.length < count && (
        <button type="button" className="nx-button" onClick={showAll}>
          {t(`Show all ${count}`, `${count}건 모두 보기`)}
        </button>
      )}
    </>
  )
}
