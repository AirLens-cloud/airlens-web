import { useNow } from '../../hooks/useNow'
import { HOUR_MS, known } from '../lib/air'
import { useAnalysis } from '../lib/analysis'
import { useT } from '../lib/lang'
import { writeTimes } from '../lib/times'
import type { Here } from './useHere'

/** What there is to know of the values above it: when they are from, and what they leave out. */
export default function AirNote({ air }: { air: Here[] }) {
  const t = useT()
  const now = useNow()
  const frame = useAnalysis()

  const told = air.flatMap(({ said, models }) => models.map((model) => said[model]))
  const waits = told.includes('loading')
  const isOld = told.some((said) => known(said)?.stale)
  const hours = air.filter(({ models }) => models.includes('forecast')).map(({ said }) => said.forecast)
  const hour =
    hours.length === 0
      ? undefined
      : hours.includes('failed')
        ? 'failed'
        : (hours.map(known).find((one) => one !== null) ?? null)
  // Until the values are in, this only takes up the room of what it says on most days. Else it
  // would push down what is below it.
  const times = waits
    ? writeTimes({ ms: now - 12 * HOUR_MS }, hours.length === 0 ? undefined : { ageMs: 3 * HOUR_MS }, now)
    : writeTimes(frame, hour, now)

  return (
    <>
      <p data-covered={waits || undefined}>
        {t('Values are in µg/m³. ', '단위는 µg/m³입니다. ')}
        {t(...times)}{' '}
        {isOld &&
          t(
            'Some of these values are old. The air may be different now. ',
            '오래된 값이 있습니다. 지금 공기와 다를 수 있습니다. ',
          )}
        {t(
          'The values come without a range or a quality score. Each value of the analysis covers a cell of 1°, roughly 100 km across.',
          '값의 범위나 품질 점수는 없습니다. 모델 분석은 값 하나가 가로세로 1도, 약 100km 칸을 대표합니다.',
        )}
      </p>
      {!waits && (frame === 'failed' || hour === 'failed') && (
        <button type="button" className="nx-button" onClick={() => window.location.reload()}>
          {t('Try again', '다시 불러오기')}
        </button>
      )}
    </>
  )
}
