import type { ReactNode } from 'react'
import type { Estimates } from '../lib/air'
import { useT, type Both } from '../lib/lang'
import './place.css'

interface MissingProps {
  /** What there is no value of. */
  children: ReactNode
  /** Where to go from here, if trying again would not help. `false` where another place says it. */
  way?: ReactNode
}

/** Stands where a value would, once it is clear that there is none. */
export function Missing({ children, way }: MissingProps) {
  const t = useT()
  return (
    <div className="nx-lost" role="alert">
      <h2>{children}</h2>
      <p>
        {t(
          'When there is no value we cover the picture instead of guessing a number.',
          '값이 없을 때는 숫자를 지어내지 않고 그림을 덮어 둡니다.',
        )}
      </p>
      {way ?? (
        <button type="button" className="nx-button" onClick={() => window.location.reload()}>
          {t('Try again', '다시 불러오기')}
        </button>
      )}
    </div>
  )
}

/** The same for the air at a place. */
export default function Lost({
  said,
  city,
  way,
}: {
  said: Pick<Estimates, 'analysis'>
  city: Both | null
  way?: ReactNode
}) {
  const t = useT()
  return (
    <Missing way={way}>
      {said.analysis === 'beyond-scale'
        ? t(
            'The value here is off our scale, so we do not show it.',
            '이곳의 값이 눈금을 벗어나 보여 드리지 않습니다.',
          )
        : city
          ? t(`We could not load the air in ${city[0]}.`, `${city[1]}의 공기를 불러오지 못했습니다.`)
          : t('We could not load the air here.', '이곳의 공기를 불러오지 못했습니다.')}
    </Missing>
  )
}
