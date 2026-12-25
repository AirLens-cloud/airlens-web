/**
 * The words that the screens use, in plain language. The ids are those of the former glossary
 * (src/content/glossaryTerms.ts), so that links like /glossary#pm25 go on. That file has the
 * longer definitions that the current site and its assistant read.
 */
import type { Both } from '../lib/lang'

export type Word = { name: Both; means: Both } & (
  | { id: string; under?: undefined }
  /** One that kinds.ts says more about, under this id: the links lead there. */
  | { id?: undefined; under: string }
)

export const WORDS: [group: Both, words: Word[]][] = [
  [
    ['In the air', '공기 속 물질'],
    [
      {
        id: 'pm25',
        name: ['PM2.5', '초미세먼지(PM2.5)'],
        means: [
          'Particles of 2.5 micrometers or less, given as their weight in a cubic meter of air (µg/m³). Small enough to reach deep into the lungs.',
          '지름 2.5마이크로미터 이하의 먼지. 공기 1세제곱미터에 든 무게(µg/m³)로 나타냅니다. 폐 깊은 곳까지 들어갈 만큼 작습니다.',
        ],
      },
      {
        id: 'pm10',
        name: ['PM10', '미세먼지(PM10)'],
        means: [
          'Particles of 10 micrometers or less, PM2.5 among them. It is in our API, not on these pages.',
          '지름 10마이크로미터 이하의 먼지로, PM2.5도 들어 있습니다. API에만 있고 화면에는 없습니다.',
        ],
      },
      {
        id: 'no2',
        name: ['Nitrogen dioxide (NO2)', '이산화질소(NO2)'],
        means: [
          'A gas given off where fuel burns, above all by traffic. Only in our API.',
          '연료를 태우는 곳, 특히 차에서 많이 나오는 기체. API에만 있습니다.',
        ],
      },
      {
        id: 'o3',
        name: ['Ozone (O3)', '오존(O3)'],
        means: [
          'Near the ground, a gas that forms when sunlight acts on other pollutants. Only in our API.',
          '땅 가까이에서는 다른 오염물질이 햇빛을 받아 생기는 기체. API에만 있습니다.',
        ],
      },
      {
        id: 'so2',
        name: ['Sulfur dioxide (SO2)', '이산화황(SO2)'],
        means: [
          'A gas from burning coal and oil, and from industry. We do not collect it yet.',
          '석탄과 석유를 태우거나 공장을 돌릴 때 나오는 기체. 아직 모으지 않습니다.',
        ],
      },
      {
        id: 'co',
        name: ['Carbon monoxide (CO)', '일산화탄소(CO)'],
        means: [
          'A gas from fuel that does not burn completely. Only in our API.',
          '연료가 덜 탈 때 나오는 기체. API에만 있습니다.',
        ],
      },
      {
        id: 'pollen',
        name: ['Pollen', '꽃가루'],
        means: [
          'Fine grains from grass, birch and other plants. We collect it for Europe only, and no page shows it yet.',
          '잔디나 자작나무 같은 식물이 내보내는 가루. 유럽 것만 모으고 있고, 아직 보이는 화면은 없습니다.',
        ],
      },
    ],
  ],
  [
    ['How a value came about', '값이 생기는 길'],
    [
      {
        id: 'nature',
        name: ['Kind of value', '값의 종류'],
        means: [
          'How a number came about: measured, worked out by a model, forecast or estimated. We write it beside the number.',
          '숫자가 어떻게 생겼는지. 쟀는지, 모델이 계산했는지, 예보인지, 추정인지를 숫자 곁에 적습니다.',
        ],
      },
      {
        id: 'observed',
        name: ['Measurement', '측정값'],
        means: [
          'A value that an instrument on the ground read at that place and time.',
          '땅 위의 기기가 그 자리, 그 시각에 읽은 값.',
        ],
      },
      {
        id: 'analysis',
        name: ['Model analysis', '모델 분석'],
        means: [
          'A model’s own account of the air at one moment. Neither a look ahead nor a measurement.',
          '모델이 그려 낸 그 시각의 공기 상태. 앞날을 내다본 값도, 잰 값도 아닙니다.',
        ],
      },
      {
        id: 'forecast',
        name: ['Forecast', '예보'],
        means: [
          'A model’s value for an hour that has not come yet.',
          '아직 오지 않은 시각에 대해 모델이 계산한 값.',
        ],
      },
      {
        id: 'satellite-derived',
        name: ['Satellite estimate', '위성 추정값'],
        means: [
          'A value at ground level, worked out from light seen from orbit.',
          '위성이 본 빛에서 땅 위의 농도를 계산해 낸 값.',
        ],
      },
      {
        id: 'aod',
        name: ['Aerosol optical depth (AOD)', '에어로졸 광학 두께(AOD)'],
        means: [
          'How much light the particles between the ground and space hold back. Satellite estimates start from it.',
          '땅에서 우주까지 공기 속 알갱이가 빛을 얼마나 가로막는지 나타낸 값. 위성 추정은 여기서 시작합니다.',
        ],
      },
      {
        id: 'interpolated',
        name: ['Interpolated value', '사이 값(보간)'],
        means: [
          'A blank filled in from nearby stations, the closest ones counting most.',
          '빈자리를 가까운 관측 지점의 값으로 채운 것. 가까울수록 크게 칩니다.',
        ],
      },
      {
        id: 'inferred',
        name: ['Estimated effect', '추정한 효과'],
        means: [
          'What a comparison suggests happened, such as how much a policy changed the air.',
          '비교해서 미루어 낸 결과. 정책이 공기를 얼마나 바꿨는지가 그 예입니다.',
        ],
      },
      {
        under: 'nature-policy',
        name: ['Policy record', '정책 기록'],
        means: [
          'A fact about a rule, such as its name and the year it began.',
          '규제의 이름과 시작한 해 같은 사실.',
        ],
      },
    ],
  ],
  [
    ['How far to trust it', '얼마나 믿을지'],
    [
      {
        id: 'p10-p90',
        name: ['Forecast range (p10–p90)', '예측 범위(p10–p90)'],
        means: [
          'The span that the real value should land in 8 times in 10.',
          '실제 값이 10번 중 8번은 들어올 것으로 보는 폭.',
        ],
      },
      {
        id: 'coverage',
        name: ['Coverage', '닿는 범위'],
        means: [
          'Where a source has values and where it has none. A model covers the world, stations only their own spots.',
          '자료가 어디에 값을 주고 어디에는 주지 못하는지. 모델은 전 세계에, 관측 지점은 서 있는 자리에만 닿습니다.',
        ],
      },
      {
        id: 'data-age',
        name: ['Age of a value', '값의 나이'],
        means: [
          'How long ago it was measured, made or fetched, or was the hour that it is for. We write which of these it is.',
          '재거나 계산하거나 받은 때, 또는 그 값의 시각부터 지금까지 흐른 시간. 이 가운데 무엇인지 함께 적습니다.',
        ],
      },
      {
        id: 'freshness',
        name: ['Freshness', '새로움'],
        means: [
          'How recent a value is, against how often its source should have a new one.',
          '새 값이 나와야 하는 간격에 견주어 얼마나 최근 값인지.',
        ],
      },
      {
        id: 'stale',
        name: ['Old value', '오래된 값'],
        means: [
          'One that should have been replaced by now. We mostly still show it, but say that it is old and give no advice on it.',
          '벌써 새 값으로 바뀌었어야 하는 값. 대개 그대로 보여 주되 오래되었다고 적고, 이 값으로는 조언하지 않습니다.',
        ],
      },
      {
        id: 'withheld',
        name: ['Withheld', '비워 둔 값'],
        means: [
          'A value that we leave out because we could not stand behind it. Its part of the view stays covered.',
          '근거가 모자라 일부러 보여 주지 않는 값. 풍경에서 그 부분은 덮어 둡니다.',
        ],
      },
      {
        under: 'dqss',
        name: ['Score of a station (DQSS)', '관측 지점의 점수(DQSS)'],
        means: [
          'From 0 to 100: how far the data of a station can be trusted. Only in our API.',
          '관측 지점의 자료를 얼마나 믿을 수 있는지 0~100으로 매긴 점수. API에만 있습니다.',
        ],
      },
      {
        id: 'dqss-grade',
        name: ['That score in a word', '점수를 줄인 말'],
        means: [
          'High from 80 points, Medium from 50, Low from 20 and Unreliable below that. Where too little could be checked there is none.',
          '80점부터 High, 50점부터 Medium, 20점부터 Low, 그 아래는 Unreliable. 확인한 것이 너무 적으면 붙이지 않습니다.',
        ],
      },
      {
        id: 'source-tier',
        name: ['Kind of station', '지점의 종류'],
        means: [
          'Who runs it: a government, or a community with sensors of its own. It does not change the score.',
          '누가 운영하는지. 정부일 수도, 직접 센서를 단 시민일 수도 있습니다. 점수에는 넣지 않습니다.',
        ],
      },
    ],
  ],
  [
    ['Reading a value', '값 읽기'],
    [
      {
        id: 'aqi',
        name: ['Air quality index (AQI)', '대기질 지수(AQI)'],
        means: [
          'An official scale that turns concentrations into one number for advice. Countries cut it differently, so we show µg/m³ first.',
          '농도를 안내용 숫자 하나로 바꾼 공식 눈금. 나라마다 자르는 곳이 달라 µg/m³를 먼저 보여 줍니다.',
        ],
      },
      {
        id: 'grade-cut',
        name: ['Where a level ends', '등급 경계'],
        means: [
          'The value where one level ends and the next begins. Ours are 15, 35, 55, 75 and 150 µg/m³.',
          '한 등급이 끝나고 다음 등급이 시작되는 값. 여기서는 15, 35, 55, 75, 150 µg/m³입니다.',
        ],
      },
      {
        id: 'averaging-window',
        name: ['Averaging window', '평균 낸 기간'],
        means: [
          'The stretch of time that a value stands for: an hour, a day or a year.',
          '값 하나가 대신하는 시간. 한 시간, 하루, 한 해가 있습니다.',
        ],
      },
      {
        id: 'station',
        name: ['Station', '관측 지점'],
        means: [
          'A fixed spot on the ground with instruments that measure the air.',
          '공기를 재는 기기를 붙박이로 둔 곳.',
        ],
      },
      {
        id: 'grid-cell',
        name: ['Grid cell', '격자 칸'],
        means: [
          'One square of a model’s map. All of it has the same value. Those on our map are 1° wide, roughly 100 km.',
          '모델 지도의 한 칸. 그 안은 모두 같은 값입니다. 저희 지도의 칸은 1도, 약 100km입니다.',
        ],
      },
    ],
  ],
  [
    ['Policy effects', '정책 효과'],
    [
      {
        under: 'sdid',
        name: ['Synthetic difference-in-differences (SDID)', '합성 이중차분(SDID)'],
        means: [
          'A way to ask what a policy changed: compare a country with a blend of others that moved like it before the policy.',
          '정책이 무엇을 바꿨는지 묻는 방법. 정책 전에 비슷하게 움직이던 나라들을 섞어 견줍니다.',
        ],
      },
      {
        id: 'synthetic-control',
        name: ['Comparison blend', '비교 대상(합성 대조군)'],
        means: [
          'The weighted mix of other places that stands in for “what if there had been no policy”.',
          '정책이 없었다면 어땠을지 대신 보여 주는, 다른 나라들을 섞어 만든 선.',
        ],
      },
      {
        id: 'att',
        name: ['Average effect (ATT)', '평균 효과(ATT)'],
        means: [
          'The average gap between a place and its comparison blend after the policy began.',
          '정책이 시작된 뒤 그 지역과 비교 대상이 평균 얼마나 벌어졌는지.',
        ],
      },
    ],
  ],
  [
    ['On the map', '지도에서'],
    [
      {
        id: 'overlay',
        name: ['Map layer', '지도 층'],
        means: [
          'One thing drawn on the map. Ours has the haze of PM2.5, and fires when you ask for them.',
          '지도 위에 얹는 정보 한 가지. 저희 지도에는 PM2.5의 안개가 있고, 누르면 불도 나옵니다.',
        ],
      },
      {
        id: 'wind-field',
        name: ['Wind field', '바람장'],
        means: [
          'Speed and direction of the wind in every cell of a model’s map. On ours it moves the haze and changes no value.',
          '모델 지도의 칸마다 있는 바람의 빠르기와 방향. 저희 지도에서는 안개를 흐르게 할 뿐, 값을 바꾸지 않습니다.',
        ],
      },
      {
        id: 'fire-hotspot',
        name: ['Fire hotspot', '열점'],
        means: [
          'A spot where a satellite saw strong heat. It may not be a wildfire.',
          '위성이 강한 열을 본 자리. 산불이 아닐 수도 있습니다.',
        ],
      },
      {
        id: 'smoke',
        name: ['Smoke', '연기'],
        means: [
          'What a fire sends into the air, much of it PM2.5. Our map does not draw it on its own: it is part of the haze.',
          '불에서 나와 공기에 섞이는 것으로, 많은 부분이 PM2.5입니다. 지도에 따로 그리지 않고 안개에 함께 들어 있습니다.',
        ],
      },
      {
        id: 'feed',
        name: ['Feed', '자료 묶음'],
        means: [
          'One set of collected data that several pages share, such as the PM2.5 cells of the map.',
          '여러 화면이 함께 쓰는 수집 자료 하나. 지도의 PM2.5 칸이 그 예입니다.',
        ],
      },
    ],
  ],
]
