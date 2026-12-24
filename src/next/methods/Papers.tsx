import { useState } from 'react'
import { LITERATURE_REFS, refUrl, type LiteratureRef } from '../../content/literature'
import { hasWords } from '../../lib/fold'
import { useT, type Both } from '../lib/lang'
import { useWhole } from '../lib/useWhole'
import Field from '../shell/Field'
import Picks from '../shell/Picks'
import '../shell/rows.css'

/** As many as there are until the reader asks for the others. */
const FIRST = 12

/** What they are about: LITERATURE_DOMAINS, in the words of these screens. */
const FIELDS: [id: number, name: Both][] = [
  [1, ['Satellite to ground', '위성에서 땅으로']],
  [2, ['Between stations', '관측 지점 사이']],
  [3, ['Forecasting', '예보']],
  [4, ['Measuring doubt', '불확실성 재기']],
  [5, ['AI and citations', 'AI와 인용']],
  [6, ['Telling people', '사람에게 알리기']],
]

/** The newest first. */
const PAPERS = [...LITERATURE_REFS].sort(
  (a, b) => b.year! - a.year! || a.title.localeCompare(b.title, 'en'),
)

const writeAuthors = ({ authors }: LiteratureRef) =>
  authors.length > 2 ? `${authors[0]} et al.` : authors.join(', ')

/** Published work on the methods we use and on those we only weighed, and ways to find it. */
export default function Papers() {
  const t = useT()
  const [field, setField] = useState<number>()
  const [query, setQuery] = useState('')
  const { list, whole, showAll } = useWhole<HTMLUListElement>(FIRST)

  const found = PAPERS.filter(
    (paper) =>
      (!field || paper.domains.includes(field)) &&
      hasWords([paper.title, ...paper.authors, paper.year].join(' '), query),
  )
  const shown = whole ? found : found.slice(0, FIRST)
  const count = found.length

  return (
    <section className="nx-wrap nx-section nx-papers">
      <div className="nx-section-head">
        <h2>{t(`${PAPERS.length} papers we looked at`, `살펴본 논문 ${PAPERS.length}편`)}</h2>
        <p className="nx-lead">
          {t(
            'Some describe methods we use, others ones that we only weighed. We checked that every entry has a DOI or arXiv number. A paper missing here does not mean the work was never done.',
            '쓰고 있는 방법의 논문도, 살펴보기만 한 방법의 논문도 있습니다. 논문마다 등록 번호를 확인했습니다. 여기 없다고 그런 연구가 없는 것은 아닙니다.',
          )}
        </p>
      </div>
      <div className="nx-tools">
        <Picks
          label={t('Field', '분야')}
          options={[
            [undefined, t('All', '전체')],
            ...FIELDS.map(([id, name]): [number, string] => [id, t(...name)]),
          ]}
          picked={field}
          onPick={setField}
        />
        <Field
          label={t('Title, author or year', '제목·저자·연도')}
          type="search"
          enterKeyHint="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <p className="nx-found" role="status">
        {count === 0
          ? t(
              'No paper matches. Try a shorter word.',
              '맞는 논문이 없습니다. 더 짧은 말로 찾아보세요.',
            )
          : count < PAPERS.length && t(count === 1 ? '1 paper' : `${count} papers`, `${count}편`)}
      </p>
      <ul ref={list} className="nx-rows">
        {shown.map((paper) => (
          <li key={paper.refId}>
            <span>{paper.year}</span>
            <div lang="en">
              <a href={refUrl(paper)}>{paper.title}</a>
              <p>{writeAuthors(paper)}</p>
            </div>
            <span>
              {FIELDS.filter(([id]) => paper.domains.includes(id))
                .map(([, name]) => t(...name))
                .join(', ')}
            </span>
          </li>
        ))}
      </ul>
      {shown.length < count && (
        <button type="button" className="nx-button" onClick={showAll}>
          {t(`Show all ${count}`, `${count}편 모두 보기`)}
        </button>
      )}
    </section>
  )
}
