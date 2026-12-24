import type { CSSProperties } from 'react'
import type { AnnualPm25Standard } from '../../content/annualPm25Standards'
import { useLang, useT, type Both } from '../lib/lang'
import { HILLS_KM, lightLeft } from '../scene/haze'
import type { PictureName } from '../scene/pictures'
import { Still } from '../scene/Sky'
import { SliceText } from '../scene/Slices'
import { writeNote, type Mark, type Write, type Year } from './years'

interface StandardsProps {
  /** The country. */
  name: Both
  last: Year
  standard: AnnualPm25Standard | null
  /** The guideline of the WHO, and the standard where there is one. */
  marks: Mark[]
  picture: PictureName
  write: Write
}

/** What its average is called. One that nobody measured is an estimate. */
const nameOf = ({ year, range }: Year): Both =>
  range ? [`${year} estimate`, `${year}년 추정값`] : [`${year} average`, `${year}년 평균`]

function writeTitle({ name, last, standard, marks: [who], write }: StandardsProps): Both {
  if (!standard?.pm25) {
    const [average, averageKo] = nameOf(last)
    return [
      `The WHO says ${who.pm25}. The ${average} is ${write(last.pm25)}.`,
      `WHO 권고는 ${who.pm25}, ${averageKo}은 ${write(last.pm25)}입니다`,
    ]
  }
  const { pm25, eu } = standard
  return [
    `The ${eu ? 'EU' : 'national'} standard is ${pm25}. The WHO says ${who.pm25}.`,
    `${eu ? '유럽연합' : name[1]}의 기준은 ${pm25}, WHO 권고는 ${who.pm25}입니다`,
  ]
}

function writeLead({ last, standard, marks: [who] }: StandardsProps): Both {
  const said: Both[] = [
    ['The same view, as hazy as each of these values.', '같은 풍경을 각각의 값만큼 가렸습니다.'],
  ]
  if (standard?.pm25) {
    const [overIt, overWho] = [last.pm25 > standard.pm25, last.pm25 > who.pm25]
    const [en, ko] =
      overIt === overWho
        ? overIt
          ? ['over both', '둘 다 넘었습니다']
          : ['within both', '둘 다 넘지 않았습니다']
        : ['within the standard, but over the guideline', '기준은 넘지 않았지만 권고는 넘었습니다']
    const [average, averageKo] = nameOf(last)
    said.push([`The ${average} is ${en}.`, `${averageKo}은 ${ko}.`])
  } else {
    said.push(
      standard
        ? [
            'The national law that we read has no yearly standard for PM2.5.',
            '저희가 읽은 이 나라의 법령에는 PM2.5의 연평균 기준이 없습니다.',
          ]
        : [
            'We could not yet confirm a standard for the whole country in its law, so there is none here.',
            '나라 전체의 기준은 아직 법령 원문에서 확인하지 못해 넣지 않았습니다.',
          ],
    )
  }
  if (standard?.next) {
    const { pm25, from } = standard.next
    said.push([`From ${from} the standard is ${pm25}.`, `${from}년부터는 기준이 ${pm25}입니다.`])
  }
  return [said.map(([en]) => en).join(' '), said.map(([, ko]) => ko).join(' ')]
}

/** What the WHO advises, what the law says and what the air was: one view under each. */
export default function Standards(props: StandardsProps) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const { last, standard, marks, picture, write } = props
  const views = [
    ...marks.map(({ of, pm25 }) => ({ of, pm25, value: String(pm25), note: undefined })),
    {
      of: nameOf(last),
      pm25: last.pm25,
      value: write(last.pm25),
      note: writeNote(last, write),
    },
  ].sort((a, b) => a.pm25 - b.pm25)

  return (
    <section className="nx-wrap nx-section nx-standards">
      <div className="nx-section-head">
        <h2>{t(...writeTitle(props))}</h2>
        <p className="nx-lead">{t(...writeLead(props))}</p>
      </div>
      <div
        className="nx-slices"
        style={
          {
            '--open': 1 / views.length,
            '--chars': Math.max(...views.map(({ value }) => value.length)),
          } as CSSProperties
        }
      >
        <div className="nx-slices-view">
          <div className="nx-slices-row">
            {views.map(({ of, pm25, value, note }) => (
              <div key={of[0]}>
                <div className="nx-sky" aria-hidden="true">
                  <Still picture={picture} loading="lazy" />
                  <div
                    className="nx-sky-veil"
                    style={{ opacity: 1 - lightLeft(pm25, HILLS_KM) }}
                  />
                </div>
                <SliceText name={t(...of)} value={value} note={note && t(...note)} />
              </div>
            ))}
          </div>
        </div>
      </div>
      {standard && (
        <p className="nx-country-source">
          {standard.pm25 ? t('Standard: ', '기준: ') : t('Law: ', '법령: ')}
          <a href={standard.url} dir="auto">
            {standard.law}
          </a>
          {t(', read on ', ', ')}
          {new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(
            new Date(standard.checkedOn),
          )}
          {t('.', ' 확인')}
        </p>
      )}
    </section>
  )
}
