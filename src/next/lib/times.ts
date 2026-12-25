/** When the values of the two models are from. */
import { writeAge, type Estimate } from './air'
import type { Frame } from './analysis'
import type { Both } from './lang'

const ago = (ms: number): Both => [writeAge(ms, 'en'), writeAge(ms, 'ko')]

/** What the forecast says of now. `null` where it has nothing to say of it. */
type Hour = Pick<Estimate, 'ageMs'> | 'failed' | null

type Analysis = Pick<Frame, 'ms'> | 'loading' | 'failed'

function writeAnalysis(frame: Analysis, now: number): Both {
  if (typeof frame === 'string') {
    return ['The model analysis could not be loaded.', '모델 분석은 불러오지 못했습니다.']
  }
  const [since, sinceKo] = ago(now - frame.ms)
  return [`The model analysis is from ${since}.`, `모델 분석은 ${sinceKo} 값입니다.`]
}

function writeForecast(hour: Hour): Both {
  if (hour === 'failed') {
    return ['The city forecast could not be loaded.', '도시 예보는 불러오지 못했습니다.']
  }
  if (!hour) {
    return ['The city forecast has no value for this hour.', '도시 예보에는 지금 시각의 값이 없습니다.']
  }
  if (hour.ageMs === null) {
    return [
      'The city forecast is for this hour, but does not say how old it is.',
      '도시 예보는 지금 시각의 값이지만 언제 것인지 나와 있지 않습니다.',
    ]
  }
  const [got, gotKo] = ago(hour.ageMs)
  return [
    `The city forecast is for this hour, and was fetched ${got}.`,
    `도시 예보는 ${gotKo}에 받은 지금 시각의 값입니다.`,
  ]
}

/** An analysis is of some hours ago. A forecast is of now, from a copy that we fetched before.
    Without an `hour` there is no word of it: for where only the analysis is shown. */
export function writeTimes(frame: Analysis, hour: Hour | undefined, now: number): Both {
  const [analysis, analysisKo] = writeAnalysis(frame, now)
  if (hour === undefined) return [analysis, analysisKo]
  const [forecast, forecastKo] = writeForecast(hour)
  return [`${analysis} ${forecast}`, `${analysisKo} ${forecastKo}`]
}
