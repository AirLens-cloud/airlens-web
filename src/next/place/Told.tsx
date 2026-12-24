import { known, LEVEL_NAMES, OFF, writeValue, type Estimate, type Silence } from '../lib/air'
import { useT } from '../lib/lang'

/** A value among others, or what stands in its place. Its level is only spoken: to the eye,
    what is around it says that. */
export default function Told({ said }: { said: Estimate | Silence }) {
  const t = useT()
  const value = known(said)
  if (value) {
    return (
      <>
        {writeValue(value.pm25)}
        <span className="nx-spoken">, {t(...LEVEL_NAMES[value.tier])}</span>
      </>
    )
  }
  if (said === 'beyond-scale') return t(...OFF)
  const waits = said === 'loading'
  return (
    <>
      <span aria-hidden="true">{waits ? '…' : '–'}</span>
      <span className="nx-spoken">
        {waits ? t('loading', '불러오는 중') : t('no value', '값 없음')}
      </span>
    </>
  )
}
