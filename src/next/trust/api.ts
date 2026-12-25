/** What the trust screen says about our API. The server writes it as well, so no React is in here. */
import type { Both } from '../lib/lang'

export const API: Both = ['A public API, no key needed', '열쇠 없이 쓰는 공개 API']

export const API_ABOUT: Both = [
  'It lets a program download our values. It is read-only and does not have the city forecast. Each response says what its values cannot tell you. One address can ask 120 times a minute.',
  '프로그램으로 저희 값을 내려받을 수 있습니다. 읽기만 할 수 있고, 도시 예보는 들어 있지 않습니다. 응답마다 그 값이 알려 주지 못하는 것이 함께 옵니다. 주소 하나에서 1분에 120번까지 부를 수 있습니다.',
]

export const API_SPEC = 'https://api.airlens.cloud/v1/openapi.json'

/** What the API has, by the end of its address, and whose it is. */
export const PATHS: [path: string, about: Both][] = [
  [
    '/v1/grid/latest',
    [
      'The whole world: PM2.5 and PM10 in cells of 1° from NOAA GEFS-Aerosols, and ozone, nitrogen dioxide and carbon monoxide in cells of 5° from CAMS, through Open-Meteo',
      '전 세계의 값: PM2.5와 PM10은 NOAA GEFS-Aerosols의 1도 칸, 오존·이산화질소·일산화탄소는 CAMS(Open-Meteo 경유)의 5도 칸',
    ],
  ],
  [
    '/v1/predictions/cities',
    // Its name is older than what it has.
    [
      'PM2.5 that we estimate ourselves at each station of AirKorea, with its range (South Korea only)',
      '에어코리아의 관측 지점마다 저희가 직접 추정한 PM2.5와 그 범위(아직 한국만)',
    ],
  ],
  [
    '/v1/stations',
    ['Our own score for the data quality of each of these stations', '그 관측 지점마다 저희가 매긴 자료 품질 점수'],
  ],
  [
    '/mcp',
    ['The same data as tools for AI assistants (POST only)', '같은 자료를 AI 도우미가 쓰는 도구로(POST만 받음)'],
  ],
]
