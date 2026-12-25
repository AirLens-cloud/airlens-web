/** What we can tell, what works and what does not yet: for the About screen and the assistant. */
import type { Both } from '../lib/lang'

/** Over the lists. */
export const HEADINGS = {
  cannot: ['What we can’t tell you', '알려 드리지 못하는 것'],
  works: ['What works today', '지금 되는 것'],
  missing: ['Not finished yet', '아직 안 된 것'],
} satisfies Record<string, Both>

/** What no value here can say. */
export const CANNOT: [what: Both, why: Both][] = [
  [
    ['The air on your street', '우리 동네 골목의 공기'],
    ['One cell of our map is about 100 km across.', '지도의 한 칸이 약 100km입니다.'],
  ],
  [
    ['The air in your room', '방 안의 공기'],
    ['Every value on this site is for outdoors.', '이 사이트의 값은 모두 바깥 공기입니다.'],
  ],
  [
    ['Tomorrow for certain', '내일의 확실한 공기'],
    [
      'A forecast can miss, so we show its range where we have one.',
      '예보는 빗나갈 수 있어, 범위가 있는 곳은 함께 보여 드립니다.',
    ],
  ],
]

/** The tests compare the numbers with what the screens have. */
export const WORKS: [to: string, name: Both, about: Both][] = [
  [
    '/today',
    ['Today', '오늘'],
    [
      'The air of a city hour by hour, up to a day ahead.',
      '한 도시의 공기를 한 시간 단위로, 하루 앞까지.',
    ],
  ],
  [
    '/globe',
    ['Map', '지도'],
    [
      'PM2.5 over the whole globe, from about a day ago to a day ahead.',
      '전 지구의 PM2.5를 약 하루 전부터 하루 뒤까지.',
    ],
  ],
  [
    '/insights',
    ['Countries', '나라별'],
    [
      'Yearly averages of 170 countries since 1998, next to those of their neighbors.',
      '170개국의 1998년 이후 연평균을 이웃 나라와 나란히.',
    ],
  ],
  [
    '/blog',
    ['Stories', '글'],
    [
      'What the numbers leave out, written by AI from the sources that it names, and air news from other newsrooms.',
      '숫자가 빠뜨린 이야기와 다른 매체의 공기 소식. 이야기는 AI가 출처를 읽고 썼습니다.',
    ],
  ],
  [
    '/trust',
    ['Trust', '신뢰'],
    [
      'Where two models disagree, and how old each source is.',
      '두 모델이 어디서 갈리는지, 자료가 얼마나 묵었는지.',
    ],
  ],
  [
    '/methodology',
    ['Methods', '방법'],
    [
      'What the numbers and the words mean, and 114 papers that we looked at.',
      '숫자와 낱말의 뜻, 그리고 살펴본 논문 114편.',
    ],
  ],
  [
    '/trust#api',
    ['Open API', '공개 API'],
    [
      'The values of the map and a score for each station, no key needed.',
      '지도의 값과 관측 지점마다 매긴 점수를 열쇠 없이.',
    ],
  ],
]

const NOT_STARTED: Both = ['Not started.', '시작 전입니다.']

/** The screen counts them, once it can. */
export const RANGES: [what: Both, about: Both] = [
  ['A range for every city', '모든 도시의 예측 범위'],
  ['Only some of them have one now.', '지금은 일부 도시에만 있습니다.'],
]

export const MISSING: [what: Both, about: Both][] = [
  [
    ['Ground readings from outside South Korea', '한국 밖의 지상 관측값'],
    ['We have none yet.', '아직 없습니다.'],
  ],
  [['An evidence file with every value', '값마다 내려받는 근거 파일'], NOT_STARTED],
  [['A place to publish research', '연구를 함께 싣는 곳'], NOT_STARTED],
  [
    ['Documents that a lawyer has checked', '변호사가 검토한 문서'],
    [
      'Our six are drafts, five of them in English only.',
      '저희 문서 여섯 편은 초안이고, 그 가운데 다섯 편은 영어로만 있습니다.',
    ],
  ],
]

/** The day when these lists were last compared with what the site does. */
export const CHECKED = '2026-12-25'

export const FREE: [what: Both, about: Both] = [
  ['No account, no bill, no ads', '가입도, 결제도, 광고도 없습니다'],
  [
    'There is no account to make, so we hold no email address of yours. Every page and the API are free. We count visits without cookies and follow nobody. The city you pick is kept in your browser.',
    '만들 계정이 없으니 보관하는 이메일 주소도 없습니다. 모든 화면과 API가 무료입니다. 방문은 쿠키 없이 세기만 하고 누구인지 따라가지 않습니다. 고른 도시는 내 브라우저에 저장됩니다.',
  ],
]
