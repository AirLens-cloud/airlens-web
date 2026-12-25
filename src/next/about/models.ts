/** The model card: every model whose output the screens or the API show. */
import type { Both } from '../lib/lang'

export interface ModelCard {
  name: Both
  /** The model, and who runs it. */
  runs: Both
  seen: [to: string, name: Both]
  learned: Both
  wrong: Both
}

export const MODELS: ModelCard[] = [
  {
    name: ['PM2.5 on the map', '지도의 PM2.5'],
    runs: ['GEFS-Aerosols, run by NOAA', '미국 해양대기청(NOAA)이 돌리는 GEFS-Aerosols'],
    seen: ['/globe', ['Map', '지도']],
    learned: [
      'From nothing. It works out with physics how particles rise, travel with the wind and fall.',
      '배운 것이 없습니다. 입자가 생겨 바람을 따라 옮겨 가고 내려앉는 과정을 물리로 계산합니다.',
    ],
    wrong: [
      'One value stands for a cell about 100 km across, so a city and the land around it look the same.',
      '약 100km 칸에 값이 하나라서 도시와 그 둘레가 똑같아 보입니다.',
    ],
  },
  {
    name: ['City forecast', '도시 예보'],
    runs: [
      'CAMS of Copernicus, run by ECMWF. We get it through Open-Meteo.',
      '유럽중기예보센터(ECMWF)가 돌리는 코페르니쿠스의 CAMS. Open-Meteo를 거쳐 받습니다.',
    ],
    seen: ['/today', ['Today', '오늘']],
    learned: [
      'From nothing. It is a calculation too, and satellites correct where it starts.',
      '배운 것이 없습니다. 이것도 계산이고, 출발점을 위성 자료로 바로잡습니다.',
    ],
    wrong: [
      'It does not say how sure it is, and its run began ten hours or more before we fetched it.',
      '얼마나 확실한지 알려 주지 않고, 받기 열 시간 넘게 전에 시작한 계산입니다.',
    ],
  },
  {
    name: ['Forecast range', '예측 범위'],
    runs: ['TimesFM 2.5 of Google, run by us', '저희가 돌리는 구글의 TimesFM 2.5'],
    seen: ['/today', ['Today', '오늘']],
    learned: [
      'From visits to Wikipedia, popular searches on Google and made-up series. We taught it nothing about air: it reads the last 72 hours of the stations within 25 km of a city and goes on from there.',
      '위키백과 방문 수와 구글에서 많이 찾은 말, 지어낸 숫자열로 배웠습니다. 공기는 따로 가르치지 않았습니다. 도시 25km 안 관측 지점의 지난 72시간을 읽고 이어서 내다봅니다.',
    ],
    // The three numbers are picp80_claim_by_horizon in the file that lib/ranges.ts reads.
    wrong: [
      'It knows nothing of the weather, so sudden changes catch it out. Made to hold 80 readings out of 100, it held 81, 81 and 79 of those 1, 6 and 24 hours ahead in the test of December 25, 2026.',
      '날씨를 모르기 때문에 갑자기 달라지는 공기에 약합니다. 100번 중 80번을 담도록 만든 범위이고, 2026년 12월 25일 시험에서는 1시간·6시간·24시간 뒤의 값을 81번·81번·79번 담았습니다.',
    ],
  },
  {
    name: ['Yearly averages', '나라별 연평균'],
    runs: [
      'SatPM V5.GL.07.02 of Washington University in St. Louis',
      '세인트루이스 워싱턴 대학교의 SatPM V5.GL.07.02',
    ],
    seen: ['/insights', ['Countries', '나라별']],
    learned: [
      'From ground stations, which correct what satellites and a chemistry model say.',
      '위성과 화학 모델이 말하는 값을 땅 위 관측소의 값으로 바로잡습니다.',
    ],
    wrong: [
      'About seven times out of ten, the average that stations measured was between 0.85 and 1.6 times the estimate.',
      '관측소에서 잰 평균은 열 번 중 일곱 번쯤 추정값의 0.85~1.6배 안에 있었습니다.',
    ],
  },
  {
    name: ['Estimate for each station', '관측 지점마다 낸 추정값'],
    runs: ['AirLens v2.0, run by us', '저희가 돌리는 AirLens v2.0'],
    seen: ['/trust#api', ['Only in the API', 'API에만 있음']],
    learned: [
      'From past readings, the weather and satellites. Today it gets 31 of the 106 inputs that it learned with.',
      '지난 관측값과 날씨, 위성 자료로 배웠습니다. 지금은 배울 때 쓴 입력 106가지 중 31가지만 받습니다.',
    ],
    wrong: [
      'It mostly hands back what the station has just sent. Its range is made to hold 80 readings out of 100. It held 77 in a test of September 3, 2026, but only 9 of the 5,283 readings of that test were above 75 µg/m³. In an earlier test, on past data, it held half of such readings and none above 150.',
      '지점이 방금 보낸 값을 거의 그대로 돌려줍니다. 100번 중 80번을 담도록 만든 범위이고, 2026년 9월 3일 시험에서는 77번을 담았습니다. 다만 그 시험의 값 5,283개 가운데 75 µg/m³를 넘는 것은 9개뿐이었습니다. 그 전에 지난 자료로 한 시험에서는 그런 값을 절반만, 150을 넘는 값은 하나도 담지 못했습니다.',
    ],
  },
  {
    name: ['The chat', '채팅'],
    runs: [
      'Gemma 4 26B of Google, on Cloudflare Workers AI',
      'Cloudflare Workers AI에서 도는 구글의 Gemma 4 26B',
    ],
    seen: ['/methodology#ask', ['Ask a question', '물어보기']],
    learned: [
      'From web pages, code, images and sound that Google gathered up to January 2025. With each question we hand it a few texts of this site and, for some, our own estimates.',
      '구글이 2025년 1월까지 모은 웹 문서와 코드, 그림, 소리로 배웠습니다. 질문마다 이 사이트의 글 몇 편을, 질문에 따라 저희 추정값도 함께 건네줍니다.',
    ],
    wrong: [
      'It can be wrong and sound sure, and the texts that it gets can be older than the screens.',
      '틀린 말을 자신 있게 하기도 하고, 건네받는 글이 화면보다 오래됐을 때도 있습니다.',
    ],
  },
  {
    name: ['Our stories', 'AirLens의 글'],
    runs: ['A language model. We kept no record of which.', '언어 모델. 어느 것인지는 기록이 없습니다.'],
    seen: ['/blog', ['Stories', '글']],
    learned: [
      'We cannot say, without knowing which one it was.',
      '어느 모델인지 몰라 말씀드릴 수 없습니다.',
    ],
    wrong: [
      'It can misread its sources. Each story links to them.',
      '출처를 잘못 읽을 수 있습니다. 글마다 출처를 이어 두었습니다.',
    ],
  },
]
