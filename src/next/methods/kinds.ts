/**
 * What the lower part of the methods screen says about values. The ids are the addresses that
 * these texts had on the former page (src/content/methodologySections.ts): links to them go on.
 */
import type { Both } from '../lib/lang'

export interface Kind {
  id: string
  name: Both
  what: Both
  /** Where it falls short. */
  short: Both
  /** A screen that has one, unless none does. */
  seen?: [to: string, name: Both]
}

export const WAYS: [name: Both, about: Both] = [
  ['Seven ways a value can come about', '값이 생기는 일곱 가지 길'],
  [
    'Every number here is one of these. Only the first kind was measured.',
    '여기 있는 숫자는 모두 이 가운데 하나입니다. 잰 값은 첫 번째뿐입니다.',
  ],
]

export const KINDS: Kind[] = [
  {
    id: 'nature-observation',
    name: ['Measurement', '측정값'],
    what: [
      'An instrument on the ground read it, at that place and time.',
      '땅 위의 기기가 그 자리, 그 시각에 읽은 값입니다.',
    ],
    short: [
      'Sensors drift, and some stand in odd spots. Measured does not mean free of error.',
      '센서는 조금씩 어긋나고 놓인 자리의 영향도 받습니다. 쟀다고 오차가 없는 것은 아닙니다.',
    ],
    seen: ['/today?city=seoul', ['Seoul’s stations', '서울의 관측 지점']],
  },
  {
    id: 'nature-analysis',
    name: ['Model analysis', '모델 분석'],
    what: [
      'A model’s own account of the air at one moment. It does not look ahead.',
      '모델이 그려 낸 그 시각의 공기 상태입니다. 앞날을 내다본 값은 아닙니다.',
    ],
    short: [
      'A cell roughly 100 km wide gets one value, so it misses what a nearby sensor would catch.',
      '약 100km 칸 하나에 값이 하나라서, 가까운 센서라면 잡았을 차이를 놓칩니다.',
    ],
    seen: ['/globe', ['The map', '지도']],
  },
  {
    id: 'nature-forecast',
    name: ['Forecast', '예보'],
    what: [
      'A model’s value for an hour that has not come yet.',
      '아직 오지 않은 시각에 대해 모델이 계산한 값입니다.',
    ],
    short: [
      'The further ahead it looks, the more often it misses. Not every city has a range that says by how much.',
      '먼 시각일수록 자주 빗나갑니다. 얼마나 빗나갈지 말해 주는 범위가 없는 도시도 있습니다.',
    ],
    seen: ['/today', ['The next 24 hours', '앞으로 24시간']],
  },
  {
    id: 'nature-satellite-derived',
    name: ['Satellite estimate', '위성 추정값'],
    what: [
      'Light seen from orbit, worked back into a value at ground level.',
      '위성이 본 빛에서 땅 위의 농도를 거꾸로 계산한 값입니다.',
    ],
    short: [
      'That step is a model too, with an error of its own.',
      '그 계산도 모델이라 따로 오차가 있습니다.',
    ],
    seen: ['/insights', ['Yearly averages', '나라별 연평균']],
  },
  {
    id: 'nature-interpolated',
    name: ['Interpolated', '사이 값'],
    what: [
      'A blank between stations, filled in from the nearest ones.',
      '관측 지점 사이의 빈자리를 가까운 지점의 값으로 채운 것입니다.',
    ],
    short: [
      'The further from a station, the weaker the guess. No number on these pages is made this way.',
      '지점에서 멀수록 어림이 약해집니다. 이 사이트의 화면에는 이렇게 만든 숫자가 없습니다.',
    ],
  },
  {
    id: 'nature-inferred',
    name: ['Estimated effect', '추정한 효과'],
    what: [
      'What a comparison suggests, such as how much a policy changed the air.',
      '비교해서 미루어 낸 결과입니다. 정책이 공기를 얼마나 바꿨는지가 그 예입니다.',
    ],
    short: [
      'It rests on a guess about what would have happened otherwise. No number on these pages is of this kind.',
      '그 정책이 없었다면 어땠을지에 대한 가정 위에 서 있습니다. 이 사이트의 화면에는 이런 숫자가 없습니다.',
    ],
  },
  {
    id: 'nature-policy',
    name: ['Policy record', '정책 기록'],
    what: [
      'A fact about a rule, such as its name and the year it began.',
      '규제의 이름과 시작한 해 같은 사실입니다.',
    ],
    short: [
      'We name only what we have read in a text of a government or the United Nations, so most countries have none yet.',
      '정부나 유엔의 글에서 직접 읽은 것만 싣습니다. 그래서 아직 없는 나라가 더 많습니다.',
    ],
    seen: ['/country/KR', ['South Korea', '한국']],
  },
]

