/** When the values of the two models are from. */
import { writeAge, type Estimate } from './air'
import type { Frame } from './analysis'
import type { Both } from './lang'

const ago = (ms: number): Both => [writeAge(ms, 'en'), writeAge(ms, 'ko')]

/** An analysis is of some hours ago. A forecast is of now, from a copy that we fetched before.
    `hour` is what it says of now, where it still says something. */
export function writeTimes(
  frame: Frame | 'loading' | 'failed',
  hour: Pick<Estimate, 'ageMs'> | null | undefined,
  now: number,
): Both {
  const [since, sinceKo] = typeof frame === 'string' ? [] : ago(now - frame.ms)
  const [got, gotKo] = typeof hour?.ageMs === 'number' ? ago(hour.ageMs) : []
  const analysis: Both = since
    ? [`The model analysis is from ${since}.`, `모델 분석은 ${sinceKo} 값입니다.`]
    : ['The model analysis could not be loaded.', '모델 분석은 불러오지 못했습니다.']
  const forecast: Both = got
    ? [
        `The city forecast is for this hour, and was fetched ${got}.`,
        `도시 예보는 ${gotKo}에 받은 지금 시각의 값입니다.`,
      ]
    : hour
      ? [
          'The city forecast is for this hour, but does not say how old it is.',
          '도시 예보는 지금 시각의 값이지만 언제 것인지 나와 있지 않습니다.',
        ]
      : [
          'The city forecast has no value for this hour.',
          '도시 예보에는 지금 시각의 값이 없습니다.',
        ]
  return [`${analysis[0]} ${forecast[0]}`, `${analysis[1]} ${forecast[1]}`]
}
