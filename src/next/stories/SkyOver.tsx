import type { ComponentProps } from 'react'
import { writeValue } from '../lib/air'
import { useT } from '../lib/lang'
import { usePicture } from '../scene/pictures'
import Sky from '../scene/Sky'
import { shownOf, type Here } from './useHere'

interface SkyOverProps extends Pick<ComponentProps<typeof Sky>, 'text'> {
  /** None where the story is not about a place. */
  here?: Here
  /** The name of the place stands in it. */
  named?: boolean
}

/** The sky over the place of a story, as hazy as the air there now. */
export default function SkyOver({ here, named, text }: SkyOverProps) {
  const t = useT()
  const picture = usePicture(here?.name[0])
  const name = here ? t(...here.name) : ''
  const shown = shownOf(here)
  return (
    <Sky
      picture={picture}
      word={named && shown ? name : ''}
      pm25={shown?.pm25 ?? null}
      text={text}
      label={
        shown
          ? t(
              `A view with haze drawn from the PM2.5 value of ${name}, ${writeValue(shown.pm25)}.`,
              `${name}의 PM2.5 값 ${writeValue(shown.pm25)}만큼 뿌옇게 그린 풍경.`,
            )
          : t('A covered sky.', '덮인 하늘.')
      }
    />
  )
}
