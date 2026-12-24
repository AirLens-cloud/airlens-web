import { useT } from '../lib/lang'
import { SOURCE } from './record'

/** What the yearly averages are, and whose. */
export default function Estimated() {
  const t = useT()
  return (
    <>
      {t(
        'Yearly averages are weighted by where people live. They are estimates from satellites and models, not measurements (',
        '연평균은 사람이 많이 사는 곳에 무게를 둔 값입니다. 위성과 모델로 추정한 것이며, 측정값이 아닙니다(',
      )}
      <a href={SOURCE.url}>{SOURCE.name}</a>).
    </>
  )
}
