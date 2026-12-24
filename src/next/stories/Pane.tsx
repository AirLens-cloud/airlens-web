import { useRef, type Ref } from 'react'
import {
  known,
  leading,
  LEVEL_NAMES,
  MODEL_NAMES,
  writeValue,
  type Estimates,
  type Model,
} from '../lib/air'
import { useT } from '../lib/lang'
import { WHY_SILENT } from '../lib/useSource'
import Lost from '../place/Lost'
import Credit from '../scene/Credit'
import { usePicture } from '../scene/pictures'
import Sky from '../scene/Sky'
import WhenNear from '../shell/WhenNear'
import type { Place } from './places'

/** The air at a place, and which of the models tell of it. */
export interface Here {
  place: Place
  said: Estimates
  models: Model[]
}

interface PaneProps {
  ref: Ref<HTMLDivElement>
  /** None where the story is not about a place. */
  here?: Here
}

/** The sky over the place of a story, as hazy as the air there now. */
export default function Pane({ ref, here }: PaneProps) {
  const t = useT()
  const text = useRef<HTMLDivElement>(null)
  const picture = usePicture(here?.place.name[0])
  const name = here ? t(...here.place.name) : ''
  const lead = here ? leading(here.said) : 'analysis'
  const shown = here ? known(here.said[lead]) : null

  return (
    <div ref={ref} className="nx-tales-pane">
      <div className="nx-tales-view">
        <WhenNear within="10%">
          <Sky
            picture={picture}
            word={shown ? name : ''}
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
        </WhenNear>
        <div ref={text} className="nx-tales-now">
          {!here ? (
            <div className="nx-lost">
              <h3>{t('No air value goes with this one', '이 글에는 보여 줄 공기 값이 없습니다')}</h3>
              <p>
                {t(
                  'We have no place for this story, so the sky stays covered.',
                  '이어 줄 곳이 없는 글이라 하늘을 덮어 두었습니다.',
                )}
              </p>
            </div>
          ) : !shown && here.said[lead] !== 'loading' ? (
            <Lost said={here.said} city={here.place.name} />
          ) : (
            // In the list, every row says this.
            <div aria-hidden="true">
              <p>
                <b>{t(`Latest PM2.5 for ${name}`, `${name}의 최근 PM2.5`)}</b> µg/m³
              </p>
              {here.models.map((model) => {
                const said = here.said[model]
                return (
                  <div key={model}>
                    <p>{t(...MODEL_NAMES[model])}</p>
                    <p className="nx-value-number">
                      <b>{typeof said === 'string' ? '–' : writeValue(said.pm25)}</b>
                    </p>
                    {typeof said === 'string' ? (
                      <p>{t(...WHY_SILENT[said])}</p>
                    ) : (
                      <p className="nx-level" data-level={said.tier}>
                        {t(...LEVEL_NAMES[said.tier])}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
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
