import { useRef } from 'react'
import { useNow } from '../../hooks/useNow'
import { usePrimaryReading } from '../../hooks/usePrimaryReading'
import { useResolvedLocation } from '../../hooks/useResolvedLocation'
import { writeValue } from '../lib/air'
import { useT } from '../lib/lang'
import { askAbout, cityOf } from '../lib/place'
import { pictureFor } from '../scene/pictures'
import Sky from '../scene/Sky'
import Value from './Value'
import './home.css'

/** The first screen: a view as hazy as the air of the reader's own city. */
export default function Home() {
  const t = useT()
  const { location } = useResolvedLocation()
  const { reading } = usePrimaryReading(location, useNow())
  const city = location && cityOf(location)
  const pm25 = reading.status === 'ready' ? reading.pm25 : null
  const question = useRef<HTMLDivElement>(null)

  return (
    <section className="nx-stage">
      {location && (
        <Sky
          picture={pictureFor(city?.[0])}
          word={city ? t(...city) : t('Here', '여기')}
          pm25={pm25}
          text={question}
          label={
            pm25 === null
              ? t('A covered sky: there is no value to draw yet.', '덮인 하늘. 아직 그릴 값이 없습니다.')
              : t(
                  `A landscape with haze drawn from a PM2.5 value of ${writeValue(pm25)}.`,
                  `PM2.5 ${writeValue(pm25)}만큼 뿌옇게 그린 풍경.`,
                )
          }
        />
      )}
      <div ref={question} className="nx-wrap nx-ask">
        <h1>{t(...askAbout(location))}</h1>
        <div className="nx-ask-side">
          <p>
            {t(
              'The haze is drawn from the value below.',
              '뿌연 정도는 아래 값으로 그렸습니다.',
            )}
          </p>
          <p>{t('This is not a live camera.', '실시간 카메라가 아닙니다.')}</p>
          <p>{t('AI-made scene, not a real place.', 'AI로 만든 장면이며 실제 장소가 아닙니다.')}</p>
        </div>
      </div>
      <Value reading={reading} location={location} />
    </section>
  )
}
