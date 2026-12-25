import { writeValue } from '../lib/air'
import { useT } from '../lib/lang'
import Credit from '../scene/Credit'
import { PICTURES, usePicture } from '../scene/pictures'
import AirNote from '../stories/AirNote'
import { shownOf, type Here } from '../stories/useHere'
import Values from '../stories/Values'

/** What is written below the window. */
export function Sill({ here }: { here?: Here }) {
  const t = useT()
  if (!here) return null
  const shown = shownOf(here)
  const [name, nameKo] = (shown ?? here).name
  if (shown) {
    const value = `PM2.5 ${writeValue(shown.pm25)} µg/m³`
    return t(`Outside: ${name}, ${value}`, `창밖: ${nameKo}의 최근 ${value}`)
  }
  return Object.values(here.said).includes('loading')
    ? null
    : t(`Outside: no value for ${name}`, `창밖: ${nameKo}의 값이 없어 덮어 둠`)
}

/** That the room is a picture, and which air it is that the window shows. It says so before
    there is a value: a line more would push the text down. */
export function WindowNote({ here }: { here?: Here }) {
  const t = useT()
  const picture = usePicture(here?.name[0])
  return (
    <>
      {PICTURES[picture].footage ? (
        <>
          {t('The room is an AI-made picture, but the view is not. ', '방은 AI로 만든 그림이고, 창밖은 실제 영상입니다. ')}
          <Credit picture={picture} />{' '}
        </>
      ) : (
        t(
          'The room and the view are AI-made pictures, not a real place. ',
          '방과 창밖은 AI로 만든 그림이며 실제 장소가 아닙니다. ',
        )
      )}
      {here && !here.own
        ? t(
            `The haze outside follows the latest PM2.5 for ${here.name[0]}, not that of the day this was written.`,
            `창밖의 뿌연 정도는 글을 쓴 날이 아니라 ${here.name[1]}의 최근 PM2.5를 따릅니다.`,
          )
        : t(
            'The haze outside has nothing to do with the text. It follows the latest PM2.5 for the place named below the window.',
            '창밖의 뿌연 정도는 글과 관계없이 창 아래에 적힌 곳의 최근 PM2.5를 따릅니다.',
          )}
    </>
  )
}

/** The values behind the view, and where there is more of them. */
export default function Outside({ here }: { here: Here }) {
  const t = useT()
  const [name, nameKo] = here.name
  return (
    <section className="nx-room-sheet nx-story-air">
      <h2>{t('The air now', '지금 공기')}</h2>
      <Values here={here} />
      <p>
        {here.own && t('These values are not from the text. ', '글에 나온 값이 아닙니다. ')}
        {t(...here.note)}{' '}
        {here.day && (
          <a href={here.day}>
            {here.own
              ? t('See the hours ahead, or another city', '앞으로의 시각과 다른 도시 보기')
              : t(`See the hours ahead in ${name}`, `${nameKo}의 앞으로의 시각 보기`)}
          </a>
        )}
      </p>
      <AirNote air={[here]} />
    </section>
  )
}
