import { useRef, type Ref } from 'react'
import { leading } from '../lib/air'
import { useT } from '../lib/lang'
import Lost from '../place/Lost'
import Credit from '../scene/Credit'
import { usePicture } from '../scene/pictures'
import WhenNear from '../shell/WhenNear'
import SkyOver from './SkyOver'
import { shownOf, type Here } from './useHere'
import Values from './Values'

interface PaneProps {
  ref: Ref<HTMLDivElement>
  /** None where the story is not about a place. */
  here?: Here
}

/** The sky over the place of a story, and the values there. */
export default function Pane({ ref, here }: PaneProps) {
  const t = useT()
  const text = useRef<HTMLDivElement>(null)
  const picture = usePicture(here?.name[0])
  const lead = here ? leading(here.said) : 'analysis'
  const shown = shownOf(here)

  return (
    <div ref={ref} className="nx-tales-pane">
      <div className="nx-tales-view">
        <WhenNear within="10%">
          <SkyOver here={here} named text={text} />
        </WhenNear>
        {/* The list says all of this, too. There are no buttons: on its way to one, the mouse would
            pass another story and open that. */}
        <div ref={text} className="nx-tales-now" aria-hidden="true">
          {!here ? (
            <div className="nx-lost">
              <h3>{t('No air value goes with this one', '이 글에는 보여 줄 공기 값이 없습니다')}</h3>
            </div>
          ) : !shown && here.said[lead] !== 'loading' ? (
            <Lost said={here.said} city={here.name} way={false} />
          ) : (
            <Values here={here} />
          )}
        </div>
      </div>
      {/* Under a covered sky it keeps its room: else the list would jump. */}
      <p className="nx-tales-note" data-covered={!shown || undefined}>
        {shown && lead === 'forecast'
          ? t('The haze follows the city forecast.', '뿌연 정도는 도시 예보를 따릅니다.')
          : t('The haze follows the model analysis.', '뿌연 정도는 모델 분석을 따릅니다.')}{' '}
        <Credit picture={picture} />
      </p>
    </div>
  )
}
