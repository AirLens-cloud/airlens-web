import { useState } from 'react'
import { hasWords } from '../../lib/fold'
import { useT } from '../lib/lang'
import Field from '../shell/Field'
import '../shell/tools.css'
import { WORDS, type Word } from './glossary'

/** In both languages: many readers know a term in only one of them. */
const fits = ({ name, means }: Word, query: string) =>
  hasWords([...name, ...means].join(' '), query)

/** The words that the screens use, and a field to find one. */
export default function Words() {
  const t = useT()
  const [query, setQuery] = useState('')
  const groups = WORDS.map(([name, words]) => ({
    name,
    words: words.filter((word) => fits(word, query)),
  })).filter(({ words }) => words.length > 0)
  const count = groups.reduce((sum, { words }) => sum + words.length, 0)

  return (
    <section id="terms" className="nx-wrap nx-section nx-words">
      <div className="nx-section-head">
        <h2>{t('The words we use', '이 사이트의 말')}</h2>
        <Field
          label={t('Find a word', '말 찾기')}
          type="search"
          enterKeyHint="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <p className="nx-found" role="status">
        {count === 0
          ? t(
              'No word matches. Try PM2.5, forecast or range.',
              '맞는 말이 없습니다. PM2.5, 예보, 범위로 찾아보세요.',
            )
          : query.trim() && t(count === 1 ? '1 word' : `${count} words`, `${count}개`)}
      </p>
      <div>
        {groups.map(({ name, words }) => (
          <section key={name[0]}>
            <h3>{t(...name)}</h3>
            <dl>
              {words.map(({ id, name, means }) => (
                <div key={name[0]} id={id}>
                  <dt>{t(...name)}</dt>
                  <dd>{t(...means)}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </section>
  )
}