export interface Note {
  id: string
  name: Both
  /** What we do. */
  text: Both
  /** Where it falls short. */
  short: Both
}

/** What to know when reading a value. */
export const NOTES: Note[] = [
  {
    id: 'aqi-conversion',
    name: ['Levels', '등급'],
    text: [
      'We sort PM2.5 into six levels, cut at 15, 35, 55, 75 and 150 µg/m³. South Korea’s daily levels supply 15, 35 and 75.',
      'PM2.5를 15, 35, 55, 75, 150 µg/m³에서 잘라 여섯 등급으로 나눕니다. 15, 35, 75는 한국의 하루 평균 등급에서 왔습니다.',
    ],
    short: [
      'This is our own scale, not an official index, and we use cuts meant for a day on a single hour.',
      '공식 지수가 아니라 AirLens의 눈금이며, 하루용 경계를 한 시간 값에 쓰고 있습니다.',
    ],
  },
  {
    id: 'uncertainty',
    name: ['Forecast range', '예측 범위'],
    text: [
      'The span that the middle reading of a city’s stations should land in 8 times in 10. It reaches 24 hours ahead at most.',
      '도시 관측 지점들의 가운뎃값이 10번 중 8번은 들어오도록 잡은 폭입니다. 길어야 24시간 뒤까지입니다.',
    ],
    short: [
      'Sudden events and broken sensors fall outside it, and not every city has one.',
      '갑작스러운 일이나 고장 난 센서는 범위를 벗어납니다. 범위가 없는 도시도 있습니다.',
    ],
  },
  {
    id: 'averaging-windows',
    name: ['An hour, a day, a year', '한 시간, 하루, 한 해'],
    text: [
      'Today and the map show single hours, the countries whole years. The WHO guideline is 15 µg/m³ for a day and 5 for a year.',
      '‘오늘’과 지도는 한 시간 값, 나라 화면은 한 해 평균입니다. WHO 권고는 하루 15, 한 해 5 µg/m³입니다.',
    ],
    short: ['An average hides its worst hour.', '평균에는 가장 나빴던 한 시간이 보이지 않습니다.'],
  },
  {
    id: 'grid-vs-station',
    name: ['A cell or a station', '칸과 지점'],
    text: [
      'A station speaks for the spot where it stands. A cell speaks for everything inside it.',
      '지점은 서 있는 자리를, 칸은 그 안 전체를 대신합니다.',
    ],
    short: [
      'The two can differ in one city at the same hour without either being broken.',
      '그래서 같은 도시, 같은 시각에도 서로 다를 수 있습니다. 어느 쪽이 고장 난 것은 아닙니다.',
    ],
  },
  {
    id: 'sdid',
    name: ['Did a policy change the air?', '정책이 공기를 바꿨는지'],
    text: [
      'One way to ask is to compare a country with a blend of others that moved the same way before the policy. These pages do not: they set a country beside its neighbors.',
      '정책 전에 비슷하게 움직이던 나라들을 섞어 견주는 방법이 있습니다. 이 화면들은 그 대신 이웃 나라와 나란히 놓습니다.',
    ],
    short: [
      'The blend can be of countries that are nothing alike, and whatever else began that year gets mixed in.',
      '섞은 나라들이 전혀 닮지 않았을 수 있고, 같은 해에 시작된 다른 일도 갈라내지 못합니다.',
    ],
  },
  {
    id: 'dqss',
    name: ['The score of a station', '관측 지점의 점수'],
    text: [
      'We give the data of a station 0 to 100 points: for how fresh and complete they are, how much they jump, and how far they are from another source and from a model.',
      '관측 지점의 자료에 0~100점을 매깁니다. 얼마나 새롭고 빠짐없는지, 얼마나 출렁이는지, 다른 출처와 모델에서 얼마나 벗어나는지를 봅니다.',
    ],
    short: [
      'It tells how far to lean on them, not whether they are right. It is in our API, not on these pages.',
      '얼마나 기대도 되는지를 말할 뿐, 맞는지는 말해 주지 않습니다. API에만 있고 화면에는 없습니다.',
    ],
  },
]
